"""
MCP bridge plugin: lets a local MCP server drive the editor that is open in a browser.

Design purpose: the editor keeps every song in the browser, so an external AI client needs
a relay to reach it. This plugin adds a small in-memory command queue to the FastAPI app:
the page long-polls for commands, executes them against the live editor and posts the
result back, while the MCP server posts a command and waits for that result.

Contract: install(app, config, version) registers the /api/mcp/* routes and never raises;
deleting this file removes the bridge without affecting the rest of the service. Every
route is limited to loopback clients unless mcp.allow_remote is true or a matching
mcp.token is supplied.
"""
import asyncio
import time
import uuid

from fastapi import Request
from fastapi.responses import JSONResponse

# 会话在最后一次轮询后保留的秒数; 超过后视为页面已关闭并从表中清理
_SESSION_TTL = 300.0
# 命令默认等待时间与上限 (秒); 离线渲染长曲目可能超过两分钟
_DEFAULT_TIMEOUT = 30.0
_MAX_TIMEOUT = 300.0
# 长轮询单次最长挂起时间 (秒)
_MAX_POLL_WAIT = 30.0


class _Session:
    """One browser page: its command queue, pending results and last contact time."""

    def __init__(self, session_id, token):
        self.id = session_id
        self.token = token
        self.queue = asyncio.Queue()
        self.pending = {}
        self.info = {}
        self.last_seen = time.time()


def _client_ip(request):
    """Return the caller address, honouring a reverse proxy's X-Forwarded-For header."""
    forwarded = request.headers.get('x-forwarded-for')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.client.host if request.client else ''


def _is_loopback(ip):
    return ip in ('127.0.0.1', '::1', 'localhost', 'testclient') or ip.startswith('127.')


def _authorized(request, cfg):
    """Loopback is always trusted; remote callers need allow_remote or the configured token."""
    if _is_loopback(_client_ip(request)):
        return True
    if cfg.get('allow_remote'):
        return True
    token = str(cfg.get('token') or '')
    if token:
        supplied = request.headers.get('x-mcp-token') or request.query_params.get('token') or ''
        if supplied == token:
            return True
    return False


def _prune_sessions(sessions):
    now = time.time()
    for sid in list(sessions.keys()):
        sess = sessions[sid]
        if not sess.pending and now - sess.last_seen > _SESSION_TTL:
            sessions.pop(sid, None)


