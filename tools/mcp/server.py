"""
MiauNoteBlock MCP server.

Design purpose: expose the live editor's composition capabilities as MCP tools so an AI
client can assist the user in real time. This process is a thin stdio MCP layer; every
editor tool is forwarded over HTTP to the FastAPI bridge (server/mcp_bridge.py), which
relays it to the browser page that is currently open.

Contract: run with `python tools/mcp/server.py`; the editor server URL comes from --url or
NOTEBLOCKWEB_URL (default http://127.0.0.1:8000), and the optional access token from
--token or NOTEBLOCKWEB_MCP_TOKEN. Requires the `mcp` package (see requirements.txt).
"""
import argparse
import asyncio
import json
import os
import sys
import urllib.error
import urllib.request

from mcp.server.mcpserver import MCPServer

from ws_bridge import WsHub

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE_URL = os.environ.get('NOTEBLOCKWEB_URL', 'http://127.0.0.1:8000')
TOKEN = os.environ.get('NOTEBLOCKWEB_MCP_TOKEN', '')
HUB = None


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


async def _forward(command, args, timeout=30):
    """Forward one editor command to the bridge and return its result as JSON text.

    The local WebSocket page connection is preferred when present; otherwise the request
    falls back to the same-origin HTTP bridge of the server that hosts the editor.
    """
    clean = {k: v for k, v in args.items() if v is not None}
    if HUB is not None and HUB.has_connection():
        result = await HUB.execute(command, clean, timeout)
        return json.dumps(result, ensure_ascii=False)
    status, data = await asyncio.to_thread(
        _request, 'POST', '/api/mcp/command',
        {'command': command, 'args': clean, 'timeout': timeout}, timeout + 5,
    )
    if status == 0:
        raise RuntimeError(data.get('error') or 'editor server unreachable')
    if not data.get('ok'):
        raise RuntimeError(data.get('error') or ('HTTP %s' % status))
    return json.dumps(data.get('result'), ensure_ascii=False)


async def bridge_status():
    """Report the local WebSocket page connection and the HTTP bridge sessions."""
    out = {'connected': False}
    if HUB is not None:
        out['localWebSocket'] = HUB.status()
        if HUB.has_connection():
            out['connected'] = True
    status, data = await asyncio.to_thread(_request, 'GET', '/api/mcp/status', None, 3)
    if status == 0:
        out['httpBridge'] = {'ok': False, 'error': data.get('error')}
    else:
        out['httpBridge'] = data
        if data.get('sessions'):
            out['connected'] = True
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
    executor_path = os.path.join(REPO_ROOT, 'src', 'static', 'js', 'modules', '42-mcp-bridge.js')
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


def build_server():
    mcp = MCPServer(
        'noteblockweb',
        instructions=(
            'MiauNoteBlock live editor bridge. Two transports are supported: a local WebSocket '
            'that an editor page connects to (works with any deployment, see '
            'get_bridge_snippet), and an HTTP bridge on a self-hosted server. Call bridge_status '
            'first to confirm a session is connected. Notes are addressed by (tick, layer); one '
            'note per (tick, layer). Pitch can be given as key (NBS key 0-87), midi (sounding '
            'MIDI) or note name (e.g. C4). Use get_state / get_notes / analyze_song to inspect '
            'before editing, and export_nbs to hand the finished song back.'
        ),
    )
    mcp.add_tool(bridge_status, name='bridge_status',
                 description='Report the local WebSocket page connection and the HTTP bridge sessions.')
    mcp.add_tool(
        get_bridge_snippet, name='get_bridge_snippet',
        description='Return a Tampermonkey userscript that connects the open editor page to this '
                    'local MCP server over ws://127.0.0.1. Pass origin (e.g. https://example.com) to '
                    'limit @match to one deployment; the server must also allow it with --allow-origin.',
    )
    for spec in _build_specs():
        mcp.add_tool(_make_tool(spec), name=spec['name'], description=spec['description'])
    return mcp


async def _serve(mcp, hub):
    """Run the stdio MCP server and the local WebSocket bridge in one event loop."""
    ws_task = None
    if hub is not None:
        try:
            await hub.start()
        except Exception as exc:
            print('[mcp] local websocket bridge failed to start on %s:%s: %s'
                  % (hub.host, hub.port, exc), file=sys.stderr, flush=True)
            hub = None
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
    global BASE_URL, TOKEN, HUB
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
    if not args.no_ws:
        HUB = WsHub(args.ws_host, args.ws_port, args.allow_origin, args.ws_token)
        HUB.allow_any_origin = args.allow_any_origin
    asyncio.run(_serve(build_server(), HUB))


if __name__ == '__main__':
    main()
