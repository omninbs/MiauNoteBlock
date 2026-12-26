/* 15-tracks.js — MiauNoteBlock 功能模块
   来源: 原 main.js L8010-L8640; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function $() { return N.$.apply(this, arguments); }
    function findTrackByLayer() { return N.findTrackByLayer.apply(this, arguments); }
    function getInstrumentNames() { return N.getInstrumentNames.apply(this, arguments); }
    function getLayerLock() { return N.getLayerLock.apply(this, arguments); }
    function getSoloLayerMap() { return N.getSoloLayerMap.apply(this, arguments); }
    function handlePasteOrSystemClipboard() { return N.handlePasteOrSystemClipboard.apply(this, arguments); }
    function i18nText() { return N.i18nText.apply(this, arguments); }
    function lockToMutedSolo() { return N.lockToMutedSolo.apply(this, arguments); }
    function markDirty() { return N.markDirty.apply(this, arguments); }
    function pushUndo() { return N.pushUndo.apply(this, arguments); }
    function segmentRemapLayers() { return N.segmentRemapLayers.apply(this, arguments); }
    function setDocumentNotes() { return N.setDocumentNotes.apply(this, arguments); }
    function showAppAlert() { return N.showAppAlert.apply(this, arguments); }
    function showAppPrompt() { return N.showAppPrompt.apply(this, arguments); }
    function syncNotesFromRoll() { return N.syncNotesFromRoll.apply(this, arguments); }
    function updateNoteCount() { return N.updateNoteCount.apply(this, arguments); }


    // 同步 pianoRoll.trackInfo 与 state.tracks
    function syncPianoRollTrackInfo() {
        if (!state.pianoRoll) return;
        for (var i = 0; i < state.tracks.length; i++) {
            var t = state.tracks[i];
            state.pianoRoll.setTrackInfo(t.layer, {
                name: t.name,
                muted: !!t.muted,
                solo: !!t.solo,
                volume: (t.volume !== undefined) ? t.volume : 100
            });
        }
    }

    function initTracks() {
        // 分析现有音符，建立轨道
        rebuildTracks();
        updateTrackPanelUI();
    }

    function rebuildTracks() {
        var layerSet = {};
        for (var i = 0; i < state.notes.length; i++) {
            var l = state.notes[i].layer;
            if (!layerSet[l]) {
                layerSet[l] = { count: 0, instrument: state.notes[i].instrument };
            }
            layerSet[l].count++;
        }

        if (state.song && state.song.layers) {
            for (var si = 0; si < state.song.layers.length; si++) {
                if (!layerSet[si]) {
                    layerSet[si] = { count: 0, instrument: 0 };
                }
            }
        }

        var layers = Object.keys(layerSet).map(Number).sort(function(a, b) { return a - b; });
        var newTracks = [];
        for (var j = 0; j < layers.length; j++) {
            var l = layers[j];
            // 优先从 state.song.layers 的 lock 字段初始化静音/独奏状态,
            // 不继承上一个文件的轨道状态
            var existing = findTrackByLayer(l);
            // 没有现有轨道时, 优先使用 state.song.layers 中保存的名称
            var savedLayer = (state.song && state.song.layers && state.song.layers[l]) ? state.song.layers[l] : null;
            var fallbackName = (savedLayer && savedLayer.name) ? savedLayer.name : ('Track ' + (j + 1));
            newTracks.push({
                name: existing ? existing.name : fallbackName,
                layer: l,
                muted: existing ? !!existing.muted : lockToMutedSolo(getLayerLock(l)).muted,
                solo: existing ? !!existing.solo : !!getSoloLayerMap()[l],
                volume: (existing && existing.volume !== undefined)
                    ? existing.volume
                    : ((savedLayer && savedLayer.volume !== undefined) ? savedLayer.volume : 100),
                instrument: layerSet[l].instrument,
                noteCount: layerSet[l].count
            });
        }

        // 如果没有轨道，创建默认轨道
        if (newTracks.length === 0) {
            var ms0 = lockToMutedSolo(getLayerLock(0));
            var saved0 = (state.song && state.song.layers && state.song.layers[0]) ? state.song.layers[0] : null;
            newTracks.push({
                name: (saved0 && saved0.name) ? saved0.name : 'Track 1',
                layer: 0,
                muted: ms0.muted,
                solo: !!getSoloLayerMap()[0],
                volume: (saved0 && saved0.volume !== undefined) ? saved0.volume : 100,
                instrument: 0,
                noteCount: 0
            });
        }

        state.tracks = newTracks;

        // 同步独奏激活状态: 从 NBS / 缓存恢复独奏轨道后, 播放判定才能生效
        var anySolo = false;
        for (var sk = 0; sk < newTracks.length; sk++) {
            if (newTracks[sk].solo) { anySolo = true; break; }
        }
        state.soloActive = anySolo;
    }

    function updateTrackPanelUI() {
        rebuildTracks();
        syncPianoRollTrackInfo();
        if (N.segmentNormalizeLanes && state.song && state.song.layers && state.song.layers.length) {
            N.segmentNormalizeLanes();
        }
        if (state.pianoRoll) {
            state.pianoRoll.trackCount = (state.song && state.song.layers) ? state.song.layers.length : 1;
            if (N.syncNbsLayerGroups) N.syncNbsLayerGroups();
            // 轨道数量变化时剔除已不存在的多选项
            if (state.pianoRoll.trackPanelSelectedLayers && state.pianoRoll.trackPanelSelectedLayers.length) {
                state.pianoRoll.trackPanelSelectedLayers = state.pianoRoll.trackPanelSelectedLayers.filter(function(l) {
                    return l >= 0 && l < state.pianoRoll.trackCount;
                });
            }
            state.pianoRoll.render();
        }
    }

    function updateTrackName(layerIndex, newName) {
        // 没有歌曲数据时自动初始化, 保证空工程下也能修改音轨名
        if (!state.song) state.song = {};
        if (!state.song.layers) state.song.layers = [];
        while (state.song.layers.length <= layerIndex) {
            state.song.layers.push({ name: 'Layer ' + (state.song.layers.length + 1), volume: 100, stereo: 100, lock: 0 });
        }
        pushUndo();
        state.song.layers[layerIndex].name = newName;
        // 同步更新内存中的轨道信息，否则 rebuildTracks 会用旧名称覆盖
        var track = findTrackByLayer(layerIndex);
        if (!track) {
            track = { layer: layerIndex, name: newName, muted: false, solo: false, volume: 100, instrument: 0, noteCount: 0 };
            state.tracks.push(track);
        } else {
            track.name = newName;
        }
        updateTrackPanelUI();
        markDirty();
    }

    function moveTrackUp(layerIndex) {
        if (!state.song || !state.song.layers || layerIndex <= 0) return;
        reorderTrack(layerIndex, layerIndex - 1, false);
    }

    function moveTrackDown(layerIndex) {
        if (!state.song || !state.song.layers || layerIndex >= state.song.layers.length - 1) return;
        reorderTrack(layerIndex, layerIndex + 1, false);
    }

    // 拖拽/上下移动排序: 将 fromLayer 移动到 toLayer 的位置
    // createNewLane=true: 松手在所有片段组之外的底部空白区 → 新建片段轨道接管该 NBS 轨道
    // 跨越不同片段轨道组 = 改变被移动 NBS 轨道的片段归属; 源片段轨道失去最后一条轨道时一并删除
    function reorderTrack(fromLayer, toLayer, createNewLane) {
        if (!state.song || !state.song.layers) return;
        var layersRef = state.song.layers;
        var fromObj = layersRef[fromLayer];
        if (!fromObj) return;
        var toObj = (!createNewLane && toLayer >= 0 && toLayer < layersRef.length) ? layersRef[toLayer] : null;
        // 先归一化; 归一化可能重排层号, 用对象引用定位回新的层号
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        layersRef = state.song.layers;
        fromLayer = layersRef.indexOf(fromObj);
        if (!createNewLane) toLayer = toObj ? layersRef.indexOf(toObj) : -1;
        if (fromLayer < 0) return;
        var count = layersRef.length;
        var targetIdx = createNewLane ? count - 1 : toLayer;
        if (!createNewLane && (targetIdx < 0 || targetIdx >= count || fromLayer === targetIdx)) return;
        if (createNewLane && fromLayer === targetIdx) {
            // 最后一条轨道拖到底部空白: 仍要新建片段轨道接管
        }
        pushUndo();
        var srcLane = N.segmentLaneOfLayer ? N.segmentLaneOfLayer(fromLayer) : -1;
        var dstLane = createNewLane ? -1 : (N.segmentLaneOfLayer ? N.segmentLaneOfLayer(toLayer) : -1);
        // 源片段轨道在移走该层后是否还保留其他 NBS 轨道
        var srcKeepsOthers = false;
        if (srcLane >= 0 && N.segmentLaneOwnedLayers && state.segmentLanes && state.segmentLanes[srcLane]) {
            srcKeepsOthers = N.segmentLaneOwnedLayers(state.segmentLanes[srcLane], srcLane).length > 1;
        }
        var sameLaneMove = !createNewLane && (dstLane === srcLane);
        // 归属变更必须在旧层号空间完成 (uid 解析与层号校验都依赖未重排的层数组)
        if (srcLane >= 0 && !sameLaneMove) {
            if (createNewLane) {
                if (N.segmentRemoveLayerFromLanes) N.segmentRemoveLayerFromLanes(fromLayer);
            } else if (dstLane >= 0) {
                if (N.segmentAssignLayerToLane) N.segmentAssignLayerToLane(fromLayer, dstLane);
            }
        }
        // 移动 layer 数组
        var movedLayer = layersRef.splice(fromLayer, 1)[0];
        layersRef.splice(targetIdx, 0, movedLayer);
        // 构建 旧层号 → 新层号 映射
        var layerMap = {};
        if (fromLayer < targetIdx) {
            layerMap[fromLayer] = targetIdx;
            for (var l = fromLayer + 1; l <= targetIdx; l++) layerMap[l] = l - 1;
        } else {
            layerMap[fromLayer] = targetIdx;
            for (var l2 = targetIdx; l2 < fromLayer; l2++) layerMap[l2] = l2 + 1;
        }
        for (var i = 0; i < state.notes.length; i++) {
            var oldLayer = state.notes[i].layer;
            if (layerMap[oldLayer] !== undefined) state.notes[i].layer = layerMap[oldLayer];
        }
        segmentRemapLayers(layerMap, null);
        // 片段块随轨道迁移到目标片段轨道 (原样保留起止/名称/音符, 不再按时间窗重新捕获拆散)
        if (srcLane >= 0 && !sameLaneMove) {
            var destLaneIdx = dstLane;
            if (createNewLane && N.segmentAppendLaneForLayer) {
                destLaneIdx = N.segmentAppendLaneForLayer(targetIdx);
            }
            if (destLaneIdx >= 0 && N.segmentRelocateLayerSegments) {
                N.segmentRelocateLayerSegments(srcLane, destLaneIdx, targetIdx, srcKeepsOthers);
            }
        }
        // 源片段轨道失去最后一条 NBS 轨道 → 删除空片段轨道 (片段已随轨道迁移)
        if (N.segmentCleanupEmptyLanes) N.segmentCleanupEmptyLanes();
        if (N.syncNbsLayerGroups) N.syncNbsLayerGroups();
        setDocumentNotes(state.notes);
        updateTrackPanelUI();
        markDirty();
    }

    function deleteTrack(layerIndex) {
        if (!state.song || !state.song.layers) return;
        if (state.song.layers.length <= 1) {
            showAppAlert('至少保留一条音轨。', {title: '删除音轨'});
            return;
        }
        var targetObj = state.song.layers[layerIndex];
        if (!targetObj) return;
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        layerIndex = state.song.layers.indexOf(targetObj);
        if (layerIndex < 0) return;
        pushUndo();
        var oldLayerCount = state.song.layers.length;
        var srcLane = N.segmentLaneOfLayer ? N.segmentLaneOfLayer(layerIndex) : -1;
        // 先在旧层号空间标记层归属移除 (此时层数组尚未缩短, 层号校验才准确)
        if (srcLane >= 0 && N.segmentRemoveLayerFromLanes) N.segmentRemoveLayerFromLanes(layerIndex);
        state.song.layers.splice(layerIndex, 1);
        // 移除该层的音符
        state.notes = state.notes.filter(function(n) { return n.layer !== layerIndex; });
        // 重新编号
        for (var i = 0; i < state.notes.length; i++) {
            if (state.notes[i].layer > layerIndex) state.notes[i].layer--;
        }
        var delMap = {};
        for (var dl = layerIndex + 1; dl < oldLayerCount; dl++) delMap[dl] = dl - 1;
        segmentRemapLayers(delMap, [layerIndex]);
        // 片段轨道失去最后一条 NBS 轨道 → 删除该片段轨道及其片段 (其中音符随层删除)
        if (N.segmentCleanupEmptyLanes) N.segmentCleanupEmptyLanes();
        if (N.segmentCaptureFromSong) N.segmentCaptureFromSong();
        if (N.syncNbsLayerGroups) N.syncNbsLayerGroups();
        setDocumentNotes(state.notes);
        updateTrackPanelUI();
        markDirty();
    }

    function setTrackVolume(layerIndex, volume) {
        if (!state.song) state.song = {};
        if (!state.song.layers) state.song.layers = [];
        while (state.song.layers.length <= layerIndex) {
            state.song.layers.push({ name: 'Layer ' + (state.song.layers.length + 1), volume: 100, stereo: 100, lock: 0 });
        }

        state.song.layers[layerIndex].volume = volume;

        var track = findTrackByLayer(layerIndex);
        if (!track) {
            track = {
                layer: layerIndex,
                name: (state.song.layers[layerIndex] && state.song.layers[layerIndex].name) || ('Track ' + (layerIndex + 1)),
                muted: false,
                solo: false,
                volume: volume,
                instrument: 0,
                noteCount: 0
            };
            state.tracks.push(track);
        } else {
            track.volume = volume;
        }

        if (state.pianoRoll) {
            var currentInfo = state.pianoRoll.getTrackInfo ? state.pianoRoll.getTrackInfo(layerIndex) : null;
            state.pianoRoll.setTrackInfo(layerIndex, {
                name: currentInfo && currentInfo.name ? currentInfo.name : track.name,
                muted: currentInfo ? !!currentInfo.muted : !!track.muted,
                solo: currentInfo ? !!currentInfo.solo : !!track.solo,
                volume: volume
            });
        }

        // 音量同步到片段轨道 (部分音量时保持每条 NBS 轨道独立音量)
        if (N.segmentSyncLaneStateFromLayers && !state.segmentsEditMode &&
            Array.isArray(state.segmentLanes) && state.segmentLanes.length) {
            N.segmentSyncLaneStateFromLayers();
        }
        updateTrackPanelUI();
        markDirty();
    }

    function bindTrackPanelEvents() {
        // 绑定在 piano_roll.js 内部完成 (hitTestTrackPanel)
        return;
    }

    function escapeHTML(str) {
        var div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ============ 上下文菜单 ============
    // 外观完全交给 style.css 的 .context-menu，避免内联样式与样式表互相覆盖
    function createContextMenuDOM() {
        if ($('context-menu')) return;
        var menu = document.createElement('div');
        menu.id = 'context-menu';
        menu.className = 'context-menu';
        document.body.appendChild(menu);
    }

    // 以被点击的菜单项为锚点计算子菜单弹出位置; 无锚点元素时退回鼠标指针
    function submenuAnchor(el, x, y) {
        if (el && el.getBoundingClientRect) {
            var rect = el.getBoundingClientRect();
            return { left: rect.right, right: rect.right, top: rect.top, bottom: rect.bottom };
        }
        return { left: x, right: x, top: y, bottom: y };
    }

    function showContextMenu(x, y, noteIds, isLongPress) {
        var menu = $('context-menu');
        if (!menu) return;
        hideContextMenu();

        // 入参统一为「画布内坐标」: 菜单定位需要转成 client 坐标,
        // 粘贴需要保留画布坐标才能换算到鼠标所在格子
        state.contextMenuCanvasX = x;
        state.contextMenuCanvasY = y;
        var cRect = (state.pianoRoll && state.pianoRoll.canvas)
            ? state.pianoRoll.canvas.getBoundingClientRect()
            : { left: 0, top: 0 };
        x += cRect.left;
        y += cRect.top;

        state.contextMenuTarget = noteIds;
        var hasSelection = noteIds.length > 0;

        var t = i18nText;

        // Win11 风格: 顶部一排图标快捷操作 (图标在上, 文字在下)
        function quick(action, icon, label, disabled) {
            return '<button type="button" class="ctx-quick-btn' + (disabled ? ' is-disabled' : '')
                + '" data-action="' + action + '"' + (disabled ? ' disabled' : '') + '>'
                + '<i class="fa-solid ' + icon + '"></i><span>' + label + '</span></button>';
        }
        // Win11 风格列表项: 左图标 + 文字 + 右侧快捷键/子菜单箭头
        function item(action, icon, label, shortcut, hasSub) {
            return '<div class="ctx-item" data-action="' + action + '">'
                + '<span class="ctx-icon"><i class="fa-solid ' + icon + '"></i></span>'
                + '<span class="ctx-label">' + label + '</span>'
                + (shortcut ? '<span class="ctx-shortcut">' + shortcut + '</span>' : '')
                + (hasSub ? '<span class="ctx-arrow"><i class="fa-solid fa-chevron-right"></i></span>' : '')
                + '</div>';
        }

        var html = '<div class="ctx-quick-row">'
            + quick('cut', 'fa-scissors', t('剪切'), !hasSelection)
            + quick('copy', 'fa-copy', t('复制'), !hasSelection)
            + quick('paste', 'fa-paste', t('粘贴'), false)
            + quick('delete', 'fa-trash-can', t('删除'), !hasSelection)
            + '</div>';
        html += '<div class="ctx-separator"></div>';
        html += item('select-all', 'fa-object-group', t('全选'), 'Ctrl+A');
        html += item('condition-select', 'fa-filter', t('条件选择'));
        if (hasSelection) {
            html += '<div class="ctx-separator"></div>';
            html += item('change-instrument', 'fa-music', t('更改乐器'), '', true);
            html += item('change-volume', 'fa-volume-high', t('更改音量'));
            html += item('change-pan', 'fa-arrows-left-right', t('更改声像'));
            html += item('note-functions', 'fa-sliders', t('功能'), '', true);
        }

        menu.innerHTML = html;
        menu.style.display = 'block';
        window.WebNBSPositionFlyout(menu, { left: x, right: x, top: y, bottom: y });

        // 绑定菜单项事件 (快捷按钮与列表项共用同一套动作)
        var rows = menu.querySelectorAll('.ctx-item, .ctx-quick-btn');
        for (var i = 0; i < rows.length; i++) {
            rows[i].addEventListener('click', function(e) {
                e.stopPropagation();
                if (this.classList.contains('is-disabled')) return;
                var action = this.dataset.action;
                if (action === 'change-instrument') {
                    showInstrumentSubMenu(x, y, noteIds, this);
                    return;
                }
                if (action === 'note-functions') {
                    // 子菜单: 保持主菜单打开, 紧贴被点击项右侧展开
                    showNoteFunctionsSubMenu(x, y, noteIds, this);
                    return;
                }
                handleContextAction(action, x, y);
                hideContextMenu();
            });
        }
    }

    function hideContextMenu() {
        var menu = $('context-menu');
        if (menu) menu.style.display = 'none';
        // 也隐藏子菜单
        var subMenu = $('instrument-submenu');
        if (subMenu) subMenu.remove();
        var fnSub = $('note-functions-submenu');
        if (fnSub) fnSub.remove();
        state.contextMenuTarget = null;
        state.contextMenuCanvasX = null;
        state.contextMenuCanvasY = null;
    }

    // 把整屏模态弹窗转为「鼠标处悬浮小窗」:
    // - 去掉遮罩, 点击空白不关闭 (只能点取消/确定)
    // - 内容定位在鼠标指针附近, 自动避让视口边缘
    function floatPopupContent(wrapper, anchor) {
        if (!wrapper) return;
        var popup = wrapper.querySelector('.popup');
        var content = wrapper.querySelector('.popup-content');
        if (!popup || !content) return;
        wrapper.setAttribute('data-float', '1');
        // 小屏改用整页样式, 不跟随鼠标定位
        if (window.innerWidth <= 768) return;
        popup.classList.add('popup-float');
        content.style.pointerEvents = 'auto';
        var x = anchor && isFinite(anchor.x) ? anchor.x : (window.innerWidth / 2);
        var y = anchor && isFinite(anchor.y) ? anchor.y : (window.innerHeight / 2);
        if (window.WebNBSPositionFlyout) {
            window.WebNBSPositionFlyout(content, { left: x, right: x, top: y, bottom: y });
        }
    }
    N.floatPopupContent = floatPopupContent;

    // 音符右键 → 「功能」子菜单: 只放需要选中音符才能用的功能
    // 使用统一的 .ctx-submenu 样式, 位置紧贴被点击的菜单项展开
    function showNoteFunctionsSubMenu(x, y, noteIds, anchorEl) {
        var existing = $('note-functions-submenu');
        if (existing) existing.remove();
        var t = i18nText;
        var items = [
            { key: 'sustain-fill', label: t('延音填充'), icon: 'fa-solid fa-fill-drip', shortcut: 'Ctrl+Shift+1' },
            { key: 'clear-sustain', label: t('清除延音'), icon: 'fa-solid fa-eraser', shortcut: 'Ctrl+Shift+2' },
            { key: 'pitch-shift', label: t('音调偏移'), icon: 'fa-solid fa-music', shortcut: 'Ctrl+Shift+3' },
            { key: 'arpeggio-tracks', label: t('上下起伏'), icon: 'fa-solid fa-arrows-up-down', shortcut: 'Ctrl+Shift+4' },
            { key: 'vibrato', label: t('颤音'), icon: 'fa-solid fa-wave-square', shortcut: 'Ctrl+Shift+5' }
        ];
        var sub = document.createElement('div');
        sub.id = 'note-functions-submenu';
        sub.className = 'ctx-submenu';

        var runAction = function(key) {
            if (state.pianoRoll) {
                // 确保右键时选中的音符仍是当前选区 (右键不会改变选择, 这里只做兜底)
                var sel = state.pianoRoll.getSelectedNotes ? state.pianoRoll.getSelectedNotes() : [];
                if ((!sel || sel.length === 0) && noteIds && noteIds.length) {
                    state.pianoRoll.selectNotes(noteIds);
                }
            }
            if (key === 'sustain-fill' && N.showSustainFillDialog) N.showSustainFillDialog({ x: x, y: y });
            else if (key === 'clear-sustain' && N.showClearSustainDialog) N.showClearSustainDialog({ x: x, y: y });
            else if (key === 'pitch-shift' && N.showPitchShiftDialog) N.showPitchShiftDialog({ x: x, y: y });
            else if (key === 'arpeggio-tracks' && N.showArpeggioTracksDialog) N.showArpeggioTracksDialog({ x: x, y: y });
            else if (key === 'vibrato' && N.showVibratoDialog) N.showVibratoDialog({ x: x, y: y });
        };

        for (var i = 0; i < items.length; i++) {
            (function(it) {
                var row = document.createElement('div');
                row.className = 'ctx-item';
                row.innerHTML = '<span class="ctx-icon"><i class="' + it.icon + '"></i></span>'
                    + '<span class="ctx-label">' + it.label + '</span>'
                    + (it.shortcut ? '<span class="ctx-shortcut">' + it.shortcut + '</span>' : '');
                row.addEventListener('click', function(ev) {
                    ev.stopPropagation();
                    hideContextMenu();
                    runAction(it.key);
                });
                sub.appendChild(row);
            })(items[i]);
        }

        document.body.appendChild(sub);
        window.WebNBSPositionFlyout(sub, submenuAnchor(anchorEl, x, y), { placement: 'right-start', gap: 2 });

        var closeHandler = function(ev) {
            if (!sub.contains(ev.target)) {
                sub.remove();
                document.removeEventListener('mousedown', closeHandler, true);
                document.removeEventListener('touchstart', closeHandler, true);
            }
        };
        setTimeout(function() {
            document.addEventListener('mousedown', closeHandler, true);
            document.addEventListener('touchstart', closeHandler, true);
        }, 50);
    }


    // ============ 时间栏右键菜单 (播放跟随 / 区间) ============
    function persistBool(key, value) {
        try { localStorage.setItem(key, value ? '1' : '0'); } catch (e) {}
    }
    function showTimelineContextMenu(x, y, tick) {
        var menu = $('context-menu');
        if (!menu) return;
        hideContextMenu();

        var t = i18nText;
        var roll = state.pianoRoll;
        var follow = state.followProgress !== false;
        var mode = state.followMode || 'frame';
        var startPlay = !!state.regionStartPlay;
        var stopAfter = !!state.regionStopAfter;
        var hasRegion = !!(roll && roll.hasRegion && roll.hasRegion());

        // 复选框 (Win 风格勾选框): 选中时蓝底白勾
        function box(active) {
            return '<span class="ctx-box' + (active ? ' on' : '') + '">'
                + '<i class="fa-solid fa-check"></i></span>';
        }
        // 单选框 (圆点)
        function radio(active) {
            return '<span class="ctx-radio' + (active ? ' on' : '') + '"></span>';
        }

        var html = '';
        // 创建区间放在第一位
        html += '<div class="ctx-item" data-action="region-create"><span class="ctx-icon"><i class="fa-solid fa-arrows-left-right"></i></span> ' + t('创建区间') + '</div>';
        if (hasRegion) {
            html += '<div class="ctx-item" data-action="region-clear"><span class="ctx-icon"><i class="fa-solid fa-xmark"></i></span> ' + t('清除区间') + '</div>';
        }
        html += '<div class="ctx-separator"></div>';
        html += '<div class="ctx-title">' + t('进度条') + '</div>';
        html += '<div class="ctx-item ctx-option" data-action="follow-toggle">' + box(follow)
            + '<span class="ctx-label">' + t('播放时跟随进度条') + '</span></div>';
        html += '<div class="ctx-item ctx-option ctx-sub" data-action="follow-mode" data-mode="page">' + radio(mode === 'page')
            + '<span class="ctx-label">' + t('按页') + '</span></div>';
        html += '<div class="ctx-item ctx-option ctx-sub" data-action="follow-mode" data-mode="tick">' + radio(mode === 'tick')
            + '<span class="ctx-label">' + t('按刻') + '</span></div>';
        html += '<div class="ctx-item ctx-option ctx-sub" data-action="follow-mode" data-mode="frame">' + radio(mode === 'frame')
            + '<span class="ctx-label">' + t('按帧') + '</span></div>';
        html += '<div class="ctx-separator"></div>';
        html += '<div class="ctx-item ctx-option" data-action="region-start">' + box(startPlay)
            + '<span class="ctx-label">' + t('在区间时开始播放') + '</span></div>';
        html += '<div class="ctx-item ctx-option" data-action="region-stop">' + box(stopAfter)
            + '<span class="ctx-label">' + t('在区间后停止播放') + '</span></div>';

        menu.innerHTML = html;
        menu.style.display = 'block';
        window.WebNBSPositionFlyout(menu, { left: x, right: x, top: y, bottom: y });

        var items = menu.querySelectorAll('.ctx-item');
        for (var i = 0; i < items.length; i++) {
            items[i].addEventListener('click', function(e) {
                e.stopPropagation();
                if (this.classList.contains('ctx-disabled')) return;
                var action = this.dataset.action;
                if (action === 'follow-toggle') {
                    // 只切换「是否跟随」; 平滑/按页由跟随方式决定, 两者互不覆盖
                    state.followProgress = !(state.followProgress !== false);
                    persistBool('noteblock.follow_progress', state.followProgress);
                    if (N.syncFollowState) N.syncFollowState();
                } else if (action === 'follow-mode') {
                    state.followMode = this.dataset.mode || 'frame';
                    try { localStorage.setItem('noteblock.follow_mode', state.followMode); } catch (err) {}
                    // 按帧/按刻 = 播放头居中跟随; 按页 = 书本翻页 (不与居中叠加)
                    if (N.syncFollowState) N.syncFollowState();
                } else if (action === 'region-start') {
                    state.regionStartPlay = !state.regionStartPlay;
                    persistBool('noteblock.region_start_play', state.regionStartPlay);
                    var rsChk = $('settings-region-start-play');
                    if (rsChk) rsChk.checked = !!state.regionStartPlay;
                } else if (action === 'region-stop') {
                    state.regionStopAfter = !state.regionStopAfter;
                    persistBool('noteblock.region_stop_after', state.regionStopAfter);
                    var rtChk = $('settings-region-stop-after');
                    if (rtChk) rtChk.checked = !!state.regionStopAfter;
                } else if (action === 'region-create') {
                    if (roll && roll.setRegion) {
                        var head = (roll.currentTick !== undefined && roll.currentTick !== null)
                            ? roll.currentTick : (state.currentTick || 0);
                        roll.setRegion(Math.round(head), tick);
                    }
                    hideContextMenu();
                    return;
                } else if (action === 'region-clear') {
                    if (roll && roll.clearRegion) roll.clearRegion();
                    hideContextMenu();
                    return;
                }
                // 勾选类操作后重绘同一位置的菜单, 保留即时反馈
                showTimelineContextMenu(x, y, tick);
            });
        }
    }

    function handleContextAction(action, x, y) {
        var noteIds = state.contextMenuTarget;
        var hasNotes = noteIds && noteIds.length > 0;

        switch (action) {
            case 'select-all':
                if (state.pianoRoll) state.pianoRoll.selectAll();
                return;
            case 'condition-select':
                showConditionSelectDialog(x, y);
                return;
            case 'paste':
                var pasteTick, pasteLayer;
                // 使用画布内坐标换算 (x/y 此时已是 client 坐标, 不能直接换算格子)
                var cx = state.contextMenuCanvasX, cy = state.contextMenuCanvasY;
                if (state.pianoRoll && typeof cx === 'number' && typeof cy === 'number') {
                    pasteTick = state.pianoRoll._screenToTick(cx);
                    pasteLayer = state.pianoRoll._screenToLayer(cy);
                    if (!isFinite(pasteTick) || pasteTick < 0) pasteTick = 0;
                    if (!isFinite(pasteLayer) || pasteLayer < 0) pasteLayer = 0;
                }
                handlePasteOrSystemClipboard(pasteTick, pasteLayer);
                return;
        }

        if (!hasNotes) return;

        switch (action) {
            case 'delete':
                pushUndo();
                if (state.pianoRoll) {
                    state.pianoRoll.selectNotes(noteIds);
                    state.pianoRoll.deleteSelected();
                    syncNotesFromRoll();
                }
                updateNoteCount();
                markDirty();
                break;
            case 'copy':
                if (state.pianoRoll) {
                    state.pianoRoll.selectNotes(noteIds);
                    state.pianoRoll.copySelected();
                    state.clipboard = state.pianoRoll.clipboard;
                }
                break;
            case 'cut':
                if (state.pianoRoll) {
                    state.pianoRoll.selectNotes(noteIds);
                    state.pianoRoll.copySelected();
                    state.clipboard = state.pianoRoll.clipboard;
                    pushUndo();
                    state.pianoRoll.deleteSelected();
                    syncNotesFromRoll();
                    updateNoteCount();
                    markDirty();
                }
                break;
            case 'change-instrument':
                showInstrumentSubMenu(x, y, noteIds);
                break;
            case 'change-volume':
                // 传入右键位置 → 悬浮小窗 (与功能弹窗一致)
                showVolumeDialog(noteIds, { x: x, y: y });
                break;
            case 'change-pan':
                showPanDialog(noteIds, { x: x, y: y });
                break;
            case 'note-functions':
                showNoteFunctionsSubMenu(x, y, noteIds);
                break;
        }
    }

    function showInstrumentSubMenu(x, y, noteIds, anchorEl) {
        var existing = $('instrument-submenu');
        if (existing) existing.remove();

        var names = getInstrumentNames();
        var colors = (window.NOTE_COLORS && window.NOTE_COLORS.length >= 20) ? window.NOTE_COLORS : ['#d4a96a','#8b5a2b','#c84b3c','#f0e68c','#dcdcdc','#6b8e23','#87ceeb','#fffacd','#fff0f5','#ffb6c1','#b0c4de','#daa520','#cd853f','#ffd700','#cd5c5c','#e6e6fa','#c46b3d','#8b6f47','#5c8b5c','#3d7a6b'];

        // 自定义音色库
        var citems = (window.CustomInstruments) ? CustomInstruments.list() : [];

        var sub = document.createElement('div');
        sub.id = 'instrument-submenu';
        sub.style.cssText = 'position:fixed;z-index:10000;'
            + 'background:rgba(22,33,62,0.95);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);'
            + 'border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:4px 0;display:flex;'
            + 'box-shadow:0 8px 32px rgba(0,0,0,0.5);color:#eaeaea;font-size:12px;max-height:340px;';

        // 左列: 内置音色
        var leftCol = document.createElement('div');
        leftCol.style.cssText = 'flex:1;min-width:170px;max-height:330px;overflow-y:auto;';
        // 右列: 自定义音色 (无自定义音色时整列隐藏)
        var rightCol = document.createElement('div');
        rightCol.style.cssText = 'flex:1;min-width:170px;max-height:330px;overflow-y:auto;border-left:1px solid rgba(255,255,255,0.12);';

        // ---- 内置音色 ----
        for (var i = 0; i < names.length; i++) {
            var color = colors[i] || '#d4a96a';
            var item = document.createElement('div');
            item.className = 'ctx-item';
            item.style.cssText = 'padding:6px 12px;cursor:pointer;display:flex;align-items:center;gap:8px;';
            item.innerHTML = '<span style="display:inline-block;width:20px;height:20px;flex-shrink:0;position:relative;border-radius:4px;overflow:hidden;background:' + color + ';">'
                + '<img src="static/sprites/spr_instrumenticons/inst_' + i + '.png" style="position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;border-radius:4px;" /></span> ' + names[i];
            item.dataset.instrument = i;

            item.addEventListener('mouseenter', function() { this.style.background = 'rgba(255,255,255,0.08)'; });
            item.addEventListener('mouseleave', function() { this.style.background = ''; });
            // 移动端: touchstart 阻止冒泡, 防止 capture 阶段误关菜单; 用 click 触发选择
            item.addEventListener('touchstart', function(e) {
                e.stopPropagation();
            }, { passive: true });
            item.addEventListener('click', (function(inst) {
                return function(e) {
                    // 点击音色时播放预览音效（使用钢琴键盘选中的音调）
                    var selectedKey = getSelectedPianoKey();
                    if (selectedKey !== null && window.AudioEngine && AudioEngine.playNote) {
                        AudioEngine.playNote(inst, selectedKey, 80);
                    }
                    changeInstrumentForNotes(noteIds, inst);
                    if ($('instrument-submenu')) $('instrument-submenu').remove();
                    hideContextMenu();
                    e.stopPropagation();
                };
            })(i));
            leftCol.appendChild(item);
        }

        // ---- 自定义音色 (右列, 纯色方块图标) ----
        if (citems.length > 0) {
            for (var ci = 0; ci < citems.length; ci++) {
                (function(cinst) {
                    var citem = cinst;
                    var cColor = citem.color || '#4aa3ff';
                    var cName = String(citem.name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                    var cItem = document.createElement('div');
                    cItem.className = 'ctx-item';
                    cItem.style.cssText = 'padding:6px 12px;cursor:pointer;display:flex;align-items:center;gap:8px;';
                    cItem.innerHTML = '<span style="display:inline-block;width:20px;height:20px;flex-shrink:0;border-radius:4px;background:' + cColor + ';box-shadow:inset 0 0 0 1px rgba(0,0,0,0.25);"></span> ' + cName;
                    cItem.title = cName;
                    cItem.addEventListener('mouseenter', function() { this.style.background = 'rgba(255,255,255,0.08)'; });
                    cItem.addEventListener('mouseleave', function() { this.style.background = ''; });
                    cItem.addEventListener('touchstart', function(e) { e.stopPropagation(); }, { passive: true });
                    cItem.addEventListener('click', (function(inst) {
                        return function(e) {
                            var selectedKey = getSelectedPianoKey();
                            if (selectedKey !== null && window.AudioEngine && AudioEngine.playNote) {
                                AudioEngine.playNote(inst, selectedKey, 80);
                            }
                            changeInstrumentForNotes(noteIds, inst);
                            if ($('instrument-submenu')) $('instrument-submenu').remove();
                            hideContextMenu();
                            e.stopPropagation();
                        };
                    })(citem.instrument));
                    rightCol.appendChild(cItem);
                })(citems[ci]);
            }
        } else {
            rightCol.style.display = 'none';
        }

        sub.appendChild(leftCol);
        sub.appendChild(rightCol);

        document.body.appendChild(sub);
        window.WebNBSPositionFlyout(sub, submenuAnchor(anchorEl, x, y), { placement: 'right-start', gap: 2 });

        // 点击其他地方关闭子菜单
        var closeSub = function(e) {
            if (!sub.contains(e.target)) {
                sub.remove();
                document.removeEventListener('click', closeSub);
            }
        };
        setTimeout(function() {
            document.addEventListener('click', closeSub);
        }, 10);
    }

    // 条件选择弹窗: 勾选要忽略(取消选择)的音色
    // - 若当前已有选择, 则从选区中移除被勾选音色的音符
    // - 若当前无选择, 则先全选再移除 (等价于"全部音符中筛选")
    function showConditionSelectDialog(x, y) {
        // 移除已存在的弹窗
        var existing = $('condition-select-dialog');
        if (existing) existing.remove();

        var names = getInstrumentNames();
        var colors = (window.NOTE_COLORS && window.NOTE_COLORS.length >= 20) ? window.NOTE_COLORS : ['#d4a96a','#8b5a2b','#c84b3c','#f0e68c','#dcdcdc','#6b8e23','#87ceeb','#fffacd','#fff0f5','#ffb6c1','#b0c4de','#daa520','#cd853f','#ffd700','#cd5c5c','#e6e6fa','#c46b3d','#8b6f47','#5c8b5c','#3d7a6b'];

        var hasSelection = state.pianoRoll && state.pianoRoll.getSelectedNoteIds().length > 0;
        var hint = hasSelection ? i18nText('勾选要从当前选择中移除的音色') : i18nText('当前无选择, 将先全选再筛选。勾选要排除的音色');

        var dlg = document.createElement('div');
        dlg.id = 'condition-select-dialog';
        dlg.style.cssText = 'position:fixed;z-index:10001;'
            + 'background:rgba(22,33,62,0.96);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);'
            + 'border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:12px;'
            + 'box-shadow:0 8px 32px rgba(0,0,0,0.5);color:#eaeaea;font-size:12px;min-width:240px;max-width:320px;';

        var html = '<div style="font-size:13px;font-weight:600;margin-bottom:4px;">' + i18nText('条件选择') + '</div>';
        html += '<div style="font-size:11px;color:#9aa;margin-bottom:10px;line-height:1.4;">' + hint + '</div>';
        html += '<div style="display:flex;flex-wrap:wrap;gap:4px;max-height:220px;overflow-y:auto;margin-bottom:10px;">';
        for (var i = 0; i < names.length; i++) {
            var color = colors[i] || '#d4a96a';
            html += '<label style="display:flex;align-items:center;gap:4px;padding:4px 6px;border-radius:6px;cursor:pointer;background:rgba(255,255,255,0.04);transition:background 0.12s;" '
                + 'onmouseover="this.style.background=\'rgba(255,255,255,0.1)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.04)\'">'
                + '<input type="checkbox" data-instrument="' + i + '" style="accent-color:#5b8def;cursor:pointer;">'
                + '<span style="display:inline-block;width:16px;height:16px;border-radius:3px;background:' + color + ';flex-shrink:0;"></span>'
                + '<span>' + names[i] + '</span></label>';
        }
        html += '</div>';
        html += '<div style="display:flex;gap:8px;justify-content:flex-end;">'
            + '<button id="cond-cancel" class="popup-btn" style="padding:6px 14px;border-radius:6px;cursor:pointer;">' + i18nText('取消') + '</button>'
            + '<button id="cond-ok" class="popup-btn popup-btn-primary" style="padding:6px 14px;border-radius:6px;cursor:pointer;background:var(--accent-blue);color:#fff;border:none;">' + i18nText('确认') + '</button>'
            + '</div>';
        dlg.innerHTML = html;
        document.body.appendChild(dlg);

        window.WebNBSPositionFlyout(dlg, { left: x, right: x, top: y, bottom: y });

        // 取消
        var cancelBtn = dlg.querySelector('#cond-cancel');
        if (cancelBtn) cancelBtn.addEventListener('click', function() { dlg.remove(); });
        // 确认
        var okBtn = dlg.querySelector('#cond-ok');
        if (okBtn) okBtn.addEventListener('click', function() {
            var checks = dlg.querySelectorAll('input[type=checkbox]:checked');
            var ignoreList = [];
            for (var c = 0; c < checks.length; c++) ignoreList.push(parseInt(checks[c].dataset.instrument));
            if (state.pianoRoll && ignoreList.length > 0) {
                state.pianoRoll.filterSelectionByInstrument(ignoreList);
            }
            dlg.remove();
        });

        // 点击外部关闭
        var closeDlg = function(e) {
            if (!dlg.contains(e.target)) {
                dlg.remove();
                document.removeEventListener('click', closeDlg);
            }
        };
        setTimeout(function() { document.addEventListener('click', closeDlg); }, 10);
    }

    // 获取钢琴键盘当前选中的音调
    function getSelectedPianoKey() {
        var keyboard = $('piano-keyboard');
        if (!keyboard) return null;
        var selected = keyboard.querySelector('.piano-key.selected');
        if (selected) return parseInt(selected.dataset.key);
        return null;
    }

    function changeInstrumentForNotes(noteIds, instrument) {
        pushUndo();
        // note id 为字符串（如 "note_1"），直接作为 key，不要 parseInt
        var idSet = {};
        for (var k = 0; k < noteIds.length; k++) {
            idSet[noteIds[k]] = true;
        }
        // 同时更新 state.notes 与 pianoRoll.notes，避免两侧引用不一致导致 UI 不刷新
        function applyTo(list) {
            if (!list) return;
            for (var i = 0; i < list.length; i++) {
                if (idSet[list[i].id]) {
                    list[i].instrument = instrument;
                }
            }
        }
        applyTo(state.notes);
        if (state.pianoRoll) applyTo(state.pianoRoll.notes);
        if (state.pianoRoll) {
            state.pianoRoll.render();
        }
        updateNoteCount();
        updateTrackPanelUI();
        markDirty();
    }

    function showVolumeDialog(noteIds, anchor) {
        showAppPrompt('输入音量 (0-100):', '100', {
            title: '修改音量',
            icon: 'fa-solid fa-volume-high',
            anchor: anchor || null
        }).then(function(vol) {
            if (vol === null) return;
            var v = parseInt(vol);
            if (isNaN(v)) return;
            v = Math.max(0, Math.min(100, v));
            pushUndo();
            for (var i = 0; i < state.notes.length; i++) {
                if (noteIds.indexOf(state.notes[i].id) !== -1) {
                    state.notes[i].velocity = v;
                }
            }
            if (state.pianoRoll) {
                state.pianoRoll.render();
            }
            markDirty();
        });
    }

    // 更改声像: 悬浮滑块弹窗, 0 = 最左, 50 = 居中, 100 = 最右
    // 设计: 用一个可视化滑块代替数字输入, 选中多个音符时批量应用.
    // 契约: 未传 noteIds 时使用当前选区; 点击应用才写入并记录撤销点.
    function showPanDialog(noteIds, anchor) {
        if (!state.pianoRoll) return;
        var ids = (noteIds && noteIds.length) ? noteIds
            : (state.pianoRoll.getSelectedNoteIds ? state.pianoRoll.getSelectedNoteIds() : []);
        if (!ids.length) return;
        var existing = $('pan-popup');
        if (existing) existing.remove();

        var idSet = {};
        for (var i = 0; i < ids.length; i++) idSet[ids[i]] = true;
        var initial = 50;
        var found = false;
        for (var j = 0; j < state.notes.length && !found; j++) {
            if (idSet[state.notes[j].id]) {
                initial = isFinite(state.notes[j].pan) ? state.notes[j].pan : 50;
                found = true;
            }
        }
        var value = Math.max(0, Math.min(100, Math.round(initial)));

        var html = '<div class="popup active" id="pan-popup">'
            + '<div class="popup-content">'
            + '<div class="settings-header">'
            + '<i class="fa-solid fa-arrows-left-right"></i>'
            + '<h4>更改声像</h4>'
            + '<button class="settings-close-btn" id="pan-close-x" title="关闭">&times;</button>'
            + '</div>'
            + '<div class="settings-body dlg-body">'
            + '<div class="dlg-hint"><i class="fa-solid fa-circle-info"></i>'
            + '<span>' + i18nText('已选择') + ' ' + ids.length + ' ' + i18nText('个音符')
            + ' · 0 = 最左，50 = 居中，100 = 最右</span></div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">声像位置</span>'
            + '<div class="dlg-slider-row">'
            + '<input type="range" id="pan-slider" class="dlg-slider" min="0" max="100" step="1" value="' + value + '">'
            + '<span class="dlg-slider-value" id="pan-value"></span>'
            + '</div>'
            + '<div class="dlg-preset-row" id="pan-presets">'
            + '<button type="button" class="dlg-preset" data-pan="0" title="最左">L</button>'
            + '<button type="button" class="dlg-preset" data-pan="50" title="居中">C</button>'
            + '<button type="button" class="dlg-preset" data-pan="100" title="最右">R</button>'
            + '</div>'
            + '<span class="dlg-footnote">负数向左，正数向右；50 为正中</span>'
            + '</div>'
            + '</div>'
            + '<div class="popup-actions">'
            + '<button class="popup-btn popup-btn-cancel" id="pan-cancel-btn">取消</button>'
            + '<button class="popup-btn popup-btn-primary" id="pan-ok-btn">应用</button>'
            + '</div>'
            + '</div></div>';

        var wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        document.body.appendChild(wrapper);
        if (anchor && N.floatPopupContent) N.floatPopupContent(wrapper, anchor);

        var slider = wrapper.querySelector('#pan-slider');
        var valueEl = wrapper.querySelector('#pan-value');
        var presets = wrapper.querySelectorAll('#pan-presets .dlg-preset');

        function formatPan(v) {
            if (v === 50) return 'C';
            return v < 50 ? ('L ' + Math.round((50 - v) * 2) + '%') : ('R ' + Math.round((v - 50) * 2) + '%');
        }
        function update() {
            slider.value = String(value);
            valueEl.textContent = formatPan(value);
            for (var p = 0; p < presets.length; p++) {
                presets[p].classList.toggle('active', parseInt(presets[p].getAttribute('data-pan'), 10) === value);
            }
        }
        slider.addEventListener('input', function() {
            value = Math.max(0, Math.min(100, parseInt(slider.value, 10) || 0));
            update();
        });
        for (var pi = 0; pi < presets.length; pi++) {
            presets[pi].addEventListener('click', function() {
                value = parseInt(this.getAttribute('data-pan'), 10) || 0;
                update();
            });
        }

        function close() {
            var p = $('pan-popup');
            if (p) p.remove();
        }
        wrapper.querySelector('#pan-close-x').addEventListener('click', close);
        wrapper.querySelector('#pan-cancel-btn').addEventListener('click', close);
        wrapper.querySelector('#pan-ok-btn').addEventListener('click', function() {
            pushUndo();
            function applyPan(list) {
                if (!list) return;
                for (var k = 0; k < list.length; k++) {
                    if (idSet[list[k].id]) list[k].pan = value;
                }
            }
            applyPan(state.notes);
            applyPan(state.pianoRoll.notes);
            if (state.pianoRoll) {
                state.pianoRoll._fullRedrawNeeded = true;
                state.pianoRoll.render();
            }
            markDirty();
            close();
        });
        wrapper.addEventListener('click', function(e) {
            if (e.target === wrapper || e.target === wrapper.firstElementChild) close();
        });
        update();
    }

    // ============ 自定义音色系统 UI ============
    var CI_PRESET_COLORS = ['#ff6b6b','#ff9f43','#ffd93d','#6bcb77','#4aa3ff','#a55eea','#ff7ab8','#7fc8f8','#c3a6ff','#f8a5c2','#f7b731','#26de81','#45aaf2','#fd9644','#d1d8e0','#63cdda','#ff8c42','#b8e986','#778beb','#e17055'];

    // ---- 导出 ----
    N.syncPianoRollTrackInfo = syncPianoRollTrackInfo;
    N.initTracks = initTracks;
    N.rebuildTracks = rebuildTracks;
    N.updateTrackPanelUI = updateTrackPanelUI;
    N.updateTrackName = updateTrackName;
    N.moveTrackUp = moveTrackUp;
    N.moveTrackDown = moveTrackDown;
    N.reorderTrack = reorderTrack;
    N.deleteTrack = deleteTrack;
    N.setTrackVolume = setTrackVolume;
    N.bindTrackPanelEvents = bindTrackPanelEvents;
    N.escapeHTML = escapeHTML;
    N.createContextMenuDOM = createContextMenuDOM;
    N.showContextMenu = showContextMenu;
    N.showTimelineContextMenu = showTimelineContextMenu;
    N.hideContextMenu = hideContextMenu;
    N.handleContextAction = handleContextAction;
    N.showInstrumentSubMenu = showInstrumentSubMenu;
    N.showConditionSelectDialog = showConditionSelectDialog;
    N.getSelectedPianoKey = getSelectedPianoKey;
    N.changeInstrumentForNotes = changeInstrumentForNotes;
    N.showVolumeDialog = showVolumeDialog;
    N.showPanDialog = showPanDialog;
    N.CI_PRESET_COLORS = CI_PRESET_COLORS;
})(window.WebNBS);
