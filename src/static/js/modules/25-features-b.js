/* 25-features-b.js — MiauNoteBlock 功能模块
   来源: 原 main.js L12571-L13551; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function $() { return N.$.apply(this, arguments); }
    function applySubstituteToNote() { return N.applySubstituteToNote.apply(this, arguments); }
    function buildNoteIndex() { return N.buildNoteIndex.apply(this, arguments); }
    function getKeyboardLabelForNbsKey() { return N.getKeyboardLabelForNbsKey.apply(this, arguments); }
    function getNbsKeyDisplayLabel() { return N.getNbsKeyDisplayLabel.apply(this, arguments); }
    function getNbsKeyOctave() { return N.getNbsKeyOctave.apply(this, arguments); }
    function i18nText() { return N.i18nText.apply(this, arguments); }
    function loadSubstituteConfig() { return N.loadSubstituteConfig.apply(this, arguments); }
    function markDirty() { return N.markDirty.apply(this, arguments); }
    function nbsKeyToMidiNote() { return N.nbsKeyToMidiNote.apply(this, arguments); }
    function openSubstituteSettings() { return N.openSubstituteSettings.apply(this, arguments); }
    function pushUndo() { return N.pushUndo.apply(this, arguments); }
    function saveNumpadRangeSettings() { return N.saveNumpadRangeSettings.apply(this, arguments); }
    function saveSubstituteConfig() { return N.saveSubstituteConfig.apply(this, arguments); }
    function showAppAlert() { return N.showAppAlert.apply(this, arguments); }
    function updateNoteCount() { return N.updateNoteCount.apply(this, arguments); }
    function updatePianoKeyboardHighlight() { return N.updatePianoKeyboardHighlight.apply(this, arguments); }
    function updateProgressUI() { return N.updateProgressUI.apply(this, arguments); }
    function updateTrackPanelUI() { return N.updateTrackPanelUI.apply(this, arguments); }

    function showSustainFillAlert(message, title) {
        showAppAlert(message, {title: title || '延音填充', icon: 'fa-solid fa-circle-info', okText: '知道了'});
    }

    // ---- 带音量延音: 两条取音量路径 ----
    // 按音色 SF2 包络取「距起音 elapsedMs 毫秒」处的音量。
    // 音色映射与 MIDI 导入一致 (getSustainProfileForInstrument), 按绝对时间取包络,
    // 避免把不同长度的延音组统一拉伸到整段包络造成衰减偏差。
    function timbreSustainVelocity(inst, startVel, elapsedMs) {
        var C = window.NBSClient;
        if (!C || !C.getSustainProfileForInstrument || !C.sf2SustainGainAt) return startVel;
        var prof = C.getSustainProfileForInstrument(inst);
        var gain = C.sf2SustainGainAt(prof, Math.max(0, elapsedMs || 0));
        return Math.max(1, Math.min(100, Math.round(startVel * Math.max(0, Math.min(1, gain)))));
    }

    // 自定义淡出曲线
    function easeValue(type, p) {
        p = Math.max(0, Math.min(1, p));
        if (type === 'easeIn') return p * p;
        if (type === 'easeOut') return 1 - (1 - p) * (1 - p);
        if (type === 'quadIn') return p * p * p;
        if (type === 'quadOut') return 1 - Math.pow(1 - p, 3);
        return p;
    }

    // 第 idx 个延音音符 (共 total 个) 的音量
    // elapsedMs: 该延音音符距本组起音音符的时间 (毫秒), 音色模式据此取包络
    function sustainFillVelocity(baseVel, idx, total, mode, minVel, easeType, instrument, elapsedMs) {
        if (mode === 'timbre') {
            return timbreSustainVelocity(instrument, baseVel, elapsedMs);
        }
        if (mode === 'custom') {
            var r = total > 1 ? idx / (total - 1) : 1;
            var v = Math.round(baseVel - (baseVel - minVel) * easeValue(easeType, r));
            return Math.max(1, Math.min(100, v));
        }
        return baseVel;
    }

    // 实际执行延音填充
    // opts: { interval 音符间隔, gap 延音间隔, volumeMode off/custom/timbre, minVelocity 最小音量, ease 淡出曲线 }
    // 每行在相邻原音符之间用前一个音符的音调/音色填充, 末尾与下一个音符之间留 gap 个空位。
    function applySustainFill(opts) {
        if (typeof opts === 'number') opts = { interval: opts };
        opts = opts || {};
        var interval = Math.max(0, parseInt(opts.interval, 10) || 0);
        var gap = Math.max(0, parseInt(opts.gap, 10) || 0);
        // 兼容旧的 fade 开关: 没有 volumeMode 时按 fade 推导
        var volumeMode = (opts.volumeMode === 'custom' || opts.volumeMode === 'timbre')
            ? opts.volumeMode : (opts.fade ? 'custom' : 'off');
        var easeType = opts.ease || 'linear';
        var minVel = Math.max(0, Math.min(100,
            opts.minVelocity === undefined ? 30 : (parseInt(opts.minVelocity, 10) || 0)));

        if (!state.pianoRoll) return;
        var notes = state.pianoRoll.getNotes();
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || selected.length < 2) {
            showSustainFillAlert('未选中有效音符');
            return;
        }

        pushUndo();

        // 按 layer 分组, 每组内按 tick 排序
        var byLayer = {};
        for (var i = 0; i < selected.length; i++) {
            var n = selected[i];
            if (!byLayer[n.layer]) byLayer[n.layer] = [];
            byLayer[n.layer].push(n);
        }
        for (var L in byLayer) {
            byLayer[L].sort(function(a, b) { return a.tick - b.tick; });
        }

        // 建立已有音符位置映射, 避免覆盖
        var noteMap = {};
        function mapKey(t, l) { return t + ':' + l; }
        for (var i = 0; i < notes.length; i++) {
            noteMap[mapKey(notes[i].tick, notes[i].layer)] = true;
        }

        var addedCount = 0;
        var step = 1 + interval;
        // 1 tick 的毫秒数 (NBS tempo 单位: tick/秒), 用于按绝对时间取音色包络
        var msPerTick = 1000 / Math.max(1, Number(state.tempo) || 20);

        for (var layerId in byLayer) {
            var list = byLayer[layerId];
            var layerNum = parseInt(layerId);

            // 在相邻原音符之间填充, 末尾留出 gap
            for (var idx = 0; idx < list.length - 1; idx++) {
                var a = list[idx];
                var b = list[idx + 1];
                var start = a.tick + step;
                var limit = b.tick - gap;
                if (limit <= start) continue;
                var count = Math.ceil((limit - start) / step);
                var vi = 0;
                for (var t = start; t < limit; t += step) {
                    var k = mapKey(t, layerNum);
                    if (!noteMap[k]) {
                        var baseVel = a.velocity === undefined ? 100 : a.velocity;
                        var vel = sustainFillVelocity(baseVel, vi, count, volumeMode, minVel, easeType,
                            a.instrument, (t - a.tick) * msPerTick);
                        notes.push({
                            tick: t,
                            layer: layerNum,
                            instrument: a.instrument,
                            key: a.key,
                            velocity: vel,
                            pan: a.pan,
                            pitch: a.pitch
                        });
                        noteMap[k] = true;
                        addedCount++;
                    }
                    vi++;
                }
            }

            // 最后一个音符向后延长 4 个 tick (同样按音量模式收尾)
            // 总数按本段实际触发点统计, 不能复用上一段的 count (那是别的音符的淡出比例)
            var last = list[list.length - 1];
            var t = last.tick + step;
            var endTick = last.tick + 4;
            var extendTotal = 0;
            for (var tt = t; tt <= endTick; tt += step) extendTotal++;
            var extendIdx = 0;
            var lastBaseVel = last.velocity === undefined ? 100 : last.velocity;
            while (t <= endTick) {
                var k = mapKey(t, layerNum);
                if (!noteMap[k]) {
                    notes.push({
                        tick: t,
                        layer: layerNum,
                        instrument: last.instrument,
                        key: last.key,
                        velocity: sustainFillVelocity(lastBaseVel, extendIdx, Math.max(1, extendTotal),
                            volumeMode, minVel, easeType, last.instrument, (t - last.tick) * msPerTick),
                        pan: last.pan,
                        pitch: last.pitch
                    });
                    noteMap[k] = true;
                    addedCount++;
                }
                extendIdx++;
                t += step;
            }
        }

        // 应用回 piano roll
        N.setDocumentNotes(notes);
        updateProgressUI();
        updateNoteCount();
        state.pianoRoll.render();

        if (addedCount === 0) {
            showSustainFillAlert('没有添加任何音符 (可能选中区间已满)');
        } else {
            console.log('[Sustain Fill] 间隔=' + interval + ', 填充了 ' + addedCount + ' 个音符');
        }
    }

    // ============ 颤音 (Vibrato) ============
    // 在原音符之后按固定间隔生成延续音符, 用 NBS 的 pitch (音分) 字段做上下交替偏移.
    // opts: { step 每步间隔 tick, depth 偏移音分, length 颤音总长度 tick }
    function applyVibrato(opts) {
        opts = opts || {};
        if (!state.pianoRoll) return;
        var step = Math.max(1, Math.min(16, parseInt(opts.step, 10) || 1));
        var depth = Math.max(1, Math.min(100, parseInt(opts.depth, 10) || 40));
        var length = Math.max(2, Math.min(64, parseInt(opts.length, 10) || 8));
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || !selected.length) {
            showSustainFillAlert(i18nText('请先框选至少 1 个音符，再使用颤音。'), i18nText('颤音'));
            return;
        }

        pushUndo();
        var notes = state.pianoRoll.getNotes();
        var noteMap = {};
        function mapKey(t, l) { return t + ':' + l; }
        for (var i = 0; i < notes.length; i++) {
            noteMap[mapKey(notes[i].tick, notes[i].layer)] = true;
        }

        var addedCount = 0;
        for (var s = 0; s < selected.length; s++) {
            var src = selected[s];
            // 同一轨道上紧邻的下一个选定音符作为边界, 避免延续音符覆盖到后面的音符
            var nextTick = Infinity;
            for (var n2 = 0; n2 < selected.length; n2++) {
                var other = selected[n2];
                if (other !== src && other.layer === src.layer && other.tick > src.tick && other.tick < nextTick) {
                    nextTick = other.tick;
                }
            }
            var limit = Math.min(src.tick + length, nextTick - 1);
            var basePitch = isFinite(src.pitch) ? src.pitch : 0;
            var baseVel = src.velocity === undefined ? 100 : src.velocity;
            var srcPan = isFinite(src.pan) ? src.pan : 50;
            var idx = 1;
            for (var t = src.tick + step; t <= limit; t += step, idx++) {
                var k = mapKey(t, src.layer);
                if (noteMap[k]) continue;
                notes.push({
                    tick: t,
                    layer: src.layer,
                    instrument: src.instrument,
                    key: src.key,
                    velocity: baseVel,
                    pan: srcPan,
                    pitch: basePitch + (idx % 2 === 1 ? depth : -depth)
                });
                noteMap[k] = true;
                addedCount++;
            }
        }

        N.setDocumentNotes(notes);
        buildNoteIndex(state.notes);
        updateProgressUI();
        updateNoteCount();
        state.pianoRoll.render();
        if (addedCount === 0) {
            showSustainFillAlert(i18nText('没有添加任何音符 (选中区域后方已被占用)'), i18nText('颤音'));
        }
    }

    function showVibratoDialog(anchor) {
        if (!state.pianoRoll) return;
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || !selected.length) {
            showSustainFillAlert(i18nText('请先框选至少 1 个音符，再使用颤音。'), i18nText('颤音'));
            return;
        }
        var existing = $('vibrato-popup');
        if (existing) existing.remove();

        var html = '<div class="popup active" id="vibrato-popup">'
            + '<div class="popup-content">'
            + '<div class="settings-header">'
            + '<i class="fa-solid fa-wave-square"></i>'
            + '<h4>颤音</h4>'
            + '<button class="settings-close-btn" id="vibrato-close-x" title="关闭">&times;</button>'
            + '</div>'
            + '<div class="settings-body dlg-body">'
            + '<div class="dlg-hint"><i class="fa-solid fa-circle-info"></i>'
            + '<span>已选择 ' + selected.length + ' 个音符 · 在原音符后生成音高上下交替的延续音符</span></div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">颤音间隔</span>'
            + '<div class="dlg-slider-row">'
            + '<input type="range" id="vibrato-step" class="dlg-slider" min="1" max="8" step="1" value="1">'
            + '<span class="dlg-slider-value" id="vibrato-step-value">1 tick</span>'
            + '</div>'
            + '</div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">颤音深度</span>'
            + '<div class="dlg-slider-row">'
            + '<input type="range" id="vibrato-depth" class="dlg-slider" min="5" max="100" step="5" value="40">'
            + '<span class="dlg-slider-value" id="vibrato-depth-value">±40</span>'
            + '</div>'
            + '</div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">颤音长度</span>'
            + '<div class="dlg-slider-row">'
            + '<input type="range" id="vibrato-length" class="dlg-slider" min="2" max="32" step="1" value="8">'
            + '<span class="dlg-slider-value" id="vibrato-length-value">8 tick</span>'
            + '</div>'
            + '<span class="dlg-footnote">每间隔生成一个音符，音高在 +深度 / -深度 之间交替 (单位: 音分)</span>'
            + '</div>'
            + '</div>'
            + '<div class="popup-actions">'
            + '<button class="popup-btn popup-btn-cancel" id="vibrato-cancel-btn">取消</button>'
            + '<button class="popup-btn popup-btn-primary" id="vibrato-ok-btn">应用</button>'
            + '</div>'
            + '</div></div>';

        var wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        document.body.appendChild(wrapper);
        if (anchor && N.floatPopupContent) N.floatPopupContent(wrapper, anchor);

        var stepEl = wrapper.querySelector('#vibrato-step');
        var depthEl = wrapper.querySelector('#vibrato-depth');
        var lengthEl = wrapper.querySelector('#vibrato-length');
        var stepVal = wrapper.querySelector('#vibrato-step-value');
        var depthVal = wrapper.querySelector('#vibrato-depth-value');
        var lengthVal = wrapper.querySelector('#vibrato-length-value');
        function sync() {
            stepVal.textContent = stepEl.value + ' tick';
            depthVal.textContent = '±' + depthEl.value;
            lengthVal.textContent = lengthEl.value + ' tick';
        }
        stepEl.addEventListener('input', sync);
        depthEl.addEventListener('input', sync);
        lengthEl.addEventListener('input', sync);

        function close() {
            var p = $('vibrato-popup');
            if (p) p.remove();
        }
        wrapper.querySelector('#vibrato-close-x').addEventListener('click', close);
        wrapper.querySelector('#vibrato-cancel-btn').addEventListener('click', close);
        wrapper.querySelector('#vibrato-ok-btn').addEventListener('click', function() {
            applyVibrato({
                step: parseInt(stepEl.value, 10),
                depth: parseInt(depthEl.value, 10),
                length: parseInt(lengthEl.value, 10)
            });
            close();
        });
        wrapper.addEventListener('click', function(e) {
            if (e.target === wrapper || e.target === wrapper.firstElementChild) close();
        });
        sync();
    }

    // 音符效果快捷键入口: 选中音符后按 Ctrl+Shift+1..5 可直接打开对应效果弹窗
    function runNoteEffectShortcut(key) {
        if (!state.pianoRoll) return;
        if (key === 'sustain-fill' && N.showSustainFillDialog) N.showSustainFillDialog();
        else if (key === 'clear-sustain' && N.showClearSustainDialog) N.showClearSustainDialog();
        else if (key === 'pitch-shift' && N.showPitchShiftDialog) N.showPitchShiftDialog();
        else if (key === 'arpeggio-tracks' && N.showArpeggioTracksDialog) N.showArpeggioTracksDialog();
        else if (key === 'vibrato') showVibratoDialog();
    }

    // ============ 清除延音 ============
    function showClearSustainDialog(anchor) {
        if (!state.pianoRoll) return;
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || selected.length === 0) {
            showSustainFillAlert(i18nText('请先框选至少 1 个音符，再使用清除延音。'), i18nText('清除延音'));
            return;
        }

        var existing = $('clear-sustain-popup');
        if (existing) existing.remove();

        var html = '<div class="popup active" id="clear-sustain-popup">'
            + '<div class="popup-content">'
            + '<div class="settings-header">'
            + '<i class="fa-solid fa-eraser"></i>'
            + '<h4>清除延音</h4>'
            + '<button class="settings-close-btn" id="clear-sustain-close-x" title="关闭">&times;</button>'
            + '</div>'
            + '<div class="settings-body dlg-body">'
            + '<div class="dlg-hint" title="按音轨处理选中的音符：把同一音轨里连续重复的音符截短，每组只保留指定长度的延音。">'
            + '<i class="fa-solid fa-circle-info"></i><span>截短同轨连续重复的音符，每组保留固定长度</span></div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">保留长度</span>'
            + '<div class="dlg-slider-row">'
            + '<input type="range" id="clear-sustain-keep" class="dlg-slider" min="1" max="64" step="1" value="2">'
            + '<input type="number" id="clear-sustain-keep-num" class="dlg-input dlg-num" min="1" max="512" step="1" value="2">'
            + '<span class="dlg-unit">个</span>'
            + '</div>'
            + '<div class="dlg-preset-row" id="clear-sustain-presets"></div>'
            + '<span class="dlg-footnote">每组连续延音只保留前 N 个音符，其余删除</span>'
            + '</div>'
            + '<div class="dlg-meter" id="clear-sustain-meter"></div>'
            + '</div>'
            + '<div class="popup-actions">'
            + '<button class="popup-btn popup-btn-cancel" id="clear-sustain-cancel-btn">取消</button>'
            + '<button class="popup-btn popup-btn-primary" id="clear-sustain-ok-btn">应用</button>'
            + '</div>'
            + '</div>'
            + '</div>';

        var wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        document.body.appendChild(wrapper);
        if (anchor && N.floatPopupContent) N.floatPopupContent(wrapper, anchor);

        var keepInput = wrapper.querySelector('#clear-sustain-keep');
        var keepNum = wrapper.querySelector('#clear-sustain-keep-num');
        var meter = wrapper.querySelector('#clear-sustain-meter');
        var presetRow = wrapper.querySelector('#clear-sustain-presets');

        // 每组画保留的音符, 末尾用虚框表示被删掉的部分
        function renderKeepPreview(v) {
            meter.innerHTML = '';
            for (var i = 0; i < 3; i++) {
                var shown = Math.min(v, 3);
                for (var n = 0; n < shown; n++) {
                    var note = document.createElement('span');
                    note.className = 'm-note' + (i % 2 === 1 ? ' m-alt' : '');
                    meter.appendChild(note);
                }
                if (v >= 4) {
                    var more = document.createElement('span');
                    more.className = 'm-gap-more';
                    more.textContent = '×' + v;
                    meter.appendChild(more);
                }
                if (i < 2) {
                    var cut = document.createElement('span');
                    cut.className = 'm-gap m-gap-cut';
                    meter.appendChild(cut);
                }
            }
            var presets = presetRow.querySelectorAll('.dlg-preset');
            for (var j = 0; j < presets.length; j++) {
                presets[j].classList.toggle('active', parseInt(presets[j].getAttribute('data-value'), 10) === v);
            }
        }

        keepInput.addEventListener('input', function() {
            keepNum.value = keepInput.value;
            renderKeepPreview(parseInt(keepInput.value, 10) || 1);
        });
        keepNum.addEventListener('input', function() {
            var v = parseInt(keepNum.value, 10);
            if (isNaN(v) || v < 1) v = 1;
            if (v > 512) v = 512;
            keepInput.value = String(Math.min(v, parseInt(keepInput.max, 10)));
            renderKeepPreview(v);
        });

        var keepPresets = [1, 2, 3, 4, 6];
        for (var pi = 0; pi < keepPresets.length; pi++) {
            (function(v) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'dlg-preset';
                btn.setAttribute('data-value', String(v));
                btn.textContent = '保留 ' + v;
                btn.addEventListener('click', function() {
                    keepInput.value = String(v);
                    keepNum.value = String(v);
                    renderKeepPreview(v);
                });
                presetRow.appendChild(btn);
            })(keepPresets[pi]);
        }
        renderKeepPreview(parseInt(keepInput.value, 10) || 2);

        function close() {
            var popup = $('clear-sustain-popup');
            if (popup) popup.remove();
        }

        wrapper.querySelector('#clear-sustain-close-x').addEventListener('click', close);
        wrapper.querySelector('#clear-sustain-cancel-btn').addEventListener('click', close);
        wrapper.querySelector('#clear-sustain-ok-btn').addEventListener('click', function() {
            var keep = parseInt(keepNum.value, 10);
            if (isNaN(keep) || keep < 1) keep = 1;
            if (keep > 512) keep = 512;
            applyClearSustain(keep);
            close();
        });

        wrapper.addEventListener('click', function(e) {
            if (e.target === wrapper.firstElementChild || e.target === wrapper) {
                close();
            }
        });
    }

    // 清除延音核心逻辑 (供「清除延音」对话框与「功能菜单 → 片段分割」共用)
    // 按音轨分组，把同一音轨内连续重复的音符截短，保证相邻两组之间至少留出 gap 个空 tick
    // targetNotes: 参与处理的音符 (通常为选中音符; 整曲处理时传全部音符)
    // 返回 { notes: 处理后的全部音符, removed: 删除数量 }
    function trimSustainNotes(allNotes, targetNotes, gap) {
        var byLayer = {};
        for (var i = 0; i < targetNotes.length; i++) {
            var n = targetNotes[i];
            if (!byLayer[n.layer]) byLayer[n.layer] = [];
            byLayer[n.layer].push(n);
        }
        for (var L in byLayer) {
            if (byLayer.hasOwnProperty(L)) {
                byLayer[L].sort(function(a, b) { return a.tick - b.tick; });
            }
        }

        var removeIds = {};

        for (var layerId in byLayer) {
            if (!byLayer.hasOwnProperty(layerId)) continue;
            var list = byLayer[layerId];
            // 把连续且 key+instrument 相同的音符归为一组
            var runs = [];
            var runStart = 0;
            while (runStart < list.length) {
                var runEnd = runStart + 1;
                while (runEnd < list.length &&
                       list[runEnd].tick === list[runEnd - 1].tick + 1 &&
                       list[runEnd].key === list[runStart].key &&
                       list[runEnd].instrument === list[runStart].instrument) {
                    runEnd++;
                }
                runs.push({ start: runStart, end: runEnd, startTick: list[runStart].tick });
                runStart = runEnd;
            }

            for (var r = 0; r < runs.length; r++) {
                var run = runs[r];
                var runLen = run.end - run.start;
                var keepCount;
                if (r < runs.length - 1) {
                    var nextStartTick = runs[r + 1].startTick;
                    // 要保证下一组开始前有 gap 个空 tick
                    keepCount = Math.min(runLen, Math.max(1, nextStartTick - gap - run.startTick));
                } else {
                    // 最后一组：尾部也留出 gap 个空 tick
                    keepCount = runLen <= gap ? runLen : Math.max(1, runLen - gap);
                }
                for (var idx = run.start + keepCount; idx < run.end; idx++) {
                    removeIds[list[idx].id] = true;
                }
            }
        }

        var out = [];
        for (var j = 0; j < allNotes.length; j++) {
            if (!removeIds[allNotes[j].id]) out.push(allNotes[j]);
        }
        return { notes: out, removed: Object.keys(removeIds).length };
    }

    // 按「保留长度」截短: 每组连续重复音符只保留前 keep 个
    function trimSustainNotesByKeep(allNotes, targetNotes, keep) {
        var byLayer = {};
        for (var i = 0; i < targetNotes.length; i++) {
            var n = targetNotes[i];
            if (!byLayer[n.layer]) byLayer[n.layer] = [];
            byLayer[n.layer].push(n);
        }
        for (var L in byLayer) {
            if (byLayer.hasOwnProperty(L)) {
                byLayer[L].sort(function(a, b) { return a.tick - b.tick; });
            }
        }

        var removeIds = {};
        for (var layerId in byLayer) {
            if (!byLayer.hasOwnProperty(layerId)) continue;
            var list = byLayer[layerId];
            var runStart = 0;
            while (runStart < list.length) {
                var runEnd = runStart + 1;
                while (runEnd < list.length &&
                       list[runEnd].tick === list[runEnd - 1].tick + 1 &&
                       list[runEnd].key === list[runStart].key &&
                       list[runEnd].instrument === list[runStart].instrument) {
                    runEnd++;
                }
                for (var idx = runStart + keep; idx < runEnd; idx++) {
                    removeIds[list[idx].id] = true;
                }
                runStart = runEnd;
            }
        }

        var out = [];
        for (var j = 0; j < allNotes.length; j++) {
            if (!removeIds[allNotes[j].id]) out.push(allNotes[j]);
        }
        return { notes: out, removed: Object.keys(removeIds).length };
    }

    // 实际执行清除延音 (仅处理选中音符)
    function applyClearSustain(keep) {
        if (!state.pianoRoll) return;
        var notes = state.pianoRoll.getNotes();
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || selected.length === 0) return;

        pushUndo();

        var res = trimSustainNotesByKeep(notes, selected, Math.max(1, keep));
        var newNotes = res.notes;

        N.setDocumentNotes(newNotes);
        updateProgressUI();
        updateNoteCount();
        state.pianoRoll.render();

        console.log('[Clear Sustain] 保留=' + keep + ', 删除了 ' + res.removed + ' 个音符');
    }

    // ============ 上下起伏（跨音轨规律分布） ============
    function showArpeggioTracksDialog(anchor) {
        if (!state.pianoRoll) return;
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || selected.length === 0) {
            showSustainFillAlert('请先在钢琴卷帘上选择至少 1 个音符再使用上下起伏。', '上下起伏');
            return;
        }

        var existing = $('arpeggio-tracks-popup');
        if (existing) existing.remove();

        var html = '<div class="popup active" id="arpeggio-tracks-popup">'
            + '<div class="popup-content arp-dialog">'
            + '<div class="settings-header">'
            + '<i class="fa-solid fa-arrow-up-right-dots"></i>'
            + '<h4>上下起伏</h4>'
            + '<button class="settings-close-btn" id="arpeggio-tracks-close-x" title="关闭">&times;</button>'
            + '</div>'
            + '<div class="settings-body dlg-body">'
            + '<div class="dlg-hint" title="按时间顺序把选中的音符依次分配到不同音轨；矩阵每一列代表一个音符，点亮第几行就放到第几轨，然后循环。'
            + '&#10;例如 1 → 2 → 1 → 3：第 1 个音符放到第 1 轨，第 2 个放到第 2 轨，第 3 个回到第 1 轨，第 4 个放到第 3 轨。">'
            + '<i class="fa-solid fa-circle-info"></i><span>已选择 ' + selected.length + ' 个音符 · 按列选择每个音符要放置的音轨</span></div>'
            + '<div class="dlg-field">'
            + '<div class="dlg-toolbar-row">'
            + '<span class="dlg-count">步骤 <b id="arp-step-count">4</b></span>'
            + '<div class="dlg-step-btns">'
            + '<button type="button" class="dlg-step-btn" id="arp-step-minus" title="减少一个步骤">−</button>'
            + '<button type="button" class="dlg-step-btn" id="arp-step-plus" title="增加一个步骤">＋</button>'
            + '</div>'
            + '</div>'
            + '<div class="dlg-toolbar-row">'
            + '<span class="dlg-count">可用音轨 <b id="arp-lane-count">4</b></span>'
            + '<div class="dlg-step-btns">'
            + '<button type="button" class="dlg-step-btn" id="arp-lane-minus" title="减少一条可用音轨">−</button>'
            + '<button type="button" class="dlg-step-btn" id="arp-lane-plus" title="增加一条可用音轨">＋</button>'
            + '</div>'
            + '</div>'
            + '<div class="arp-editor" id="arp-editor"></div>'
            + '<div class="arp-pattern-text" id="arp-pattern-text"></div>'
            + '<div class="dlg-preset-row" id="arp-presets"></div>'
            + '<span class="dlg-footnote">第 1 轨为选择区域的最上面的音轨；编号更大的音轨会自动创建</span>'
            + '</div>'
            + '</div>'
            + '<div class="popup-actions">'
            + '<button class="popup-btn popup-btn-cancel" id="arpeggio-tracks-cancel-btn">取消</button>'
            + '<button class="popup-btn popup-btn-primary" id="arpeggio-tracks-ok-btn">应用</button>'
            + '</div>'
            + '</div>'
            + '</div>';

        var wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        document.body.appendChild(wrapper);
        if (anchor && N.floatPopupContent) N.floatPopupContent(wrapper, anchor);

        var arpSt = { steps: 4, lanes: 4, pattern: [1, 2, 1, 3] };
        var editorEl = wrapper.querySelector('#arp-editor');
        var patternTextEl = wrapper.querySelector('#arp-pattern-text');
        var stepCountEl = wrapper.querySelector('#arp-step-count');
        var laneCountEl = wrapper.querySelector('#arp-lane-count');
        var presetEl = wrapper.querySelector('#arp-presets');

        function clampArpState() {
            if (arpSt.steps < 2) arpSt.steps = 2;
            if (arpSt.steps > 16) arpSt.steps = 16;
            if (arpSt.lanes < 2) arpSt.lanes = 2;
            if (arpSt.lanes > 6) arpSt.lanes = 6;
            while (arpSt.pattern.length < arpSt.steps) arpSt.pattern.push(1);
            arpSt.pattern.length = arpSt.steps;
            for (var i = 0; i < arpSt.pattern.length; i++) {
                if (arpSt.pattern[i] < 1) arpSt.pattern[i] = 1;
                if (arpSt.pattern[i] > arpSt.lanes) arpSt.pattern[i] = arpSt.lanes;
            }
        }

        function renderArp() {
            clampArpState();
            stepCountEl.textContent = String(arpSt.steps);
            laneCountEl.textContent = String(arpSt.lanes);
            editorEl.innerHTML = '';
            for (var s = 0; s < arpSt.steps; s++) {
                var col = document.createElement('div');
                col.className = 'arp-col';
                var head = document.createElement('div');
                head.className = 'arp-step-head';
                head.textContent = String(s + 1);
                col.appendChild(head);
                for (var lane = 1; lane <= arpSt.lanes; lane++) {
                    (function(stepIdx, laneNo) {
                        var btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'arp-lane-btn' + (arpSt.pattern[stepIdx] === laneNo ? ' on' : '');
                        btn.textContent = String(laneNo);
                        btn.title = '第 ' + (stepIdx + 1) + ' 个音符 → 第 ' + laneNo + ' 轨';
                        btn.addEventListener('click', function() {
                            arpSt.pattern[stepIdx] = laneNo;
                            renderArp();
                        });
                        col.appendChild(btn);
                    })(s, lane);
                }
                editorEl.appendChild(col);
            }
            patternTextEl.textContent = '规律: ' + arpSt.pattern.join(' → ');
        }

        function renderArpPresets() {
            presetEl.innerHTML = '';
            var presets = [
                { label: '上行', build: function() { var a = []; for (var i = 0; i < arpSt.steps; i++) a.push((i % arpSt.lanes) + 1); return a; } },
                { label: '下行', build: function() { var a = []; for (var i = 0; i < arpSt.steps; i++) a.push(arpSt.lanes - (i % arpSt.lanes)); return a; } },
                { label: '交替', build: function() { var a = []; for (var i = 0; i < arpSt.steps; i++) a.push(i % 2 === 0 ? 1 : Math.min(2, arpSt.lanes)); return a; } }
            ];
            for (var i = 0; i < presets.length; i++) {
                (function(p) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'dlg-preset';
                    btn.textContent = p.label;
                    btn.addEventListener('click', function() {
                        arpSt.pattern = p.build();
                        renderArp();
                    });
                    presetEl.appendChild(btn);
                })(presets[i]);
            }
        }

        wrapper.querySelector('#arp-step-minus').addEventListener('click', function() {
            arpSt.steps--; renderArp();
        });
        wrapper.querySelector('#arp-step-plus').addEventListener('click', function() {
            arpSt.steps++; renderArp();
        });
        wrapper.querySelector('#arp-lane-minus').addEventListener('click', function() {
            arpSt.lanes--; renderArp();
        });
        wrapper.querySelector('#arp-lane-plus').addEventListener('click', function() {
            arpSt.lanes++; renderArp();
        });

        renderArp();
        renderArpPresets();

        function close() {
            var popup = $('arpeggio-tracks-popup');
            if (popup) popup.remove();
        }

        wrapper.querySelector('#arpeggio-tracks-close-x').addEventListener('click', close);
        wrapper.querySelector('#arpeggio-tracks-cancel-btn').addEventListener('click', close);
        wrapper.querySelector('#arpeggio-tracks-ok-btn').addEventListener('click', function() {
            applyArpeggioTracks(arpSt.pattern.slice(0, arpSt.steps).join('|'));
            close();
        });

        wrapper.addEventListener('click', function(e) {
            if (e.target === wrapper.firstElementChild || e.target === wrapper) {
                close();
            }
        });
    }

    // 实际执行上下起伏
    function applyArpeggioTracks(patternStr) {
        if (!state.pianoRoll) return;
        var notes = state.pianoRoll.getNotes();
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || selected.length === 0) return;

        // 解析规律
        var parts = patternStr.split('|');
        var pattern = [];
        for (var p = 0; p < parts.length; p++) {
            var val = parseInt(parts[p].trim());
            if (!isNaN(val) && val > 0) pattern.push(val);
        }
        if (pattern.length === 0) {
            showSustainFillAlert('规律格式错误，请使用“|”分隔正整数，例如 1|2|1|3。', '上下起伏');
            return;
        }

        pushUndo();

        // 按时间顺序排列选中音符（同 tick 时按 layer 排序）
        selected.sort(function(a, b) {
            if (a.tick !== b.tick) return a.tick - b.tick;
            return a.layer - b.layer;
        });

        // 基准音轨：选择区域里最上面的音轨
        var baseLayer = selected[0].layer;
        for (var s = 1; s < selected.length; s++) {
            if (selected[s].layer < baseLayer) baseLayer = selected[s].layer;
        }

        // 计算目标最大音轨，必要时扩展工程层数
        var maxOffset = 0;
        for (var o = 0; o < pattern.length; o++) {
            if (pattern[o] - 1 > maxOffset) maxOffset = pattern[o] - 1;
        }
        var maxTargetLayer = baseLayer + maxOffset;
        ensureLayerCount(maxTargetLayer + 1);

        var selectedIds = {};
        for (var k = 0; k < selected.length; k++) selectedIds[selected[k].id] = true;

        // 记录未选中音符占用的位置
        var occupied = {};
        for (var i = 0; i < notes.length; i++) {
            if (!selectedIds[notes[i].id]) {
                occupied[notes[i].tick + '_' + notes[i].layer] = true;
            }
        }

        var newNotes = [];
        // 未选中音符保持不动
        for (var j = 0; j < notes.length; j++) {
            if (!selectedIds[notes[j].id]) newNotes.push(notes[j]);
        }

        var movedIds = [];
        for (var idx = 0; idx < selected.length; idx++) {
            var note = selected[idx];
            var offset = pattern[idx % pattern.length] - 1;
            var targetLayer = baseLayer + offset;
            var posKey = note.tick + '_' + targetLayer;

            if (!occupied[posKey]) {
                note.layer = targetLayer;
                occupied[posKey] = true;
            }
            // 若目标位置已被未选中音符占用，则保留在原音轨
            newNotes.push(note);
            movedIds.push(note.id);
        }

        N.setDocumentNotes(newNotes);
        // 保持选中状态
        state.pianoRoll.selectNotes(movedIds);
        updateProgressUI();
        updateNoteCount();
        updateTrackPanelUI();
        state.pianoRoll.render();

        console.log('[Arpeggio Tracks] 规律=' + pattern.join('|') + ', 处理了 ' + selected.length + ' 个音符');
    }

    // 确保工程的 layer 数量至少为 count
    function ensureLayerCount(count) {
        if (!state.song) state.song = {};
        if (!state.song.layers) state.song.layers = [];
        while (state.song.layers.length < count) {
            state.song.layers.push({ name: 'Layer ' + (state.song.layers.length + 1), volume: 100, stereo: 100, lock: 0 });
        }
        if (state.pianoRoll) state.pianoRoll.trackCount = state.song.layers.length;
    }

    // 转8度内：将所有超出 Minecraft 标准音域 (33~57) 的音符按八度折叠回该范围
    // 逻辑与 MIDI 导入时的 keep_octave 一致：小于 33 反复加 12，大于 57 反复减 12，最后钳制到 0~87
    function applyTransposeToOctaveRange() {
        if (!state.pianoRoll) return;
        var notes = state.pianoRoll.getNotes();
        if (!notes || notes.length === 0) return;

        pushUndo();

        var MIN = 33;
        var MAX = 57;
        var NBS_MIN = 0;
        var NBS_MAX = 87;
        var changed = 0;

        for (var i = 0; i < notes.length; i++) {
            var note = notes[i];
            if (typeof note.key !== 'number') continue;
            var newKey = note.key;
            if (newKey < MIN) {
                while (newKey < MIN) newKey += 12;
                changed++;
            } else if (newKey > MAX) {
                while (newKey > MAX) newKey -= 12;
                changed++;
            }
            // 保险钳制，确保仍在 NBS 可播放范围
            if (newKey < NBS_MIN) newKey = NBS_MIN;
            if (newKey > NBS_MAX) newKey = NBS_MAX;
            note.key = newKey;
        }

        N.setDocumentNotes(notes);
        updateProgressUI();
        updateNoteCount();
        state.pianoRoll.render();

        showSustainFillAlert('已处理 ' + changed + ' 个音符，超出 Minecraft 标准音域的音符已按八度折叠。', '转8度内');
        console.log('[Transpose Octave] 处理了 ' + changed + ' 个音符');
    }

    // Applies the same three-stage idea as MIDI import to existing NBS tracks.
    function showRangeProcessDialog() {
        if (!state.song || !state.song.layers || !state.notes || state.notes.length === 0) {
            showAppAlert('当前没有可处理的音符。', {title: '音域处理'});
            return;
        }
        var t = i18nText;
        var tracks = [];
        var selected = [];
        for (var i = 0; i < state.song.layers.length; i++) {
            var layer = state.song.layers[i] || {};
            tracks.push({ index: i, name: String(layer.name || ('Track ' + (i + 1))) });
            selected.push(i);
        }

        var ctl = window.WebNBSVue.dialog.custom({
            type: 'rangeProcess',
            tracks: tracks,
            values: {
                mode: 0,
                bias: 'major',
                substitute: true,
                forceFold: false,
                allTracks: true,
                selected: selected
            },
            handlers: {
                // 音色替代设置: 打开替代配置弹窗 (与 MIDI 导入共用, 功能区场景直接进入配置页签)
                onSubSettings: function() { openSubstituteSettings('instrument'); },
                // 恢复默认替代配置
                onSubReset: function() {
                    N.shared._substituteConfig = JSON.parse(JSON.stringify(N.shared.DEFAULT_SUBSTITUTE));
                    saveSubstituteConfig(N.shared._substituteConfig);
                    showAppAlert(t('音色替代配置已恢复为默认。'), {title: t('音域处理')});
                }
            },
            t: {
                title: t('音域处理'),
                icon: 'fa-solid fa-sliders',
                maxWidth: 640,
                hint: t('把音符收进 Minecraft 标准音域 F#3–F#5'),
                hintTitle: '目标为 Minecraft 原版音符盒标准音域 F#3-F#5。处理顺序：先应用偏移，再尝试音色替代，最后可选择强制归位。',
                modeLabel: t('偏移转换'),
                modeOptions: [
                    { value: 0, label: t('不启用') },
                    { value: 1, label: t('单独音符归一法') },
                    { value: 2, label: t('整体八度偏移法') },
                    { value: 3, label: t('整体音调偏移法') }
                ],
                biasLabel: t('同分偏移'),
                biasOptions: [
                    { value: 'major', label: t('优先大调') },
                    { value: 'minor', label: t('优先小调') }
                ],
                substituteLabel: t('启用音色替代'),
                substituteSettings: t('音色替代设置'),
                substituteReset: t('恢复默认替代'),
                forceLabel: t('强制转音域内'),
                tracksLabel: t('应用音轨'),
                allLabel: t('全部'),
                cancel: t('取消'),
                apply: t('应用')
            }
        });

        ctl.promise.then(function(res) {
            if (!res) return;
            var picked = {};
            for (var k = 0; k < res.selected.length; k++) picked[res.selected[k]] = true;
            applyRangeProcessing(res.mode, picked, res.substitute, res.forceFold);
        });
    }

    function foldToMinecraftRange(key) {
        while (key < 33) key += 12;
        while (key > 57) key -= 12;
        return Math.max(33, Math.min(57, key));
    }

    function getBestRangeOffset(notes, unit) {
        var best = 0, bestOutside = Infinity, bestDistance = Infinity;
        for (var offset = -60; offset <= 60; offset += unit) {
            var outside = 0;
            for (var i = 0; i < notes.length; i++) {
                var key = notes[i].key + offset;
                if (key < 33 || key > 57) outside++;
            }
            if (outside < bestOutside || (outside === bestOutside && Math.abs(offset) < bestDistance)) {
                best = offset;
                bestOutside = outside;
                bestDistance = Math.abs(offset);
            }
        }
        return best;
    }

    function applyRangeProcessing(mode, selectedLayers, enableSubstitute, forceFold) {
        var notes = state.pianoRoll.getNotes();
        var groups = {};
        for (var i = 0; i < notes.length; i++) {
            if (selectedLayers[notes[i].layer]) (groups[notes[i].layer] || (groups[notes[i].layer] = [])).push(notes[i]);
        }
        if (Object.keys(groups).length === 0) return;
        pushUndo();
        var changed = 0;
        Object.keys(groups).forEach(function(layer) {
            var group = groups[layer];
            var offset = mode === 2 ? getBestRangeOffset(group, 12) : (mode === 3 ? getBestRangeOffset(group, 1) : 0);
            for (var j = 0; j < group.length; j++) {
                var note = group[j];
                var originalKey = note.key;
                if (mode === 1) note.key = foldToMinecraftRange(note.key);
                else if (mode === 2 || mode === 3) note.key += offset;
                if (enableSubstitute) applyInstrumentRangeSubstitute(note);
                if (forceFold && (note.key < 33 || note.key > 57)) note.key = foldToMinecraftRange(note.key);
                if (note.key !== originalKey) changed++;
            }
        });
        N.setDocumentNotes(notes);
        updateProgressUI();
        updateNoteCount();
        markDirty();
        showAppAlert('已完成音域处理，调整了 ' + changed + ' 个音符。', {title: '音域处理'});
    }

    function applyInstrumentRangeSubstitute(note) {
        if (note.key >= 33 && note.key <= 57 || note.instrument === 2 || note.instrument === 3 || note.instrument === 4) return;
        // 使用与 MIDI 导入一致的链条式替代配置 (用户可在"音色替代设置"中修改)
        var config = loadSubstituteConfig();
        if (!config || !config[note.instrument]) return;
        var result = applySubstituteToNote(note.key + 21, note.instrument, config);
        if (result && result.substituted) {
            note.instrument = result.instrument;
            note.key = Math.max(0, Math.min(87, result.midi - 21));
        }
    }

    // ============ 钢琴键盘 (状态栏可折叠) ============
    // 在钢琴键盘区域左右拖拽平移 (替代底部滚动条)
    function setupPianoKeyboardDrag(keyboard) {
        if (!keyboard || keyboard._dragSetup) return;
        keyboard._dragSetup = true;
        var isDown = false, startX = 0, startScroll = 0, moved = false;
        var threshold = 5;
        function getClientX(e) {
            if (e.clientX !== undefined) return e.clientX;
            if (e.touches && e.touches[0]) return e.touches[0].clientX;
            return 0;
        }
        function onStart(e) {
            isDown = true;
            moved = false;
            startX = getClientX(e);
            startScroll = keyboard.scrollLeft;
            keyboard._pianoDragging = false;
        }
        function onMove(e) {
            if (!isDown) return;
            var clientX = getClientX(e);
            var dx = startX - clientX;
            if (Math.abs(dx) > threshold) {
                keyboard._pianoDragging = true;
                moved = true;
            }
            if (moved) {
                keyboard.scrollLeft = startScroll + dx;
                e.preventDefault();
                e.stopPropagation();
            }
        }
        function onEnd(e) {
            isDown = false;
            // 延迟清除拖动标记, 避免 touchend 误触发 key 点击
            setTimeout(function() { keyboard._pianoDragging = false; }, 50);
        }
        keyboard.addEventListener('mousedown', onStart, true);
        keyboard.addEventListener('mousemove', onMove, true);
        keyboard.addEventListener('mouseup', onEnd, true);
        keyboard.addEventListener('mouseleave', onEnd, true);
        keyboard.addEventListener('touchstart', onStart, { passive: false, capture: true });
        keyboard.addEventListener('touchmove', onMove, { passive: false, capture: true });
        keyboard.addEventListener('touchend', onEnd, { capture: true });
        keyboard.addEventListener('touchcancel', onEnd, { capture: true });
    }

    function createPianoKeyboardDOM() {
        var container = $('piano-roll-container');
        if (!container) return;

        // 折叠栏 (作为状态栏内)
        var statusBar = $('status-bar');
        if (statusBar && !$('btn-toggle-keyboard')) {
            var btn = document.createElement('button');
            btn.id = 'btn-toggle-keyboard';
            btn.className = 'status-control-btn';
            btn.title = '展开/折叠钢琴键盘';
            btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="16" height="16" fill="currentColor"><rect x="4" y="12" width="56" height="40" rx="3" fill="none" stroke="currentColor" stroke-width="3"/><rect x="12" y="12" width="8" height="24" fill="currentColor" opacity="0.9"/><rect x="28" y="12" width="8" height="24" fill="currentColor" opacity="0.9"/><rect x="44" y="12" width="8" height="24" fill="currentColor" opacity="0.9"/><rect x="18" y="12" width="6" height="14" fill="currentColor"/><rect x="34" y="12" width="6" height="14" fill="currentColor"/></svg>';
            btn.addEventListener('click', togglePianoKeyboard);
            var statusControls = statusBar.querySelector('.status-controls');
            if (statusControls) {
                var timeEl = $('progress-time');
                if (timeEl && timeEl.parentNode) {
                    timeEl.parentNode.insertBefore(btn, timeEl.nextSibling);
                } else {
                    statusControls.appendChild(btn);
                }
                if (!$('btn-numpad-range')) {
                    var rangeBtn = document.createElement('button');
                    rangeBtn.id = 'btn-numpad-range';
                    rangeBtn.className = 'status-control-btn';
                    rangeBtn.title = '设置小键盘弹奏音域';
                    rangeBtn.innerHTML = '<i class="fa-solid fa-sliders"></i>';
                    rangeBtn.addEventListener('click', function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        showNumpadRangeSettings(rangeBtn);
                    });
                    statusControls.insertBefore(rangeBtn, btn.nextSibling);
                }
            }
        }

        // 键盘面板
        var keyboard = document.createElement('div');
        keyboard.id = 'piano-keyboard';
        keyboard.className = 'piano-keyboard-new';
        keyboard.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:148px;'
            + 'border-top:1px solid #2a2a4a;display:none;z-index:35;'
            + 'overflow-x:auto;overflow-y:hidden;white-space:nowrap;padding:4px 2px;'
            + 'scrollbar-width:thin;scrollbar-color:#555 transparent;';
        container.appendChild(keyboard);
        setupPianoKeyboardDrag(keyboard);

        // 键盘参数
        var WHITE_W = 30;
        var WHITE_H = 140;
        var BLACK_W = 18;
        var BLACK_H = 90;
        var isMobile = window.innerWidth <= 768;
        if (isMobile) {
            WHITE_W = 24;
            WHITE_H = 100;
            BLACK_W = 14;
            BLACK_H = 64;
            keyboard.style.height = '108px';
        }

        var whiteKeyIndices = {0:0, 2:1, 4:2, 5:3, 7:4, 9:5, 11:6};
        var blackBoundaries = {1:1, 3:2, 6:4, 8:5, 10:6};

        // Build positions from the actual NBS range (A0 through C8). Using full
        // octave positions would leave a blank C-to-G segment before the first key.
        var totalWhiteKeys = 0;
        var whitePositions = {};
        for (var k = 0; k <= 87; k++) {
            if (whiteKeyIndices[(k + 9) % 12] !== undefined) totalWhiteKeys++;
            if (whiteKeyIndices[(k + 9) % 12] !== undefined) {
                whitePositions[k] = totalWhiteKeys - 1;
            }
        }
        var containerWidth = totalWhiteKeys * WHITE_W + 4;
        var innerEl = document.createElement('div');
        // Auto margins center the full keyboard on wide displays; when it is
        // wider than the viewport they resolve to zero and horizontal scrolling
        // continues to use the actual keyboard centre.
        innerEl.style.cssText = 'position:relative;width:' + containerWidth + 'px;height:' + WHITE_H + 'px;margin:0 auto;';
        keyboard.appendChild(innerEl);
        keyboard._innerEl = innerEl;

        var MIN_MC_KEY = 33;
        var MAX_MC_KEY = 57;

        // 先创建白键
        for (var key = 0; key <= 87; key++) {
            // NBS key 0 maps to MIDI A0, so use MIDI pitch classes for display.
            var noteInOctave = (key + 9) % 12;
            var whiteIdx = whiteKeyIndices[noteInOctave];
            if (whiteIdx === undefined) continue;
            var midiNote = nbsKeyToMidiNote(key);
            var octave = getNbsKeyOctave(key);
            var pos = whitePositions[key];
            var isOutOfRange = (key < MIN_MC_KEY || key > MAX_MC_KEY);
            var keyEl = document.createElement('div');
            keyEl.className = 'piano-key white' + (isOutOfRange ? ' out-of-range' : '');
            keyEl.dataset.key = key;
            keyEl.style.cssText = 'position:absolute;left:' + (pos * WHITE_W) + 'px;top:0;'
                + 'width:' + WHITE_W + 'px;height:' + WHITE_H + 'px;'
                + 'display:flex;align-items:flex-end;justify-content:center;padding:0 1px 6px;'
                + 'white-space:pre-line;line-height:1.05;text-align:center;overflow:hidden;'
                + 'font-size:' + (isMobile ? '8px' : '10px') + ';cursor:pointer;z-index:1;'
                + 'box-sizing:border-box;border-radius:0 0 4px 4px;'
                + (isOutOfRange
                    ? 'background:#f0d0d0;color:#a33;border:1px solid #d0a0a0;'
                    : 'background:linear-gradient(to bottom,#fcfcfc,#e6e6e6);color:#333;border:1px solid #bbb;');
            var label = getNbsKeyDisplayLabel(key);
            keyEl.dataset.pitchLabel = label;
            keyEl.dataset.keyLabel = getKeyboardLabelForNbsKey(key);
            keyEl.textContent = label;
            keyEl.title = label + (isOutOfRange ? ' (超出范围)' : '');
            attachPianoKeyEvent(keyboard, keyEl, key);
            innerEl.appendChild(keyEl);
        }

        // 再创建黑键 (在最上层)
        for (var key2 = 0; key2 <= 87; key2++) {
            var note8va = (key2 + 9) % 12;
            var boundary = blackBoundaries[note8va];
            if (boundary === undefined) continue;
            var midiNote2 = nbsKeyToMidiNote(key2);
            var octave2 = getNbsKeyOctave(key2);
            var previousWhite = key2 - 1;
            while (previousWhite >= 0 && whitePositions[previousWhite] === undefined) previousWhite--;
            if (previousWhite < 0) continue;
            var leftPos = (whitePositions[previousWhite] + 1) * WHITE_W - BLACK_W / 2;
            var isOutOfRange2 = (key2 < MIN_MC_KEY || key2 > MAX_MC_KEY);
            var keyEl2 = document.createElement('div');
            keyEl2.className = 'piano-key black' + (isOutOfRange2 ? ' out-of-range' : '');
            keyEl2.dataset.key = key2;
            keyEl2.style.cssText = 'position:absolute;left:' + leftPos + 'px;top:0;'
                + 'width:' + BLACK_W + 'px;height:' + BLACK_H + 'px;'
                + 'display:flex;align-items:flex-end;justify-content:center;padding:0 1px 3px;'
                + 'white-space:pre-line;line-height:1.05;text-align:center;overflow:hidden;'
                + 'font-size:' + (isMobile ? '7px' : '8px') + ';cursor:pointer;z-index:2;'
                + 'box-sizing:border-box;border-radius:0 0 3px 3px;'
                + (isOutOfRange2
                    ? 'background:#4a1a1a;color:#e88;border:1px solid #6a2a2a;'
                    : 'background:linear-gradient(to bottom,#3a3a3a,#1a1a1a);color:#ccc;border:1px solid #111;');
            var label2 = getNbsKeyDisplayLabel(key2);
            keyEl2.dataset.pitchLabel = label2;
            keyEl2.dataset.keyLabel = getKeyboardLabelForNbsKey(key2);
            keyEl2.textContent = label2;
            keyEl2.title = label2 + (isOutOfRange2 ? ' (超出范围)' : '');
            attachPianoKeyEvent(keyboard, keyEl2, key2);
            innerEl.appendChild(keyEl2);
        }
    }

    function attachPianoKeyEvent(keyboard, el, key) {
        var activate = function(e) {
            if (keyboard._pianoDragging) { e.preventDefault(); e.stopPropagation(); return; }
            if (e) { e.preventDefault(); e.stopPropagation(); }
            state.selectedPianoKey = key;
            if (state.pianoRoll) {
                state.pianoRoll.setSelectedKey(key);
            }
            if (window.AudioEngine && AudioEngine.playNote) {
                AudioEngine.playNote(state.currentInstrument, key, 80);
            }
            updatePianoKeyboardHighlight();
        };
        el.addEventListener('mousedown', activate);
        el.addEventListener('touchstart', activate, { passive: false });
    }

    function refreshPianoKeyboardKeyLabels() {
        var keyboard = $('piano-keyboard');
        if (!keyboard) return;
        var keys = keyboard.querySelectorAll('.piano-key');
        for (var i = 0; i < keys.length; i++) {
            var key = parseInt(keys[i].dataset.key, 10);
            keys[i].dataset.keyLabel = getKeyboardLabelForNbsKey(key);
        }
        updatePianoKeyboardHighlight();
    }

    function showNumpadRangeSettings(anchor) {
        var old = $('numpad-range-popover');
        if (old) old.remove();
        var t = i18nText;

        var pop = document.createElement('div');
        pop.id = 'numpad-range-popover';
        pop.style.cssText = 'position:fixed;z-index:10000;min-width:240px;background:rgba(18,18,42,0.98);'
            + 'border:1px solid rgba(255,255,255,0.14);border-radius:10px;padding:12px;'
            + 'box-shadow:0 12px 36px rgba(0,0,0,0.45);color:#eee;font-size:12px;';
        pop.innerHTML =
            '<div style="font-weight:700;margin-bottom:10px;font-size:13px;">' + t('弹奏音域设置') + '</div>' +
            '<div class="npr-group">' +
            '<div class="npr-title">' + t('字母键盘') + '</div>' +
            '<div class="npr-row"><span class="npr-label">' + t('八度偏移') + '</span>' +
            '<input id="letter-octave-shift" type="range" min="-4" max="4" step="1" class="npr-range">' +
            '<span class="npr-val" id="letter-octave-shift-val">0</span></div>' +
            '<div class="npr-row"><span class="npr-label">' + t('半音偏移') + '</span>' +
            '<input id="letter-semitone-shift" type="range" min="-12" max="12" step="1" class="npr-range">' +
            '<span class="npr-val" id="letter-semitone-shift-val">0</span></div>' +
            '</div>' +
            '<div class="npr-group">' +
            '<div class="npr-title">' + t('小键盘') + '</div>' +
            '<div class="npr-row"><span class="npr-label">' + t('八度偏移') + '</span>' +
            '<input id="numpad-octave-shift" type="range" min="-4" max="4" step="1" class="npr-range">' +
            '<span class="npr-val" id="numpad-octave-shift-val">0</span></div>' +
            '<div class="npr-row"><span class="npr-label">' + t('半音偏移') + '</span>' +
            '<input id="numpad-semitone-shift" type="range" min="-12" max="12" step="1" class="npr-range">' +
            '<span class="npr-val" id="numpad-semitone-shift-val">0</span></div>' +
            '</div>' +
            '<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px;">' +
            '<button id="numpad-range-reset" class="popup-btn popup-btn-cancel" style="padding:4px 9px;font-size:12px;">' + t('重置') + '</button>' +
            '<button id="numpad-range-close" class="popup-btn popup-btn-primary" style="padding:4px 9px;font-size:12px;">' + t('确定') + '</button></div>';
        document.body.appendChild(pop);

        var rect = anchor ? anchor.getBoundingClientRect() : { left: 12, top: window.innerHeight - 40, bottom: window.innerHeight - 8 };
        window.WebNBSPositionFlyout(pop, rect, { placement: 'top-start' });

        var letterOctaveInput = $('letter-octave-shift');
        var letterSemitoneInput = $('letter-semitone-shift');
        var octaveInput = $('numpad-octave-shift');
        var semitoneInput = $('numpad-semitone-shift');
        if (letterOctaveInput) letterOctaveInput.value = state.letterOctaveShift;
        if (letterSemitoneInput) letterSemitoneInput.value = state.letterSemitoneShift;
        if (octaveInput) octaveInput.value = state.numpadOctaveShift;
        if (semitoneInput) semitoneInput.value = state.numpadSemitoneShift;

        function syncRangeReadout(id, val) {
            var el = $(id);
            if (!el) return;
            var v = parseInt(val, 10) || 0;
            el.textContent = (v > 0 ? '+' : '') + v;
            el.classList.toggle('is-active', v !== 0);
        }
        function applySettings() {
            state.letterOctaveShift = Math.max(-4, Math.min(4, parseInt(letterOctaveInput.value, 10) || 0));
            state.letterSemitoneShift = Math.max(-12, Math.min(12, parseInt(letterSemitoneInput.value, 10) || 0));
            state.numpadOctaveShift = Math.max(-4, Math.min(4, parseInt(octaveInput.value, 10) || 0));
            state.numpadSemitoneShift = Math.max(-12, Math.min(12, parseInt(semitoneInput.value, 10) || 0));
            syncRangeReadout('letter-octave-shift-val', letterOctaveInput.value);
            syncRangeReadout('letter-semitone-shift-val', letterSemitoneInput.value);
            syncRangeReadout('numpad-octave-shift-val', octaveInput.value);
            syncRangeReadout('numpad-semitone-shift-val', semitoneInput.value);
            saveNumpadRangeSettings();
            refreshPianoKeyboardKeyLabels();
        }
        if (letterOctaveInput) letterOctaveInput.addEventListener('input', applySettings);
        if (letterSemitoneInput) letterSemitoneInput.addEventListener('input', applySettings);
        if (octaveInput) octaveInput.addEventListener('input', applySettings);
        if (semitoneInput) semitoneInput.addEventListener('input', applySettings);
        applySettings();
        var resetBtn = $('numpad-range-reset');
        if (resetBtn) resetBtn.addEventListener('click', function() {
            letterOctaveInput.value = '0';
            letterSemitoneInput.value = '0';
            octaveInput.value = '0';
            semitoneInput.value = '0';
            applySettings();
        });
        var closeBtn = $('numpad-range-close');
        if (closeBtn) closeBtn.addEventListener('click', function() { pop.remove(); });
        setTimeout(function() {
            document.addEventListener('mousedown', function closeOutside(e) {
                if (!pop.contains(e.target) && e.target !== anchor) {
                    pop.remove();
                    document.removeEventListener('mousedown', closeOutside);
                }
            });
        }, 0);
    }

    function togglePianoKeyboard() {
        var keyboard = $('piano-keyboard');
        var btn = $('btn-toggle-keyboard');
        if (!keyboard) return;
        var container = $('piano-roll-container') || keyboard.parentNode;

        var isOpen = keyboard.style.display === 'block';
        if (isOpen) {
            keyboard.classList.add('collapsing');
            if (btn) btn.classList.remove('active');
            // 立即释放底部预留: 若等动画结束再释放, 期间切到片段模式会让时间栏停在半空
            if (state.pianoRoll && state.pianoRoll.setBottomReserve) {
                state.pianoRoll.setBottomReserve(0);
            }
            setTimeout(function() {
                keyboard.style.display = 'none';
                keyboard.classList.remove('collapsing');
                if (container) container.classList.remove('keyboard-open');
                if (state.pianoRoll) {
                    if (state.pianoRoll._setupCanvas) state.pianoRoll._setupCanvas();
                    if (state.pianoRoll.render) state.pianoRoll.render();
                }
            }, 260);
            // 额外延迟重绘, 确保容器尺寸稳定后画布正确显示
            setTimeout(function() {
                if (state.pianoRoll) {
                    if (state.pianoRoll._setupCanvas) state.pianoRoll._setupCanvas();
                    if (state.pianoRoll.render) state.pianoRoll.render();
                }
            }, 320);
        } else {
            keyboard.style.display = 'block';
            keyboard.classList.remove('collapsing');
            if (container) container.classList.add('keyboard-open');
            if (btn) btn.classList.add('active');
            // 底部时间栏让位于键盘上方
            if (state.pianoRoll) {
                if (state.pianoRoll.setBottomReserve) state.pianoRoll.setBottomReserve(keyboard.offsetHeight || 148);
            }
            updatePianoKeyboardHighlight();
            // 默认滚动到完整 88 键键盘的水平中心
            // 先设置 display 后需要等待下一帧, 以确保元素已有尺寸
            centerPianoKeyboard(keyboard);
            requestAnimationFrame(function() { centerPianoKeyboard(keyboard); });
            setTimeout(function() { centerPianoKeyboard(keyboard); }, 0);
            // 显示后重设画布尺寸并重绘, 避免画布消失
            setTimeout(function() {
                if (state.pianoRoll) {
                    if (state.pianoRoll._setupCanvas) state.pianoRoll._setupCanvas();
                    if (state.pianoRoll.render) state.pianoRoll.render();
                }
            }, 50);
            setTimeout(function() { centerPianoKeyboard(keyboard); }, 50);
        }
    }

    function centerPianoKeyboard(keyboard) {
        if (!keyboard || keyboard.style.display === 'none') return;
        var inner = keyboard._innerEl;
        var keyboardWidth = inner ? inner.offsetWidth : keyboard.scrollWidth;
        keyboard.scrollLeft = Math.max(0, (keyboardWidth - keyboard.clientWidth) / 2);
    }

    function schedulePianoKeyboardCenter() {
        var keyboard = $('piano-keyboard');
        if (!keyboard || keyboard.style.display !== 'block') return;
        requestAnimationFrame(function() { centerPianoKeyboard(keyboard); });
        setTimeout(function() { centerPianoKeyboard(keyboard); }, 80);
    }

    window.addEventListener('resize', schedulePianoKeyboardCenter);
    window.addEventListener('orientationchange', schedulePianoKeyboardCenter);

    function openPianoKeyboard() {
        var keyboard = $('piano-keyboard');
        if (!keyboard) return;
        if (keyboard.style.display !== 'block') {
            togglePianoKeyboard();
        } else {
            updatePianoKeyboardHighlight();
        }
    }

    // ---- 导出 ----
    N.showSustainFillAlert = showSustainFillAlert;
    N.applySustainFill = applySustainFill;
    N.showClearSustainDialog = showClearSustainDialog;
    N.trimSustainNotes = trimSustainNotes;
    N.applyClearSustain = applyClearSustain;
    N.showArpeggioTracksDialog = showArpeggioTracksDialog;
    N.applyArpeggioTracks = applyArpeggioTracks;
    N.applyVibrato = applyVibrato;
    N.showVibratoDialog = showVibratoDialog;
    N.runNoteEffectShortcut = runNoteEffectShortcut;
    N.ensureLayerCount = ensureLayerCount;
    N.applyTransposeToOctaveRange = applyTransposeToOctaveRange;
    N.showRangeProcessDialog = showRangeProcessDialog;
    N.foldToMinecraftRange = foldToMinecraftRange;
    N.getBestRangeOffset = getBestRangeOffset;
    N.applyRangeProcessing = applyRangeProcessing;
    N.applyInstrumentRangeSubstitute = applyInstrumentRangeSubstitute;
    N.setupPianoKeyboardDrag = setupPianoKeyboardDrag;
    N.createPianoKeyboardDOM = createPianoKeyboardDOM;
    N.attachPianoKeyEvent = attachPianoKeyEvent;
    N.refreshPianoKeyboardKeyLabels = refreshPianoKeyboardKeyLabels;
    N.showNumpadRangeSettings = showNumpadRangeSettings;
    N.togglePianoKeyboard = togglePianoKeyboard;
    N.centerPianoKeyboard = centerPianoKeyboard;
    N.schedulePianoKeyboardCenter = schedulePianoKeyboardCenter;
    N.openPianoKeyboard = openPianoKeyboard;
})(window.WebNBS);
