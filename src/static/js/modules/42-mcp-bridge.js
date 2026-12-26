/* 42-mcp-bridge.js — MCP 实时桥接
   用途: 让本地 MCP 服务驱动当前打开的编辑器, 供 AI 辅助编曲。支持两种传输:
         同源 HTTP 长轮询 (自托管服务器插件) 与本地 WebSocket 直连 (任意部署页面主动连接)。
   约定: 暴露 N.mcpBridge.start()/stop()/startSocket(url, token)/mountLocalButton(); 由 main.js
         在初始化完成后调用, 不自动启动。设置面板里的“连接本地 MCP”按钮在点击时发起
         WebSocket, 属于用户手势, 浏览器才会弹出本地网络访问授权。 */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    var state = N.state;
    var POLL_WAIT = 25;

    var active = false;
    var sessionId = '';
    var token = '';
    var abortCtrl = null;
    var retryTimer = null;
    var retryDelay = 1000;
    var pageHideHandler = null;
    var lastError = '';
    var socketMode = false;
    var ws = null;
    var wsUrl = '';
    var wsToken = '';
    // 心跳: 页面每 10 秒发 ping, 超过 30 秒没有收到任何消息就判定连接已死并重连
    var HEARTBEAT_INTERVAL = 10000;
    var HEARTBEAT_TIMEOUT = 30000;
    var heartbeatTimer = null;
    var lastPongAt = 0;
    var wsServerId = '';
    var wsPid = 0;
    var visibilityHandler = null;
    var httpLastOkAt = 0;

    // 设置面板内置本地连接入口: 默认地址、授权记忆标记与控件句柄
    var LOCAL_WS_URL = 'ws://127.0.0.1:17890';
    var LOCAL_FLAG_KEY = 'webnbs_mcp_local';
    var localControls = null;
    var localBindTimer = null;
    var localStatusTimer = null;
    var localConnectTimer = null;
    var localLastText = '';
    var localLastDetail = '';
    var localClickHandler = null;
    var localDisconnectHandler = null;
    // AI 调用反馈: 记录最近一条桥接命令与累计次数, 显示在设置面板
    var localLastCommand = '';
    var localLastCommandAt = 0;
    var localLastCommandOk = true;
    var localLastCommandError = '';
    var localCommandCount = 0;

    // ============ 乐器与音高常量 ============

    var INSTRUMENT_NAMES = [
        'Harp/Piano', 'Double Bass', 'Bass Drum', 'Snare Drum', 'Click/Sticks',
        'Guitar', 'Flute', 'Bell/Glock', 'Chime/Box', 'Xylophone',
        'Iron Xylophone', 'Cow Bell', 'Didgeridoo', 'Bit/Pluck', 'Banjo', 'Pling/Elec',
        'Copper Horn', 'Exposed Copper Horn', 'Weathered Copper Horn', 'Oxidized Copper Horn'
    ];

    // 与 nbs_client.js 的 _INSTRUMENT_OFFSET 保持一致: 实际 MIDI = NBS key + 21 + offset
    var INSTRUMENT_OFFSETS = {
        0: 0, 1: -24, 5: -12, 6: 12, 7: 24, 8: 24, 9: 24, 10: 0,
        11: 12, 12: -24, 13: 0, 14: 0, 15: 0, 16: 0, 17: 0, 18: 0, 19: -12
    };

    var INSTRUMENT_ALIASES = {
        harp: 0, piano: 0, bass: 1, doublebass: 1, kick: 2, bassdrum: 2,
        snare: 3, snaredrum: 3, click: 4, sticks: 4, guitar: 5, flute: 6,
        bell: 7, glock: 7, glockenspiel: 7, chime: 8, box: 8, xylophone: 9, xylo: 9,
        iron: 10, ironxylophone: 10, cowbell: 11, didgeridoo: 12, didge: 12,
        bit: 13, pluck: 13, banjo: 14, pling: 15, elec: 15,
        copper: 16, copperhorn: 16, exposed: 17, exposedcopperhorn: 17,
        weathered: 18, weatheredcopperhorn: 18, oxidized: 19, oxidizedcopperhorn: 19
    };
    (function buildInstrumentAliases() {
        for (var i = 0; i < INSTRUMENT_NAMES.length; i++) {
            var key = String(INSTRUMENT_NAMES[i]).toLowerCase().replace(/[^a-z0-9]+/g, '');
            if (INSTRUMENT_ALIASES[key] === undefined) INSTRUMENT_ALIASES[key] = i;
        }
    })();

    var CHORDS = {
        major: [0, 4, 7], maj: [0, 4, 7], minor: [0, 3, 7], min: [0, 3, 7], m: [0, 3, 7],
        dim: [0, 3, 6], diminished: [0, 3, 6], aug: [0, 4, 8], augmented: [0, 4, 8],
        sus2: [0, 2, 7], sus4: [0, 5, 7], sus: [0, 5, 7], '5': [0, 7], power: [0, 7],
        '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '7': [0, 4, 7, 10], dom7: [0, 4, 7, 10],
        maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], min7: [0, 3, 7, 10],
        dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], halfdim: [0, 3, 6, 10],
        add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], '9': [0, 4, 7, 10, 14],
        maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14],
        '11': [0, 4, 7, 10, 14, 17], '13': [0, 4, 7, 10, 14, 17, 21]
    };

    var SCALES = {
        major: [0, 2, 4, 5, 7, 9, 11], ionian: [0, 2, 4, 5, 7, 9, 11],
        minor: [0, 2, 3, 5, 7, 8, 10], natural_minor: [0, 2, 3, 5, 7, 8, 10],
        aeolian: [0, 2, 3, 5, 7, 8, 10], harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
        melodic_minor: [0, 2, 3, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10],
        phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
        mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10],
        pentatonic: [0, 2, 4, 7, 9], pentatonic_major: [0, 2, 4, 7, 9],
        major_pentatonic: [0, 2, 4, 7, 9], pentatonic_minor: [0, 3, 5, 7, 10],
        minor_pentatonic: [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10],
        chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], whole_tone: [0, 2, 4, 6, 8, 10]
    };

    // 鼓点字符 -> 乐器: k/x/b 底鼓, s/t 军鼓, h 点击, c 牛铃, . - _ 空格为休止
    var DRUM_CHARS = { k: 2, x: 2, b: 2, s: 3, t: 3, h: 4, c: 11 };

    // ============ 基础工具 ============

    function clampInt(v, min, max) {
        var n = Math.round(Number(v));
        if (!isFinite(n)) n = min;
        return Math.max(min, Math.min(max, n));
    }

    function randomId() {
        try {
            if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
            if (window.crypto && crypto.getRandomValues) {
                var arr = new Uint8Array(16);
                crypto.getRandomValues(arr);
                var s = '';
                for (var i = 0; i < arr.length; i++) s += ('0' + arr[i].toString(16)).slice(-2);
                return s;
            }
        } catch (e) { /* 落到时间戳兜底 */ }
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    }

    function makeRng(seed) {
        var a = (Number(seed) || 0) >>> 0;
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            var t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function bytesToBase64(u8) {
        var s = '';
        var chunk = 0x8000;
        for (var i = 0; i < u8.length; i += chunk) {
            s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
        }
        return btoa(s);
    }

    function base64ToBytes(b64) {
        var bin = atob(b64);
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    function instName(id) {
        var names = (window.NBSClient && window.NBSClient.INSTRUMENT_NAMES) || INSTRUMENT_NAMES;
        return names[id] || ('Instrument ' + id);
    }

    function resolveInstrument(v) {
        if (v === undefined || v === null || v === '') return 0;
        if (typeof v === 'number') return clampInt(v, 0, 255);
        var s = String(v).trim().toLowerCase();
        if (/^\d+$/.test(s)) return clampInt(parseInt(s, 10), 0, 255);
        if (INSTRUMENT_ALIASES[s] !== undefined) return INSTRUMENT_ALIASES[s];
        var compact = s.replace(/[^a-z0-9]+/g, '');
        if (INSTRUMENT_ALIASES[compact] !== undefined) return INSTRUMENT_ALIASES[compact];
        throw new Error('unknown instrument: ' + v);
    }

    function noteToMidi(name) {
        var m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(String(name).trim());
        if (!m) return null;
        var base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()];
        var acc = m[2] === '#' ? 1 : (m[2] === 'b' ? -1 : 0);
        return (parseInt(m[3], 10) + 1) * 12 + base + acc;
    }

    function midiToNote(m) {
        var names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        var n = Math.round(Number(m));
        var oct = Math.floor(n / 12) - 1;
        return names[((n % 12) + 12) % 12] + oct;
    }

    // 把 key / midi / note 三种写法统一成 NBS key (0-87)
    function resolveKey(args, instrument) {
        var inst = resolveInstrument(instrument);
        var off = INSTRUMENT_OFFSETS[inst] || 0;
        if (args.key !== undefined && args.key !== null) return clampInt(args.key, 0, 87);
        if (args.midi !== undefined && args.midi !== null) {
            return clampInt(Math.round(Number(args.midi)) - 21 - off, 0, 87);
        }
        if (args.note !== undefined && args.note !== null) {
            var m = noteToMidi(args.note);
            if (m !== null) return clampInt(m - 21 - off, 0, 87);
        }
        return 39;
    }

    // 和弦根音: root 为音名或 MIDI 编号, rootKey 为直接给出的 NBS key
    function resolveRoot(args, instrument) {
        var inst = resolveInstrument(instrument);
        var off = INSTRUMENT_OFFSETS[inst] || 0;
        if (args.rootKey !== undefined && args.rootKey !== null) return clampInt(args.rootKey, 0, 87);
        if (typeof args.root === 'string') {
            var m = noteToMidi(args.root);
            if (m !== null) return clampInt(m - 21 - off, 0, 87);
            var n = Number(args.root);
            if (isFinite(n)) return clampInt(Math.round(n) - 21 - off, 0, 87);
        }
        if (typeof args.root === 'number' && isFinite(args.root)) {
            return clampInt(Math.round(args.root) - 21 - off, 0, 87);
        }
        return clampInt(60 - 21 - off, 0, 87);
    }

    function resolveChord(chord) {
        if (Array.isArray(chord)) {
            var arr = [];
            for (var i = 0; i < chord.length; i++) {
                var n = Number(chord[i]);
                if (isFinite(n)) arr.push(Math.round(n));
            }
            return arr.length ? arr : [0, 4, 7];
        }
        var s = String(chord === undefined || chord === null ? 'major' : chord).trim().toLowerCase();
        if (CHORDS[s]) return CHORDS[s];
        if (/^[\d,\s]+$/.test(s)) {
            var parts = s.split(/[,\s]+/);
            var out = [];
            for (var j = 0; j < parts.length; j++) {
                if (parts[j] !== '') out.push(parseInt(parts[j], 10));
            }
            if (out.length) return out;
        }
        throw new Error('unknown chord: ' + chord);
    }

    function resolveScale(scale) {
        var s = String(scale === undefined || scale === null ? 'major' : scale).trim().toLowerCase();
        if (SCALES[s]) return SCALES[s];
        if (/^[\d,\s]+$/.test(s)) {
            var parts = s.split(/[,\s]+/);
            var out = [];
            for (var i = 0; i < parts.length; i++) {
                if (parts[i] !== '') out.push(parseInt(parts[i], 10));
            }
            if (out.length) return out;
        }
        throw new Error('unknown scale: ' + scale);
    }

    // ============ 文档读写 ============

    function getNotes() {
        if (state.pianoRoll && state.pianoRoll.getNotes) return state.pianoRoll.getNotes();
        return state.notes || [];
    }

    function cloneNote(n) {
        return {
            id: n.id, tick: n.tick, layer: n.layer, instrument: n.instrument,
            key: n.key, velocity: n.velocity, pan: n.pan, pitch: n.pitch
        };
    }

    function getNotesCopy() {
        var notes = getNotes();
        var out = [];
        for (var i = 0; i < notes.length; i++) out.push(cloneNote(notes[i]));
        return out;
    }

    function noteOut(n) {
        var inst = n.instrument | 0;
        var off = INSTRUMENT_OFFSETS[inst] || 0;
        var midi = n.key + 21 + off;
        return {
            id: n.id, tick: n.tick, layer: n.layer,
            instrument: inst, instrumentName: instName(inst),
            key: n.key, midi: midi, note: midiToNote(midi),
            velocity: n.velocity, pan: n.pan, pitch: n.pitch
        };
    }

    function ensureLayers(count) {
        if (!state.song) state.song = {};
        if (!Array.isArray(state.song.layers)) state.song.layers = [];
        while (state.song.layers.length < count) {
            state.song.layers.push({
                name: 'Layer ' + (state.song.layers.length + 1),
                volume: 100, stereo: 100, lock: 0
            });
        }
        if (state.pianoRoll) state.pianoRoll.trackCount = state.song.layers.length;
    }

    function exitSegmentModeIfNeeded() {
        if (state.segmentsEditMode && typeof N.exitSegmentsEditMode === 'function') {
            N.exitSegmentsEditMode();
        }
    }

    // 统一提交入口: 先记撤销快照, 再写入文档并刷新界面
    function commitNotes(notes, opts) {
        opts = opts || {};
        if (opts.undo !== false && N.pushUndo) N.pushUndo();
        if (opts.minLayers) ensureLayers(opts.minLayers);
        if (N.setDocumentNotes) N.setDocumentNotes(notes);
        else state.notes = notes;
        if (N.updateNoteCount) N.updateNoteCount();
        if (N.updateProgressUI) N.updateProgressUI();
        if (N.updateTrackPanelUI) N.updateTrackPanelUI();
        if (N.markDirty) N.markDirty();
        if (state.pianoRoll && state.pianoRoll.render) state.pianoRoll.render();
    }

    function dedupeKeepLast(notes) {
        var lastIndex = {};
        for (var i = 0; i < notes.length; i++) {
            lastIndex[notes[i].tick + '_' + notes[i].layer] = i;
        }
        var out = [];
        for (var j = 0; j < notes.length; j++) {
            if (lastIndex[notes[j].tick + '_' + notes[j].layer] === j) out.push(notes[j]);
        }
        return out;
    }

    function normalizeFilter(f) {
        if (!f) return {};
        var out = {};
        for (var k in f) {
            if (Object.prototype.hasOwnProperty.call(f, k)) out[k] = f[k];
        }
        if (out.instrument !== undefined && out.instrument !== null && out.instrument !== '') {
            out.instrument = resolveInstrument(out.instrument);
        }
        return out;
    }

    function hasFilter(f) {
        if (!f) return false;
        if (Array.isArray(f.ids) && f.ids.length) return true;
        var keys = ['tickStart', 'tickEnd', 'layer', 'layers', 'instrument', 'keyMin', 'keyMax', 'midiMin', 'midiMax'];
        for (var i = 0; i < keys.length; i++) {
            var v = f[keys[i]];
            if (v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)) return true;
        }
        return false;
    }

    function matchFilter(n, f) {
        if (!f) return true;
        if (Array.isArray(f.ids) && f.ids.length && f.ids.indexOf(n.id) < 0) return false;
        if (f.tickStart !== undefined && f.tickStart !== null && n.tick < f.tickStart) return false;
        if (f.tickEnd !== undefined && f.tickEnd !== null && n.tick >= f.tickEnd) return false;
        if (f.layer !== undefined && f.layer !== null && n.layer !== f.layer) return false;
        if (Array.isArray(f.layers) && f.layers.length && f.layers.indexOf(n.layer) < 0) return false;
        if (f.instrument !== undefined && f.instrument !== null && n.instrument !== f.instrument) return false;
        if (f.keyMin !== undefined && f.keyMin !== null && n.key < f.keyMin) return false;
        if (f.keyMax !== undefined && f.keyMax !== null && n.key > f.keyMax) return false;
        if (f.midiMin !== undefined && f.midiMin !== null) {
            var m1 = n.key + 21 + (INSTRUMENT_OFFSETS[n.instrument] || 0);
            if (m1 < f.midiMin) return false;
        }
        if (f.midiMax !== undefined && f.midiMax !== null) {
            var m2 = n.key + 21 + (INSTRUMENT_OFFSETS[n.instrument] || 0);
            if (m2 > f.midiMax) return false;
        }
        return true;
    }

    function selectMatching(f) {
        var roll = state.pianoRoll;
        if (!roll) return [];
        var notes = getNotes();
        var ids = [];
        for (var i = 0; i < notes.length; i++) {
            if (matchFilter(notes[i], f)) ids.push(notes[i].id);
        }
        roll.selectNotes(ids);
        return ids;
    }

    function buildNote(args) {
        var tick = Math.max(0, Math.floor(Number(args.tick) || 0));
        var layer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var inst = resolveInstrument(args.instrument);
        var key = resolveKey(args, inst);
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var pitch = args.pitch === undefined || args.pitch === null ? 0 : clampInt(args.pitch, -32768, 32767);
        return { tick: tick, layer: layer, instrument: inst, key: key, velocity: velocity, pan: pan, pitch: pitch };
    }

    function setTempo(t) {
        var v = Number(t);
        if (!isFinite(v)) throw new Error('invalid tempo');
        v = Math.max(5, Math.min(655, v));
        state.tempo = v;
        if (state.song) state.song.tempo = v;
        if (N.$setValue) {
            N.$setValue('tempo-slider', v);
            N.$setValue('tempo-value', v);
            N.$setValue('settings-tempo-slider', Math.max(5, Math.min(655, v)));
            N.$setValue('settings-tempo-input', v);
        }
        if (N.$setText) N.$setText('settings-tempo-value', v.toFixed(1));
        if (N.updateProgressUI) N.updateProgressUI();
        if (N.markDirty) N.markDirty();
        return v;
    }

    // ============ 查询类命令 ============

    function cmdGetState() {
        var song = state.song || {};
        var notes = getNotes();
        var maxTick = 0;
        var counts = {};
        for (var i = 0; i < notes.length; i++) {
            if (notes[i].tick > maxTick) maxTick = notes[i].tick;
            counts[notes[i].layer] = (counts[notes[i].layer] || 0) + 1;
        }
        var layers = (song.layers || []).map(function (l, idx) {
            return {
                index: idx, name: l.name || ('Layer ' + (idx + 1)),
                volume: l.volume, stereo: l.stereo, lock: l.lock,
                noteCount: counts[idx] || 0
            };
        });
        return {
            version: N.VERSION || '',
            song: {
                name: song.name || song.song_name || '',
                author: song.author || '',
                original_author: song.original_author || '',
                description: song.description || '',
                tempo: state.tempo,
                time_signature: song.time_signature || 4,
                loop: song.loop || 0,
                loop_start: song.loop_start || 0,
                max_loop_count: song.max_loop_count || 0
            },
            tempo: state.tempo,
            noteCount: notes.length,
            maxTick: maxTick,
            songLengthTicks: (typeof N.getSongLengthTicks === 'function') ? N.getSongLengthTicks() : maxTick + 1,
            layers: layers,
            currentTick: state.currentTick || 0,
            isPlaying: !!state.isPlaying,
            activeView: (window.WebNBSViews && window.WebNBSViews.current) ? window.WebNBSViews.current() : (state.activeView || 'nbs'),
            currentInstrument: state.currentInstrument,
            selectedCount: state.pianoRoll ? state.pianoRoll.getSelectedNoteIds().length : 0,
            undoDepth: (state.undoStack || []).length,
            redoDepth: (state.redoStack || []).length,
            segmentsEditMode: !!state.segmentsEditMode,
            lyricLaneCount: (state.lyricLanes || []).length,
            lyricCount: (state.lyrics || []).length,
            audioLaneCount: (state.audioLanes || []).length,
            audioClipCount: (state.audioClips || []).length,
            audioBufferCount: Object.keys(state.audioBuffers || {}).length,
            renderStyles: (window.AudioRender && window.AudioRender.STYLES)
                ? Object.keys(window.AudioRender.STYLES) : []
        };
    }

    function cmdGetNotes(args) {
        var f = normalizeFilter(args);
        var notes = getNotes();
        var out = [];
        for (var i = 0; i < notes.length; i++) {
            if (matchFilter(notes[i], f)) out.push(notes[i]);
        }
        out.sort(function (a, b) { return a.tick - b.tick || a.layer - b.layer; });
        var total = out.length;
        var offset = Math.max(0, parseInt(args.offset, 10) || 0);
        var limit = args.limit === undefined || args.limit === null ? 500 : Math.max(1, parseInt(args.limit, 10) || 500);
        var page = [];
        for (var j = offset; j < out.length && j < offset + limit; j++) page.push(noteOut(out[j]));
        return { total: total, offset: offset, limit: limit, notes: page };
    }

    function cmdGetLayers() {
        var song = state.song || {};
        var layers = song.layers || [];
        var notes = getNotes();
        var counts = {};
        for (var i = 0; i < notes.length; i++) counts[notes[i].layer] = (counts[notes[i].layer] || 0) + 1;
        var out = [];
        for (var l = 0; l < layers.length; l++) {
            var lay = layers[l] || {};
            out.push({
                index: l, name: lay.name || ('Layer ' + (l + 1)),
                volume: lay.volume, stereo: lay.stereo, lock: lay.lock,
                noteCount: counts[l] || 0
            });
        }
        return out;
    }

    function cmdGetInstruments() {
        var colors = window.NOTE_COLORS || [];
        var out = [];
        for (var i = 0; i < 20; i++) {
            var off = INSTRUMENT_OFFSETS[i] || 0;
            out.push({
                id: i, name: instName(i), offset: off,
                keyRange: [33, 57], midiRange: [54 + off, 78 + off],
                color: colors[i] || ''
            });
        }
        return out;
    }

    function cmdGetSelection() {
        var roll = state.pianoRoll;
        var sel = roll ? roll.getSelectedNotes() : [];
        var out = [];
        for (var i = 0; i < sel.length; i++) out.push(noteOut(sel[i]));
        return { count: out.length, notes: out };
    }

    function cmdGetPlayback() {
        return {
            isPlaying: !!state.isPlaying,
            currentTick: state.currentTick || 0,
            tempo: state.tempo,
            songLengthTicks: (typeof N.getSongLengthTicks === 'function') ? N.getSongLengthTicks() : 0
        };
    }

    function cmdGetView() {
        return {
            activeView: (window.WebNBSViews && window.WebNBSViews.current) ? window.WebNBSViews.current() : (state.activeView || 'nbs'),
            views: ['nbs', 'segment', 'piano']
        };
    }

    function cmdAnalyzeSong() {
        var notes = getNotes();
        var byInstrument = {};
        var byLayer = {};
        var keyMin = 87, keyMax = 0, midiMin = 127, midiMax = 0;
        var velSum = 0, velMin = 100, velMax = 0;
        var outOfRange = 0, maxTick = 0;
        var tickSet = {};
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            var off = INSTRUMENT_OFFSETS[n.instrument] || 0;
            var midi = n.key + 21 + off;
            if (n.key < keyMin) keyMin = n.key;
            if (n.key > keyMax) keyMax = n.key;
            if (midi < midiMin) midiMin = midi;
            if (midi > midiMax) midiMax = midi;
            if (n.key < 33 || n.key > 57) outOfRange++;
            if (n.tick > maxTick) maxTick = n.tick;
            tickSet[n.tick] = true;
            var v = Number(n.velocity);
            if (!isFinite(v)) v = 100;
            velSum += v;
            if (v < velMin) velMin = v;
            if (v > velMax) velMax = v;
            byInstrument[n.instrument] = (byInstrument[n.instrument] || 0) + 1;
            byLayer[n.layer] = (byLayer[n.layer] || 0) + 1;
        }
        var instList = [];
        for (var inst in byInstrument) {
            if (Object.prototype.hasOwnProperty.call(byInstrument, inst)) {
                instList.push({ instrument: Number(inst), name: instName(Number(inst)), count: byInstrument[inst] });
            }
        }
        instList.sort(function (a, b) { return b.count - a.count; });
        var layers = (state.song && state.song.layers) || [];
        var layerList = [];
        var emptyLayers = [];
        for (var l = 0; l < layers.length; l++) {
            var c = byLayer[l] || 0;
            layerList.push({ layer: l, name: layers[l].name || ('Layer ' + (l + 1)), count: c });
            if (!c) emptyLayers.push(l);
        }
        var tempo = Number(state.tempo) || 20;
        return {
            noteCount: notes.length,
            maxTick: maxTick,
            durationSeconds: Math.round((maxTick / tempo) * 100) / 100,
            tempo: tempo,
            keyRange: notes.length ? { min: keyMin, max: keyMax } : null,
            midiRange: notes.length ? { min: midiMin, max: midiMax } : null,
            velocity: notes.length ? { min: velMin, max: velMax, avg: Math.round(velSum / notes.length) } : null,
            outOfRangeCount: outOfRange,
            uniqueTicks: Object.keys(tickSet).length,
            byInstrument: instList,
            byLayer: layerList,
            emptyLayers: emptyLayers
        };
    }

    // ============ 歌曲级命令 ============

    function cmdNewSong(args) {
        var notes = getNotes();
        if (notes.length > 0 && !args.force) {
            throw new Error('current song has ' + notes.length + ' notes; pass force=true to replace it');
        }
        if (typeof N.resetToNewFile !== 'function') throw new Error('resetToNewFile unavailable');
        N.resetToNewFile(false);
        var song = state.song || (state.song = {});
        if (args.name !== undefined) { song.name = String(args.name); song.song_name = String(args.name); }
        if (args.author !== undefined) song.author = String(args.author);
        if (args.description !== undefined) song.description = String(args.description);
        if (args.tempo !== undefined) setTempo(args.tempo);
        if (args.layers !== undefined) {
            var count = Math.max(1, Math.min(256, parseInt(args.layers, 10) || 8));
            song.layers = [];
            for (var i = 0; i < count; i++) {
                song.layers.push({ name: 'Layer ' + (i + 1), volume: 100, stereo: 100, lock: 0 });
            }
            if (state.pianoRoll) state.pianoRoll.trackCount = count;
        }
        if (N.updateTrackPanelUI) N.updateTrackPanelUI();
        if (N.updateSongInfo) N.updateSongInfo();
        if (N.markDirty) N.markDirty();
        return cmdGetState();
    }

    function cmdSetSongMeta(args) {
        if (!state.song) state.song = {};
        var song = state.song;
        if (args.name !== undefined) { song.name = String(args.name); song.song_name = String(args.name); }
        if (args.author !== undefined) song.author = String(args.author);
        if (args.original_author !== undefined) song.original_author = String(args.original_author);
        if (args.description !== undefined) song.description = String(args.description);
        if (args.time_signature !== undefined) song.time_signature = clampInt(args.time_signature, 1, 16);
        if (args.loop !== undefined) song.loop = args.loop ? 1 : 0;
        if (args.loop_start !== undefined) song.loop_start = Math.max(0, parseInt(args.loop_start, 10) || 0);
        if (args.max_loop_count !== undefined) song.max_loop_count = Math.max(0, parseInt(args.max_loop_count, 10) || 0);
        if (args.tempo !== undefined) setTempo(args.tempo);
        if (N.updateSongInfo) N.updateSongInfo();
        if (N.markDirty) N.markDirty();
        return cmdGetState().song;
    }

    function cmdLoadNbs(args) {
        var b64 = String(args.data_base64 || '').replace(/^data:[^,]*,/, '');
        if (!b64) throw new Error('data_base64 required');
        var bytes = base64ToBytes(b64);
        var parsed = window.NBSClient._parseNBS(bytes.buffer);
        var filename = args.filename || ((parsed.name || 'mcp') + '.nbs');
        var file = new File([bytes], filename, { type: 'application/octet-stream' });
        N.applyLoadedSongData({ song: parsed }, file, null, { replaceTab: !!args.replace_tab });
        return cmdGetState();
    }

    function cmdExportNbs(args) {
        var song = state.song || {};
        var name = args.name || state.importedFileName || song.name || song.song_name || 'Untitled';
        var input = {
            name: String(name).replace(/\.(nbs|mnb|mid|midi)$/i, '') || 'Untitled',
            author: args.author !== undefined ? args.author : (song.author || song.original_author || ''),
            description: args.description !== undefined ? args.description : (song.description || '')
        };
        if (N.segmentEnsureComposedForExport) N.segmentEnsureComposedForExport();
        var songData = N.buildExportSongData(input);
        var uint8 = window.NBSClient._writeNBS(songData);
        return { filename: input.name + '.nbs', size: uint8.length, data_base64: bytesToBase64(uint8) };
    }

    function cmdExportJson(args) {
        var song = state.song || {};
        var name = args.name || state.importedFileName || song.name || song.song_name || 'Untitled';
        var input = {
            name: String(name).replace(/\.(nbs|mnb|mid|midi)$/i, '') || 'Untitled',
            author: args.author !== undefined ? args.author : (song.author || song.original_author || ''),
            description: args.description !== undefined ? args.description : (song.description || '')
        };
        var data = N.buildExportSongData(input);
        if (args.include_notes === false) {
            var copy = {};
            for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k)) copy[k] = data[k];
            delete copy.notes;
            data = copy;
        }
        return data;
    }

    function cmdUndo() {
        if (N.performUndo) N.performUndo();
        return {
            undoDepth: (state.undoStack || []).length,
            redoDepth: (state.redoStack || []).length,
            noteCount: getNotes().length
        };
    }

    function cmdRedo() {
        if (N.performRedo) N.performRedo();
        return {
            undoDepth: (state.undoStack || []).length,
            redoDepth: (state.redoStack || []).length,
            noteCount: getNotes().length
        };
    }

    function cmdClearNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        var any = hasFilter(f);
        var notes = getNotesCopy();
        var kept = [];
        var removed = 0;
        for (var i = 0; i < notes.length; i++) {
            if (!any || matchFilter(notes[i], f)) removed++;
            else kept.push(notes[i]);
        }
        if (removed > 0) commitNotes(kept);
        return { removed: removed, remaining: kept.length };
    }

    function cmdSaveLocal() {
        if (N.handleSave) N.handleSave();
        return { saved: true };
    }

    // ============ 音符编辑命令 ============

    function cmdAddNote(args) {
        exitSegmentModeIfNeeded();
        var note = buildNote(args);
        var notes = getNotesCopy();
        var replaced = 0;
        for (var i = notes.length - 1; i >= 0; i--) {
            if (notes[i].tick === note.tick && notes[i].layer === note.layer) {
                notes.splice(i, 1);
                replaced++;
            }
        }
        notes.push(note);
        commitNotes(notes, { minLayers: note.layer + 1 });
        return { note: noteOut(note), replaced: replaced };
    }

    function cmdAddNotes(args) {
        exitSegmentModeIfNeeded();
        var list = Array.isArray(args.notes) ? args.notes : [];
        if (!list.length) throw new Error('notes array required');
        var notes = getNotesCopy();
        var posMap = {};
        for (var i = 0; i < notes.length; i++) posMap[notes[i].tick + '_' + notes[i].layer] = i;
        var added = 0, replaced = 0, maxLayer = 0;
        var created = [];
        for (var j = 0; j < list.length; j++) {
            var n = buildNote(list[j]);
            var k = n.tick + '_' + n.layer;
            if (posMap[k] !== undefined) {
                notes[posMap[k]] = n;
                replaced++;
            } else {
                posMap[k] = notes.length;
                notes.push(n);
                added++;
            }
            if (n.layer > maxLayer) maxLayer = n.layer;
            created.push(n);
        }
        commitNotes(notes, { minLayers: maxLayer + 1 });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { added: added, replaced: replaced, total: notes.length, notes: out };
    }

    function cmdRemoveNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var notes = getNotesCopy();
        var kept = [];
        var removed = 0;
        for (var i = 0; i < notes.length; i++) {
            if (matchFilter(notes[i], f)) removed++;
            else kept.push(notes[i]);
        }
        if (removed > 0) commitNotes(kept);
        return { removed: removed, remaining: kept.length };
    }

    function cmdUpdateNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var set = args.set || {};
        var notes = getNotesCopy();
        var updated = 0;
        var maxLayer = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!matchFilter(n, f)) continue;
            var changed = false;
            if (set.instrument !== undefined) { n.instrument = resolveInstrument(set.instrument); changed = true; }
            if (set.key !== undefined || set.midi !== undefined || set.note !== undefined) {
                n.key = resolveKey(set, n.instrument);
                changed = true;
            }
            if (set.velocity !== undefined) { n.velocity = clampInt(set.velocity, 0, 100); changed = true; }
            if (set.pan !== undefined) { n.pan = clampInt(set.pan, 0, 100); changed = true; }
            if (set.pitch !== undefined) { n.pitch = clampInt(set.pitch, -32768, 32767); changed = true; }
            if (set.layer !== undefined) { n.layer = Math.max(0, Math.floor(Number(set.layer) || 0)); changed = true; }
            if (set.tick !== undefined) { n.tick = Math.max(0, Math.floor(Number(set.tick) || 0)); changed = true; }
            if (n.layer > maxLayer) maxLayer = n.layer;
            if (changed) updated++;
        }
        notes = dedupeKeepLast(notes);
        if (updated > 0) commitNotes(notes, { minLayers: maxLayer + 1 });
        return { updated: updated };
    }

    function cmdMoveNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var dt = Math.floor(Number(args.deltaTick) || 0);
        var dl = Math.floor(Number(args.deltaLayer) || 0);
        var notes = getNotesCopy();
        var moved = 0, maxLayer = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!matchFilter(n, f)) continue;
            n.tick = Math.max(0, n.tick + dt);
            n.layer = Math.max(0, n.layer + dl);
            if (n.layer > maxLayer) maxLayer = n.layer;
            moved++;
        }
        notes = dedupeKeepLast(notes);
        if (moved > 0) commitNotes(notes, { minLayers: maxLayer + 1 });
        return { moved: moved };
    }

    function cmdTransposeNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var semis = Math.round(Number(args.semitones) || 0);
        var notes = getNotesCopy();
        var changed = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!matchFilter(n, f)) continue;
            var nk = clampInt(n.key + semis, 0, 87);
            if (nk !== n.key) { n.key = nk; changed++; }
        }
        if (changed > 0) commitNotes(notes);
        return { changed: changed, semitones: semis };
    }

    function cmdCopyPasteNotes(args) {
        exitSegmentModeIfNeeded();
        var start = Math.max(0, Math.floor(Number(args.tickStart) || 0));
        var end = args.tickEnd === undefined || args.tickEnd === null ? Infinity : Math.floor(Number(args.tickEnd));
        if (!(end > start)) throw new Error('tickEnd must be greater than tickStart');
        var destTick = Math.max(0, Math.floor(Number(args.destTick) || 0));
        var repeat = Math.max(1, Math.min(256, parseInt(args.repeat, 10) || 1));
        var notes = getNotes();
        var src = [];
        var minTick = Infinity, minLayer = Infinity, maxTick = -Infinity;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (n.tick < start || n.tick >= end) continue;
            if (args.layer !== undefined && args.layer !== null && n.layer !== args.layer) continue;
            if (Array.isArray(args.layers) && args.layers.length && args.layers.indexOf(n.layer) < 0) continue;
            src.push(n);
            if (n.tick < minTick) minTick = n.tick;
            if (n.tick > maxTick) maxTick = n.tick;
            if (n.layer < minLayer) minLayer = n.layer;
        }
        if (!src.length) throw new Error('no notes in range');
        var destLayer = (args.destLayer === undefined || args.destLayer === null)
            ? minLayer : Math.floor(Number(args.destLayer) || 0);
        var span = end === Infinity ? (maxTick - minTick + 1) : (end - minTick);
        var out = getNotesCopy();
        var posMap = {};
        for (var p = 0; p < out.length; p++) posMap[out[p].tick + '_' + out[p].layer] = p;
        var pasted = 0, maxLayer = 0;
        for (var r = 0; r < repeat; r++) {
            var baseTick = destTick + r * span;
            for (var j = 0; j < src.length; j++) {
                var s = src[j];
                var nt = baseTick + (s.tick - minTick);
                var nl = Math.max(0, destLayer + (s.layer - minLayer));
                var nn = {
                    tick: nt, layer: nl, instrument: s.instrument, key: s.key,
                    velocity: s.velocity, pan: s.pan, pitch: s.pitch
                };
                var k = nt + '_' + nl;
                if (posMap[k] !== undefined) out[posMap[k]] = nn;
                else { posMap[k] = out.length; out.push(nn); }
                if (nl > maxLayer) maxLayer = nl;
                pasted++;
            }
        }
        commitNotes(out, { minLayers: maxLayer + 1 });
        return { pasted: pasted, repeat: repeat, spanTicks: span };
    }

    function cmdDuplicateRange(args) {
        var start = Math.max(0, Math.floor(Number(args.tickStart) || 0));
        var end = args.tickEnd === undefined || args.tickEnd === null ? Infinity : Math.floor(Number(args.tickEnd));
        var offset = Math.floor(Number(args.offsetTick) || 0);
        if (offset <= 0) throw new Error('offsetTick must be > 0');
        return cmdCopyPasteNotes({
            tickStart: start, tickEnd: end, destTick: start + offset,
            destLayer: args.destLayer, layer: args.layer, layers: args.layers, repeat: args.repeat
        });
    }

    function cmdQuantizeNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var grid = Math.max(1, Math.floor(Number(args.grid) || 4));
        var strength = args.strength === undefined || args.strength === null
            ? 1 : Math.max(0, Math.min(1, Number(args.strength)));
        var notes = getNotesCopy();
        var changed = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!matchFilter(n, f)) continue;
            var target = Math.round(n.tick / grid) * grid;
            var nt = Math.max(0, Math.round(n.tick + (target - n.tick) * strength));
            if (nt !== n.tick) { n.tick = nt; changed++; }
        }
        notes = dedupeKeepLast(notes);
        if (changed > 0) commitNotes(notes);
        return { changed: changed, grid: grid };
    }

    function cmdHumanizeNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var vr = Math.max(0, Math.floor(Number(args.velocityRange) || 0));
        var tr = Math.max(0, Math.floor(Number(args.tickRange) || 0));
        var rng = makeRng(args.seed === undefined || args.seed === null ? Date.now() : args.seed);
        var notes = getNotesCopy();
        var changed = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!matchFilter(n, f)) continue;
            if (vr > 0) {
                var nv = clampInt(n.velocity + Math.round((rng() * 2 - 1) * vr), 0, 100);
                if (nv !== n.velocity) { n.velocity = nv; changed++; }
            }
            if (tr > 0) {
                var nt = Math.max(0, n.tick + Math.round((rng() * 2 - 1) * tr));
                if (nt !== n.tick) { n.tick = nt; changed++; }
            }
        }
        notes = dedupeKeepLast(notes);
        if (changed > 0) commitNotes(notes);
        return { changed: changed };
    }

    function cmdSwingNotes(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var step = Math.max(1, Math.floor(Number(args.grid) || 2));
        var amount = args.amount === undefined || args.amount === null
            ? 0.5 : Math.max(0, Math.min(1, Number(args.amount)));
        var shift = Math.round(amount * step);
        var notes = getNotesCopy();
        var changed = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!matchFilter(n, f)) continue;
            var pos = n.tick % (step * 2);
            if (pos >= step) { n.tick += shift; changed++; }
        }
        notes = dedupeKeepLast(notes);
        if (changed > 0) commitNotes(notes);
        return { changed: changed, shiftTicks: shift };
    }

    function cmdScaleVelocity(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var factor = args.factor === undefined || args.factor === null ? 1 : Number(args.factor);
        var delta = Number(args.delta) || 0;
        var min = args.min === undefined || args.min === null ? 0 : clampInt(args.min, 0, 100);
        var max = args.max === undefined || args.max === null ? 100 : clampInt(args.max, 0, 100);
        var notes = getNotesCopy();
        var changed = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!matchFilter(n, f)) continue;
            var nv = clampInt(Math.round(n.velocity * factor + delta), min, max);
            if (nv !== n.velocity) { n.velocity = nv; changed++; }
        }
        if (changed > 0) commitNotes(notes);
        return { changed: changed };
    }

    function cmdSetPan(args) {
        exitSegmentModeIfNeeded();
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var pan = clampInt(args.pan, 0, 100);
        var notes = getNotesCopy();
        var changed = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (matchFilter(n, f) && n.pan !== pan) { n.pan = pan; changed++; }
        }
        if (changed > 0) commitNotes(notes);
        return { changed: changed, pan: pan };
    }

    function cmdRemoveDuplicateNotes() {
        exitSegmentModeIfNeeded();
        var notes = getNotesCopy();
        var seen = {};
        var kept = [];
        var removed = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            var k = n.tick + ':' + n.instrument + ':' + n.key;
            if (seen[k]) { removed++; continue; }
            seen[k] = true;
            kept.push(n);
        }
        if (removed > 0) commitNotes(kept);
        return { removed: removed, remaining: kept.length };
    }

    function cmdSelectNotes(args) {
        var f = normalizeFilter(args);
        if (!hasFilter(f)) throw new Error('provide ids or at least one filter');
        var ids = selectMatching(f);
        return { selected: ids.length };
    }

    function cmdSelectAll() {
        var roll = state.pianoRoll;
        if (!roll) return { selected: 0 };
        roll.selectAll();
        return { selected: roll.getSelectedNoteIds().length };
    }

    function cmdClearSelection() {
        if (state.pianoRoll && state.pianoRoll.clearSelection) state.pianoRoll.clearSelection();
        return { selected: 0 };
    }

    function cmdDeleteSelected() {
        exitSegmentModeIfNeeded();
        var roll = state.pianoRoll;
        if (!roll) return { removed: 0 };
        var ids = roll.getSelectedNoteIds();
        if (!ids.length) return { removed: 0 };
        var idSet = {};
        for (var i = 0; i < ids.length; i++) idSet[ids[i]] = true;
        var notes = getNotesCopy();
        var kept = [];
        for (var j = 0; j < notes.length; j++) {
            if (!idSet[notes[j].id]) kept.push(notes[j]);
        }
        commitNotes(kept);
        return { removed: ids.length, remaining: kept.length };
    }

    // ============ 轨道命令 ============

    function cmdAddLayer(args) {
        exitSegmentModeIfNeeded();
        var count = Math.max(1, Math.min(64, parseInt(args.count, 10) || 1));
        if (!state.song) state.song = {};
        if (!Array.isArray(state.song.layers)) state.song.layers = [];
        var layers = state.song.layers;
        if (N.pushUndo) N.pushUndo();
        var added = [];
        for (var i = 0; i < count; i++) {
            var idx = layers.length;
            var layer = {
                name: args.name ? (count > 1 ? args.name + ' ' + (i + 1) : String(args.name)) : ('Layer ' + (idx + 1)),
                volume: args.volume === undefined || args.volume === null ? 100 : clampInt(args.volume, 0, 100),
                stereo: args.stereo === undefined || args.stereo === null ? 100 : clampInt(args.stereo, 0, 200),
                lock: args.lock ? 1 : 0
            };
            layers.push(layer);
            added.push({ index: idx, name: layer.name, volume: layer.volume, stereo: layer.stereo, lock: layer.lock });
        }
        if (state.pianoRoll) state.pianoRoll.trackCount = layers.length;
        if (N.updateTrackPanelUI) N.updateTrackPanelUI();
        if (N.markDirty) N.markDirty();
        return { added: added, layerCount: layers.length };
    }

    function cmdRemoveLayer(args) {
        exitSegmentModeIfNeeded();
        var layers = (state.song && state.song.layers) || [];
        var idx = Math.floor(Number(args.layer));
        if (!(idx >= 0 && idx < layers.length)) throw new Error('layer out of range');
        if (layers.length <= 1) throw new Error('cannot remove the last layer');
        if (N.pushUndo) N.pushUndo();
        var notes = getNotesCopy();
        var kept = [];
        var removedNotes = 0;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (n.layer === idx) { removedNotes++; continue; }
            if (n.layer > idx) n.layer -= 1;
            kept.push(n);
        }
        layers.splice(idx, 1);
        state.tracks = [];
        if (state.pianoRoll) state.pianoRoll.trackCount = layers.length;
        commitNotes(kept, { undo: false });
        return { removedLayer: idx, removedNotes: removedNotes, layerCount: layers.length };
    }

    function cmdSetLayer(args) {
        var layers = (state.song && state.song.layers) || [];
        var idx = Math.floor(Number(args.layer));
        if (!(idx >= 0 && idx < layers.length)) throw new Error('layer out of range');
        if (N.pushUndo) N.pushUndo();
        var l = layers[idx];
        if (args.name !== undefined) {
            l.name = String(args.name);
            var tracks = state.tracks || [];
            for (var t = 0; t < tracks.length; t++) {
                if (tracks[t].layer === idx) tracks[t].name = l.name;
            }
        }
        if (args.volume !== undefined) l.volume = clampInt(args.volume, 0, 100);
        if (args.stereo !== undefined) l.stereo = clampInt(args.stereo, 0, 200);
        if (args.lock !== undefined) l.lock = args.lock ? 1 : 0;
        if (N.updateTrackPanelUI) N.updateTrackPanelUI();
        if (N.markDirty) N.markDirty();
        return { layer: idx, name: l.name, volume: l.volume, stereo: l.stereo, lock: l.lock };
    }

    function cmdClearLayer(args) {
        exitSegmentModeIfNeeded();
        var idx = Math.floor(Number(args.layer));
        var notes = getNotesCopy();
        var kept = [];
        var removed = 0;
        for (var i = 0; i < notes.length; i++) {
            if (notes[i].layer === idx) removed++;
            else kept.push(notes[i]);
        }
        if (removed > 0) commitNotes(kept);
        return { removed: removed, remaining: kept.length };
    }

    function cmdMoveLayer(args) {
        exitSegmentModeIfNeeded();
        var layers = (state.song && state.song.layers) || [];
        var from = Math.floor(Number(args.from !== undefined ? args.from : args.fromLayer));
        var to = Math.floor(Number(args.to !== undefined ? args.to : args.toLayer));
        if (!(from >= 0 && from < layers.length) || !(to >= 0 && to < layers.length)) {
            throw new Error('layer index out of range');
        }
        if (from === to) return { moved: false, layerCount: layers.length };
        if (N.pushUndo) N.pushUndo();
        var moved = layers.splice(from, 1)[0];
        layers.splice(to, 0, moved);
        var map = {};
        for (var i = 0; i < layers.length; i++) {
            var oldIdx;
            if (i === to) oldIdx = from;
            else if (from < to && i >= from && i < to) oldIdx = i + 1;
            else if (from > to && i > to && i <= from) oldIdx = i - 1;
            else oldIdx = i;
            map[oldIdx] = i;
        }
        var notes = getNotesCopy();
        for (var n = 0; n < notes.length; n++) {
            if (map[notes[n].layer] !== undefined) notes[n].layer = map[notes[n].layer];
        }
        state.tracks = [];
        if (state.pianoRoll) state.pianoRoll.trackCount = layers.length;
        commitNotes(notes, { undo: false });
        return { moved: true, from: from, to: to, layerCount: layers.length };
    }

    // ============ 播放与视图命令 ============

    function cmdPlay() {
        if (!state.isPlaying && N.handlePlayToggle) N.handlePlayToggle();
        return cmdGetPlayback();
    }

    function cmdPause() {
        if (state.isPlaying && N.handlePlayToggle) N.handlePlayToggle();
        return cmdGetPlayback();
    }

    function cmdStop() {
        if (N.handleStop) N.handleStop();
        return cmdGetPlayback();
    }

    function cmdSeek(args) {
        var tick = Math.max(0, Math.floor(Number(args.tick) || 0));
        if (N.seekToTick) N.seekToTick(tick, true);
        return cmdGetPlayback();
    }

    function cmdSwitchView(args) {
        var view = String(args.view || '').toLowerCase();
        if (['nbs', 'segment', 'piano'].indexOf(view) < 0) throw new Error('view must be nbs, segment or piano');
        if (!window.WebNBSViews || !window.WebNBSViews.switchTo) throw new Error('view manager unavailable');
        var ok = window.WebNBSViews.switchTo(view, { origin: 'mcp' });
        return { ok: !!ok, activeView: window.WebNBSViews.current() };
    }

    function cmdSetInstrument(args) {
        var inst = resolveInstrument(args.instrument);
        if (N.setCurrentInstrument) N.setCurrentInstrument(inst, 'mcp');
        else state.currentInstrument = inst;
        return { instrument: inst, name: instName(inst) };
    }

    function cmdSetTool(args) {
        var tool = String(args.tool || 'default');
        if (['default', 'select', 'eraser', 'brush', 'performance'].indexOf(tool) < 0) {
            throw new Error('tool must be default, select, eraser, brush or performance');
        }
        if (state.pianoRoll && state.pianoRoll.setTool) state.pianoRoll.setTool(tool);
        return { tool: tool };
    }

    function cmdShowToast(args) {
        var msg = String(args.message || '');
        if (msg && N.showToast) N.showToast(msg, args.icon ? { icon: args.icon } : undefined);
        return { shown: !!msg };
    }

    // ============ 项目内置功能命令 ============

    function cmdSustainFill(args) {
        exitSegmentModeIfNeeded();
        var roll = state.pianoRoll;
        if (!roll) throw new Error('piano roll unavailable');
        var f = normalizeFilter(args);
        if (hasFilter(f)) selectMatching(f);
        var selected = roll.getSelectedNotes();
        if (!selected || selected.length < 2) {
            throw new Error('need at least 2 selected notes (pass a filter or select notes first)');
        }
        var before = getNotes().length;
        var opts = {};
        if (args.interval !== undefined) opts.interval = args.interval;
        if (args.gap !== undefined) opts.gap = args.gap;
        if (args.volumeMode !== undefined) opts.volumeMode = args.volumeMode;
        if (args.minVelocity !== undefined) opts.minVelocity = args.minVelocity;
        if (args.ease !== undefined) opts.ease = args.ease;
        if (args.fade !== undefined) opts.fade = args.fade;
        N.applySustainFill(opts);
        var after = getNotes().length;
        return { before: before, after: after, added: after - before };
    }

    function cmdClearSustain(args) {
        exitSegmentModeIfNeeded();
        var roll = state.pianoRoll;
        if (!roll) throw new Error('piano roll unavailable');
        var f = normalizeFilter(args);
        if (hasFilter(f)) selectMatching(f);
        var selected = roll.getSelectedNotes();
        if (!selected || !selected.length) throw new Error('no notes selected');
        var before = getNotes().length;
        N.applyClearSustain(args.keep === undefined ? 0 : args.keep);
        var after = getNotes().length;
        return { before: before, after: after, removed: before - after };
    }

    function cmdArpeggioTracks(args) {
        exitSegmentModeIfNeeded();
        var roll = state.pianoRoll;
        if (!roll) throw new Error('piano roll unavailable');
        var f = normalizeFilter(args);
        if (hasFilter(f)) selectMatching(f);
        var selected = roll.getSelectedNotes();
        if (!selected || !selected.length) throw new Error('no notes selected');
        var pattern = String(args.pattern || '1|2|1|3');
        N.applyArpeggioTracks(pattern);
        return { processed: selected.length, pattern: pattern };
    }

    function cmdTransposeToOctaveRange() {
        exitSegmentModeIfNeeded();
        var before = getNotes();
        var keys = [];
        for (var i = 0; i < before.length; i++) keys.push(before[i].key);
        N.applyTransposeToOctaveRange();
        var after = getNotes();
        var changed = 0;
        for (var j = 0; j < after.length && j < keys.length; j++) {
            if (after[j].key !== keys[j]) changed++;
        }
        return { changed: changed, noteCount: after.length };
    }

    function cmdRangeProcess(args) {
        exitSegmentModeIfNeeded();
        var mode = parseInt(args.mode, 10) || 0;
        var layers = (state.song && state.song.layers) || [];
        var picked = {};
        if (Array.isArray(args.layers) && args.layers.length) {
            for (var i = 0; i < args.layers.length; i++) picked[args.layers[i]] = true;
        } else {
            for (var l = 0; l < layers.length; l++) picked[l] = true;
        }
        var before = getNotes();
        var sig = [];
        for (var b = 0; b < before.length; b++) sig.push(before[b].key + ':' + before[b].instrument);
        N.applyRangeProcessing(mode, picked, args.substitute !== false, !!args.forceFold);
        var after = getNotes();
        var changed = 0;
        for (var j = 0; j < after.length && j < sig.length; j++) {
            if ((after[j].key + ':' + after[j].instrument) !== sig[j]) changed++;
        }
        return { changed: changed, noteCount: after.length };
    }

    function cmdRemoveEmptyTracks() {
        exitSegmentModeIfNeeded();
        var notes = getNotesCopy();
        var layers = (state.song && state.song.layers) || [];
        if (!layers.length) return { removedLayers: 0, layerCount: 0 };
        var used = {};
        for (var i = 0; i < notes.length; i++) used[notes[i].layer] = true;
        var keep = [];
        for (var l = 0; l < layers.length; l++) if (used[l]) keep.push(l);
        if (!keep.length) keep.push(0);
        var removed = layers.length - keep.length;
        if (!removed) return { removedLayers: 0, layerCount: layers.length };
        if (N.pushUndo) N.pushUndo();
        var map = {};
        for (var k = 0; k < keep.length; k++) map[keep[k]] = k;
        for (var n = 0; n < notes.length; n++) notes[n].layer = map[notes[n].layer];
        var newLayers = [];
        for (var j = 0; j < keep.length; j++) newLayers.push(layers[keep[j]]);
        state.song.layers = newLayers;
        state.tracks = [];
        if (state.pianoRoll) state.pianoRoll.trackCount = newLayers.length;
        commitNotes(notes, { undo: false });
        return { removedLayers: removed, layerCount: newLayers.length };
    }

    function cmdCompressSong(args) {
        exitSegmentModeIfNeeded();
        if (typeof window.compressSongCore !== 'function') throw new Error('compressSongCore unavailable');
        var notes = getNotesCopy();
        if (notes.length < 2) throw new Error('song too short to compress');
        var quality = args.quality === undefined || args.quality === null
            ? 0.99 : Math.max(0, Math.min(1, Number(args.quality)));
        var model = args.model === 'presence' ? 'presence' : 'heuristic';
        var tpb = (typeof N.compressResolveTicksPerBeat === 'function') ? N.compressResolveTicksPerBeat() : 4;
        var ctx = {
            ticksPerBeat: tpb,
            reorder: args.reorder !== false,
            pseudoSustain: args.pseudoSustain === true,
            lightenLayers: Array.isArray(args.lightenLayers) ? args.lightenLayers : [],
            excludeLayers: Array.isArray(args.excludeLayers) ? args.excludeLayers : []
        };
        var res = window.compressSongCore(notes, quality, model, ctx);
        if (!res || !res.removed || !res.removed.length) {
            return { removed: 0, kept: notes.length, moved: 0 };
        }
        commitNotes(res.kept);
        return { removed: res.removed.length, kept: res.kept.length, moved: res.moved || 0 };
    }

    function cmdScaleTiming(args) {
        exitSegmentModeIfNeeded();
        var factor = Number(args.factor);
        if (!isFinite(factor) || factor <= 0) throw new Error('factor must be > 0');
        var notes = getNotesCopy();
        var changed = 0;
        for (var i = 0; i < notes.length; i++) {
            var nt = Math.max(0, Math.round(notes[i].tick * factor));
            if (nt !== notes[i].tick) { notes[i].tick = nt; changed++; }
        }
        notes = dedupeKeepLast(notes);
        if (changed > 0) commitNotes(notes);
        return { changed: changed, factor: factor };
    }

    // ============ 编曲生成命令 ============

    function cmdAddChord(args) {
        exitSegmentModeIfNeeded();
        var inst = resolveInstrument(args.instrument);
        var rootKey = resolveRoot(args, inst);
        var intervals = resolveChord(args.chord);
        var tick = Math.max(0, Math.floor(Number(args.tick) || 0));
        var baseLayer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var notes = getNotesCopy();
        var posMap = {};
        for (var i = 0; i < notes.length; i++) posMap[notes[i].tick + '_' + notes[i].layer] = i;
        var created = [];
        for (var j = 0; j < intervals.length; j++) {
            var key = clampInt(rootKey + intervals[j], 0, 87);
            var layer = baseLayer + j;
            var nn = { tick: tick, layer: layer, instrument: inst, key: key, velocity: velocity, pan: pan, pitch: 0 };
            var k = tick + '_' + layer;
            if (posMap[k] !== undefined) notes[posMap[k]] = nn;
            else { posMap[k] = notes.length; notes.push(nn); }
            created.push(nn);
        }
        commitNotes(notes, { minLayers: baseLayer + intervals.length });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { notes: out, chord: args.chord || 'major', rootKey: rootKey };
    }

    function cmdAddArpeggio(args) {
        exitSegmentModeIfNeeded();
        var inst = resolveInstrument(args.instrument);
        var rootKey = resolveRoot(args, inst);
        var intervals = resolveChord(args.chord);
        var startTick = Math.max(0, Math.floor(Number(args.startTick) || 0));
        var layer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var step = Math.max(1, Math.floor(Number(args.stepTicks) || 1));
        var count = args.count === undefined || args.count === null
            ? intervals.length : Math.max(1, parseInt(args.count, 10) || intervals.length);
        var dir = String(args.direction || 'up').toLowerCase();
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var seq = [];
        for (var i = 0; i < count; i++) {
            var idx;
            if (dir === 'down') idx = (intervals.length - 1) - (i % intervals.length);
            else if (dir === 'updown') {
                var period = Math.max(1, intervals.length * 2 - 2);
                var p = i % period;
                idx = p < intervals.length ? p : period - p;
            } else idx = i % intervals.length;
            seq.push(clampInt(rootKey + intervals[idx], 0, 87));
        }
        var notes = getNotesCopy();
        var posMap = {};
        for (var n = 0; n < notes.length; n++) posMap[notes[n].tick + '_' + notes[n].layer] = n;
        var created = [];
        for (var s = 0; s < seq.length; s++) {
            var tick = startTick + s * step;
            var nn = { tick: tick, layer: layer, instrument: inst, key: seq[s], velocity: velocity, pan: pan, pitch: 0 };
            var k = tick + '_' + layer;
            if (posMap[k] !== undefined) notes[posMap[k]] = nn;
            else { posMap[k] = notes.length; notes.push(nn); }
            created.push(nn);
        }
        commitNotes(notes, { minLayers: layer + 1 });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { notes: out, count: out.length };
    }

    function cmdAddScaleRun(args) {
        exitSegmentModeIfNeeded();
        var inst = resolveInstrument(args.instrument);
        var rootKey = resolveRoot(args, inst);
        var scale = resolveScale(args.scale);
        var octaves = Math.max(1, Math.min(8, parseInt(args.octaves, 10) || 1));
        var startTick = Math.max(0, Math.floor(Number(args.startTick) || 0));
        var layer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var step = Math.max(1, Math.floor(Number(args.stepTicks) || 1));
        var dir = String(args.direction || 'up').toLowerCase();
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var seq = [];
        for (var o = 0; o < octaves; o++) {
            for (var i = 0; i < scale.length; i++) seq.push(clampInt(rootKey + o * 12 + scale[i], 0, 87));
        }
        if (dir === 'down') seq.reverse();
        else if (dir === 'updown') {
            var rev = seq.slice(0, -1).reverse();
            seq = seq.concat(rev);
        }
        var notes = getNotesCopy();
        var posMap = {};
        for (var n = 0; n < notes.length; n++) posMap[notes[n].tick + '_' + notes[n].layer] = n;
        var created = [];
        for (var s = 0; s < seq.length; s++) {
            var tick = startTick + s * step;
            var nn = { tick: tick, layer: layer, instrument: inst, key: seq[s], velocity: velocity, pan: pan, pitch: 0 };
            var k = tick + '_' + layer;
            if (posMap[k] !== undefined) notes[posMap[k]] = nn;
            else { posMap[k] = notes.length; notes.push(nn); }
            created.push(nn);
        }
        commitNotes(notes, { minLayers: layer + 1 });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { notes: out, count: out.length };
    }

    function cmdAddDrumPattern(args) {
        exitSegmentModeIfNeeded();
        var pattern = String(args.pattern || '');
        if (!pattern) throw new Error('pattern required');
        var startTick = Math.max(0, Math.floor(Number(args.startTick) || 0));
        var layer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var step = Math.max(1, Math.floor(Number(args.stepTicks) || 1));
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var defaultInst = (args.instrument !== undefined && args.instrument !== null)
            ? resolveInstrument(args.instrument) : null;
        var notes = getNotesCopy();
        var posMap = {};
        for (var n = 0; n < notes.length; n++) posMap[notes[n].tick + '_' + notes[n].layer] = n;
        var created = [];
        for (var i = 0; i < pattern.length; i++) {
            var ch = pattern.charAt(i).toLowerCase();
            if (ch === '.' || ch === '-' || ch === '_' || ch === ' ') continue;
            var inst;
            if (defaultInst !== null && (ch === 'x' || ch === 'o' || ch === '1')) inst = defaultInst;
            else if (DRUM_CHARS[ch] !== undefined) inst = DRUM_CHARS[ch];
            else if (defaultInst !== null) inst = defaultInst;
            else continue;
            var tick = startTick + i * step;
            var nn = { tick: tick, layer: layer, instrument: inst, key: 33, velocity: velocity, pan: pan, pitch: 0 };
            var k = tick + '_' + layer;
            if (posMap[k] !== undefined) notes[posMap[k]] = nn;
            else { posMap[k] = notes.length; notes.push(nn); }
            created.push(nn);
        }
        commitNotes(notes, { minLayers: layer + 1 });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { notes: out, count: out.length };
    }

    function cmdAddBassline(args) {
        exitSegmentModeIfNeeded();
        var inst = resolveInstrument(args.instrument === undefined ? 1 : args.instrument);
        var startTick = Math.max(0, Math.floor(Number(args.startTick) || 0));
        var layer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var step = Math.max(1, Math.floor(Number(args.stepTicks) || 4));
        var pattern = String(args.pattern || 'root').toLowerCase();
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var prog = Array.isArray(args.progression) ? args.progression : [];
        if (!prog.length) throw new Error('progression array required');
        var notes = getNotesCopy();
        var posMap = {};
        for (var n = 0; n < notes.length; n++) posMap[notes[n].tick + '_' + notes[n].layer] = n;
        var created = [];
        var cursor = startTick;
        for (var p = 0; p < prog.length; p++) {
            var item = prog[p] || {};
            var rootKey = resolveRoot({ root: item.root, rootKey: item.rootKey }, inst);
            var intervals = resolveChord(item.chord || 'major');
            var ticks = Math.max(1, Math.floor(Number(item.ticks) || step * 4));
            var steps = Math.max(1, Math.round(ticks / step));
            for (var s = 0; s < steps; s++) {
                var key;
                if (pattern === 'root5') key = rootKey + (s % 2 === 0 ? 0 : (intervals[2] !== undefined ? intervals[2] : 7));
                else if (pattern === 'octave') key = rootKey + (s % 2 === 0 ? 0 : 12);
                else if (pattern === 'walk') {
                    var tones = [0, intervals[1] !== undefined ? intervals[1] : 4, intervals[2] !== undefined ? intervals[2] : 7, 12];
                    key = rootKey + tones[s % tones.length];
                } else key = rootKey;
                key = clampInt(key, 0, 87);
                var tick = cursor + s * step;
                var nn = { tick: tick, layer: layer, instrument: inst, key: key, velocity: velocity, pan: pan, pitch: 0 };
                var k = tick + '_' + layer;
                if (posMap[k] !== undefined) notes[posMap[k]] = nn;
                else { posMap[k] = notes.length; notes.push(nn); }
                created.push(nn);
            }
            cursor += ticks;
        }
        commitNotes(notes, { minLayers: layer + 1 });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { notes: out, count: out.length, endTick: cursor };
    }

    function cmdAddChordProgression(args) {
        exitSegmentModeIfNeeded();
        var inst = resolveInstrument(args.instrument === undefined ? 0 : args.instrument);
        var startTick = Math.max(0, Math.floor(Number(args.startTick) || 0));
        var layer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var step = Math.max(1, Math.floor(Number(args.stepTicks) || 4));
        var style = String(args.style || 'block').toLowerCase();
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var prog = Array.isArray(args.progression) ? args.progression : [];
        if (!prog.length) throw new Error('progression array required');
        var notes = getNotesCopy();
        var posMap = {};
        for (var n = 0; n < notes.length; n++) posMap[notes[n].tick + '_' + notes[n].layer] = n;
        var created = [];
        var cursor = startTick;
        var maxLayer = layer;
        for (var p = 0; p < prog.length; p++) {
            var item = prog[p] || {};
            var rootKey = resolveRoot({ root: item.root, rootKey: item.rootKey }, inst);
            var intervals = resolveChord(item.chord || 'major');
            var ticks = Math.max(1, Math.floor(Number(item.ticks) || step * 4));
            if (style === 'arpeggio' || style === 'broken') {
                var steps = Math.max(1, Math.round(ticks / step));
                for (var s = 0; s < steps; s++) {
                    var idx = s % intervals.length;
                    var key = clampInt(rootKey + intervals[idx], 0, 87);
                    var tick = cursor + s * step;
                    var nn = { tick: tick, layer: layer, instrument: inst, key: key, velocity: velocity, pan: pan, pitch: 0 };
                    var k = tick + '_' + layer;
                    if (posMap[k] !== undefined) notes[posMap[k]] = nn;
                    else { posMap[k] = notes.length; notes.push(nn); }
                    created.push(nn);
                }
            } else {
                for (var j = 0; j < intervals.length; j++) {
                    var lyr = layer + j;
                    var kk = clampInt(rootKey + intervals[j], 0, 87);
                    var nn2 = { tick: cursor, layer: lyr, instrument: inst, key: kk, velocity: velocity, pan: pan, pitch: 0 };
                    var k2 = cursor + '_' + lyr;
                    if (posMap[k2] !== undefined) notes[posMap[k2]] = nn2;
                    else { posMap[k2] = notes.length; notes.push(nn2); }
                    created.push(nn2);
                    if (lyr > maxLayer) maxLayer = lyr;
                }
            }
            cursor += ticks;
        }
        commitNotes(notes, { minLayers: maxLayer + 1 });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { notes: out, count: out.length, endTick: cursor };
    }

    function cmdAddMelody(args) {
        exitSegmentModeIfNeeded();
        var inst = resolveInstrument(args.instrument === undefined ? 0 : args.instrument);
        var rootKey = resolveRoot(args, inst);
        var scale = resolveScale(args.scale || 'major');
        var startTick = Math.max(0, Math.floor(Number(args.startTick) || 0));
        var layer = Math.max(0, Math.floor(Number(args.layer) || 0));
        var step = Math.max(1, Math.floor(Number(args.stepTicks) || 2));
        var lengthTicks = Math.max(step, Math.floor(Number(args.lengthTicks) || step * 16));
        var density = args.density === undefined || args.density === null
            ? 0.8 : Math.max(0, Math.min(1, Number(args.density)));
        var octave = parseInt(args.octave, 10) || 0;
        var velocity = args.velocity === undefined || args.velocity === null ? 100 : clampInt(args.velocity, 0, 100);
        var pan = args.pan === undefined || args.pan === null ? 50 : clampInt(args.pan, 0, 100);
        var rng = makeRng(args.seed === undefined || args.seed === null ? Date.now() : args.seed);
        var notes = getNotesCopy();
        var posMap = {};
        for (var n = 0; n < notes.length; n++) posMap[notes[n].tick + '_' + notes[n].layer] = n;
        var created = [];
        var degree = Math.floor(scale.length / 2);
        var steps = Math.floor(lengthTicks / step);
        for (var s = 0; s < steps; s++) {
            if (rng() > density) continue;
            var move = rng();
            if (move < 0.35) degree -= 1;
            else if (move < 0.7) degree += 1;
            else if (move < 0.85) degree += (rng() < 0.5 ? -2 : 2);
            else degree += (rng() < 0.5 ? -3 : 3);
            if (degree < 0) degree = 0;
            if (degree >= scale.length * 2) degree = scale.length * 2 - 1;
            var oct = Math.floor(degree / scale.length);
            var idx = degree % scale.length;
            var key = clampInt(rootKey + (oct + octave) * 12 + scale[idx], 0, 87);
            var tick = startTick + s * step;
            var nn = { tick: tick, layer: layer, instrument: inst, key: key, velocity: velocity, pan: pan, pitch: 0 };
            var k = tick + '_' + layer;
            if (posMap[k] !== undefined) notes[posMap[k]] = nn;
            else { posMap[k] = notes.length; notes.push(nn); }
            created.push(nn);
        }
        commitNotes(notes, { minLayers: layer + 1 });
        var out = [];
        for (var c = 0; c < created.length; c++) out.push(noteOut(created[c]));
        return { notes: out, count: out.length };
    }

    // ============ 歌词命令 ============

    function cloneLyricClipOut(c) {
        var out = { id: c.id, tick: c.tick, lane: (c.lane || 0), duration: (c.duration || 4), text: (c.text || '') };
        if (c.lineStart) out.lineStart = true;
        if (c.noteLayer !== undefined) out.noteLayer = c.noteLayer;
        if (c.noteTick !== undefined) out.noteTick = c.noteTick;
        if (c.charIndex !== undefined) out.charIndex = c.charIndex;
        return out;
    }

    function ensureLyricLaneAt(wantIndex) {
        if (N.ensureLyricLanes) N.ensureLyricLanes();
        if (!Array.isArray(state.lyricLanes)) state.lyricLanes = [];
        var limit = N.LYRIC_LANE_LIMIT || 16;
        var want = Math.max(0, Math.floor(Number(wantIndex) || 0));
        var label = N.i18nText ? N.i18nText('歌词') : '歌词';
        while (state.lyricLanes.length <= want && state.lyricLanes.length < limit) {
            var seq = (state._lyricLaneIdSeq = (state._lyricLaneIdSeq || 0) + 1);
            state.lyricLanes.push({ id: 'll' + seq, name: label + ' ' + (state.lyricLanes.length + 1), after: null });
        }
        if (!state.lyricLanes.length) {
            var seq2 = (state._lyricLaneIdSeq = (state._lyricLaneIdSeq || 0) + 1);
            state.lyricLanes.push({ id: 'll' + seq2, name: label + ' 1', after: null });
        }
        return Math.min(want, state.lyricLanes.length - 1);
    }

    function finishLyricsChange() {
        if (N.lyricRebuildIndex) N.lyricRebuildIndex();
        if (N.syncLyricsToRoll) N.syncLyricsToRoll();
        else if (state.pianoRoll && state.pianoRoll.render) state.pianoRoll.render();
        if (N.markDirty) N.markDirty();
    }

    function cmdGetLyrics(args) {
        args = args || {};
        if (N.ensureLyricLanes) N.ensureLyricLanes();
        var lanes = [];
        var rawLanes = state.lyricLanes || [];
        for (var li = 0; li < rawLanes.length; li++) {
            lanes.push({ index: li, id: rawLanes[li].id, name: rawLanes[li].name, after: rawLanes[li].after });
        }
        var laneFilter = args.lane !== undefined && args.lane !== null ? Math.floor(Number(args.lane)) : null;
        var tickStart = args.tickStart !== undefined && args.tickStart !== null ? Math.max(0, Math.floor(Number(args.tickStart))) : null;
        var tickEnd = args.tickEnd !== undefined && args.tickEnd !== null ? Math.floor(Number(args.tickEnd)) : null;
        var contains = args.textContains !== undefined && args.textContains !== null ? String(args.textContains).toLowerCase() : '';
        var out = [];
        var lyrics = state.lyrics || [];
        for (var i = 0; i < lyrics.length; i++) {
            var c = lyrics[i];
            if (!c) continue;
            if (laneFilter !== null && (c.lane || 0) !== laneFilter) continue;
            if (tickStart !== null && c.tick < tickStart) continue;
            if (tickEnd !== null && c.tick >= tickEnd) continue;
            if (contains && String(c.text || '').toLowerCase().indexOf(contains) < 0) continue;
            out.push(cloneLyricClipOut(c));
        }
        out.sort(function (a, b) { return a.tick - b.tick || a.lane - b.lane; });
        return { laneCount: lanes.length, lanes: lanes, total: out.length, clips: out };
    }

    function cmdAddLyric(args) {
        args = args || {};
        var tick = Math.max(0, Math.floor(Number(args.tick) || 0));
        var wantLane = Math.max(0, Math.floor(Number(args.lane) || 0));
        var text = args.text === undefined || args.text === null ? '' : String(args.text);
        var duration = Math.max(1, Math.floor(Number(args.duration) || 4));
        if (N.pushUndo) N.pushUndo();
        var lane = ensureLyricLaneAt(wantLane);
        var lyrics = state.lyrics || (state.lyrics = []);
        var found = null;
        var replaced = false;
        for (var i = 0; i < lyrics.length; i++) {
            var c = lyrics[i];
            if (c && c.tick === tick && (c.lane || 0) === lane) { found = c; break; }
        }
        if (found) {
            found.text = text;
            found.duration = duration;
            replaced = true;
        } else {
            var id = N.genLyricId ? N.genLyricId() : ('ly' + Date.now().toString(36));
            found = { id: id, tick: tick, lane: lane, text: text, duration: duration };
            lyrics.push(found);
        }
        finishLyricsChange();
        var finalClip = found;
        var all = state.lyrics || [];
        for (var j = 0; j < all.length; j++) {
            if (all[j].id === found.id) { finalClip = all[j]; break; }
        }
        return { clip: cloneLyricClipOut(finalClip), replaced: replaced, laneCount: (state.lyricLanes || []).length };
    }

    function cmdAddLyrics(args) {
        args = args || {};
        var list = Array.isArray(args.clips) ? args.clips : [];
        if (!list.length) throw new Error('clips array required');
        if (N.pushUndo) N.pushUndo();
        var maxLane = 0;
        for (var i = 0; i < list.length; i++) {
            var w = Math.max(0, Math.floor(Number((list[i] || {}).lane) || 0));
            if (w > maxLane) maxLane = w;
        }
        ensureLyricLaneAt(maxLane);
        var lyrics = state.lyrics || (state.lyrics = []);
        var added = 0, updated = 0;
        for (var n = 0; n < list.length; n++) {
            var item = list[n] || {};
            var tick = Math.max(0, Math.floor(Number(item.tick) || 0));
            var laneMax = Math.max(0, (state.lyricLanes || []).length - 1);
            var lane = Math.max(0, Math.min(laneMax, Math.floor(Number(item.lane) || 0)));
            var text = item.text === undefined || item.text === null ? '' : String(item.text);
            var duration = Math.max(1, Math.floor(Number(item.duration) || 4));
            var found = null;
            for (var k = 0; k < lyrics.length; k++) {
                if (lyrics[k] && lyrics[k].tick === tick && (lyrics[k].lane || 0) === lane) { found = lyrics[k]; break; }
            }
            if (found) { found.text = text; found.duration = duration; updated++; }
            else {
                lyrics.push({
                    id: N.genLyricId ? N.genLyricId() : ('ly' + Date.now().toString(36) + '_' + n),
                    tick: tick, lane: lane, text: text, duration: duration
                });
                added++;
            }
        }
        finishLyricsChange();
        return { added: added, updated: updated, total: (state.lyrics || []).length, laneCount: (state.lyricLanes || []).length };
    }

    function cmdUpdateLyric(args) {
        args = args || {};
        var ids = Array.isArray(args.ids) ? args.ids : (args.id ? [args.id] : null);
        var tickMatch = args.tick !== undefined && args.tick !== null ? Math.floor(Number(args.tick)) : null;
        var laneMatch = args.lane !== undefined && args.lane !== null ? Math.floor(Number(args.lane)) : null;
        if (!ids && tickMatch === null) throw new Error('provide id/ids or tick (+lane)');
        var set = args.set || {};
        if (N.pushUndo) N.pushUndo();
        var lyrics = state.lyrics || [];
        var updated = 0;
        for (var i = 0; i < lyrics.length; i++) {
            var c = lyrics[i];
            if (!c) continue;
            var hit;
            if (ids) hit = ids.indexOf(c.id) >= 0;
            else hit = c.tick === tickMatch && (laneMatch === null || (c.lane || 0) === laneMatch);
            if (!hit) continue;
            if (set.text !== undefined) c.text = String(set.text);
            if (set.duration !== undefined) c.duration = Math.max(1, Math.floor(Number(set.duration) || 4));
            if (set.tick !== undefined) c.tick = Math.max(0, Math.floor(Number(set.tick) || 0));
            if (set.lane !== undefined) {
                var maxL = Math.max(0, (state.lyricLanes || []).length - 1);
                c.lane = Math.max(0, Math.min(maxL, Math.floor(Number(set.lane) || 0)));
            }
            updated++;
        }
        if (updated > 0) finishLyricsChange();
        return { updated: updated, total: (state.lyrics || []).length };
    }

    function cmdRemoveLyrics(args) {
        args = args || {};
        var ids = Array.isArray(args.ids) ? args.ids : (args.id ? [args.id] : null);
        var laneFilter = args.lane !== undefined && args.lane !== null ? Math.floor(Number(args.lane)) : null;
        var tickStart = args.tickStart !== undefined && args.tickStart !== null ? Math.floor(Number(args.tickStart)) : null;
        var tickEnd = args.tickEnd !== undefined && args.tickEnd !== null ? Math.floor(Number(args.tickEnd)) : null;
        var contains = args.textContains !== undefined && args.textContains !== null ? String(args.textContains).toLowerCase() : '';
        var hasFilter = ids || laneFilter !== null || tickStart !== null || tickEnd !== null || contains !== '';
        var all = !!args.all || !hasFilter;
        var lyrics = state.lyrics || [];
        var kept = [];
        var removed = 0;
        for (var i = 0; i < lyrics.length; i++) {
            var c = lyrics[i];
            if (!c) continue;
            var hit = all;
            if (!hit && ids) hit = ids.indexOf(c.id) >= 0;
            if (!hit && hasFilter && !ids) {
                hit = true;
                if (laneFilter !== null && (c.lane || 0) !== laneFilter) hit = false;
                if (tickStart !== null && c.tick < tickStart) hit = false;
                if (tickEnd !== null && c.tick >= tickEnd) hit = false;
                if (contains && String(c.text || '').toLowerCase().indexOf(contains) < 0) hit = false;
            }
            if (hit) removed++; else kept.push(c);
        }
        if (!removed) return { removed: 0, remaining: lyrics.length };
        if (N.pushUndo) N.pushUndo();
        state.lyrics = kept;
        if (state.activeLyricId && ids && ids.indexOf(state.activeLyricId) >= 0) state.activeLyricId = null;
        finishLyricsChange();
        return { removed: removed, remaining: (state.lyrics || []).length };
    }

    function cmdSetLyrics(args) {
        args = args || {};
        var list = Array.isArray(args.clips) ? args.clips : [];
        if (N.pushUndo) N.pushUndo();
        state.lyrics = [];
        var maxLane = 0;
        for (var i = 0; i < list.length; i++) {
            var w = Math.max(0, Math.floor(Number((list[i] || {}).lane) || 0));
            if (w > maxLane) maxLane = w;
        }
        if (list.length) ensureLyricLaneAt(maxLane);
        for (var n = 0; n < list.length; n++) {
            var item = list[n] || {};
            state.lyrics.push({
                id: N.genLyricId ? N.genLyricId() : ('ly' + Date.now().toString(36) + '_' + n),
                tick: Math.max(0, Math.floor(Number(item.tick) || 0)),
                lane: Math.max(0, Math.floor(Number(item.lane) || 0)),
                text: item.text === undefined || item.text === null ? '' : String(item.text),
                duration: Math.max(1, Math.floor(Number(item.duration) || 4))
            });
        }
        finishLyricsChange();
        return { total: (state.lyrics || []).length, laneCount: (state.lyricLanes || []).length };
    }

    function cmdAddLyricLane(args) {
        args = args || {};
        var idx = -1;
        if (N.addLyricLane) idx = N.addLyricLane(args.after);
        else {
            if (N.pushUndo) N.pushUndo();
            idx = ensureLyricLaneAt((state.lyricLanes || []).length);
            finishLyricsChange();
        }
        if (idx >= 0 && args.name !== undefined && args.name !== null && N.renameLyricLane) {
            N.renameLyricLane(idx, String(args.name));
        }
        var info = cmdGetLyrics({});
        return { laneIndex: idx, lane: info.lanes[idx] || null, laneCount: info.laneCount, lanes: info.lanes };
    }

    function cmdSetLyricLane(args) {
        args = args || {};
        var idx = Math.floor(Number(args.index));
        var lanes = state.lyricLanes || [];
        if (!(idx >= 0 && idx < lanes.length)) throw new Error('lyric lane index out of range');
        var renamed = false, moved = false;
        if (args.name !== undefined && N.renameLyricLane) renamed = N.renameLyricLane(idx, args.name);
        if (args.after !== undefined && args.after !== null && N.moveLyricLaneTo) moved = N.moveLyricLaneTo(idx, args.after);
        var info = cmdGetLyrics({});
        return { renamed: !!renamed, moved: !!moved, lanes: info.lanes, laneCount: info.laneCount };
    }

    function cmdRemoveLyricLane(args) {
        args = args || {};
        var idx = Math.floor(Number(args.index));
        if (!(idx >= 0 && idx < (state.lyricLanes || []).length)) throw new Error('lyric lane index out of range');
        var ok = N.removeLyricLane ? N.removeLyricLane(idx) : false;
        var info = cmdGetLyrics({});
        return { removed: !!ok, laneCount: info.laneCount, lanes: info.lanes };
    }

    // ============ 参考音频命令 ============

    function audioClipOut(c) {
        var buf = state.audioBuffers ? state.audioBuffers[c.bufferId] : null;
        return {
            id: c.id, lane: (c.lane || 0), tick: c.tick, dur: c.dur,
            offsetSec: c.offsetSec || 0, bufferId: c.bufferId,
            gain: (typeof c.gain === 'number') ? c.gain : 1,
            name: buf ? buf.name : '',
            audioDuration: buf ? buf.duration : 0,
            missing: !buf
        };
    }

    function ensureAudioLaneAt(wantIndex) {
        if (N.ensureAudioLanes) N.ensureAudioLanes();
        if (!Array.isArray(state.audioLanes)) state.audioLanes = [];
        var limit = N.AUDIO_LANE_LIMIT || 16;
        var want = Math.max(0, Math.floor(Number(wantIndex) || 0));
        var label = N.i18nText ? N.i18nText('音频') : '音频';
        while (state.audioLanes.length <= want && state.audioLanes.length < limit) {
            var seq = (state._audioLaneIdSeq = (state._audioLaneIdSeq || 0) + 1);
            state.audioLanes.push({ id: 'al' + seq, name: label + ' ' + (state.audioLanes.length + 1), after: null, volume: 100, muted: false });
        }
        if (!state.audioLanes.length) {
            var seq2 = (state._audioLaneIdSeq = (state._audioLaneIdSeq || 0) + 1);
            state.audioLanes.push({ id: 'al' + seq2, name: label + ' 1', after: null, volume: 100, muted: false });
        }
        return Math.min(want, state.audioLanes.length - 1);
    }

    function finishAudioChange() {
        if (N.syncAudioToRoll) N.syncAudioToRoll();
        if (N.markDirty) N.markDirty();
    }

    function cmdGetAudioTracks(args) {
        args = args || {};
        if (N.ensureAudioLanes) N.ensureAudioLanes();
        var lanes = [];
        var raw = state.audioLanes || [];
        for (var i = 0; i < raw.length; i++) {
            lanes.push({ index: i, id: raw[i].id, name: raw[i].name, after: raw[i].after, volume: raw[i].volume, muted: !!raw[i].muted });
        }
        var laneFilter = args.lane !== undefined && args.lane !== null ? Math.floor(Number(args.lane)) : null;
        var clips = [];
        var rawClips = state.audioClips || [];
        for (var j = 0; j < rawClips.length; j++) {
            if (laneFilter !== null && (rawClips[j].lane || 0) !== laneFilter) continue;
            clips.push(audioClipOut(rawClips[j]));
        }
        var buffers = [];
        var map = state.audioBuffers || {};
        for (var id in map) {
            if (Object.prototype.hasOwnProperty.call(map, id)) {
                var b = map[id];
                buffers.push({
                    id: id, name: b && b.name || '', duration: b && b.duration || 0,
                    sampleRate: b && b.buffer ? b.buffer.sampleRate : 0,
                    channels: b && b.buffer ? b.buffer.numberOfChannels : 0
                });
            }
        }
        return {
            laneCount: lanes.length, lanes: lanes,
            clipCount: clips.length, clips: clips, buffers: buffers,
            note: '参考音频轨只用于对齐/试听，不写入 .nbs，也不参与 render_audio 离线渲染'
        };
    }

    function cmdAddAudioLane(args) {
        args = args || {};
        var idx = -1;
        if (N.addAudioLane) idx = N.addAudioLane(args.after);
        else {
            if (N.pushUndo) N.pushUndo();
            idx = ensureAudioLaneAt((state.audioLanes || []).length);
            finishAudioChange();
        }
        if (idx >= 0 && args.name !== undefined && args.name !== null && N.renameAudioLane) {
            N.renameAudioLane(idx, String(args.name));
        }
        var out = cmdGetAudioTracks({});
        return { laneIndex: idx, lane: out.lanes[idx] || null, laneCount: out.laneCount, lanes: out.lanes };
    }

    function cmdSetAudioLane(args) {
        args = args || {};
        var idx = Math.floor(Number(args.index));
        var lanes = state.audioLanes || [];
        if (!(idx >= 0 && idx < lanes.length)) throw new Error('audio lane index out of range');
        if (N.pushUndo) N.pushUndo();
        if (args.name !== undefined && args.name !== null) {
            var next = String(args.name).trim();
            if (next) lanes[idx].name = next;
        }
        if (args.volume !== undefined) lanes[idx].volume = clampInt(args.volume, 0, 200);
        if (args.muted !== undefined) lanes[idx].muted = !!args.muted;
        if (args.after !== undefined && args.after !== null && N.moveAudioLaneTo) N.moveAudioLaneTo(idx, args.after);
        finishAudioChange();
        var out = cmdGetAudioTracks({});
        return { lanes: out.lanes, laneCount: out.laneCount };
    }

    function cmdRemoveAudioLane(args) {
        args = args || {};
        var idx = Math.floor(Number(args.index));
        if (!(idx >= 0 && idx < (state.audioLanes || []).length)) throw new Error('audio lane index out of range');
        var ok = N.removeAudioLane ? N.removeAudioLane(idx) : false;
        var out = cmdGetAudioTracks({});
        return { removed: !!ok, laneCount: out.laneCount, clipCount: out.clipCount };
    }

    function cmdImportReferenceAudio(args) {
        args = args || {};
        var b64 = String(args.data_base64 || '').replace(/^data:[^,]*,/, '');
        if (!b64) throw new Error('data_base64 required');
        if (!window.AudioEngine || !AudioEngine.decodeAudio) throw new Error('AudioEngine.decodeAudio unavailable');
        var bytes = base64ToBytes(b64);
        var ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        var filename = args.filename ? String(args.filename) : 'reference-audio';
        var startTick = Math.max(0, Math.floor(Number(args.startTick) || 0));
        var wantLane = Math.max(0, Math.floor(Number(args.lane) || 0));
        var gain = args.gain === undefined || args.gain === null ? 1 : Math.max(0, Math.min(2, Number(args.gain)));
        var trimDur = args.durationTicks !== undefined && args.durationTicks !== null
            ? Math.max(1, Math.floor(Number(args.durationTicks) || 1)) : null;
        var offsetSec = args.offsetSec !== undefined && args.offsetSec !== null
            ? Math.max(0, Number(args.offsetSec) || 0) : 0;
        return AudioEngine.decodeAudio(ab).then(function (buffer) {
            if (!buffer) throw new Error('audio decode failed (unsupported format?)');
            if (N.pushUndo) N.pushUndo();
            var lane = ensureAudioLaneAt(wantLane);
            if (!state.audioBuffers) state.audioBuffers = {};
            var seq = (state._audioBufferIdSeq = (state._audioBufferIdSeq || 0) + 1);
            var bufferId = 'ab' + seq + '_' + Date.now().toString(36);
            state.audioBuffers[bufferId] = { name: filename, buffer: buffer, duration: buffer.duration };
            var tempo = Number(state.tempo) || 20;
            var dur = Math.max(1, Math.round(Math.max(0.05, buffer.duration - offsetSec) * tempo));
            if (trimDur !== null) dur = Math.min(dur, trimDur);
            var clipSeq = (state._audioClipIdSeq = (state._audioClipIdSeq || 0) + 1);
            var clip = {
                id: 'ac' + clipSeq + '_' + Date.now().toString(36),
                lane: lane, tick: startTick, dur: dur, offsetSec: offsetSec,
                bufferId: bufferId, gain: gain
            };
            state.audioClips = state.audioClips || [];
            state.audioClips.push(clip);
            finishAudioChange();
            return {
                clip: audioClipOut(clip),
                buffer: { id: bufferId, name: filename, duration: buffer.duration, sampleRate: buffer.sampleRate, channels: buffer.numberOfChannels },
                laneCount: (state.audioLanes || []).length
            };
        });
    }

    function cmdUpdateAudioClip(args) {
        args = args || {};
        var id = args.id ? String(args.id) : '';
        var clips = state.audioClips || [];
        var clip = null;
        for (var i = 0; i < clips.length; i++) if (clips[i].id === id) { clip = clips[i]; break; }
        if (!clip) throw new Error('audio clip not found: ' + id);
        if (N.pushUndo) N.pushUndo();
        if (args.bufferName !== undefined && args.bufferName !== null) {
            var buf = state.audioBuffers && state.audioBuffers[clip.bufferId];
            if (buf) buf.name = String(args.bufferName);
        }
        if (args.tick !== undefined) clip.tick = Math.max(0, Math.floor(Number(args.tick) || 0));
        if (args.lane !== undefined) {
            var maxL = Math.max(0, (state.audioLanes || []).length - 1);
            clip.lane = Math.max(0, Math.min(maxL, Math.floor(Number(args.lane) || 0)));
        }
        if (args.dur !== undefined) clip.dur = Math.max(1, Math.floor(Number(args.dur) || 1));
        if (args.gain !== undefined) clip.gain = Math.max(0, Math.min(2, Number(args.gain)));
        if (args.offsetSec !== undefined) clip.offsetSec = Math.max(0, Number(args.offsetSec) || 0);
        finishAudioChange();
        return { clip: audioClipOut(clip) };
    }

    function cmdRemoveAudioClips(args) {
        args = args || {};
        var id = args.id ? String(args.id) : '';
        var laneFilter = args.lane !== undefined && args.lane !== null ? Math.floor(Number(args.lane)) : null;
        var all = !!args.all || (!id && laneFilter === null);
        var clips = state.audioClips || [];
        var kept = [];
        var removed = 0;
        for (var i = 0; i < clips.length; i++) {
            var c = clips[i];
            var hit = all || (id && c.id === id) || (laneFilter !== null && (c.lane || 0) === laneFilter);
            if (hit) removed++; else kept.push(c);
        }
        if (!removed) return { removed: 0, remaining: clips.length };
        if (N.pushUndo) N.pushUndo();
        state.audioClips = kept;
        finishAudioChange();
        return { removed: removed, remaining: kept.length };
    }

    // ============ 音频离线渲染命令 ============

    function blobToBase64(blob) {
        if (blob && blob.arrayBuffer) {
            return blob.arrayBuffer().then(function (ab) {
                return bytesToBase64(new Uint8Array(ab));
            });
        }
        return new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () {
                var str = String(reader.result || '');
                var comma = str.indexOf(',');
                resolve(comma >= 0 ? str.slice(comma + 1) : str);
            };
            reader.onerror = function () { reject(new Error('blob read failed')); };
            reader.readAsDataURL(blob);
        });
    }

    // 收集离线渲染所需的自定义音色缓冲 (instrument >= 20), 与导出弹窗逻辑一致
    function collectCustomInstrumentMap(notes) {
        if (!window.CustomInstruments || !CustomInstruments.list || !CustomInstruments.getBlob) {
            return Promise.resolve({});
        }
        var need = {};
        for (var i = 0; i < notes.length; i++) {
            if ((notes[i].instrument | 0) >= 20) need[notes[i].instrument] = true;
        }
        var keys = Object.keys(need);
        if (!keys.length) return Promise.resolve({});
        var libByNo = {};
        (CustomInstruments.list() || []).forEach(function (it) { libByNo[it.instrument] = it; });
        return Promise.all(keys.map(function (noStr) {
            var no = Number(noStr);
            var it = libByNo[no];
            if (!it || !window.AudioEngine || !AudioEngine.decodeAudio) return Promise.resolve(null);
            return CustomInstruments.getBlob(it.id).then(function (blob) {
                if (!blob || !blob.arrayBuffer) return null;
                return blob.arrayBuffer()
                    .then(function (ab) { return AudioEngine.decodeAudio(ab); })
                    .then(function (buf) {
                        return [no, {
                            buffer: buf,
                            baseKey: (typeof it.pitch === 'number') ? it.pitch : 33,
                            gain: (typeof it.gain === 'number') ? it.gain : 100
                        }];
                    });
            }).catch(function () { return null; });
        })).then(function (arr) {
            var map = {};
            for (var j = 0; j < arr.length; j++) if (arr[j]) map[arr[j][0]] = arr[j][1];
            return map;
        });
    }

    function cmdRenderAudio(args) {
        args = args || {};
        if (!window.AudioRender || !AudioRender.renderSong) throw new Error('AudioRender unavailable');
        if (N.segmentEnsureComposedForExport) N.segmentEnsureComposedForExport();
        var all = getNotesCopy();
        var startTick = args.startTick !== undefined && args.startTick !== null
            ? Math.max(0, Math.floor(Number(args.startTick) || 0)) : 0;
        var endTick = args.endTick !== undefined && args.endTick !== null
            ? Math.floor(Number(args.endTick)) : null;
        if (endTick !== null && endTick <= startTick) throw new Error('endTick must be greater than startTick');
        var notes = [];
        var customSkipped = 0;
        for (var i = 0; i < all.length; i++) {
            var n = all[i];
            if (n.tick < startTick) continue;
            if (endTick !== null && n.tick >= endTick) continue;
            if ((n.instrument | 0) >= 20) customSkipped++;
            notes.push({
                tick: n.tick - startTick, layer: n.layer, instrument: n.instrument,
                key: n.key, velocity: n.velocity, pan: n.pan, pitch: n.pitch
            });
        }
        if (!notes.length) throw new Error('no notes in the selected range');
        var tempo = Number(state.tempo) || 20;
        var styleId = args.styleId ? String(args.styleId) : 'dry';
        var styles = (AudioRender.STYLES && Object.keys(AudioRender.STYLES)) || [];
        if (!AudioRender.STYLES || !AudioRender.STYLES[styleId]) {
            throw new Error('unknown styleId: ' + styleId + '; available: ' + styles.join(', '));
        }
        var fmt = args.format ? String(args.format).toLowerCase() : 'wav';
        if (fmt !== 'wav' && fmt !== 'mp3') throw new Error('format must be wav or mp3');
        if (fmt === 'mp3' && !window.lamejs) fmt = 'wav';
        var layers = [];
        var rawLayers = (state.song && state.song.layers) || [];
        for (var l = 0; l < rawLayers.length; l++) {
            layers.push({
                name: rawLayers[l].name, volume: rawLayers[l].volume,
                stereo: rawLayers[l].stereo, lock: rawLayers[l].lock
            });
        }
        var tracks = state.tracks || [];
        for (var t = 0; t < tracks.length; t++) {
            if (tracks[t] && tracks[t].layer >= 0 && tracks[t].layer < layers.length && tracks[t].muted) {
                layers[tracks[t].layer].lock = 1;
            }
        }
        var soloLayers = [];
        for (var s = 0; s < tracks.length; s++) {
            if (tracks[s] && tracks[s].solo) soloLayers.push(tracks[s].layer);
        }
        var renderOpts = {
            notes: notes, tempo: tempo, layers: layers, style: styleId,
            solo: { active: soloLayers.length > 0, layer: soloLayers },
            useJsMix: true
        };
        if (args.sampleRate) renderOpts.sampleRate = clampInt(args.sampleRate, 8000, 96000);
        return collectCustomInstrumentMap(notes).then(function (customMap) {
            renderOpts.customInstruments = customMap;
            var missingCustom = 0;
            var renderedCustom = 0;
            for (var ci = 0; ci < notes.length; ci++) {
                if ((notes[ci].instrument | 0) < 20) continue;
                if (customMap[notes[ci].instrument]) renderedCustom++;
                else missingCustom++;
            }
            return AudioRender.renderSong(renderOpts).then(function (buffer) {
                var encodedP;
                if (fmt === 'wav') {
                    encodedP = AudioRender.encodeWavAsync
                        ? AudioRender.encodeWavAsync(buffer)
                        : Promise.resolve(AudioRender.encodeWav(buffer));
                } else {
                    encodedP = AudioRender.encodeMp3(buffer, clampInt(args.kbps || 192, 64, 320));
                }
                return encodedP.then(function (blob) {
                    return blobToBase64(blob).then(function (b64) {
                        return {
                            format: fmt,
                            mimeType: fmt === 'mp3' ? 'audio/mpeg' : 'audio/wav',
                            base64: b64,
                            bytes: blob.size,
                            durationSeconds: Math.round(buffer.duration * 1000) / 1000,
                            sampleRate: buffer.sampleRate,
                            channels: buffer.numberOfChannels,
                            startTick: startTick,
                            endTick: endTick,
                            noteCount: notes.length,
                            styleId: styleId,
                            tempo: tempo,
                            customInstrumentNotesSkipped: missingCustom,
                            customInstrumentNotesRendered: renderedCustom
                        };
                    });
                });
            });
        });
    }

    // ============ 命令表 ============

    var COMMANDS = {
        get_state: cmdGetState,
        get_notes: cmdGetNotes,
        get_layers: cmdGetLayers,
        get_instruments: cmdGetInstruments,
        get_selection: cmdGetSelection,
        get_playback: cmdGetPlayback,
        get_view: cmdGetView,
        analyze_song: cmdAnalyzeSong,
        new_song: cmdNewSong,
        set_song_meta: cmdSetSongMeta,
        set_tempo: function (args) { return { tempo: setTempo(args.tempo) }; },
        load_nbs: cmdLoadNbs,
        export_nbs: cmdExportNbs,
        export_json: cmdExportJson,
        undo: cmdUndo,
        redo: cmdRedo,
        clear_notes: cmdClearNotes,
        save_local: cmdSaveLocal,
        add_note: cmdAddNote,
        add_notes: cmdAddNotes,
        remove_notes: cmdRemoveNotes,
        update_notes: cmdUpdateNotes,
        move_notes: cmdMoveNotes,
        transpose_notes: cmdTransposeNotes,
        copy_paste_notes: cmdCopyPasteNotes,
        duplicate_range: cmdDuplicateRange,
        quantize_notes: cmdQuantizeNotes,
        humanize_notes: cmdHumanizeNotes,
        swing_notes: cmdSwingNotes,
        scale_velocity: cmdScaleVelocity,
        set_pan: cmdSetPan,
        remove_duplicate_notes: cmdRemoveDuplicateNotes,
        select_notes: cmdSelectNotes,
        select_all: cmdSelectAll,
        clear_selection: cmdClearSelection,
        delete_selected: cmdDeleteSelected,
        add_layer: cmdAddLayer,
        remove_layer: cmdRemoveLayer,
        set_layer: cmdSetLayer,
        clear_layer: cmdClearLayer,
        move_layer: cmdMoveLayer,
        play: cmdPlay,
        pause: cmdPause,
        stop: cmdStop,
        seek: cmdSeek,
        switch_view: cmdSwitchView,
        set_instrument: cmdSetInstrument,
        set_tool: cmdSetTool,
        show_toast: cmdShowToast,
        sustain_fill: cmdSustainFill,
        clear_sustain: cmdClearSustain,
        arpeggio_tracks: cmdArpeggioTracks,
        transpose_to_octave_range: cmdTransposeToOctaveRange,
        range_process: cmdRangeProcess,
        remove_empty_tracks: cmdRemoveEmptyTracks,
        compress_song: cmdCompressSong,
        scale_timing: cmdScaleTiming,
        add_chord: cmdAddChord,
        add_arpeggio: cmdAddArpeggio,
        add_scale_run: cmdAddScaleRun,
        add_drum_pattern: cmdAddDrumPattern,
        add_bassline: cmdAddBassline,
        add_chord_progression: cmdAddChordProgression,
        add_melody: cmdAddMelody,
        get_lyrics: cmdGetLyrics,
        add_lyric: cmdAddLyric,
        add_lyrics: cmdAddLyrics,
        update_lyric: cmdUpdateLyric,
        remove_lyrics: cmdRemoveLyrics,
        set_lyrics: cmdSetLyrics,
        add_lyric_lane: cmdAddLyricLane,
        set_lyric_lane: cmdSetLyricLane,
        remove_lyric_lane: cmdRemoveLyricLane,
        get_audio_tracks: cmdGetAudioTracks,
        add_audio_lane: cmdAddAudioLane,
        set_audio_lane: cmdSetAudioLane,
        remove_audio_lane: cmdRemoveAudioLane,
        import_reference_audio: cmdImportReferenceAudio,
        update_audio_clip: cmdUpdateAudioClip,
        remove_audio_clips: cmdRemoveAudioClips,
        render_audio: cmdRenderAudio
    };

    // ============ 桥接循环 ============

    function execute(command, args) {
        return new Promise(function (resolve, reject) {
            try {
                var fn = COMMANDS[command];
                if (!fn) { reject(new Error('unknown command: ' + command)); return; }
                var out = fn(args || {});
                if (out && typeof out.then === 'function') out.then(resolve, reject);
                else resolve(out);
            } catch (err) {
                reject(err);
            }
        });
    }

    function postResult(id, ok, result, error) {
        try {
            return fetch('/api/mcp/result', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    session: sessionId, token: token, id: id, ok: ok,
                    result: result === undefined ? null : result, error: error
                })
            }).catch(function () {});
        } catch (e) {
            return Promise.resolve();
        }
    }

    function hello() {
        try {
            fetch('/api/mcp/hello', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    session: sessionId, token: token,
                    info: { url: location.href, title: document.title, userAgent: navigator.userAgent }
                })
            }).catch(function () {});
        } catch (e) { /* 忽略注册失败, 轮询会重试 */ }
    }

    function scheduleRetry() {
        if (!active) return;
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(function () {
            retryTimer = null;
            if (active) pollLoop();
        }, retryDelay);
        retryDelay = Math.min(10000, retryDelay * 2);
    }

    function pollLoop() {
        if (!active) return;
        abortCtrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        var url = '/api/mcp/poll?session=' + encodeURIComponent(sessionId)
            + '&token=' + encodeURIComponent(token) + '&wait=' + POLL_WAIT;
        fetch(url, { signal: abortCtrl ? abortCtrl.signal : undefined, cache: 'no-store' })
            .then(function (resp) {
                if (resp.status === 404 || resp.status === 403) {
                    // 桥接未启用或当前来源不被允许: 停止轮询, 避免无意义请求
                    stop();
                    return null;
                }
                if (!resp.ok) throw new Error('HTTP ' + resp.status);
                return resp.json();
            })
            .then(function (data) {
                if (!active || !data) return;
                retryDelay = 1000;
                httpLastOkAt = Date.now();
                refreshLocalControls();
                if (!data.id) { pollLoop(); return; }
                execute(data.command, data.args || {}).then(function (result) {
                    recordBridgeCommand(data.command, true, '');
                    return postResult(data.id, true, result, null);
                }, function (err) {
                    recordBridgeCommand(data.command, false, (err && err.message) ? err.message : String(err));
                    return postResult(data.id, false, null, (err && err.message) ? err.message : String(err));
                }).then(function () {
                    if (active) pollLoop();
                });
            })
            .catch(function (err) {
                if (!active) return;
                if (err && err.name === 'AbortError') return;
                lastError = (err && err.message) ? err.message : String(err);
                httpLastOkAt = 0;
                refreshLocalControls();
                scheduleRetry();
            });
    }

    function start() {
        if (active) return;
        if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return;
        socketMode = false;
        active = true;
        sessionId = randomId();
        token = randomId();
        retryDelay = 1000;
        lastError = '';
        httpLastOkAt = 0;
        pageHideHandler = function () { stop(); };
        window.addEventListener('pagehide', pageHideHandler);
        hello();
        pollLoop();
    }

    // ---- 本地 WebSocket 直连: 页面主动连接本地 MCP 进程 ----

    function sendSocket(obj) {
        if (ws && ws.readyState === 1) {
            try { ws.send(JSON.stringify(obj)); return true; } catch (e) { /* 忽略 */ }
        }
        return false;
    }

    function stopHeartbeat() {
        if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    }

    function startHeartbeat() {
        stopHeartbeat();
        heartbeatTimer = setInterval(function () {
            if (!active || !socketMode || !ws || ws.readyState !== 1) return;
            if (Date.now() - lastPongAt > HEARTBEAT_TIMEOUT) {
                forceSocketReconnect();
                return;
            }
            sendSocket({ type: 'ping' });
        }, HEARTBEAT_INTERVAL);
    }

    function forceSocketReconnect() {
        if (!active || !socketMode) return;
        var old = ws;
        ws = null;
        stopHeartbeat();
        if (old) {
            try { old.onclose = null; old.onerror = null; old.onmessage = null; old.close(); } catch (e) { /* 忽略 */ }
        }
        wsServerId = '';
        wsPid = 0;
        lastPongAt = 0;
        retryDelay = 1000;
        refreshLocalControls();
        scheduleSocketRetry();
    }

    function scheduleSocketRetry() {
        if (!active || !socketMode) return;
        // 从未连接成功(未获得本地网络权限)时不自动重试, 等用户点击按钮重新授权
        if (!hasLocalFlag()) return;
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(function () {
            retryTimer = null;
            if (active && socketMode) connectSocket();
        }, retryDelay);
        retryDelay = Math.min(5000, retryDelay * 2);
    }

    function connectSocket() {
        if (!active || !socketMode) return;
        if (typeof WebSocket === 'undefined') { lastError = 'WebSocket unavailable'; return; }
        try {
            ws = new WebSocket(wsUrl);
        } catch (e) {
            lastError = (e && e.message) ? e.message : String(e);
            scheduleSocketRetry();
            return;
        }
        ws.onopen = function () {
            retryDelay = 1000;
            lastError = '';
            lastPongAt = Date.now();
            wsServerId = '';
            wsPid = 0;
            setLocalFlag();
            if (localConnectTimer) { clearTimeout(localConnectTimer); localConnectTimer = null; }
            setLocalMessage('');
            startHeartbeat();
            refreshLocalControls();
            sendSocket({
                type: 'hello', token: wsToken,
                info: { url: location.href, title: document.title, userAgent: navigator.userAgent }
            });
        };
        ws.onmessage = function (ev) {
            var data;
            try { data = JSON.parse(ev.data); } catch (e) { return; }
            if (!data) return;
            lastPongAt = Date.now();
            if (data.type === 'welcome') {
                wsServerId = data.serverId ? String(data.serverId) : '';
                wsPid = data.pid ? Number(data.pid) : 0;
                refreshLocalControls();
                return;
            }
            if (data.type === 'pong') return;
            if (data.type !== 'cmd' || !data.id) return;
            execute(data.command, data.args || {}).then(function (result) {
                recordBridgeCommand(data.command, true, '');
                sendSocket({ type: 'result', id: data.id, ok: true, result: result === undefined ? null : result });
            }, function (err) {
                var msg = (err && err.message) ? err.message : String(err);
                recordBridgeCommand(data.command, false, msg);
                sendSocket({ type: 'result', id: data.id, ok: false, error: msg });
            });
        };
        ws.onclose = function () {
            stopHeartbeat();
            ws = null;
            wsServerId = '';
            wsPid = 0;
            lastPongAt = 0;
            refreshLocalControls();
            if (active && socketMode) scheduleSocketRetry();
        };
        ws.onerror = function () {
            // 浏览器不暴露握手错误细节, 由 onclose 触发重连
        };
    }

    function startSocket(url, wsTokenValue) {
        if (!url) throw new Error('ws url required');
        if (active) stop();
        active = true;
        socketMode = true;
        wsUrl = String(url);
        wsToken = wsTokenValue ? String(wsTokenValue) : '';
        retryDelay = 1000;
        lastError = '';
        lastPongAt = 0;
        wsServerId = '';
        wsPid = 0;
        pageHideHandler = function () { stop(); };
        window.addEventListener('pagehide', pageHideHandler);
        visibilityHandler = function () {
            if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
            if (!active || !socketMode || socketOpen()) return;
            retryDelay = 1000;
            if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
            connectSocket();
        };
        document.addEventListener('visibilitychange', visibilityHandler);
        connectSocket();
    }

    function socketOpen() {
        return !!(ws && ws.readyState === 1 && lastPongAt && (Date.now() - lastPongAt) < HEARTBEAT_TIMEOUT);
    }

    function stop() {
        if (!active) return;
        active = false;
        socketMode = false;
        stopHeartbeat();
        if (ws) {
            try { ws.onclose = null; ws.onerror = null; ws.onmessage = null; ws.close(); } catch (e) { /* 忽略 */ }
            ws = null;
        }
        wsServerId = '';
        wsPid = 0;
        lastPongAt = 0;
        httpLastOkAt = 0;
        if (abortCtrl) {
            try { abortCtrl.abort(); } catch (e) { /* 忽略 */ }
            abortCtrl = null;
        }
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
        if (pageHideHandler) {
            window.removeEventListener('pagehide', pageHideHandler);
            pageHideHandler = null;
        }
        if (visibilityHandler) {
            document.removeEventListener('visibilitychange', visibilityHandler);
            visibilityHandler = null;
        }
    }

    // ============ 设置面板内置本地连接入口 ============

    function localText(text) {
        return N.i18nText ? N.i18nText(text) : text;
    }

    function hasLocalFlag() {
        try { return localStorage.getItem(LOCAL_FLAG_KEY) === '1'; } catch (e) { return false; }
    }

    function setLocalFlag() {
        try { localStorage.setItem(LOCAL_FLAG_KEY, '1'); } catch (e) { /* 隐私模式写入失败可忽略 */ }
    }

    // ?mcp=ws://127.0.0.1:端口 可覆盖默认地址, 方便自定义 MCP 端口
    function resolveLocalWsUrl() {
        try {
            var q = new URLSearchParams(location.search).get('mcp');
            if (q && /^wss?:\/\//.test(q)) return q;
        } catch (e) { /* 忽略 */ }
        return LOCAL_WS_URL;
    }

    function setLocalStatusText(text) {
        if (!localControls || !localControls.status) return;
        var translated = localText(text);
        if (localLastText !== translated) {
            localLastText = translated;
            localControls.status.textContent = translated;
        }
    }

    function setLocalMessage(text) {
        if (!localControls || !localControls.message || !localControls.messageRow) return;
        var translated = text ? localText(text) : '';
        if (localControls.message.textContent !== translated) localControls.message.textContent = translated;
        var display = translated ? '' : 'none';
        if (localControls.messageRow.style.display !== display) localControls.messageRow.style.display = display;
    }

    // 记录一次 AI 桥接调用, 并刷新设置面板中的连接详情
    function recordBridgeCommand(command, ok, error) {
        localLastCommand = String(command || '');
        localLastCommandAt = Date.now();
        localLastCommandOk = !!ok;
        localLastCommandError = error ? String(error) : '';
        localCommandCount++;
        refreshLocalControls();
    }

    function setLocalDetail(text) {
        if (!localControls || !localControls.detail) return;
        if (localLastDetail !== text) {
            localLastDetail = text;
            localControls.detail.textContent = text;
        }
    }

    function localDetailText() {
        var url = wsUrl || resolveLocalWsUrl();
        var parts = [localText('服务地址') + ': ' + url];
        if (wsServerId) {
            parts.push(localText('服务实例') + ': ' + wsServerId + (wsPid ? ' (PID ' + wsPid + ')' : ''));
        }
        if (!socketMode && active) {
            var httpOk = !!(httpLastOkAt && (Date.now() - httpLastOkAt) < 60000);
            parts.push(localText('HTTP 桥接') + ': ' + (httpOk ? localText('已连接') : localText('未连接')));
        }
        if (localLastCommand) {
            var d = new Date(localLastCommandAt);
            var hh = ('0' + d.getHours()).slice(-2);
            var mm = ('0' + d.getMinutes()).slice(-2);
            var ss = ('0' + d.getSeconds()).slice(-2);
            var prefix = localLastCommandOk ? localText('最近调用') : localText('最近调用失败');
            var line = prefix + ': ' + localLastCommand + ' (' + hh + ':' + mm + ':' + ss + ')';
            if (!localLastCommandOk && localLastCommandError) line += ' - ' + localLastCommandError;
            parts.push(line);
        } else {
            parts.push(socketOpen() ? localText('等待 AI 调用') : localText('连接后等待 AI 调用'));
        }
        if (localCommandCount > 0) parts.push(localText('已响应 AI 调用') + ': ' + localCommandCount);
        return parts.join(' · ');
    }

    function refreshLocalControls() {
        if (!localControls) return;
        var connected = socketOpen();
        var connecting = !!(socketMode && ws && ws.readyState === 0);
        var reconnecting = !!(active && socketMode && !connected && !connecting);
        if (connected) setLocalStatusText('已连接本地 MCP');
        else if (connecting) setLocalStatusText('正在连接本地 MCP…');
        else if (reconnecting) setLocalStatusText('连接已断开，正在重连…');
        else setLocalStatusText('未连接');
        setLocalDetail(localDetailText());
        var showDisconnect = !!(active && socketMode);
        if (localControls.connect) {
            var connectDisplay = connected ? 'none' : '';
            if (localControls.connect.style.display !== connectDisplay) localControls.connect.style.display = connectDisplay;
        }
        if (localControls.disconnect) {
            var disconnectDisplay = showDisconnect ? '' : 'none';
            if (localControls.disconnect.style.display !== disconnectDisplay) localControls.disconnect.style.display = disconnectDisplay;
        }
    }

    function connectLocal() {
        if (socketOpen()) return;
        setLocalMessage('');
        try {
            startSocket(resolveLocalWsUrl(), wsToken);
        } catch (e) {
            lastError = (e && e.message) ? e.message : String(e);
        }
        refreshLocalControls();
        if (localConnectTimer) clearTimeout(localConnectTimer);
        localConnectTimer = setTimeout(function () {
            localConnectTimer = null;
            if (socketOpen()) return;
            setLocalMessage('连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。');
            refreshLocalControls();
        }, 3500);
    }

    function disconnectLocal() {
        stop();
        if (localConnectTimer) { clearTimeout(localConnectTimer); localConnectTimer = null; }
        setLocalMessage('');
        refreshLocalControls();
    }

    function bindLocalControls() {
        if (localControls || typeof document === 'undefined') return false;
        var connectBtn = document.getElementById('settings-mcp-connect-btn');
        var disconnectBtn = document.getElementById('settings-mcp-disconnect-btn');
        var status = document.getElementById('settings-mcp-status');
        if (!connectBtn || !status) return false;
        localControls = {
            connect: connectBtn,
            disconnect: disconnectBtn,
            status: status,
            detail: document.getElementById('settings-mcp-detail'),
            message: document.getElementById('settings-mcp-message'),
            messageRow: document.getElementById('settings-mcp-message-row')
        };
        localClickHandler = connectLocal;
        localDisconnectHandler = disconnectLocal;
        connectBtn.addEventListener('click', localClickHandler);
        if (disconnectBtn) disconnectBtn.addEventListener('click', localDisconnectHandler);
        // 按钮文字经 i18nText 设置, 其它语言下正确显示
        var connectLabel = localText('连接本地 MCP');
        if (connectBtn.textContent !== connectLabel) connectBtn.textContent = connectLabel;
        if (disconnectBtn) {
            var disconnectLabel = localText('断开连接');
            if (disconnectBtn.textContent !== disconnectLabel) disconnectBtn.textContent = disconnectLabel;
        }
        localLastText = '';
        localLastDetail = '';
        refreshLocalControls();
        if (localStatusTimer) clearInterval(localStatusTimer);
        localStatusTimer = setInterval(refreshLocalControls, 500);
        if (hasLocalFlag()) {
            setTimeout(function () {
                if (localControls && !socketOpen() && !(socketMode && ws && ws.readyState === 0)) connectLocal();
            }, 600);
        }
        return true;
    }

    // 设置弹窗由 Vue 渲染, 可能晚于 main.js 初始化: 轮询等待控件出现后绑定
    function mountLocalButton() {
        if (bindLocalControls()) return;
        if (localBindTimer) return;
        var tries = 0;
        localBindTimer = setInterval(function () {
            tries++;
            if (bindLocalControls()) {
                clearInterval(localBindTimer);
                localBindTimer = null;
            } else if (tries > 200) {
                clearInterval(localBindTimer);
                localBindTimer = null;
            }
        }, 300);
    }

    function unmountLocalButton() {
        if (localBindTimer) { clearInterval(localBindTimer); localBindTimer = null; }
        if (localStatusTimer) { clearInterval(localStatusTimer); localStatusTimer = null; }
        if (localConnectTimer) { clearTimeout(localConnectTimer); localConnectTimer = null; }
        if (localControls) {
            if (localControls.connect) localControls.connect.removeEventListener('click', localClickHandler);
            if (localControls.disconnect) localControls.disconnect.removeEventListener('click', localDisconnectHandler);
        }
        localControls = null;
    }

    N.mcpBridge = {
        start: start,
        stop: stop,
        startSocket: startSocket,
        mountLocalButton: mountLocalButton,
        unmountLocalButton: unmountLocalButton,
        isActive: function () { return active; },
        isSocket: function () { return active && socketMode; },
        socketOpen: socketOpen,
        lastError: function () { return lastError; },
        debugState: function () {
            return {
                active: active, socketMode: socketMode,
                wsState: ws ? ws.readyState : -1,
                lastPongAgo: lastPongAt ? (Date.now() - lastPongAt) : -1,
                retryPending: !!retryTimer, retryDelay: retryDelay,
                hasFlag: hasLocalFlag(), lastError: lastError,
                serverId: wsServerId, pid: wsPid,
                httpLastOkAgo: httpLastOkAt ? (Date.now() - httpLastOkAt) : -1
            };
        },
        execute: execute,
        commands: COMMANDS
    };
})(window.WebNBS = window.WebNBS || {});