def install(app, config, version=''):
    """Register the bridge routes on the FastAPI app.

    Design purpose: keep the bridge optional and self-contained, mirroring the other
    server plugins, so the static hosting service keeps working when it is removed.

    Contract: reads the mcp section of config once; routes answer JSON with an ok flag and
    never raise on malformed input.
    """
    cfg = config.get('mcp') if isinstance(config, dict) else None
    if not isinstance(cfg, dict):
        cfg = {}
    if cfg.get('enabled') is False:
        return
    sessions = {}

    def _forbidden():
        return JSONResponse({'ok': False, 'error': 'forbidden'}, status_code=403)

    @app.get('/api/mcp/status')
    async def mcp_status(request: Request):
        if not _authorized(request, cfg):
            return _forbidden()
        _prune_sessions(sessions)
        now = time.time()
        return JSONResponse({
            'ok': True,
            'enabled': True,
            'version': version,
            'sessions': [
                {
                    'id': s.id,
                    'info': s.info,
                    'connected': (now - s.last_seen) < 180,
                    'lastSeenSeconds': round(now - s.last_seen, 1),
                    'pending': len(s.pending),
                }
                for s in sessions.values()
            ],
        })

    @app.post('/api/mcp/hello')
    async def mcp_hello(request: Request):
        if not _authorized(request, cfg):
            return _forbidden()
        try:
            body = await request.json()
        except Exception:
            return JSONResponse({'ok': False, 'error': 'invalid json'}, status_code=400)
        sid = str(body.get('session') or '')
        token = str(body.get('token') or '')
        if not sid:
            return JSONResponse({'ok': False, 'error': 'session required'}, status_code=400)
        sess = sessions.get(sid)
        if sess is None:
            sess = _Session(sid, token)
            sessions[sid] = sess
        elif sess.token != token:
            return _forbidden()
        info = body.get('info')
        if isinstance(info, dict):
            sess.info = info
        sess.last_seen = time.time()
        return JSONResponse({'ok': True, 'version': version})

    @app.get('/api/mcp/poll')
    async def mcp_poll(request: Request):
        if not _authorized(request, cfg):
            return _forbidden()
        sid = str(request.query_params.get('session') or '')
        token = str(request.query_params.get('token') or '')
        if not sid:
            return JSONResponse({'ok': False, 'error': 'session required'}, status_code=400)
        sess = sessions.get(sid)
        if sess is None:
            sess = _Session(sid, token)
            sessions[sid] = sess
        elif sess.token != token:
            return _forbidden()
        sess.last_seen = time.time()
        try:
            wait = float(request.query_params.get('wait') or 25)
        except (TypeError, ValueError):
            wait = 25.0
        wait = max(1.0, min(_MAX_POLL_WAIT, wait))
        try:
            item = await asyncio.wait_for(sess.queue.get(), timeout=wait)
        except asyncio.TimeoutError:
            item = None
        sess.last_seen = time.time()
        if item is None:
            return JSONResponse({'id': None})
        return JSONResponse(item)

    @app.post('/api/mcp/result')
    async def mcp_result(request: Request):
        if not _authorized(request, cfg):
            return _forbidden()
        try:
            body = await request.json()
        except Exception:
            return JSONResponse({'ok': False, 'error': 'invalid json'}, status_code=400)
        sid = str(body.get('session') or '')
        token = str(body.get('token') or '')
        sess = sessions.get(sid)
        if sess is None or sess.token != token:
            return _forbidden()
        sess.last_seen = time.time()
        cmd_id = str(body.get('id') or '')
        fut = sess.pending.pop(cmd_id, None)
        if fut is not None and not fut.done():
            if body.get('ok'):
                fut.set_result(body.get('result'))
            else:
                fut.set_exception(RuntimeError(str(body.get('error') or 'editor error')))
        return JSONResponse({'ok': True})

    @app.post('/api/mcp/command')
    async def mcp_command(request: Request):
        if not _authorized(request, cfg):
            return _forbidden()
        try:
            body = await request.json()
        except Exception:
            return JSONResponse({'ok': False, 'error': 'invalid json'}, status_code=400)
        command = str(body.get('command') or '').strip()
        if not command:
            return JSONResponse({'ok': False, 'error': 'command required'}, status_code=400)
        args = body.get('args')
        if args is None:
            args = {}
        if not isinstance(args, dict):
            return JSONResponse({'ok': False, 'error': 'args must be an object'}, status_code=400)
        try:
            timeout = float(body.get('timeout', _DEFAULT_TIMEOUT))
        except (TypeError, ValueError):
            timeout = _DEFAULT_TIMEOUT
        timeout = max(1.0, min(_MAX_TIMEOUT, timeout))
        _prune_sessions(sessions)
        target = None
        want = body.get('session')
        if want:
            target = sessions.get(str(want))
        else:
            live = [s for s in sessions.values() if time.time() - s.last_seen < 180]
            if live:
                target = max(live, key=lambda s: s.last_seen)
        if target is None:
            return JSONResponse({
                'ok': False,
                'error': 'no editor connected; open the editor page in a browser first',
            }, status_code=503)
        cmd_id = uuid.uuid4().hex
        fut = asyncio.get_running_loop().create_future()
        target.pending[cmd_id] = fut
        await target.queue.put({'id': cmd_id, 'command': command, 'args': args})
        try:
            result = await asyncio.wait_for(fut, timeout=timeout)
        except asyncio.TimeoutError:
            target.pending.pop(cmd_id, None)
            return JSONResponse({'ok': False, 'error': 'timeout waiting for editor response'}, status_code=504)
        except asyncio.CancelledError:
            target.pending.pop(cmd_id, None)
            raise
        except Exception as exc:
            return JSONResponse({'ok': False, 'error': str(exc)})
        return JSONResponse({'ok': True, 'result': result, 'session': target.id})
