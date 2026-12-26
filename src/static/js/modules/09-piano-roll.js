/* 09-piano-roll.js — MiauNoteBlock 功能模块
   来源: 原 main.js L4666-L4931; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function $() { return N.$.apply(this, arguments); }
    function addLyricLane() { return N.addLyricLane.apply(this, arguments); }
    function closeTransientFloats() { return N.closeTransientFloats.apply(this, arguments); }
    function commitLyricClipDrag() { return N.commitLyricClipDrag.apply(this, arguments); }
    function createLyricClip() { return N.createLyricClip.apply(this, arguments); }
    function deleteTrack() { return N.deleteTrack.apply(this, arguments); }
    function ensureLyricLanes() { return N.ensureLyricLanes.apply(this, arguments); }
    function findTrackByLayer() { return N.findTrackByLayer.apply(this, arguments); }
    function i18nText() { return N.i18nText.apply(this, arguments); }
    function markDirty() { return N.markDirty.apply(this, arguments); }
    function moveLyricLaneTo() { return N.moveLyricLaneTo.apply(this, arguments); }
    function moveTrackDown() { return N.moveTrackDown.apply(this, arguments); }
    function moveTrackUp() { return N.moveTrackUp.apply(this, arguments); }
    function mutedSoloToLock() { return N.mutedSoloToLock.apply(this, arguments); }
    function openAudioFilePicker() { return N.openAudioFilePicker.apply(this, arguments); }
    function pushUndo() { return N.pushUndo.apply(this, arguments); }
    function removeLyricLane() { return N.removeLyricLane.apply(this, arguments); }
    function renameLyricLane() { return N.renameLyricLane.apply(this, arguments); }
    function renderSegmentSidePanel() { return N.renderSegmentSidePanel.apply(this, arguments); }
    function reorderTrack() { return N.reorderTrack.apply(this, arguments); }
    function registerAudioPianoRollCallbacks() { return N.registerAudioPianoRollCallbacks.apply(this, arguments); }
    function seekToTick() { return N.seekToTick.apply(this, arguments); }
    function segmentAdoptTick() { return N.segmentAdoptTick.apply(this, arguments); }
    function segmentCommitDrag() { return N.segmentCommitDrag.apply(this, arguments); }
    function segmentFollowSongEnd() { return N.segmentFollowSongEnd.apply(this, arguments); }
    function setDocumentNotes() { return N.setDocumentNotes.apply(this, arguments); }
    function setLayerLock() { return N.setLayerLock.apply(this, arguments); }
    function setTrackVolume() { return N.setTrackVolume.apply(this, arguments); }
    function showContextMenu() { return N.showContextMenu.apply(this, arguments); }
    function showLyricClipMenu() { return N.showLyricClipMenu.apply(this, arguments); }
    function showLyricLaneMenu() { return N.showLyricLaneMenu.apply(this, arguments); }
    function showLyricEditorPop() { return N.showLyricEditorPop.apply(this, arguments); }
    function stopUnaudibleTrackAudio() { return N.stopUnaudibleTrackAudio.apply(this, arguments); }
    function switchTool() { return N.switchTool.apply(this, arguments); }
    function syncNotesFromRoll() { return N.syncNotesFromRoll.apply(this, arguments); }
    function syncSoloLayersToSong() { return N.syncSoloLayersToSong.apply(this, arguments); }
    function updateNoteCount() { return N.updateNoteCount.apply(this, arguments); }
    function updateProgressUI() { return N.updateProgressUI.apply(this, arguments); }
    function updateTrackName() { return N.updateTrackName.apply(this, arguments); }
    function updateTrackPanelUI() { return N.updateTrackPanelUI.apply(this, arguments); }


    // ============ 钢琴卷帘初始化 ============
    function initPianoRoll() {
        if (!window.PianoRoll) return;
        try {
            state.pianoRoll = new PianoRoll('piano-roll');
            if (!state.pianoRoll) return;
            // Keep the roll's drawing pitch aligned with the default C4 before
            // any note is placed or a saved project is loaded.
            state.pianoRoll.setSelectedKey(state.selectedPianoKey);
            // 应用「时间栏视图高度」设置 (顶部导航条 / 音符缩略 map)
            try {
                var _tlv = localStorage.getItem('timeline_view_height');
                state.pianoRoll.setTimelineBarHeight((_tlv === 'medium' || _tlv === 'large') ? _tlv : 'small');
            } catch(e) {}

            // 设置回调
            // 片段编辑: 选中片段 / 拖动提交 (端点剪裁与整体移动都会真正改动音符)
            state.pianoRoll.onSegmentScroll = function() {
                if (state.segmentsEditMode) renderSegmentSidePanel();
            };
            state.pianoRoll.onSegmentSelect = function(id) {
                state.pianoRoll.segmentSelectedId = id;
            };
            state.pianoRoll.onSegmentCommit = function(id, newStart, newEnd, mode) {
                segmentCommitDrag(id, newStart, newEnd, mode);
            };
            state.pianoRoll.onPerformanceLayersChanged = function(layers) {
                state.performanceTrackLayers = layers.slice();
                var trackInfoEl = $('perf-track-name');
                if (trackInfoEl) {
                    if (layers.length === 0) {
                        trackInfoEl.textContent = '请在画布中点击选择要录制的音轨';
                    } else {
                        var names = [];
                        for (var i = 0; i < layers.length; i++) {
                            var track = findTrackByLayer(layers[i]);
                            names.push(track ? track.name : ('Layer ' + (layers[i] + 1)));
                        }
                        trackInfoEl.textContent = '录制到: ' + names.join(', ');
                    }
                }
            };

            state.pianoRoll.onNoteAdded = function(noteData) {
                pushUndo();
                // 钢琴键盘选中的音调覆盖 key, 但 layer 保持 Y 轴位置
                var pianoKey = null;
                if (state.pianoRoll) pianoKey = state.pianoRoll.getSelectedKey();
                if (pianoKey !== null && pianoKey !== undefined && pianoKey >= 0) {
                    noteData.key = pianoKey;
                }
                var note = state.pianoRoll.addNote(noteData);
                syncNotesFromRoll();
                // 默认单片段: 先跟随全曲长度自动扩展 (新音符落在末尾之外也能覆盖)
                segmentFollowSongEnd();
                // 裁剪后的空洞中放置音符: 自动创建/扩展片段
                segmentAdoptTick(note.tick);
                updateNoteCount();
                updateProgressUI();
                markDirty();
                // 播放放置动画
                if (state.pianoRoll && state.pianoRoll._addPlaceAnimation) {
                    state.pianoRoll._addPlaceAnimation(note);
                }
            };

            // 整组放置回调 (延音放置): 一次动作 = 一次撤销, 批量写入并单次渲染
            state.pianoRoll.onNoteGroupAdded = function(group) {
                pushUndo();
                if (!group || group.length === 0) return;
                // 钢琴键盘选中的音调覆盖组内所有音符 key
                var pianoKey = state.pianoRoll ? state.pianoRoll.getSelectedKey() : null;
                if (pianoKey !== null && pianoKey !== undefined && pianoKey >= 0) {
                    for (var gi = 0; gi < group.length; gi++) group[gi].key = pianoKey;
                }
                var added = [];
                for (var gj = 0; gj < group.length; gj++) {
                    state.pianoRoll._removeNoteAtPos(group[gj].tick, group[gj].layer);
                    var note = state.pianoRoll.addNote(group[gj]);
                    added.push(note);
                }
                syncNotesFromRoll();
                // 默认单片段: 先跟随全曲长度自动扩展
                segmentFollowSongEnd();
                // 整组放置: 对每个落点检查是否需要新建片段
                for (var ga = 0; ga < added.length; ga++) {
                    if (added[ga] && isFinite(added[ga].tick)) segmentAdoptTick(added[ga].tick);
                }
                updateNoteCount();
                updateProgressUI();
                markDirty();
                // 只给首音符播放放置动画, 避免整组同时弹动画
                if (state.pianoRoll && state.pianoRoll._addPlaceAnimation && added.length > 0) {
                    state.pianoRoll._addPlaceAnimation(added[0]);
                }
            };

            // 音符预览回调 (用于动画播放音色)
            state.pianoRoll.onNotePreview = function(instrument, key) {
                if (window.AudioEngine && AudioEngine.playNote) {
                    AudioEngine.playNote(instrument, key, 80);
                }
            };

            state.pianoRoll.onNotesChanged = function(selectedNotes) {
                syncNotesFromRoll();
                updateNoteCount();
                updateProgressUI();
                updateTrackPanelUI();
                markDirty();
            };

            state.pianoRoll.onNoteDragStart = function() {
                pushUndo();
            };

            state.pianoRoll.onContextMenu = function(x, y, noteIds, isLongPress) {
                showContextMenu(x, y, noteIds, isLongPress);
            };

            // 时间栏右键菜单 (播放跟随 / 区间)
            state.pianoRoll.onTimelineContextMenu = function(x, y, tick) {
                if (N.showTimelineContextMenu) N.showTimelineContextMenu(x, y, tick);
            };

            state.pianoRoll.onSelectionChanged = function(selectedNotes) {
                updateTrackPanelUI();
            };

            // 轨道 M/S/删除 按钮变化回调 (与 canvas 交互)
            state.pianoRoll.onTrackChanged = function(layer, updatedInfo) {
                pushUndo();
                // 同步 state.tracks 与 pianoRoll.trackInfo
                var track = findTrackByLayer(layer);
                if (track) {
                    track.muted = updatedInfo.muted;
                    track.solo = updatedInfo.solo;
                    track.name = updatedInfo.name;
                } else {
                    state.tracks.push({
                        layer: layer,
                        name: updatedInfo.name,
                        muted: updatedInfo.muted,
                        solo: updatedInfo.solo,
                        volume: (updatedInfo.volume !== undefined) ? updatedInfo.volume : 100,
                        noteCount: 0,
                        instrument: 0
                    });
                }
                // 同步到 state.song.layers 的 lock 字段
                setLayerLock(layer, mutedSoloToLock(!!updatedInfo.muted, !!updatedInfo.solo));
                stopUnaudibleTrackAudio();
                syncSoloLayersToSong();
                // 判断是否有 solo 激活
                state.soloActive = false;
                for (var ti = 0; ti < state.tracks.length; ti++) {
                    if (state.tracks[ti].solo) { state.soloActive = true; break; }
                }
                // NBS 端改动静音: 回写片段轨道状态 (部分静音/全部静音), 保证切回片段模式时不丢失
                if (N.segmentSyncLaneStateFromLayers && !state.segmentsEditMode) {
                    N.segmentSyncLaneStateFromLayers();
                }
                updateTrackPanelUI();
                markDirty();
            };

            // 轨道多选批量静音回调: layers 为选中轨道列表, muted 为统一切换后的状态
            state.pianoRoll.onTrackMuteToggle = function(layers, muted) {
                if (!layers || !layers.length) return;
                pushUndo();
                var pi = state.pianoRoll;
                for (var li = 0; li < layers.length; li++) {
                    var layer = layers[li];
                    var track = findTrackByLayer(layer);
                    if (track) {
                        track.muted = !!muted;
                        track.solo = false;
                    } else {
                        state.tracks.push({
                            layer: layer, name: 'Track ' + (layer + 1),
                            muted: !!muted, solo: false, volume: 100,
                            noteCount: 0, instrument: 0
                        });
                    }
                    setLayerLock(layer, muted ? 1 : 0);
                    var info = pi && pi.getTrackInfo ? pi.getTrackInfo(layer) : null;
                    if (info && pi.setTrackInfo) {
                        pi.setTrackInfo(layer, {
                            name: info.name, muted: !!muted, solo: false, volume: info.volume
                        });
                    }
                }
                stopUnaudibleTrackAudio();
                syncSoloLayersToSong();
                state.soloActive = false;
                for (var ti = 0; ti < state.tracks.length; ti++) {
                    if (state.tracks[ti].solo) { state.soloActive = true; break; }
                }
                if (N.segmentSyncLaneStateFromLayers && !state.segmentsEditMode) {
                    N.segmentSyncLaneStateFromLayers();
                }
                updateTrackPanelUI();
                markDirty();
            };

            // 轨道重命名回调
            state.pianoRoll.onTrackRename = function(layer, newName) {
                pushUndo();
                updateTrackName(layer, newName);
            };

            state.pianoRoll.onSetTrackVolume = function(layer, volume) {
                setTrackVolume(layer, volume);
            };

            // 右键静音开关 (独奏):
            //   目标为关闭 → 关闭其他全部, 目标亮起
            //   目标为亮起且有其他亮起 → 只保留目标亮起
            //   目标为亮起且只有它亮 → 全部亮起
            state.pianoRoll.onToggleSolo = function(layer) {
                pushUndo();
                var tracks = state.tracks || [];
                var pi = state.pianoRoll;
                // 兼容单选层号与多选层列表: 多选时独奏整个选区
                var targetSet = {};
                if (Array.isArray(layer)) {
                    for (var tl = 0; tl < layer.length; tl++) targetSet[layer[tl]] = true;
                } else {
                    targetSet[layer] = true;
                }
                var targetMuted = false, othersAudible = false;
                for (var n = 0; n < tracks.length; n++) {
                    if (targetSet[tracks[n].layer]) {
                        if (tracks[n].muted) targetMuted = true;
                    } else if (!tracks[n].muted) {
                        othersAudible = true;
                    }
                }
                var isolate = targetMuted || othersAudible;
                for (var i = 0; i < tracks.length; i++) {
                    var track = tracks[i];
                    var muted = isolate ? !targetSet[track.layer] : false;
                    track.muted = muted;
                    track.solo = false;
                    setLayerLock(track.layer, muted ? 1 : 0);
                    var info = pi && pi.getTrackInfo ? pi.getTrackInfo(track.layer) : null;
                    if (info && pi.setTrackInfo) {
                        pi.setTrackInfo(track.layer, {
                            name: info.name, muted: muted, solo: false, volume: info.volume
                        });
                    }
                }
                // 不再使用 solo 标记, 避免影响翻转后的播放判定
                if (state.song) state.song.solo_layers = [];
                state.soloActive = false;
                stopUnaudibleTrackAudio();
                if (N.segmentSyncLaneStateFromLayers && !state.segmentsEditMode) {
                    N.segmentSyncLaneStateFromLayers();
                }
                updateTrackPanelUI();
                markDirty();
                if (pi) {
                    pi._fullRedrawNeeded = true;
                    pi.render();
                }
            };

            state.pianoRoll.onVolumeChangeStart = function(layer) {
                pushUndo();
            };

            // 添加轨道回调: 新 NBS 轨道默认新建一条片段轨道并归入其中 (放在最底部)
            state.pianoRoll.onAddTrack = function() {
                pushUndo();
                if (!state.song) state.song = {};
                if (!state.song.layers) state.song.layers = [];
                if (N.segmentAppendLaneWithNewTrack) {
                    N.segmentAppendLaneWithNewTrack();
                    if (N.segmentEnsureLanes) N.segmentEnsureLanes();
                    if (N.segmentSync) N.segmentSync();
                    if (N.renderSegmentSidePanel) N.renderSegmentSidePanel();
                    if (state.pianoRoll) state.pianoRoll.render();
                } else {
                    state.song.layers.push({ name: 'Layer ' + (state.song.layers.length + 1), volume: 100, stereo: 100, lock: 0 });
                }
                state.pianoRoll.trackCount = state.song.layers.length;
                if (N.syncNbsLayerGroups) N.syncNbsLayerGroups();
                updateTrackPanelUI();
                markDirty();
            };

            // 移动轨道回调 (direction: -1=上移, 1=下移)
            state.pianoRoll.onMoveTrack = function(layer, direction) {
                if (direction < 0) {
                    moveTrackUp(layer);
                } else {
                    moveTrackDown(layer);
                }
            };

            // 拖拽排序回调 (fromLayer → toLayer; createNewLane=拖到分组外底部空白)
            state.pianoRoll.onReorderTrack = function(fromLayer, toLayer, createNewLane) {
                reorderTrack(fromLayer, toLayer, createNewLane);
            };

            // 删除轨道回调
            state.pianoRoll.onDeleteTrack = function(layer) {
                deleteTrack(layer);
            };

            // 选中该层所有音符回调
            state.pianoRoll.onSelectAllInLayer = function(layer) {
                if (!state.pianoRoll) return;
                var notes = state.pianoRoll.getNotes();
                var ids = [];
                for (var i = 0; i < notes.length; i++) {
                    if (notes[i].layer === layer) ids.push(notes[i].id);
                }
                var selected = state.pianoRoll.getSelectedNotes ? state.pianoRoll.getSelectedNotes() : [];
                var merged = {};
                for (var si = 0; si < selected.length; si++) {
                    if (selected[si] && selected[si].id) merged[selected[si].id] = true;
                }
                for (var ii = 0; ii < ids.length; ii++) merged[ids[ii]] = true;
                state.pianoRoll.selectNotes(Object.keys(merged));
            };

            // 时间轴点击跳转回调 (immediate=true 表示拖动中, 直接跟手)
            state.pianoRoll.onTimelineSeek = function(tick, immediate) {
                seekToTick(tick, immediate);
            };

            // 歌词轨道: 片段双击编辑 / 空白双击新建 / 拖动结束提交
            state.pianoRoll.onLyricClipEdit = function(id, clientX, clientY) {
                showLyricEditorPop(id, clientX, clientY);
            };
            state.pianoRoll.onLyricClipCreate = function(tick, lane, clientX, clientY) {
                var clip = createLyricClip(tick, lane);
                if (clip) showLyricEditorPop(clip.id, clientX, clientY);
            };
            state.pianoRoll.onLyricClipDragStart = function() { pushUndo(); };
            state.pianoRoll.onLyricClipCommit = function(id, origTick, origLane, mode) {
                commitLyricClipDrag(id, origTick, origLane, mode);
            };
            state.pianoRoll.onLyricClipSelect = function(id) {
                state.activeLyricId = id;
            };
            // 歌词块右键菜单 (剪切 / 复制 / 删除 / 编辑)
            state.pianoRoll.onLyricClipContextMenu = function(id, clientX, clientY) {
                showLyricClipMenu(id, clientX, clientY);
            };
            // 歌词轨道空白区右键菜单 (粘贴 / 全选)
            state.pianoRoll.onLyricLaneContextMenu = function(lane, tick, clientX, clientY) {
                showLyricLaneMenu(lane, tick, clientX, clientY);
            };
            // 歌词轨道 (额外轨道) 的增删改与排序
            state.pianoRoll.onAddLyricLane = function() {
                addLyricLane();
            };
            state.pianoRoll.onDeleteLyricLane = function(laneIndex) {
                removeLyricLane(laneIndex);
            };
            state.pianoRoll.onRenameLyricLane = function(laneIndex, newName) {
                renameLyricLane(laneIndex, newName);
            };
            // after: 目标插入位置 (第几条 NBS 音轨下方, -1 = 最上方)
            state.pianoRoll.onReorderLyricLane = function(fromLane, after) {
                moveLyricLaneTo(fromLane, after);
            };

            // 音频轨道回调 (实现在 22-audio.js)
            registerAudioPianoRollCallbacks();
            // 「添加」下拉按钮: 再次点击收起, 否则展开轨道类型菜单
            state.pianoRoll.onAddTrackMenu = function(clientX, clientY) {
                if (state.pianoRoll && state.pianoRoll.isAddEntryMenuOpen && state.pianoRoll.isAddEntryMenuOpen()) {
                    hideAddTrackMenu();
                    return;
                }
                var anchor = (state.pianoRoll && state.pianoRoll.getAddEntryAnchorRect)
                    ? state.pianoRoll.getAddEntryAnchorRect() : null;
                showAddTrackMenu(clientX, clientY, null, anchor);
            };

            // 同步初始状态
            state.pianoRoll.trackCount = (state.song && state.song.layers) ? state.song.layers.length : 1;
            // smoothScrollEnabled 只是派生值: 开启跟随且非按页时才固定播放头居中
            state.pianoRoll.smoothScrollEnabled = state.followProgress !== false && state.followMode !== 'page';
            state.pianoRoll.setLyricLanes(ensureLyricLanes());

            // 清空卷帘同样走同一入口: 别名与索引不能停在旧数组上
            setDocumentNotes([]);

            initToolSwitcher();
        } catch(e) {
            console.warn('PianoRoll init error:', e);
        }
    }

    // ============ 工具切换 ============
    function initToolSwitcher() {
        var toolBtns = document.querySelectorAll('.tool-btn');
        for (var i = 0; i < toolBtns.length; i++) {
            toolBtns[i].addEventListener('click', function() {
                var tool = this.getAttribute('data-tool');
                if (tool && state.pianoRoll) switchTool(tool);
            });
        }
    }

    // ============ 「添加」轨道类型菜单 ============
    // 钢琴卷帘侧栏「添加」按钮触发: 选择要添加的轨道类型
    var _addTrackMenuEl = null;
    var _addTrackMenuBgDown = false;
    var _addTrackMenuDocClick = null;
    var _addTrackMenuDocPointerDown = null;
    var _addTrackMenuDocKey = null;
    var _addTrackMenuWin = null;
    function hideAddTrackMenu() {
        if (_addTrackMenuEl && _addTrackMenuEl.parentNode) _addTrackMenuEl.parentNode.removeChild(_addTrackMenuEl);
        _addTrackMenuEl = null;
        // 同步 canvas 下拉按钮: 收起箭头方向 / 恢复圆角
        var pr = state && state.pianoRoll;
        if (pr && pr._addEntryMenuOpen) {
            pr._addEntryMenuOpen = null;
            if (pr.requestRender) pr.requestRender();
        }
        if (_addTrackMenuDocClick) {
            document.removeEventListener('click', _addTrackMenuDocClick);
            _addTrackMenuDocClick = null;
        }
        if (_addTrackMenuDocPointerDown) {
            document.removeEventListener('pointerdown', _addTrackMenuDocPointerDown, true);
            _addTrackMenuDocPointerDown = null;
        }
        if (_addTrackMenuDocKey) {
            document.removeEventListener('keydown', _addTrackMenuDocKey);
            _addTrackMenuDocKey = null;
        }
        if (_addTrackMenuWin) {
            window.removeEventListener('resize', _addTrackMenuWin);
            window.removeEventListener('scroll', _addTrackMenuWin, true);
            _addTrackMenuWin = null;
        }
    }

    // 事件点是否落在 canvas「添加」下拉按钮上
    // 落在按钮上的点击不能当作「点击外部」关闭菜单, 而应由 canvas 交给按钮做展开/收起切换
    function isPointOnAddEntryButton(ev) {
        var pr = state && state.pianoRoll;
        if (!pr || !pr.canvas || !pr._addEntryBtnRect || state.segmentsEditMode) return false;
        var cr = pr.canvas.getBoundingClientRect();
        if (ev.clientX < cr.left || ev.clientX > cr.right || ev.clientY < cr.top || ev.clientY > cr.bottom) return false;
        var x = ev.clientX - cr.left;
        var y = ev.clientY - cr.top;
        var b = pr._addEntryBtnRect;
        return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    }

    // 片段模式: 音频导入是异步的, 轮询轨道数变化 (最长 10s), 导入完成后补生成 special 片段轨道
    function waitAudioLaneForSegment() {
        var lanes0 = (state.audioLanes || []).length;
        var started = Date.now();
        var timer = setInterval(function() {
            if (!state.segmentsEditMode) { clearInterval(timer); return; }
            var changed = (state.audioLanes || []).length !== lanes0;
            if (!changed && Date.now() - started < 10000) return;
            clearInterval(timer);
            if (!changed) return;
            if (N.segmentEnsureLanes) N.segmentEnsureLanes();
            if (N.segmentSync) N.segmentSync();
            if (N.renderSegmentSidePanel) N.renderSegmentSidePanel();
            if (state.pianoRoll) state.pianoRoll.render();
        }, 200);
    }

    function showAddTrackMenu(clientX, clientY, mode, anchorRect) {
        hideAddTrackMenu();
        closeTransientFloats();
        if (!state.pianoRoll) return;
        var inSegment = mode === 'segment';

        // 锚点: 优先贴合下拉按钮 (canvas 按钮 / 片段侧栏 HTML 按钮), 否则退回鼠标位置
        var anchor = anchorRect || (state.pianoRoll.getAddEntryAnchorRect
            ? state.pianoRoll.getAddEntryAnchorRect() : null);

        // 复用应用统一的 .context-menu 外观 (照 21-lyrics 的 _ctxMenu/_ctxItem 写法)
        // add-track-dropdown: 与 canvas 下拉按钮同宽同色的下拉层, 相接侧无边框
        var menu = document.createElement('div');
        menu.className = 'context-menu add-track-dropdown';
        menu.style.position = 'fixed';
        menu.style.zIndex = '100420';
        // NBS 音轨复用既有 onAddTrack 逻辑 (原注册保留不动, 此处仅调用)
        var acts = [
            { icon: 'fa-solid fa-layer-group', label: i18nText('NBS 音轨'), run: function() {
                if (inSegment) {
                    // 片段模式: 添加普通片段轨道
                    if (N.segmentAddLane) N.segmentAddLane();
                    if (N.renderSegmentSidePanel) N.renderSegmentSidePanel();
                    if (state.pianoRoll) state.pianoRoll.render();
                    return;
                }
                if (state.pianoRoll && state.pianoRoll.onAddTrack) state.pianoRoll.onAddTrack();
            } },
            { icon: 'fa-solid fa-closed-captioning', label: i18nText('歌词轨道'), run: function() {
                if (!inSegment) {
                    addLyricLane();
                    return;
                }
                addLyricLane(null);
                if (N.segmentEnsureLanes) N.segmentEnsureLanes();
                if (N.segmentSync) N.segmentSync();
                if (N.syncLyricsToRoll) N.syncLyricsToRoll();
                if (N.renderSegmentSidePanel) N.renderSegmentSidePanel();
                if (state.pianoRoll) state.pianoRoll.render();
                markDirty();
            } },
            { icon: 'fa-solid fa-file-audio', label: i18nText('音频轨道'), run: function() {
                openAudioFilePicker();
                if (inSegment) waitAudioLaneForSegment();
            } }
        ];
        for (var k = 0; k < acts.length; k++) {
            (function(a) {
                var el = document.createElement('div');
                el.className = 'context-menu-item';
                el.innerHTML = '<i class="' + a.icon + '"></i><span>' + a.label + '</span>';
                el.addEventListener('click', function(ev) {
                    ev.stopPropagation();
                    hideAddTrackMenu();
                    a.run();
                });
                menu.appendChild(el);
            })(acts[k]);
        }

        document.body.appendChild(menu);
        menu.classList.add('visible');

        // 定位: 有锚点时与按钮拼合 (同宽, 紧贴按钮上/下沿), 否则贴鼠标右下并越界翻转
        var r = menu.getBoundingClientRect();
        var left, top;
        var openUp = false;
        if (anchor && anchor.width > 0) {
            // 与按钮严格同宽, 避免视觉分割 (按钮宽度已由画布侧固定)
            var menuW = Math.max(60, Math.round(anchor.width));
            menu.style.width = menuW + 'px';
            r = menu.getBoundingClientRect();
            var spaceBelow = window.innerHeight - anchor.bottom - 8;
            var spaceAbove = anchor.top - 8;
            openUp = (r.height + 2 > spaceBelow) && (spaceAbove >= spaceBelow);
            if (openUp) menu.classList.add('open-up');
            r = menu.getBoundingClientRect();
            left = Math.round(anchor.left);
            top = Math.round(openUp ? (anchor.top - r.height) : anchor.bottom);
            if (left + menuW > window.innerWidth - 6) left = Math.max(6, window.innerWidth - 6 - menuW);
        } else {
            left = clientX + 6;
            top = clientY + 6;
            if (left + r.width > window.innerWidth - 6) left = Math.max(6, clientX - r.width - 6);
            if (top + r.height > window.innerHeight - 6) top = Math.max(6, clientY - r.height - 6);
        }
        menu.style.left = left + 'px';
        menu.style.top = top + 'px';

        // canvas 按钮进入展开态: 箭头转向、与菜单相接的一侧变直角
        var pr = state.pianoRoll;
        if (!inSegment && anchor && pr) {
            pr._addEntryMenuOpen = openUp ? 'up' : 'down';
            if (pr.requestRender) pr.requestRender();
        }
        _addTrackMenuEl = menu;
        // 打开菜单的动作本身 (mousedown / click on「添加」) 会产生同一次手势的后续事件,
        // 用打开时刻拦截: 这些事件的 timeStamp 不晚于 openedTs, 不能当成"点击外部"。
        var openedTs = performance.now();
        _addTrackMenuBgDown = false;
        _addTrackMenuDocPointerDown = function(ev) {
            if (!_addTrackMenuEl) return;
            if (ev.timeStamp && ev.timeStamp <= openedTs + 1) return;
            if (_addTrackMenuEl.contains(ev.target)) return;
            // 点「添加」按钮: 交给 canvas 命中处理来做 toggle, 不在这里关闭
            if (isPointOnAddEntryButton(ev)) return;
            _addTrackMenuBgDown = true;
            hideAddTrackMenu();
        };
        _addTrackMenuDocClick = function(ev) {
            if (!_addTrackMenuEl) return;
            if (ev.timeStamp && ev.timeStamp <= openedTs + 1) return;
            if (_addTrackMenuEl.contains(ev.target)) return;
            // 鼠标点击已由 pointerdown 关闭; 这里兜底键盘触发的 click (detail === 0)
            if (ev.detail > 0 && !_addTrackMenuBgDown) return;
            hideAddTrackMenu();
        };
        _addTrackMenuDocKey = function(ev) {
            if (ev.key === 'Escape' || ev.key === 'Esc') hideAddTrackMenu();
        };
        _addTrackMenuWin = function() { hideAddTrackMenu(); };
        document.addEventListener('pointerdown', _addTrackMenuDocPointerDown, true);
        document.addEventListener('click', _addTrackMenuDocClick);
        document.addEventListener('keydown', _addTrackMenuDocKey);
        window.addEventListener('resize', _addTrackMenuWin);
        window.addEventListener('scroll', _addTrackMenuWin, true);
    }

    // ---- 导出 ----
    N.initPianoRoll = initPianoRoll;
    N.initToolSwitcher = initToolSwitcher;
    N.showAddTrackMenu = showAddTrackMenu;
    N.hideAddTrackMenu = hideAddTrackMenu;
})(window.WebNBS);
