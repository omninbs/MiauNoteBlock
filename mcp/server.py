"""
MiauNoteBlock MCP server.

Design purpose: expose the live editor's composition capabilities as MCP tools so an AI
client can assist the user in real time. This process is a thin stdio MCP layer; editor
commands reach the page over the local WebSocket bridge, with the FastAPI HTTP bridge
(server/mcp_bridge.py) as a fallback for self-hosted deployments.

Contract: run with `python mcp/start_mcp.py` (auto-installs dependencies) or
`python mcp/server.py`; the HTTP fallback URL comes from --url or NOTEBLOCKWEB_URL
(default http://127.0.0.1:8000), and its token from --token or NOTEBLOCKWEB_MCP_TOKEN.
"""
import argparse
import asyncio
import base64
import json
import os
import platform
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid

from mcp.server.mcpserver import MCPServer
from mcp.types import AudioContent, TextContent

from ws_bridge import WsHub, bridge_executor_path

BASE_URL = os.environ.get('NOTEBLOCKWEB_URL', 'http://127.0.0.1:8000')
TOKEN = os.environ.get('NOTEBLOCKWEB_MCP_TOKEN', '')
HUB = None
# 端口被另一个 MCP 进程占用时, 通过它的 /mcp/command 代理共享同一个页面连接
HUB_PROXY_URL = None
SERVER_ID = uuid.uuid4().hex[:12]
SERVER_VERSION = '1.2.0'
TOOL_NAMES = []
# render_audio 内联回传 MCP AudioContent 的音频字节上限 (更大时只落盘并给出路径)
# 4 MB 约等于 22 秒 WAV 或 2.7 分钟 192 kbps MP3, 避免超大工具结果被客户端截断
INLINE_AUDIO_MAX_BYTES = 4 * 1024 * 1024


def _request(method, path, payload=None, timeout=30):
    """Send one JSON request to the editor server and return (status, parsed body)."""
    url = BASE_URL.rstrip('/') + path
    data = None
    headers = {'Accept': 'application/json'}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    if TOKEN:
        headers['X-MCP-Token'] = TOKEN
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode('utf-8')
            return resp.status, (json.loads(body) if body else {})
    except urllib.error.HTTPError as exc:
        body = exc.read().decode('utf-8', 'replace')
        try:
            parsed = json.loads(body)
        except Exception:
            parsed = {'ok': False, 'error': body or str(exc)}
        return exc.code, parsed
    except Exception as exc:
        return 0, {'ok': False, 'error': 'cannot reach editor server at %s: %s' % (BASE_URL, exc)}


