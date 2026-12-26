/**
 * Piano roll view: a full-height pitch/time editor embedded in the editor area.
 *
 * It reuses the existing SegmentWindow renderer (canvas, keyboard, velocity lane) through
 * its embedded mode. Two scopes share the renderer:
 *   - song: all notes in the project, colour by instrument;
 *   - segment: one segment from the segment timeline.
 * Edits are written back on every commit, so playback, undo snapshots and autosave see
 * the same data. Leaving the view composes/captures the segment model as needed.
 */
(function () {
    'use strict';

    var N = window.WebNBS;
    var Views = window.WebNBSViews;
    if (!N || !Views) return;

    var state = N.state;
    var root = null;
    var surface = null;
    var win = null;
    var scope = 'song';
    var origin = 'nbs';
    var segId = null;
    var currentTitle = '';
    var segSelect = null;
    var trackSelect = null;
    var instSelect = null;
    // 「只看当前乐器」: 默认打开, 关闭后所有乐器按当前乐器样式绘制与编辑
    var onlyCurrent = true;

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function t(text) {
        return window.WebNBSI18n && WebNBSI18n.translate ? WebNBSI18n.translate(text) : text;
    }

    function el(tag, cls, text) {
        var node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function hasSegments() {
        return !!(state.segments && state.segments.length);
    }

    function findSegment(id) {
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) {
            if (String(segs[i].id) === String(id)) return segs[i];
        }
        return null;
    }

    function firstSegmentId() {
        var segs = state.segments || [];
        return segs.length ? segs[0].id : null;
    }

    function laneNameOf(seg) {
        var lanes = state.segmentLanes || [];
        var lane = seg ? lanes[seg.lane] : null;
        return (lane && lane.name) ? lane.name : t('片段轨道');
    }

    // ---------- 文档构建 ----------
    function makeSongDoc() {
        var notes = state.notes || [];
        var list = [];
        var end = 64;
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            var rel = Math.max(0, Math.round(isNum(n.tick) ? n.tick : 0));
            list.push({
                rel: rel,
                layer: isNum(n.layer) ? n.layer : 0,
                instrument: n.instrument,
                key: n.key,
                velocity: n.velocity,
                pan: n.pan,
                pitch: n.pitch,
                __src: n
            });
            if (rel + 1 > end) end = rel + 1;
        }
        return { id: '__song__', name: t('整曲'), start: 0, end: end, notes: list, __base: notes, __baseSet: new Set(notes) };
    }

    function noteFromDoc(n, base, w) {
        return {
            tick: Math.max(0, Math.round((n.rel || 0) + (base || 0))),
            layer: isNum(n.layer) ? n.layer : (isNum(w.currentLayer) ? w.currentLayer : 0),
            instrument: isNum(n.instrument) ? n.instrument : (w.currentInstrument || 0),
            key: isNum(n.key) ? n.key : 0,
            velocity: isNum(n.velocity) ? n.velocity : 100,
            pan: isNum(n.pan) ? n.pan : 50,
            pitch: isNum(n.pitch) ? n.pitch : 0
        };
    }

    function writeNote(dst, src, base) {
        dst.tick = Math.max(0, Math.round((src.rel || 0) + (base || 0)));
        dst.layer = isNum(src.layer) ? src.layer : 0;
        dst.instrument = isNum(src.instrument) ? src.instrument : 0;
        dst.key = isNum(src.key) ? src.key : 0;
        dst.velocity = isNum(src.velocity) ? src.velocity : 100;
        dst.pan = isNum(src.pan) ? src.pan : 50;
        dst.pitch = isNum(src.pitch) ? src.pitch : 0;
    }

    // 歌曲范围: 把视图音符写回 state.notes, 保留原对象引用
    function commitSong(w) {
        var doc = w && w.seg;
        if (!doc) return;
        // 打开文件/切换标签页会整体替换 state.notes: 以新数组为准, 不把旧文档写回去
        if (doc.__base && state.notes !== doc.__base) {
            resyncSong(w);
            return;
        }
        var known = new Set(state.notes || []);
        var live = new Set();
        var born = [];
        for (var i = 0; i < doc.notes.length; i++) {
            var n = doc.notes[i];
            var src = n.__src;
            if (src && known.has(src)) {
                writeNote(src, n, doc.start);
                live.add(src);
            } else {
                var nt = noteFromDoc(n, doc.start, w);
                n.__src = nt;
                born.push(nt);
            }
        }
        // 保留外部在视图打开期间新增的音符 (录制等), 只删除文档里被删掉的
        var out = (state.notes || []).filter(function (n) {
            return live.has(n) || !doc.__baseSet.has(n);
        });
        for (var b = 0; b < born.length; b++) out.push(born[b]);
        // 原地替换, 保持 state.notes 的数组引用
        state.notes.length = 0;
        for (var o = 0; o < out.length; o++) state.notes.push(out[o]);
        N.buildNoteIndex(state.notes);
        if (N.updateNoteCount) N.updateNoteCount();
        if (N.updateProgressUI) N.updateProgressUI();
    }

    // 撤销/重做会替换 state.notes: 重新生成文档, 保留当前视口
    function resyncSong(w) {
        if (!w || scope !== 'song') return;
        var doc = makeSongDoc();
        w.seg = doc;
        w.segId = doc.id;
        w.selection = [];
        w._ver++;
        w._zMap = null;
        if (w.ensureAxisCoversNotes) w.ensureAxisCoversNotes();
        w.invalidate(true);
        w.syncTexts();
        refreshSelectors();
    }

    function handleResync(w) {
        if (scope === 'song') resyncSong(w);
        else refreshSelectors();
    }

    function handleWinClose(w) {
        if (w === win) win = null;
    }

    // ---------- 视图工具栏 ----------
    function buildRoot() {
        // 复用同一个工具栏, 避免每次进入都重建自定义下拉框 (其 document 监听与定时器不可回收)
        if (root && root.parentNode) {
            root.style.display = '';
            updateLabels();
            return true;
        }
        root = el('div', 'prv');
        root.id = 'piano-roll-view';
        root.innerHTML =
            '<div class="prv-bar">' +
                '<button type="button" class="prv-btn" data-act="back" title="返回">' +
                    '<i class="fa-solid fa-arrow-left"></i></button>' +
                '<span class="prv-name"><i class="fa-solid fa-piano-keyboard"></i>' +
                    '<span data-role="title"></span></span>' +
                '<div class="prv-scope">' +
                    '<button type="button" data-scope="song" class="active"></button>' +
                    '<button type="button" data-scope="segment"></button>' +
                '</div>' +
                '<select class="prv-select" data-role="segment"></select>' +
                '<select class="prv-select" data-role="track"></select>' +
                '<select class="prv-select" data-role="instrument"></select>' +
                '<button type="button" class="prv-btn prv-filter active" data-act="only-current"' +
                    ' title="只看当前乐器" aria-pressed="true">' +
                    '<i class="fa-solid fa-filter"></i></button>' +
                '<span class="prv-spacer"></span>' +
                '<button type="button" class="prv-btn prv-close" data-act="close" title="关闭">' +
                    '<i class="fa-solid fa-xmark"></i></button>' +
            '</div>' +
            '<div class="prv-surface"></div>';
        // 三个视图同级: 钢琴窗占据编辑区, 不再覆盖在 NBS/片段画布上
        var host = document.getElementById('main-content');
        if (!host) return false;
        var statusBar = document.getElementById('status-bar');
        host.insertBefore(root, statusBar && statusBar.parentNode === host ? statusBar : null);
        surface = root.querySelector('.prv-surface');
        segSelect = root.querySelector('[data-role="segment"]');
        trackSelect = root.querySelector('[data-role="track"]');
        instSelect = root.querySelector('[data-role="instrument"]');
        // 项目使用自定义下拉框替换原生 select: 先同步转换, 显隐时才能控制到可见的包裹层
        if (window.CustomDropdown && CustomDropdown.convert) {
            CustomDropdown.convert(segSelect);
            CustomDropdown.convert(trackSelect);
            CustomDropdown.convert(instSelect);
        }

        root.addEventListener('click', function (e) {
            var act = e.target.closest ? e.target.closest('[data-act]') : null;
            if (act) {
                var a = act.getAttribute('data-act');
                if (a === 'back' || a === 'close') exitToOrigin();
                else if (a === 'only-current') setOnlyCurrent(!onlyCurrent);
                return;
            }
            var sb = e.target.closest ? e.target.closest('[data-scope]') : null;
            if (sb) setScope(sb.getAttribute('data-scope'));
        });
        segSelect.addEventListener('change', function () {
            if (this.value) openSegmentById(this.value);
        });
        trackSelect.addEventListener('change', function () {
            if (win) win.currentLayer = parseInt(this.value, 10) || 0;
        });
        instSelect.addEventListener('change', function () {
            applyViewInstrument(parseInt(this.value, 10) || 0);
        });
        updateLabels();
        return true;
    }

    // 原生 select 会被 custom_dropdown.js 包进 .cdd-wrap 并隐藏, 显隐必须作用在包裹层
    function setSelectVisible(sel, visible) {
        if (!sel) return;
        var wrap = (sel.parentNode && sel.parentNode.classList
            && sel.parentNode.classList.contains('cdd-wrap')) ? sel.parentNode : null;
        if (wrap) wrap.style.display = visible ? '' : 'none';
        else sel.style.display = visible ? '' : 'none';
    }

    function hideRoot() {
        if (root) root.style.display = 'none';
    }

    function updateLabels() {
        if (!root) return;
        var title = root.querySelector('[data-role="title"]');
        if (title) title.textContent = t('钢琴窗');
        var btns = root.querySelectorAll('[data-scope]');
        for (var i = 0; i < btns.length; i++) {
            var s = btns[i].getAttribute('data-scope');
            btns[i].textContent = t(s === 'song' ? '整曲' : '片段');
        }
        var back = root.querySelector('[data-act="back"]');
        if (back) back.setAttribute('title', t('返回'));
        var close = root.querySelector('[data-act="close"]');
        if (close) close.setAttribute('title', t('关闭'));
        if (segSelect) segSelect.setAttribute('title', t('选择片段'));
        if (trackSelect) trackSelect.setAttribute('title', t('选择轨道'));
        if (instSelect) instSelect.setAttribute('title', t('选择乐器'));
        updateToggleUI();
        updateTitleForScope();
    }

    function updateTitleForScope() {
        if (scope === 'song') {
            currentTitle = t('整曲');
        } else {
            var seg = findSegment(segId);
            currentTitle = seg ? laneNameOf(seg) : t('片段轨道');
        }
        if (win) {
            win.customTitle = currentTitle;
            win.syncTexts();
        }
    }

    function populateSegments() {
        if (!segSelect) return;
        segSelect.innerHTML = '';
        var segs = state.segments || [];
        if (!segs.length) {
            segSelect.appendChild(el('option', '', t('无片段')));
            segSelect.disabled = true;
            return;
        }
        segSelect.disabled = false;
        for (var i = 0; i < segs.length; i++) {
            var s = segs[i];
            var label = laneNameOf(s) + ' · ' + (s.name || (Math.floor(s.start) + '-' + Math.floor(s.end)));
            var opt = el('option', '', label);
            opt.value = String(s.id);
            segSelect.appendChild(opt);
        }
        if (segId !== null && findSegment(segId)) segSelect.value = String(segId);
    }

    // 顶部选择器是视图的编辑音色: 与底部状态栏共用同一个全局当前音色
    function applyViewInstrument(inst) {
        if (win) win.focusInstrument(inst);
        if (N.setCurrentInstrument) {
            N.setCurrentInstrument(inst, 'piano');
        } else {
            state.currentInstrument = inst;
            if (state.pianoRoll && state.pianoRoll.setInstrument) state.pianoRoll.setInstrument(inst);
            if (N.updateInstrumentSelectorUI) N.updateInstrumentSelectorUI();
        }
        if (instSelect) instSelect.value = String(inst);
        syncPlaybackFilter();
    }

    // 「只看当前乐器」开关: 只影响钢琴窗的绘制与命中, 不改歌曲数据
    function setOnlyCurrent(on) {
        onlyCurrent = !!on;
        if (win) win.setOnlyCurrent(onlyCurrent);
        updateToggleUI();
        syncPlaybackFilter();
    }

    // 只看当前乐器时只放范围内的音符: 闸门直接取自窗口模型, 不在视图里重算
    function syncPlaybackFilter() {
        if (!window.AudioEngine || !AudioEngine.setInstrumentFilter) return;
        AudioEngine.setInstrumentFilter(win && win.scopeInstrument ? win.scopeInstrument() : null);
    }

    function updateToggleUI() {
        if (!root) return;
        var btn = root.querySelector('[data-act="only-current"]');
        if (!btn) return;
        btn.classList.toggle('active', onlyCurrent);
        btn.setAttribute('aria-pressed', onlyCurrent ? 'true' : 'false');
        btn.setAttribute('title', t(onlyCurrent ? '只看当前乐器' : '显示所有乐器'));
    }

    function populateInstruments() {
        if (!instSelect) return;
        instSelect.innerHTML = '';
        var names = N.INSTRUMENT_NAMES || [];
        var count = Math.max(20, names.length);
        for (var i = 0; i < count; i++) {
            var opt = el('option', '', N.getInstName ? N.getInstName(i) : ('Instrument ' + i));
            opt.value = String(i);
            instSelect.appendChild(opt);
        }
        var customs = (window.CustomInstruments && CustomInstruments.list) ? CustomInstruments.list() : [];
        for (var c = 0; c < customs.length; c++) {
            if (!customs[c] || !isNum(customs[c].instrument)) continue;
            var co = el('option', '', customs[c].name || ('Instrument ' + customs[c].instrument));
            co.value = String(customs[c].instrument);
            instSelect.appendChild(co);
        }
        var cur = isNum(state.currentInstrument) ? state.currentInstrument : 0;
        instSelect.value = String(cur);
    }

    function populateTracks() {
        if (!trackSelect) return;
        trackSelect.innerHTML = '';
        var selected = null;
        if (scope === 'song') {
            var layers = (state.song && state.song.layers) || [];
            var count = Math.max(layers.length, (state.pianoRoll && state.pianoRoll.trackCount) || 0, 1);
            for (var i = 0; i < count; i++) {
                var name = (layers[i] && layers[i].name) ? layers[i].name : ('Layer ' + (i + 1));
                var opt = el('option', '', (i + 1) + ' · ' + name);
                opt.value = String(i);
                trackSelect.appendChild(opt);
            }
            selected = win && isNum(win.currentLayer) ? win.currentLayer : 0;
            if (selected >= count) selected = count - 1;
        } else {
            var seg = findSegment(segId);
            var seen = {};
            var list = [];
            var notes = (seg && seg.notes) || [];
            for (var n = 0; n < notes.length; n++) {
                var L = isNum(notes[n].layer) ? notes[n].layer : 0;
                if (!seen[L]) { seen[L] = true; list.push(L); }
            }
            list.sort(function (a, b) { return a - b; });
            if (!list.length) list.push(0);
            for (var k = 0; k < list.length; k++) {
                var to = el('option', '', t('层') + ' ' + list[k]);
                to.value = String(list[k]);
                trackSelect.appendChild(to);
            }
            selected = win && isNum(win.currentLayer) ? win.currentLayer : list[0];
            if (list.indexOf(selected) < 0) selected = list[0];
        }
        if (win) win.currentLayer = selected;
        trackSelect.value = String(selected);
    }

    function refreshSelectors() {
        if (!root) return;
        populateSegments();
        populateTracks();
        populateInstruments();
        var btns = root.querySelectorAll('[data-scope]');
        for (var i = 0; i < btns.length; i++) {
            var s = btns[i].getAttribute('data-scope');
            btns[i].classList.toggle('active', s === scope);
            if (s === 'segment') btns[i].disabled = !hasSegments();
        }
        setSelectVisible(segSelect, scope === 'segment');
        updateTitleForScope();
        // 片段选择器显隐会改变工具栏换行/高度, 下一帧重新贴合舞台尺寸
        if (win) {
            win.needLayout = true;
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(function () { if (win) win.autoFit(true); });
            } else {
                win.autoFit(true);
            }
        }
    }

    // ---------- 打开文档 ----------
    function destroyWin() {
        var w = win;
        win = null;
        if (w) w.destroy();
    }

    function createWin(lane, seg, title) {
        if (!surface || !window.SegmentPianoWindow || !SegmentPianoWindow.createEmbedded) return null;
        destroyWin();
        var w = SegmentPianoWindow.createEmbedded(lane, seg, {
            scope: scope,
            absolute: true,
            instrument: isNum(state.currentInstrument) ? state.currentInstrument : 0,
            filterInstrument: isNum(state.currentInstrument) ? state.currentInstrument : 0,
            container: surface,
            title: title,
            onlyCurrent: onlyCurrent,
            onCommit: scope === 'song' ? commitSong : null,
            onResync: handleResync,
            onClose: handleWinClose
        });
        win = w;
        if (scope === 'segment') {
            var notes = (seg && seg.notes) || [];
            w.currentLayer = notes.length && isNum(notes[0].layer) ? notes[0].layer : 0;
            // 默认层优先取该片段轨道拥有的 NBS 轨道层, 新建音符不会落到别的片段轨道
            var segLane = (seg && state.segmentLanes) ? state.segmentLanes[seg.lane] : null;
            var laneOwned = (segLane && window.WebNBS && WebNBS.segmentLaneOwnedLayers)
                ? WebNBS.segmentLaneOwnedLayers(segLane, seg.lane) : [];
            if (laneOwned && laneOwned.length) {
                if (notes.length && isNum(notes[0].layer) && laneOwned.indexOf(notes[0].layer) >= 0) {
                    w.currentLayer = notes[0].layer;
                } else {
                    w.currentLayer = laneOwned[0];
                }
            }
        }
        w.focus();
        // 新建的嵌入式窗口由视图接管循环: 选择器切换片段时也保持重绘
        resume();
        return w;
    }

    function openSong() {
        scope = 'song';
        segId = null;
        currentTitle = t('整曲');
        createWin({ id: '__song__', name: currentTitle }, makeSongDoc(), currentTitle);
        refreshSelectors();
    }

    function openSegmentById(id) {
        var seg = findSegment(id);
        if (!seg) return false;
        if (win) win.commitEdit();
        scope = 'segment';
        segId = seg.id;
        currentTitle = laneNameOf(seg);
        var laneCfg = (state.segmentLanes || [])[seg.lane] || { id: seg.lane, name: currentTitle };
        createWin(laneCfg, seg, currentTitle);
        refreshSelectors();
        return true;
    }

    function setScope(next) {
        next = next === 'segment' ? 'segment' : 'song';
        if (next === scope) return;
        if (next === 'segment' && !hasSegments()) return;
        if (win) win.commitEdit();
        if (next === 'song') {
            if (scope === 'segment') {
                destroyWin();
                N.segmentCompose();
                N.state.pianoRoll.setNotes(state.notes);
                N.rebuildFromNotes();
            }
            openSong();
        } else {
            if (scope === 'song') {
                destroyWin();
                N.segmentCaptureFromSong();
                N.segmentSync();
            }
            var target = segId && findSegment(segId) ? segId : firstSegmentId();
            if (target === null || target === undefined) return;
            openSegmentById(target);
        }
    }

    function exitToOrigin() {
        var target = origin === 'segment' ? 'segment' : 'nbs';
        Views.switchTo(target, { origin: 'piano' });
    }

    // ---------- 视图生命周期 ----------
    // 暂停内嵌窗口的渲染循环
    //
    // 设计: 循环只服务可见视图; 挂起时停帧并保留窗口实例与画布,
    // resume 只恢复重绘, 播放进度由全局时间线决定, 不重建布局。
    // 契约: 窗口不存在或循环未运行时调用安全, 可重复调用。
    function suspend() {
        if (!win) return;
        win.stopLoop();
    }

    // 恢复内嵌窗口的渲染循环
    //
    // 设计: 与 suspend 对称; enter/reenter、视图切换与标签页恢复都走这里。
    // 契约: 窗口不存在时忽略; 已运行时 startLoop 自身幂等, 不会叠加多条 RAF 链。
    function resume() {
        // 标签页隐藏时不启动, 等 visibilitychange 恢复, 避免后台空转
        if (!win || document.hidden) return;
        win.startLoop();
    }

    function enter(opts) {
        opts = opts || {};
        origin = opts.origin || opts.from || 'nbs';
        scope = opts.scope === 'segment' ? 'segment' : 'song';
        segId = opts.segId !== undefined && opts.segId !== null ? opts.segId : null;
        if (!buildRoot()) return;
        if (scope === 'segment') {
            if (!hasSegments()) {
                scope = 'song';
            } else if (!findSegment(segId)) {
                segId = firstSegmentId();
            }
        }
        if (scope === 'song') openSong();
        else openSegmentById(segId);
        refreshSelectors();
        syncPlaybackFilter();
        resume();
    }

    function reenter(opts) {
        opts = opts || {};
        if (opts.scope && opts.scope !== scope) {
            setScope(opts.scope);
        } else if (scope === 'segment' && opts.segId !== undefined && opts.segId !== null
                && String(opts.segId) !== String(segId)) {
            openSegmentById(opts.segId);
        } else {
            if (win) {
                win.refresh();
                win.syncTexts();
            }
            refreshSelectors();
        }
        resume();
    }

    function exit(opts) {
        var to = opts && opts.to;
        // 先停循环与本地试听进度, 再提交数据/销毁窗口, 避免离开瞬间再绘一帧
        suspend();
        if (win) win.commitEdit();
        if (scope === 'song') {
            if (to === 'segment') {
                N.segmentCaptureFromSong();
                N.segmentSync();
            } else {
                N.rebuildFromNotes();
            }
        } else if (to !== 'segment') {
            N.segmentCompose();
            N.state.pianoRoll.setNotes(state.notes);
            N.rebuildFromNotes();
        }
        destroyWin();
        hideRoot();
        if (window.AudioEngine && AudioEngine.setInstrumentFilter) AudioEngine.setInstrumentFilter(null);
    }

    // 底部状态栏改音色时, 视图内的编辑音色与音域底色同步跟随
    document.addEventListener('webnbs:instrumentchange', function (e) {
        if (!win || !e.detail || e.detail.source === 'piano') return;
        var inst = e.detail.instrument;
        if (win.focusInstrument) win.focusInstrument(inst);
        else {
            win.currentInstrument = inst;
            win.filterInstrument = inst;
            win.selection = [];
            win.invalidate(true);
        }
        if (instSelect) instSelect.value = String(inst);
        syncPlaybackFilter();
    });

    document.addEventListener('webnbs:languagechange', function () {
        if (!root) return;
        updateLabels();
        refreshSelectors();
    });

    Views.register('piano', {
        enter: enter,
        reenter: reenter,
        exit: exit,
        suspend: suspend,
        resume: resume,
        // Home: 当前乐器范围内的音符铺满画面
        fit: function () { return !!(win && win.fitToNotes && win.fitToNotes()); },
        scope: function () { return scope; }
    });
})();
