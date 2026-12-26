"""
Local WebSocket bridge for the MiauNoteBlock MCP server.

Design purpose: let an editor page served by someone else's deployment connect back to the
local MCP process, so no self-hosted HTTP bridge is required. The page opens a WebSocket to
127.0.0.1 and the browser asks the user for local-network permission; after that the MCP
server pushes editor commands over the socket and awaits each result.

Contract: pure standard library (asyncio + RFC 6455 frames); WsHub.start() binds the port,
serve_forever() accepts connections, execute() resolves with the page's result or raises.
Only loopback origins are accepted unless explicit origins or allow_any_origin are set, and
an optional shared token can be required in the first hello message.
"""
import asyncio
import base64
import hashlib
import json
import os
import struct
import time
import uuid
from urllib.parse import urlsplit

_WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
_MAX_FRAME = 96 * 1024 * 1024
# 页面每 10 秒发一次应用层 ping; 超过该秒数没有任何帧就认为连接已死并清理
_IDLE_TIMEOUT = 120.0
# 超过该秒数没有收到任何帧的连接不再作为命令目标 (避免把命令发给半开连接)
_FRESH_WINDOW = 90.0
# 本机 MCP 进程间代理命令的请求体上限
_MAX_PROXY_BODY = 16 * 1024 * 1024
_LOOPBACK_HOSTS = ('localhost', '127.0.0.1', '::1')
# 官方 webnbs 部署默认允许: 页面内置的“连接本地 MCP”按钮从这些来源发起连接
_OFFICIAL_ORIGINS = ('https://www.webnbs.com', 'https://webnbs.com')
# 页面注入用的执行器源码: 由本地 HTTP 端点 /bridge.js 提供, 免去安装用户脚本
# 独立打包版放在服务目录旁; 仓库内 mcp/ 目录开发时回退到主工程源码
_HERE = os.path.dirname(os.path.abspath(__file__))
_BRIDGE_JS_CANDIDATES = (
    os.path.join(_HERE, '42-mcp-bridge.js'),
    os.path.join(os.path.dirname(_HERE), 'src', 'static', 'js', 'modules', '42-mcp-bridge.js'),
)


def bridge_executor_path():
    """Return the executor script path: packaged copy first, then the repository source."""
    for candidate in _BRIDGE_JS_CANDIDATES:
        if os.path.isfile(candidate):
            return candidate
    return _BRIDGE_JS_CANDIDATES[-1]


def _origin_allowed(origin, allow_origins, allow_any):
    """Accept loopback pages, explicit origins, or anything when allow_any is set."""
    if allow_any:
        return True
    if not origin:
        return True  # non-browser client (tests, local scripts)
    if origin == 'null':
        return 'null' in allow_origins
    try:
        page = urlsplit(origin)
    except Exception:
        return False
    if page.hostname in _LOOPBACK_HOSTS:
        return True
    for entry in allow_origins:
        if entry == '*':
            return True
        try:
            allowed = urlsplit(entry)
        except Exception:
            continue
        if page.scheme != allowed.scheme or page.hostname != allowed.hostname:
            continue
        if allowed.port is None or page.port == allowed.port:
            return True
    return False


def _encode_frame(opcode, payload):
    header = bytearray()
    header.append(0x80 | opcode)
    length = len(payload)
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header += struct.pack('!H', length)
    else:
        header.append(127)
        header += struct.pack('!Q', length)
    return bytes(header) + payload