def _proxy_request(url, method, path, payload=None, timeout=30):
    """Send one JSON request to a local hub proxy and return (status, parsed body)."""
    full = url.rstrip('/') + path
    data = None
    headers = {'Accept': 'application/json'}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(full, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode('utf-8')
            return resp.status, (json.loads(body) if body else {})
    except urllib.error.HTTPError as exc:
        body = exc.read().decode('utf-8', 'replace')
        try:
            parsed = json.loads(body)
        except Exception:
            parsed = {'ok': False, 'error': body or str(exc)}
        return exc.code, parsed
    except Exception as exc:
        return 0, {'ok': False, 'error': 'cannot reach hub proxy at %s: %s' % (url, exc)}


async def _proxy_command(url, command, args, timeout=30):
    """Forward one command to the MCP process that owns the WebSocket port."""
    status, data = await asyncio.to_thread(
        _proxy_request, url, 'POST', '/mcp/command',
        {'command': command, 'args': args, 'timeout': timeout}, timeout + 5,
    )
    if status == 0:
        raise RuntimeError(data.get('error') or 'hub proxy unreachable')
    if not data.get('ok'):
        raise RuntimeError(data.get('error') or ('HTTP %s' % status))
    return data.get('result')


async def _ensure_local_hub():
    """Try to bind the local WebSocket port when the previous owner has gone away."""
    global HUB_PROXY_URL
    if HUB is None:
        return False
    if HUB.has_connection():
        return True
    if HUB._server is not None:
        return False
    try:
        await HUB.start()
    except Exception:
        return False
    HUB.version = 'noteblockweb-mcp'
    HUB_PROXY_URL = None
    asyncio.create_task(HUB.serve_forever())
    print('[mcp] local websocket bridge listening on ws://%s:%s'
          % (HUB.host, HUB.port), file=sys.stderr, flush=True)
    return True


async def _dispatch(command, args, timeout=30):
    """Send one editor command and return the raw result object.

    The local WebSocket page connection is preferred when present; if another MCP process
    owns the port, commands are proxied to its hub; otherwise the request falls back to the
    same-origin HTTP bridge of the server that hosts the editor.
    """
    clean = {k: v for k, v in args.items() if v is not None}
    if HUB is not None and HUB.has_connection():
        return await HUB.execute(command, clean, timeout)
    proxy_error = ''
    if HUB_PROXY_URL:
        try:
            return await _proxy_command(HUB_PROXY_URL, command, clean, timeout)
        except Exception as exc:
            proxy_error = str(exc)
            if await _ensure_local_hub():
                # 页面会在 1 秒左右重连到新绑定的端口, 短暂等待避免首次调用直接失败
                for _ in range(15):
                    if HUB.has_connection():
                        break
                    await asyncio.sleep(0.2)
                return await HUB.execute(command, clean, timeout)
    status, data = await asyncio.to_thread(
        _request, 'POST', '/api/mcp/command',
        {'command': command, 'args': clean, 'timeout': timeout}, timeout + 5,
    )
    if status == 0:
        extra = ('; hub proxy: %s' % proxy_error) if proxy_error else ''
        raise RuntimeError(
            '%s (HTTP fallback: %s%s). Open the editor page, open Settings and click '
            '"Connect local MCP", or start the self-hosted editor server.'
            % (data.get('error') or 'editor server unreachable', BASE_URL, extra))
    if not data.get('ok'):
        raise RuntimeError(data.get('error') or ('HTTP %s' % status))
    return data.get('result')


async def _forward(command, args, timeout=30):
    """Forward one editor command to the bridge and return its result as JSON text."""
    result = await _dispatch(command, args, timeout)
    return json.dumps(result, ensure_ascii=False)


def _server_info():
    """Static facts about this MCP process, shown by bridge_status for diagnostics."""
    return {
        'version': SERVER_VERSION,
        'serverId': SERVER_ID,
        'pid': os.getpid(),
        'python': platform.python_version(),
        'platform': platform.system(),
        'script': os.path.abspath(__file__),
        'skillFile': os.path.join(os.path.dirname(os.path.abspath(__file__)), 'SKILL.md'),
        'executorFile': bridge_executor_path(),
        'toolCount': len(TOOL_NAMES),
        'httpFallbackUrl': BASE_URL,
        'wsPort': HUB.port if HUB is not None else None,
        'hubProxyUrl': HUB_PROXY_URL,
    }


def _page_from_connections(conns):
    """Pick the freshest authorized page info from a hub status connection list."""
    live = [c for c in (conns or []) if c.get('authorized') and not c.get('stale')]
    if not live:
        return None
    live.sort(key=lambda c: c.get('lastSeenSeconds', 1e9))
    page = live[0].get('info') or {}
    return {
        'url': page.get('url', ''),
        'title': page.get('title', ''),
        'lastSeenSeconds': live[0].get('lastSeenSeconds'),
    }


async def bridge_status():
    """Report the local WebSocket page connection, the HTTP bridge sessions and next steps."""
    out = {'connected': False, 'server': _server_info()}
    hints = []
    if HUB is not None:
        ws = HUB.status()
        out['localWebSocket'] = ws
        if HUB.has_connection():
            out['connected'] = True
            out['transport'] = 'localWebSocket'
            page = _page_from_connections(ws.get('connections'))
            if page:
                out['page'] = page
            hints.append('Connected: call get_nbs_skill first for the NBS arrangement guide, '
                         'then get_state / get_notes / analyze_song to inspect the song.')
        elif HUB_PROXY_URL:
            status, data = await asyncio.to_thread(
                _proxy_request, HUB_PROXY_URL, 'GET', '/mcp/status', None, 3)
            out['hubProxy'] = {
                'url': HUB_PROXY_URL,
                'ok': status != 0,
                'status': data if status != 0 else None,
            }
            if status != 0 and data.get('connected'):
                out['connected'] = True
                out['transport'] = 'hubProxy'
                page = _page_from_connections(data.get('connections'))
                if page:
                    out['page'] = page
                hints.append(
                    'Connected through another MCP process that owns ws://%s:%s '
                    '(serverId %s); commands are proxied to it.'
                    % (ws.get('host', '127.0.0.1'), ws.get('port', 17890),
                       data.get('serverId', '?')))
            else:
                hints.append(
                    'Port %s is held by another MCP process, but its hub has no fresh editor page. '
                    'Close duplicate MCP processes, restart this MCP server, then click '
                    '"Connect local MCP" in the editor Settings.'
                    % ws.get('port', 17890))
        else:
            hints.append(
                'Not connected yet: open the editor in a browser, open Settings and click '
                '"Connect local MCP" (the page then dials ws://%s:%s). If the local MCP '
                'process was just started, click the button again on the already-open page.'
                % (ws.get('host', '127.0.0.1'), ws.get('port', 17890)))
            hints.append('No editor page? Use get_bridge_snippet to obtain an injectable '
                         'Tampermonkey script, or load the editor and call bridge_status again.')
    else:
        out['localWebSocket'] = {'listening': False, 'reason': 'disabled (--no-ws)'}
        hints.append('Local WebSocket bridge is disabled; only the HTTP bridge is available.')
    status, data = await asyncio.to_thread(_request, 'GET', '/api/mcp/status', None, 3)
    if status == 0:
        out['httpBridge'] = {'ok': False, 'error': data.get('error')}
        if not out['connected']:
            hints.append('HTTP bridge unreachable at %s (expected when using a remote '
                         'deployment such as webnbs.com; the local WebSocket is the usual path).'
                         % BASE_URL)
    else:
        out['httpBridge'] = data
        if data.get('sessions'):
            out['connected'] = True
            if 'transport' not in out:
                out['transport'] = 'httpBridge'
            hints.append('Connected through the HTTP bridge on %s.' % BASE_URL)
    out['hints'] = hints
    return json.dumps(out, ensure_ascii=False)


async def get_bridge_snippet(origin: str | None = None):
    """Return a Tampermonkey userscript that connects an editor page to this local MCP server.

    Install it in Tampermonkey (or paste it into DevTools after stripping the header); it
    waits for the editor to boot and opens ws://127.0.0.1:<port>. Pass origin such as
    https://example.com to limit @match to one deployment; the MCP server must also allow
    that origin via --allow-origin.
    """
    if HUB is None:
        return 'local WebSocket bridge is disabled (--no-ws)'
    executor_path = bridge_executor_path()
    try:
        with open(executor_path, 'r', encoding='utf-8') as handle:
            executor = handle.read()
    except Exception as exc:
        return 'cannot read %s: %s' % (executor_path, exc)
    ws_url = 'ws://%s:%s' % (HUB.host, HUB.port)
    match = (origin.rstrip('/') + '/*') if origin else '*://*/*'
    lines = [
        '// ==UserScript==',
        '// @name         MiauNoteBlock Local MCP Bridge',
        '// @namespace    noteblockweb-mcp',
        '// @version      1.0.0',
        '// @description  Connect this editor page to the local MiauNoteBlock MCP server',
        '// @match        ' + match,
        '// @run-at       document-idle',
        '// @grant        none',
        '// ==/UserScript==',
        '(function () {',
        "    'use strict';",
        '    var WS_URL = ' + json.dumps(ws_url) + ';',
        '    var WS_TOKEN = ' + json.dumps(HUB.token) + ';',
        '    var installed = false;',
        '    var tries = 0;',
        '    var timer = setInterval(function () {',
        '        tries++;',
        '        var N = window.WebNBS;',
        '        if (!N || !N.state) {',
        '            if (tries > 240) clearInterval(timer);',
        '            return;',
        '        }',
        '        if (!installed) {',
        executor,
        '            installed = true;',
        '        }',
        '        if (N.mcpBridge && N.mcpBridge.startSocket && N.state.pianoRoll) {',
        '            clearInterval(timer);',
        '            installButton(N);',
        '            N.mcpBridge.startSocket(WS_URL, WS_TOKEN);',
        '        } else if (tries > 240) {',
        '            clearInterval(timer);',
        '        }',
        '    }, 500);',
        '    function installButton(N) {',
        '        var btn = document.createElement("button");',
        '        btn.id = "mcp-bridge-button";',
        '        btn.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:8px 14px;border:1px solid #3b82f6;border-radius:8px;background:#1d4ed8;color:#fff;font:13px/1.4 sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35);";',
        '        btn.textContent = "连接本地 MCP";',
        '        btn.addEventListener("click", function () {',
        '            N.mcpBridge.startSocket(WS_URL, WS_TOKEN);',
        '        });',
        '        document.documentElement.appendChild(btn);',
        '        setInterval(function () {',
        '            if (!N.mcpBridge) return;',
        '            if (N.mcpBridge.socketOpen()) {',
        '                btn.textContent = "已连接本地 MCP";',
        '                btn.style.background = "#047857";',
        '                btn.style.borderColor = "#059669";',
        '            } else {',
        '                btn.textContent = "连接本地 MCP（点击授权）";',
        '                btn.style.background = "#1d4ed8";',
        '                btn.style.borderColor = "#3b82f6";',
        '            }',
        '        }, 800);',
        '    }',
        '})();',
        '',
    ]
    return '\n'.join(lines)


def _p(name, type_, default=None, required=False):
    return {'name': name, 'type': type_, 'default': default, 'required': required}


def _filter_params():
    """Common note filter parameters shared by query and edit tools."""
    return [
        _p('ids', 'list[str]'),
        _p('tickStart', 'int'),
        _p('tickEnd', 'int'),
        _p('layer', 'int'),
        _p('layers', 'list[int]'),
        _p('instrument', 'int | str'),
        _p('keyMin', 'int'),
        _p('keyMax', 'int'),
        _p('midiMin', 'int'),
        _p('midiMax', 'int'),
    ]


def _note_params():
    return [
        _p('tick', 'int', required=True),
        _p('layer', 'int', '0'),
        _p('instrument', 'int | str', '0'),
        _p('key', 'int'),
        _p('midi', 'int'),
        _p('note', 'str'),
        _p('velocity', 'int', '100'),
        _p('pan', 'int', '50'),
        _p('pitch', 'int', '0'),
    ]


def _root_params():
    return [
        _p('root', 'str'),
        _p('rootKey', 'int'),
    ]


def _build_specs():
    specs = []

    def add(name, description, params=None, timeout=30):
        specs.append({'name': name, 'description': description, 'params': params or [], 'timeout': timeout})

    # ---- 查询 ----
    add('get_state', 'Get the current editor state: song metadata, tempo, note count, layers, '
        'playback position, active view, current instrument, selection size and undo/redo depth.')
    add('get_notes', 'Query notes with optional filters. tickEnd is exclusive. Returns {total, offset, limit, notes}; '
        'each note includes id, tick, layer, instrument, instrumentName, key (NBS key 0-87), midi (sounding MIDI), '
        'note (e.g. C4), velocity, pan, pitch. Default limit is 500; use offset to page.',
        _filter_params() + [_p('limit', 'int', '500'), _p('offset', 'int', '0')])
    add('get_layers', 'List all layers with index, name, volume, stereo, lock and note count.')
    add('get_instruments', 'List the 20 built-in NBS instruments with id, name, octave offset, '
        'key range [33,57], sounding MIDI range and colour.')
    add('get_selection', 'Return the currently selected notes.')
    add('get_playback', 'Return playback state: isPlaying, currentTick, tempo and songLengthTicks.')
    add('get_view', 'Return the active view (nbs, segment or piano) and the available views.')
    add('analyze_song', 'Analyze the song: note count, duration, key/MIDI range, velocity stats, '
        'out-of-range note count, unique ticks, counts by instrument and by layer, and empty layers.')

    # ---- 歌曲 ----
    add('new_song', 'Create a new empty song. Refuses to replace a non-empty song unless force=true. '
        'Optional name, author, description, tempo and layer count.',
        [_p('name', 'str'), _p('author', 'str'), _p('description', 'str'),
         _p('tempo', 'float'), _p('layers', 'int'), _p('force', 'bool', 'False')])
    add('set_song_meta', 'Update song metadata: name, author, original_author, description, tempo, '
        'time_signature, loop (0/1), loop_start, max_loop_count.',
        [_p('name', 'str'), _p('author', 'str'), _p('original_author', 'str'), _p('description', 'str'),
         _p('tempo', 'float'), _p('time_signature', 'int'), _p('loop', 'int'),
         _p('loop_start', 'int'), _p('max_loop_count', 'int')])
    add('set_tempo', 'Set the song tempo in ticks per second (5-655).',
        [_p('tempo', 'float', required=True)])
    add('load_nbs', 'Load a .nbs file from base64 data into the editor (opens a new tab unless replace_tab=true). '
        'Returns the new editor state.',
        [_p('data_base64', 'str', required=True), _p('filename', 'str'), _p('replace_tab', 'bool', 'False')])
    add('export_nbs', 'Export the current song as .nbs and return {filename, size, data_base64}. '
        'Optional name, author and description override the exported metadata.',
        [_p('name', 'str'), _p('author', 'str'), _p('description', 'str')])
    add('export_json', 'Export the current song as JSON (same structure as the NBS export data). '
        'Set include_notes=false to omit the notes array.',
        [_p('name', 'str'), _p('author', 'str'), _p('description', 'str'), _p('include_notes', 'bool', 'True')])
    add('undo', 'Undo the last edit and return undo/redo depth and note count.')
    add('redo', 'Redo the last undone edit and return undo/redo depth and note count.')
    add('clear_notes', 'Delete notes matching the filters; with no filter deletes every note. '
        'Returns {removed, remaining}.', _filter_params())
    add('save_local', 'Save the current project to browser local storage (same as Ctrl+S).')

    # ---- 音符编辑 ----
    add('add_note', 'Add one note at (tick, layer), replacing any note already at that position. '
        'Pitch can be given as key (NBS key 0-87), midi (sounding MIDI number) or note (e.g. "C4", "F#3"). '
        'Returns {note, replaced}.', _note_params())
    add('add_notes', 'Add many notes in one undo step. Each item accepts tick, layer, instrument, key/midi/note, '
        'velocity, pan, pitch; later items win when two share (tick, layer). Returns {added, replaced, total, notes}.',
        [_p('notes', 'list[dict]', required=True)])
    add('remove_notes', 'Delete notes matching ids or filters (at least one filter required). '
        'Returns {removed, remaining}.', _filter_params())
    add('update_notes', 'Update fields of notes matching ids or filters. set may contain instrument, key/midi/note, '
        'velocity, pan, pitch, layer, tick. Returns {updated}.',
        _filter_params() + [_p('set', 'dict', required=True)])
    add('move_notes', 'Shift matching notes by deltaTick and deltaLayer (clamped at 0). Returns {moved}.',
        _filter_params() + [_p('deltaTick', 'int', '0'), _p('deltaLayer', 'int', '0')])
    add('transpose_notes', 'Transpose matching notes by semitones (clamped to NBS key 0-87). Returns {changed}.',
        _filter_params() + [_p('semitones', 'int', required=True)])
    add('copy_paste_notes', 'Copy notes in [tickStart, tickEnd) and paste them at destTick/destLayer, '
        'optionally repeating. destLayer defaults to the source minimum layer. Returns {pasted, repeat, spanTicks}.',
        [_p('tickStart', 'int', required=True), _p('tickEnd', 'int', required=True),
         _p('destTick', 'int', required=True), _p('destLayer', 'int'),
         _p('layer', 'int'), _p('layers', 'list[int]'), _p('repeat', 'int', '1')])
    add('duplicate_range', 'Duplicate notes in [tickStart, tickEnd) by offsetTick (must be > 0), '
        'optionally repeating. Returns {pasted, repeat, spanTicks}.',
        [_p('tickStart', 'int', required=True), _p('tickEnd', 'int', required=True),
         _p('offsetTick', 'int', required=True), _p('destLayer', 'int'),
         _p('layer', 'int'), _p('layers', 'list[int]'), _p('repeat', 'int', '1')])
    add('quantize_notes', 'Snap matching notes to a tick grid (grid in ticks, e.g. 4 = quarter note). '
        'strength 0-1 blends toward the grid. Returns {changed, grid}.',
        _filter_params() + [_p('grid', 'int', '4'), _p('strength', 'float', '1')])
    add('humanize_notes', 'Randomize velocity by +/-velocityRange and tick by +/-tickRange for matching notes. '
        'seed makes the result reproducible. Returns {changed}.',
        _filter_params() + [_p('velocityRange', 'int', '10'), _p('tickRange', 'int', '0'), _p('seed', 'int')])
    add('swing_notes', 'Delay off-beat notes to create swing. grid is the off-beat unit in ticks (default 2 = 8th), '
        'amount 0-1 is the delay fraction. Returns {changed, shiftTicks}.',
        _filter_params() + [_p('grid', 'int', '2'), _p('amount', 'float', '0.5')])
    add('scale_velocity', 'Scale matching note velocities: new = clamp(round(v * factor + delta), min, max). '
        'Returns {changed}.',
        _filter_params() + [_p('factor', 'float', '1'), _p('delta', 'int', '0'),
                            _p('min', 'int', '0'), _p('max', 'int', '100')])
    add('set_pan', 'Set pan (0-100, 50 = centre) for matching notes. Returns {changed, pan}.',
        _filter_params() + [_p('pan', 'int', required=True)])
    add('remove_duplicate_notes', 'Remove notes that repeat the same (tick, instrument, key), keeping the first. '
        'Returns {removed, remaining}.')
    add('select_notes', 'Select notes matching ids or filters. Returns {selected}.', _filter_params())
    add('select_all', 'Select every note. Returns {selected}.')
    add('clear_selection', 'Clear the current selection.')
    add('delete_selected', 'Delete the currently selected notes. Returns {removed, remaining}.')

    # ---- 轨道 ----
    add('add_layer', 'Append one or more layers. Optional name, volume (0-100), stereo (0-200), lock and count. '
        'Returns {added, layerCount}.',
        [_p('name', 'str'), _p('volume', 'int', '100'), _p('stereo', 'int', '100'),
         _p('lock', 'bool', 'False'), _p('count', 'int', '1')])
    add('remove_layer', 'Remove a layer, delete its notes and shift higher layers down. '
        'Returns {removedLayer, removedNotes, layerCount}.', [_p('layer', 'int', required=True)])
    add('set_layer', 'Update a layer: name, volume (0-100), stereo (0-200), lock (0/1).',
        [_p('layer', 'int', required=True), _p('name', 'str'), _p('volume', 'int'),
         _p('stereo', 'int'), _p('lock', 'bool')])
    add('clear_layer', 'Delete all notes in one layer. Returns {removed, remaining}.',
        [_p('layer', 'int', required=True)])
    add('move_layer', 'Move a layer from one index to another and remap its notes. Returns {moved, from, to, layerCount}.',
        [_p('fromLayer', 'int', required=True), _p('toLayer', 'int', required=True)])

    # ---- 播放与视图 ----
    add('play', 'Start playback (no-op if already playing). Returns playback state.')
    add('pause', 'Pause playback (no-op if not playing). Returns playback state.')
    add('stop', 'Stop playback and return to the start. Returns playback state.')
    add('seek', 'Move the playhead to a tick. Returns playback state.', [_p('tick', 'int', required=True)])
    add('switch_view', 'Switch the editor view: nbs, segment or piano.',
        [_p('view', 'str', required=True)])
    add('set_instrument', 'Select the current instrument (id 0-19 or name such as harp, bass, flute, bell, pling).',
        [_p('instrument', 'int | str', required=True)])
    add('set_tool', 'Set the active piano-roll tool: default, select, eraser, brush or performance.',
        [_p('tool', 'str', required=True)])
    add('show_toast', 'Show a short toast message in the editor UI (useful to report progress to the user).',
        [_p('message', 'str', required=True), _p('icon', 'str')])

    # ---- 项目内置功能 ----
    add('sustain_fill', 'Fill gaps between selected notes with repeated notes (pseudo sustain). '
        'Select notes first or pass a filter. Options: interval (extra gap ticks), gap, volumeMode '
        '(off/custom/timbre), minVelocity, ease (linear/easeIn/easeOut/quadIn/quadOut), fade. '
        'Returns {before, after, added}.',
        _filter_params() + [_p('interval', 'int', '0'), _p('gap', 'int', '0'),
                            _p('volumeMode', 'str'), _p('minVelocity', 'int'),
                            _p('ease', 'str'), _p('fade', 'bool')])
    add('clear_sustain', 'Trim repeated-note runs of selected notes, keeping keep notes per run (default 0 -> 1). '
        'Select notes first or pass a filter. Returns {before, after, removed}.',
        _filter_params() + [_p('keep', 'int', '0')])
    add('arpeggio_tracks', 'Distribute selected notes across layers following a pattern such as "1|2|1|3". '
        'Select notes first or pass a filter. Returns {processed, pattern}.',
        _filter_params() + [_p('pattern', 'str', '"1|2|1|3"')])
    add('transpose_to_octave_range', 'Fold every note into the Minecraft standard range (keys 33-57) by octaves. '
        'Returns {changed, noteCount}.')
    add('range_process', 'Run the project range processor on selected layers. mode: 0 off, 1 per-note fold, '
        '2 whole-layer octave shift, 3 whole-layer semitone shift. substitute enables timbre substitution, '
        'forceFold folds leftovers into 33-57. Returns {changed, noteCount}.',
        [_p('mode', 'int', '0'), _p('layers', 'list[int]'),
         _p('substitute', 'bool', 'True'), _p('forceFold', 'bool', 'False')])
    add('remove_empty_tracks', 'Remove layers that contain no notes and remap the remaining layers. '
        'Returns {removedLayers, layerCount}.')
    add('compress_song', 'Run the project song compressor. quality 0-1 (0.99 = dedupe only), '
        'model heuristic or presence, reorder, lightenLayers, excludeLayers, pseudoSustain. '
        'Returns {removed, kept, moved}.', [
            _p('quality', 'float', '0.99'), _p('model', 'str', '"heuristic"'),
            _p('reorder', 'bool', 'True'), _p('lightenLayers', 'list[int]'),
            _p('excludeLayers', 'list[int]'), _p('pseudoSustain', 'bool', 'False'),
        ], timeout=120)
    add('scale_timing', 'Multiply every note tick by factor (rounding), e.g. 0.5 halves the song length. '
        'Returns {changed, factor}.', [_p('factor', 'float', required=True)])

    # ---- 编曲生成 ----
    add('add_chord', 'Place a chord at tick on consecutive layers starting at layer. root is a note name '
        '(e.g. "C4") or MIDI number; chord is a name (major, minor, dim, aug, sus2, sus4, 7, maj7, m7, add9, ...) '
        'or an interval list. Returns {notes, chord, rootKey}.',
        [_p('tick', 'int', required=True), _p('layer', 'int', '0'),
         _p('instrument', 'int | str', '0')] + _root_params() + [
            _p('chord', 'str | list[int]', '"major"'), _p('velocity', 'int', '100'), _p('pan', 'int', '50')])
    add('add_arpeggio', 'Place a chord arpeggio on one layer starting at startTick. direction: up, down or updown. '
        'Returns {notes, count}.',
        [_p('startTick', 'int', required=True), _p('layer', 'int', '0'),
         _p('instrument', 'int | str', '0')] + _root_params() + [
            _p('chord', 'str | list[int]', '"major"'), _p('stepTicks', 'int', '1'),
            _p('count', 'int'), _p('direction', 'str', '"up"'),
            _p('velocity', 'int', '100'), _p('pan', 'int', '50')])
    add('add_scale_run', 'Place a scale run on one layer. scale: major, minor, dorian, lydian, mixolydian, '
        'pentatonic, blues, chromatic, ...; direction: up, down or updown. Returns {notes, count}.',
        [_p('startTick', 'int', required=True), _p('layer', 'int', '0'),
         _p('instrument', 'int | str', '0')] + _root_params() + [
            _p('scale', 'str', '"major"'), _p('octaves', 'int', '1'), _p('stepTicks', 'int', '1'),
            _p('direction', 'str', '"up"'), _p('velocity', 'int', '100'), _p('pan', 'int', '50')])
    add('add_drum_pattern', 'Place a drum pattern on one layer. Pattern characters: k/x/b = bass drum, s/t = snare, '
        'h = click, c = cow bell, . - _ space = rest. If instrument is given, x/o/1 use that instrument. '
        'Returns {notes, count}.',
        [_p('startTick', 'int', required=True), _p('layer', 'int', '0'),
         _p('pattern', 'str', required=True), _p('instrument', 'int | str'),
         _p('stepTicks', 'int', '1'), _p('velocity', 'int', '100'), _p('pan', 'int', '50')])
    add('add_bassline', 'Generate a bass line from a chord progression. progression items: '
        '{root, chord, ticks}. pattern: root, root5, octave or walk. Returns {notes, count, endTick}.',
        [_p('startTick', 'int', required=True), _p('layer', 'int', '0'),
         _p('instrument', 'int | str', '1'), _p('progression', 'list[dict]', required=True),
         _p('pattern', 'str', '"root"'), _p('stepTicks', 'int', '4'),
         _p('velocity', 'int', '100'), _p('pan', 'int', '50')])
    add('add_chord_progression', 'Generate a chord progression. progression items: {root, chord, ticks}. '
        'style: block (one chord per item on consecutive layers) or arpeggio/broken (sequential notes). '
        'Returns {notes, count, endTick}.',
        [_p('startTick', 'int', required=True), _p('layer', 'int', '0'),
         _p('instrument', 'int | str', '0'), _p('progression', 'list[dict]', required=True),
         _p('style', 'str', '"block"'), _p('stepTicks', 'int', '4'),
         _p('velocity', 'int', '100'), _p('pan', 'int', '50')])
    add('add_melody', 'Generate a seeded random-walk melody on a scale. density 0-1 controls how many steps '
        'receive notes; octave shifts the register. Returns {notes, count}.',
        [_p('startTick', 'int', required=True), _p('layer', 'int', '0'),
         _p('instrument', 'int | str', '0')] + _root_params() + [
            _p('scale', 'str', '"major"'), _p('lengthTicks', 'int', '32'),
            _p('stepTicks', 'int', '2'), _p('density', 'float', '0.8'),
            _p('octave', 'int', '0'), _p('seed', 'int'),
            _p('velocity', 'int', '100'), _p('pan', 'int', '50')])

    # ---- 歌词 ----
    add('get_lyrics', 'List lyric lanes and lyric clips. Optional filters: lane, tickStart, tickEnd '
        '(exclusive) and textContains. Returns {laneCount, lanes, total, clips}; each clip has '
        'id, tick, lane, text, duration (ticks). Lyric lanes are extra editor lanes not written into .nbs.',
        [_p('lane', 'int'), _p('tickStart', 'int'), _p('tickEnd', 'int'), _p('textContains', 'str')])
    add('add_lyric', 'Add or replace (same tick + lane) one lyric clip. Lane is created automatically '
        'if it does not exist (max 16 lanes). duration is in ticks (default 4). '
        'Returns {clip, replaced, laneCount}.',
        [_p('tick', 'int', required=True), _p('text', 'str', required=True),
         _p('lane', 'int', '0'), _p('duration', 'int', '4')])
    add('add_lyrics', 'Add or replace many lyric clips in one undo step. Each item: '
        '{tick, text, lane, duration}. Returns {added, updated, total, laneCount}.',
        [_p('clips', 'list[dict]', required=True)])
    add('update_lyric', 'Update lyric clips matched by id/ids or by tick (+ optional lane). '
        'set may contain text, duration, tick, lane. Returns {updated, total}.',
        [_p('id', 'str'), _p('ids', 'list[str]'), _p('tick', 'int'), _p('lane', 'int'),
         _p('set', 'dict', required=True)])
    add('remove_lyrics', 'Delete lyric clips by id/ids or filters (lane, tickStart, tickEnd, '
        'textContains). all=true deletes every lyric clip. Returns {removed, remaining}.',
        [_p('id', 'str'), _p('ids', 'list[str]'), _p('lane', 'int'),
         _p('tickStart', 'int'), _p('tickEnd', 'int'), _p('textContains', 'str'),
         _p('all', 'bool', 'False')])
    add('set_lyrics', 'Replace all lyric clips with the given list (one undo step). Each item: '
        '{tick, text, lane, duration}. Returns {total, laneCount}.',
        [_p('clips', 'list[dict]', required=True)])
    add('add_lyric_lane', 'Append a lyric lane. after positions it below NBS layer index after '
        '(-1 = topmost, default = below last NBS layer). Returns {laneIndex, lane, laneCount, lanes}.',
        [_p('after', 'int'), _p('name', 'str')])
    add('set_lyric_lane', 'Rename a lyric lane and/or move its display position (after). '
        'Returns {renamed, moved, lanes, laneCount}.',
        [_p('index', 'int', required=True), _p('name', 'str'), _p('after', 'int')])
    add('remove_lyric_lane', 'Remove a lyric lane and the lyric clips on it. '
        'Returns {removed, laneCount, lanes}.', [_p('index', 'int', required=True)])

    # ---- 参考音频 ----
    add('get_audio_tracks', 'List reference-audio lanes, clips and decoded buffers. Optional lane filter. '
        'Returns {laneCount, lanes, clipCount, clips, buffers, note}. Reference audio is never written '
        'into .nbs and is not mixed into render_audio.',
        [_p('lane', 'int')])
    add('add_audio_lane', 'Append a reference-audio lane. after positions it below NBS layer index after '
        '(-1 = topmost). Returns {laneIndex, lane, laneCount, lanes}.',
        [_p('after', 'int'), _p('name', 'str')])
    add('set_audio_lane', 'Update an audio lane: name, volume (0-200), muted, after (display position). '
        'Returns {lanes, laneCount}.',
        [_p('index', 'int', required=True), _p('name', 'str'), _p('volume', 'int'),
         _p('muted', 'bool'), _p('after', 'int')])
    add('remove_audio_lane', 'Remove an audio lane and its clips. Returns {removed, laneCount, clipCount}.',
        [_p('index', 'int', required=True)])
    add('import_reference_audio', 'Decode an audio file (wav/mp3/ogg) supplied as base64 and place it on a '
        'reference-audio lane as a clip starting at startTick. The clip length is derived from the audio '
        'duration and current tempo unless durationTicks is given; offsetSec skips into the audio, gain is '
        '0-2 (1 = original). The decoded audio data stays in page memory only (not saved in .nbs). '
        'Returns {clip, buffer, laneCount}.',
        [_p('data_base64', 'str', required=True), _p('filename', 'str'),
         _p('lane', 'int', '0'), _p('startTick', 'int', '0'), _p('gain', 'float', '1'),
         _p('durationTicks', 'int'), _p('offsetSec', 'float', '0')], timeout=90)
    add('update_audio_clip', 'Update a reference-audio clip: tick, lane, dur (ticks), gain (0-2), '
        'offsetSec, bufferName. Returns {clip}.',
        [_p('id', 'str', required=True), _p('tick', 'int'), _p('lane', 'int'), _p('dur', 'int'),
         _p('gain', 'float'), _p('offsetSec', 'float'), _p('bufferName', 'str')])
    add('remove_audio_clips', 'Delete reference-audio clips by id, lane or all=true. '
        'Returns {removed, remaining}.',
        [_p('id', 'str'), _p('lane', 'int'), _p('all', 'bool', 'False')])

    return specs


def _make_tool(spec):
    """Build an async tool function with a real signature so the MCP schema is rich."""
    params = spec['params']
    required = [p for p in params if p.get('required')]
    optional = [p for p in params if not p.get('required')]
    sig_parts = []
    dict_parts = []
    for p in required + optional:
        name = p['name']
        typ = p['type']
        if p.get('required'):
            sig_parts.append('%s: %s' % (name, typ))
        else:
            default = p.get('default', 'None')
            ann = typ if default != 'None' else (typ + ' | None')
            sig_parts.append('%s: %s = %s' % (name, ann, default))
        dict_parts.append('%r: %s' % (name, name))
    src = (
        'async def _tool(%s):\n'
        '    return await _forward(%r, {%s}, timeout=%r)\n'
    ) % (', '.join(sig_parts), spec['name'], ', '.join(dict_parts), spec.get('timeout', 30))
    ns = {'_forward': _forward}
    exec(src, ns)
    fn = ns['_tool']
    fn.__name__ = spec['name']
    fn.__doc__ = spec['description']
    return fn


async def render_audio(startTick: int | None = None, endTick: int | None = None,
                       format: str = 'wav', kbps: int = 192, styleId: str = 'dry',
                       sampleRate: int | None = None, name: str | None = None,
                       inline_audio: bool = True, save: bool = True):
    """Render a tick range (or the whole song) offline in the editor and return playable audio.

    The editor page renders with the same engine as the export dialog, encodes WAV (default,
    lossless and playable by most clients) or MP3, and sends the bytes back over the bridge.
    The server saves the file under the system temp directory and, when small enough, also
    attaches MCP audio content so a multimodal model can listen to the result. startTick
    defaults to 0; endTick is exclusive and defaults to song end. styleId: dry, ktv, live,
    hall, club, rock, retro or clear. Reference-audio lanes are not mixed.
    """
    args = {
        'startTick': startTick, 'endTick': endTick, 'format': format, 'kbps': kbps,
        'styleId': styleId, 'sampleRate': sampleRate,
    }
    result = await _dispatch('render_audio', args, timeout=300)
    if not isinstance(result, dict):
        raise RuntimeError('unexpected render result: %r' % (result,))
    b64 = result.get('base64') or ''
    fmt = result.get('format') or 'wav'
    mime = result.get('mimeType') or ('audio/mpeg' if fmt == 'mp3' else 'audio/wav')
    meta = {k: v for k, v in result.items() if k != 'base64'}
    base_name = name or 'render'
    safe = re.sub(r'[^A-Za-z0-9_.\-]+', '_', str(base_name)).strip('._') or 'render'
    rng = 'all' if endTick is None and (startTick in (None, 0)) else '%s-%s' % (
        result.get('startTick', 0), result.get('endTick', 'end'))
    stamp = time.strftime('%Y%m%d-%H%M%S')
    file_name = '%s_%s_%s.%s' % (safe, rng, stamp, fmt)
    saved_path = ''
    if save:
        out_dir = os.path.join(tempfile.gettempdir(), 'noteblockweb-mcp', 'renders')
        os.makedirs(out_dir, exist_ok=True)
        saved_path = os.path.join(out_dir, file_name)
        with open(saved_path, 'wb') as handle:
            handle.write(base64.b64decode(b64))
    meta['filePath'] = saved_path
    meta['saved'] = bool(saved_path)
    inline_ok = bool(inline_audio) and bool(b64) and int(meta.get('bytes') or 0) <= INLINE_AUDIO_MAX_BYTES
    meta['inlineAudio'] = inline_ok
    if inline_audio and not inline_ok and b64:
        meta['inlineOmittedReason'] = (
            'audio is %d bytes, above the %d byte inline limit; read filePath instead, '
            'or render a smaller tick range / use format="mp3"'
            % (int(meta.get('bytes') or 0), INLINE_AUDIO_MAX_BYTES))
    content = [TextContent(type='text', text=json.dumps(meta, ensure_ascii=False))]
    if inline_ok:
        content.append(AudioContent(type='audio', data=b64, mime_type=mime))
    return content


async def get_nbs_skill():
    """Return the bundled NBS arrangement guide (SKILL.md) written for AI composers."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'SKILL.md')
    try:
        with open(path, 'r', encoding='utf-8') as handle:
            return handle.read()
    except Exception as exc:
        return 'cannot read NBS skill guide at %s: %s' % (path, exc)


def build_server():
    mcp = MCPServer(
        'noteblockweb',
        instructions=(
            'MiauNoteBlock live editor bridge. Two transports are supported: a local WebSocket '
            'that an editor page connects to (works with any deployment, see '
            'get_bridge_snippet), and an HTTP bridge on a self-hosted server. Call bridge_status '
            'first to confirm a session is connected and read its hints. Call get_nbs_skill for '
            'the NBS arrangement guide (sustain, timbre fitting, range processing, compression). '
            'Notes are addressed by (tick, layer); one note per (tick, layer). Pitch can be given '
            'as key (NBS key 0-87), midi (sounding MIDI) or note name (e.g. C4). Use get_state / '
            'get_notes / analyze_song to inspect before editing, render_audio to listen to any '
            'tick range, lyrics tools for lyric lanes, reference-audio tools for alignment clips, '
            'and export_nbs to hand the finished song back.'
        ),
    )
    mcp.add_tool(bridge_status, name='bridge_status',
                 description='Report connection health: local WebSocket listener and connected page, '
                             'hub proxy (when another MCP process owns the port), HTTP bridge sessions, '
                             'server/version/tool count and actionable hints. Call this first when a '
                             'tool reports a connection error.')
    mcp.add_tool(
        get_bridge_snippet, name='get_bridge_snippet',
        description='Return a Tampermonkey userscript that connects the open editor page to this '
                    'local MCP server over ws://127.0.0.1. Pass origin (e.g. https://example.com) to '
                    'limit @match to one deployment; the server must also allow it with --allow-origin.',
    )
    mcp.add_tool(
        get_nbs_skill, name='get_nbs_skill',
        description='Return the NBS arrangement guide for AI: data model and key/midi conventions, '
                    'sustain filling and clearing, vibrato, arpeggio tracks, octave folding, smart '
                    'range processing and timbre substitution, song compression, lyrics, reference '
                    'audio, render_audio workflow and recommended composing steps.')
    specs = _build_specs()
    for spec in specs:
        mcp.add_tool(_make_tool(spec), name=spec['name'], description=spec['description'])
    global TOOL_NAMES
    TOOL_NAMES = ['bridge_status', 'get_bridge_snippet', 'get_nbs_skill', 'render_audio'] + [
        spec['name'] for spec in specs]
    mcp.add_tool(
        render_audio, name='render_audio',
        description='Offline-render any tick range (or the full song) in the editor and return '
                    'the rendered audio. startTick defaults to 0, endTick is exclusive and defaults '
                    'to the song end. format wav (default, lossless, best compatibility) or mp3; '
                    'kbps 64-320; styleId dry/ktv/live/hall/club/rock/retro/clear; sampleRate '
                    'optional. The audio file is saved under the system temp folder (path returned '
                    'as filePath) and, when <= 4 MB, also attached as playable MCP audio content. '
                    'Respects layer mute/solo; skips custom instruments without a loaded sample; '
                    'excludes reference-audio lanes. Returns a text metadata block plus an audio block.')
    return mcp


async def _serve(mcp, hub):
    """Run the stdio MCP server and the local WebSocket bridge in one event loop."""
    global HUB_PROXY_URL
    ws_task = None
    if hub is not None:
        hub.server_id = SERVER_ID
        try:
            await hub.start()
        except Exception as exc:
            HUB_PROXY_URL = 'http://%s:%s' % (hub.host, hub.port)
            print('[mcp] local websocket port %s:%s is in use (%s); proxying commands to %s'
                  % (hub.host, hub.port, exc, HUB_PROXY_URL), file=sys.stderr, flush=True)
        else:
            hub.version = 'noteblockweb-mcp'
            ws_task = asyncio.create_task(hub.serve_forever())
            print('[mcp] local websocket bridge listening on ws://%s:%s'
                  % (hub.host, hub.port), file=sys.stderr, flush=True)
    try:
        await mcp.run_stdio_async()
    finally:
        if hub is not None:
            await hub.close()
        if ws_task is not None:
            ws_task.cancel()


def main():
    global BASE_URL, TOKEN, HUB, HUB_PROXY_URL
    parser = argparse.ArgumentParser(description='MiauNoteBlock MCP server (stdio)')
    parser.add_argument('--url', default=os.environ.get('NOTEBLOCKWEB_URL', 'http://127.0.0.1:8000'),
                        help='Editor server base URL for the HTTP bridge fallback')
    parser.add_argument('--token', default=os.environ.get('NOTEBLOCKWEB_MCP_TOKEN', ''),
                        help='Optional access token for the HTTP /api/mcp/* bridge')
    parser.add_argument('--ws-host', default='127.0.0.1',
                        help='Bind address of the local WebSocket bridge (default: 127.0.0.1)')
    parser.add_argument('--ws-port', type=int, default=17890,
                        help='Port of the local WebSocket bridge (default: 17890)')
    parser.add_argument('--ws-token', default=os.environ.get('NOTEBLOCKWEB_MCP_WS_TOKEN', ''),
                        help='Optional shared token required in the page hello message')
    parser.add_argument('--allow-origin', action='append', default=[],
                        help='Extra page origin allowed to connect (repeatable), e.g. https://example.com')
    parser.add_argument('--allow-any-origin', action='store_true',
                        help='Accept any page origin (not recommended; default allows loopback only)')
    parser.add_argument('--no-ws', action='store_true',
                        help='Disable the local WebSocket bridge and use only the HTTP bridge')
    args = parser.parse_args()
    BASE_URL = args.url
    TOKEN = args.token
    HUB_PROXY_URL = None
    if not args.no_ws:
        HUB = WsHub(args.ws_host, args.ws_port, args.allow_origin, args.ws_token)
        HUB.allow_any_origin = args.allow_any_origin
        HUB.server_id = SERVER_ID
    asyncio.run(_serve(build_server(), HUB))


if __name__ == '__main__':
    main()