async def _read_frame(reader):
    header = await reader.readexactly(2)
    first, second = header[0], header[1]
    fin = bool(first & 0x80)
    opcode = first & 0x0F
    masked = bool(second & 0x80)
    length = second & 0x7F
    if length == 126:
        length = struct.unpack('!H', await reader.readexactly(2))[0]
    elif length == 127:
        length = struct.unpack('!Q', await reader.readexactly(8))[0]
    if length > _MAX_FRAME:
        raise ValueError('websocket frame too large')
    mask = await reader.readexactly(4) if masked else None
    payload = await reader.readexactly(length) if length else b''
    if mask:
        # 整块循环移位 XOR: 比逐字节 Python 循环快两个数量级, 大音频结果帧不再卡事件循环
        repeated = mask * (length // 4 + 1)
        extra = len(repeated) - length
        mask_key = int.from_bytes(repeated, 'big') >> (extra * 8)
        payload = (int.from_bytes(payload, 'big') ^ mask_key).to_bytes(length, 'big')
    return fin, opcode, payload


class _Connection:
    """One browser page connection: frame reader loop plus pending command futures."""

    def __init__(self, hub, reader, writer, origin):
        self.hub = hub
        self.reader = reader
        self.writer = writer
        self.origin = origin
        self.pending = {}
        self.info = {}
        self.authorized = not hub.token
        self.alive = True
        self.last_seen = time.time()

    async def send_frame(self, opcode, payload):
        if not self.alive:
            raise ConnectionError('connection closed')
        self.writer.write(_encode_frame(opcode, payload))
        await self.writer.drain()

    async def send_json(self, obj):
        await self.send_frame(0x1, json.dumps(obj, ensure_ascii=False).encode('utf-8'))

    async def _handle_text(self, text):
        try:
            msg = json.loads(text)
        except Exception:
            return
        if not isinstance(msg, dict):
            return
        self.last_seen = time.time()
        kind = msg.get('type')
        if kind == 'hello':
            if self.hub.token and str(msg.get('token') or '') != self.hub.token:
                await self.send_json({'type': 'error', 'error': 'bad token'})
                await self.close(1008, 'bad token')
                return
            self.authorized = True
            info = msg.get('info')
            if isinstance(info, dict):
                self.info = info
            await self.send_json({
                'type': 'welcome', 'version': self.hub.version,
                'serverId': self.hub.server_id, 'pid': os.getpid(),
            })
        elif kind == 'result':
            cmd_id = str(msg.get('id') or '')
            fut = self.pending.pop(cmd_id, None)
            if fut is not None and not fut.done():
                if msg.get('ok'):
                    fut.set_result(msg.get('result'))
                else:
                    fut.set_exception(RuntimeError(str(msg.get('error') or 'editor error')))
        elif kind == 'ping':
            await self.send_json({'type': 'pong'})

    async def run(self):
        frag = bytearray()
        frag_opcode = None
        try:
            while self.alive:
                try:
                    fin, opcode, payload = await asyncio.wait_for(
                        _read_frame(self.reader), timeout=_IDLE_TIMEOUT)
                except asyncio.TimeoutError:
                    await self.close(1001, 'idle timeout')
                    break
                self.last_seen = time.time()
                if opcode == 0x8:  # close
                    await self.close(1000, '')
                    break
                if opcode == 0x9:  # ping
                    await self.send_frame(0xA, payload)
                    continue
                if opcode == 0xA:  # pong
                    continue
                if opcode in (0x1, 0x2):
                    frag = bytearray(payload)
                    frag_opcode = opcode
                elif opcode == 0x0 and frag_opcode is not None:
                    frag += payload
                else:
                    continue
                if fin and frag_opcode == 0x1:
                    await self._handle_text(frag.decode('utf-8', 'replace'))
                    frag = bytearray()
                    frag_opcode = None
        except (asyncio.IncompleteReadError, ConnectionError, ValueError, OSError):
            pass
        finally:
            self.alive = False
            for fut in self.pending.values():
                if not fut.done():
                    fut.set_exception(RuntimeError('editor page disconnected'))
            self.pending.clear()
            try:
                self.writer.close()
            except Exception:
                pass

    async def close(self, code=1000, reason=''):
        try:
            payload = struct.pack('!H', code) + reason.encode('utf-8')[:120]
            await self.send_frame(0x8, payload)
        except Exception:
            pass
        self.alive = False
        try:
            self.writer.close()
        except Exception:
            pass


class WsHub:
    """Loopback WebSocket server shared by the MCP process and the browser page."""

    def __init__(self, host='127.0.0.1', port=17890, allow_origins=None, token='', version=''):
        self.host = host
        self.port = port
        self.allow_origins = list(_OFFICIAL_ORIGINS)
        for entry in (allow_origins or []):
            if entry not in self.allow_origins:
                self.allow_origins.append(entry)
        self.allow_any_origin = False
        self.token = token or ''
        self.version = version
        self.server_id = uuid.uuid4().hex[:12]
        self.connections = []
        self._server = None

    async def start(self):
        self._server = await asyncio.start_server(self._handle, self.host, self.port)
        if self._server.sockets:
            self.port = self._server.sockets[0].getsockname()[1]

    async def serve_forever(self):
        if self._server is not None:
            await self._server.serve_forever()

    async def close(self):
        if self._server is not None:
            self._server.close()
            try:
                await self._server.wait_closed()
            except Exception:
                pass
        for conn in list(self.connections):
            await conn.close(1001, 'server shutting down')

    async def _handshake(self, reader, writer):
        data = b''
        while b'\r\n\r\n' not in data and len(data) < 16384:
            chunk = await reader.read(1024)
            if not chunk:
                return None
            data += chunk
        head, _, rest = data.partition(b'\r\n\r\n')
        lines = head.decode('latin-1').split('\r\n')
        if not lines or len(lines[0].split(' ')) < 3:
            writer.write(b'HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
            await writer.drain()
            return None
        headers = {}
        for line in lines[1:]:
            if ':' in line:
                key, value = line.split(':', 1)
                headers[key.strip().lower()] = value.strip()
        key = headers.get('sec-websocket-key')
        if headers.get('upgrade', '').lower() != 'websocket' or not key:
            # 普通 HTTP 请求: 提供执行器脚本, 以及本机 MCP 进程间共享页面连接的代理端点
            parts = lines[0].split(' ')
            await self._serve_http(parts[0], parts[1], headers, rest, reader, writer)
            return None
        origin = headers.get('origin', '')
        if not _origin_allowed(origin, self.allow_origins, self.allow_any_origin):
            writer.write(b'HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
            await writer.drain()
            return None
        accept = base64.b64encode(hashlib.sha1((key + _WS_GUID).encode('latin-1')).digest()).decode('latin-1')
        writer.write((
            'HTTP/1.1 101 Switching Protocols\r\n'
            'Upgrade: websocket\r\n'
            'Connection: Upgrade\r\n'
            'Sec-WebSocket-Accept: %s\r\n\r\n' % accept
        ).encode('latin-1'))
        await writer.drain()
        return origin

    async def _write_http(self, writer, status, content_type, body):
        reason = {200: 'OK', 400: 'Bad Request', 404: 'Not Found', 413: 'Payload Too Large',
                  500: 'Internal Server Error'}.get(status, 'OK')
        head = (
            'HTTP/1.1 %d %s\r\n'
            'Content-Type: %s\r\n'
            'Access-Control-Allow-Origin: *\r\n'
            'Cache-Control: no-store\r\n'
            'Content-Length: %d\r\n'
            'Connection: close\r\n\r\n' % (status, reason, content_type, len(body))
        ).encode('latin-1')
        writer.write(head + body)
        await writer.drain()
        writer.close()

    async def _serve_http(self, method, path, headers, rest, reader, writer):
        """Serve /bridge.js, /mcp/status and /mcp/command for local MCP processes."""
        route = path.split('?', 1)[0]
        if method == 'GET' and route == '/bridge.js':
            try:
                with open(bridge_executor_path(), 'r', encoding='utf-8') as handle:
                    body = handle.read().encode('utf-8')
            except Exception:
                await self._write_http(writer, 500, 'text/plain; charset=utf-8', b'cannot read executor')
                return
            await self._write_http(writer, 200, 'application/javascript; charset=utf-8', body)
            return
        if method == 'GET' and route == '/mcp/status':
            body = json.dumps(self.status(), ensure_ascii=False).encode('utf-8')
            await self._write_http(writer, 200, 'application/json; charset=utf-8', body)
            return
        if method == 'POST' and route == '/mcp/command':
            try:
                length = int(headers.get('content-length') or 0)
            except ValueError:
                length = 0
            if length < 0 or length > _MAX_PROXY_BODY:
                await self._write_http(writer, 413, 'application/json; charset=utf-8',
                                       b'{"ok":false,"error":"request body too large"}')
                return
            body = rest
            while len(body) < length:
                chunk = await reader.read(min(65536, length - len(body)))
                if not chunk:
                    break
                body += chunk
            try:
                req = json.loads(body.decode('utf-8'))
                command = str(req.get('command') or '').strip()
                args = req.get('args')
                if args is None:
                    args = {}
                if not command:
                    raise ValueError('command required')
                if not isinstance(args, dict):
                    raise ValueError('args must be an object')
                try:
                    timeout = float(req.get('timeout') or 30)
                except (TypeError, ValueError):
                    timeout = 30.0
                timeout = max(1.0, min(600.0, timeout))
                result = await self.execute(command, args, timeout=timeout)
                payload = json.dumps({'ok': True, 'result': result}, ensure_ascii=False).encode('utf-8')
                await self._write_http(writer, 200, 'application/json; charset=utf-8', payload)
            except Exception as exc:
                payload = json.dumps({'ok': False, 'error': str(exc)}, ensure_ascii=False).encode('utf-8')
                await self._write_http(writer, 200, 'application/json; charset=utf-8', payload)
            return
        await self._write_http(writer, 404, 'text/plain; charset=utf-8', b'not found')

    async def _handle(self, reader, writer):
        try:
            origin = await self._handshake(reader, writer)
            if origin is None:
                return
            conn = _Connection(self, reader, writer, origin)
            self.connections.append(conn)
            try:
                await conn.run()
            finally:
                if conn in self.connections:
                    self.connections.remove(conn)
        except Exception:
            try:
                writer.close()
            except Exception:
                pass

    def _pick(self):
        now = time.time()
        live = [c for c in self.connections
                if c.alive and c.authorized and (now - c.last_seen) < _FRESH_WINDOW]
        if not live:
            return None
        return max(live, key=lambda c: c.last_seen)

    def has_connection(self):
        return self._pick() is not None

    def status(self):
        now = time.time()
        fresh = [c for c in self.connections
                 if c.alive and c.authorized and (now - c.last_seen) < _FRESH_WINDOW]
        return {
            'listening': self._server is not None,
            'host': self.host,
            'port': self.port,
            'serverId': self.server_id,
            'pid': os.getpid(),
            'tokenRequired': bool(self.token),
            'allowOrigins': list(self.allow_origins),
            'allowAnyOrigin': self.allow_any_origin,
            'connected': len(fresh),
            'connections': [
                {
                    'origin': c.origin,
                    'authorized': c.authorized,
                    'info': c.info,
                    'lastSeenSeconds': round(now - c.last_seen, 1),
                    'stale': (now - c.last_seen) >= _FRESH_WINDOW,
                }
                for c in self.connections
            ],
        }

    async def execute(self, command, args, timeout=30):
        tried = set()
        last_send_error = None
        while True:
            conn = self._pick()
            if conn is None or id(conn) in tried:
                break
            tried.add(id(conn))
            cmd_id = uuid.uuid4().hex
            fut = asyncio.get_running_loop().create_future()
            conn.pending[cmd_id] = fut
            try:
                await conn.send_json({'type': 'cmd', 'id': cmd_id, 'command': command, 'args': args})
            except Exception as exc:
                conn.pending.pop(cmd_id, None)
                conn.alive = False
                last_send_error = exc
                continue
            try:
                return await asyncio.wait_for(fut, timeout=timeout)
            except asyncio.TimeoutError:
                conn.pending.pop(cmd_id, None)
                raise RuntimeError(
                    'timeout after %ss waiting for the editor page to answer %r; '
                    'a long render or a blocked page can cause this, retry with a smaller range or higher timeout'
                    % (timeout, command)
                )
            except asyncio.CancelledError:
                conn.pending.pop(cmd_id, None)
                raise
        if last_send_error is not None:
            raise RuntimeError('failed to send command to editor: %s' % last_send_error)
        hint = (
            'no editor page connected to the local MCP bridge at ws://%s:%s. '
            'Open the editor in a browser, open Settings and click "Connect local MCP" '
            '(or run get_bridge_snippet), then retry. Check bridge_status for the listener state.'
            % (self.host, self.port)
        )
        raise RuntimeError(hint)
