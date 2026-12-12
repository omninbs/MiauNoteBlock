/* 08-app-init.js — MiauNoteBlock 功能模块
   来源: 原 main.js L3120-L4665; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function $() { return N.$.apply(this, arguments); }
    function $setText() { return N.$setText.apply(this, arguments); }
    function applyOctaveLabelSetting() { return N.applyOctaveLabelSetting.apply(this, arguments); }
    function buildTimbreFittingRows() { return N.buildTimbreFittingRows.apply(this, arguments); }
    function checkStorageUsage() { return N.checkStorageUsage.apply(this, arguments); }
    function ciCloseImportInfo() { return N.ciCloseImportInfo.apply(this, arguments); }
    function ciFixCloseWindow() { return N.ciFixCloseWindow.apply(this, arguments); }
    function cleanupOrphanedFiles() { return N.cleanupOrphanedFiles.apply(this, arguments); }
    function closeCustomInstPopup() { return N.closeCustomInstPopup.apply(this, arguments); }
    function closeFindPanel() { return N.closeFindPanel.apply(this, arguments); }
    function closeLyricEditorPop() { return N.closeLyricEditorPop.apply(this, arguments); }
    function closeMidiPopup() { return N.closeMidiPopup.apply(this, arguments); }
    function closeSettingsDialog() { return N.closeSettingsDialog.apply(this, arguments); }
    function closeSubstituteSettings() { return N.closeSubstituteSettings.apply(this, arguments); }
    function closeTempoDialog() { return N.closeTempoDialog.apply(this, arguments); }
    function createContextMenuDOM() { return N.createContextMenuDOM.apply(this, arguments); }
    function createFunctionsMenu() { return N.createFunctionsMenu.apply(this, arguments); }
    function createInstrumentSelectorDOM() { return N.createInstrumentSelectorDOM.apply(this, arguments); }
    function createLandscapeDrawerDOM() { return N.createLandscapeDrawerDOM.apply(this, arguments); }
    function createMobileFabBar() { return N.createMobileFabBar.apply(this, arguments); }
    function createPianoKeyboardDOM() { return N.createPianoKeyboardDOM.apply(this, arguments); }
    function createTrackPanelDOM() { return N.createTrackPanelDOM.apply(this, arguments); }
    function doImportMidi() { return N.doImportMidi.apply(this, arguments); }
    function fillChannelInstrumentNames() { return N.fillChannelInstrumentNames.apply(this, arguments); }
    function findPanelVisible() { return N.findPanelVisible.apply(this, arguments); }
    function findPickPop() { return N.findPickPop.apply(this, arguments); }
    function getInstrumentNames() { return N.getInstrumentNames.apply(this, arguments); }
    function handleFileOpen() { return N.handleFileOpen.apply(this, arguments); }
    function handleMidiFilePick() { return N.handleMidiFilePick.apply(this, arguments); }
    function handlePlayToggle() { return N.handlePlayToggle.apply(this, arguments); }
    function initMobileTempoControl() { return N.initMobileTempoControl.apply(this, arguments); }
    function updateMobileProgress() { return N.updateMobileProgress.apply(this, arguments); }
    function handleStop() { return N.handleStop.apply(this, arguments); }
    function hideContextMenu() { return N.hideContextMenu.apply(this, arguments); }
    function hideFileMenu() { return N.hideFileMenu.apply(this, arguments); }
    function hideLyricsOverlay() { return N.hideLyricsOverlay.apply(this, arguments); }
    function initClipboardPaste() { return N.initClipboardPaste.apply(this, arguments); }
    function initCreativeAssist() { return N.initCreativeAssist.apply(this, arguments); }
    function initCustomInstrumentsUI() { return N.initCustomInstrumentsUI.apply(this, arguments); }
    function initExternalClipboardPaste() { return N.initExternalClipboardPaste.apply(this, arguments); }
    function initFindPanel() { return N.initFindPanel.apply(this, arguments); }
    function initFittingLevelControl() { return N.initFittingLevelControl.apply(this, arguments); }
    function initKeyboardShortcuts() { return N.initKeyboardShortcuts.apply(this, arguments); }
    function initLyricsUI() { return N.initLyricsUI.apply(this, arguments); }
    function initMidiTrackPlayer() { return N.initMidiTrackPlayer.apply(this, arguments); }
    function initMobileToolSwitcher() { return N.initMobileToolSwitcher.apply(this, arguments); }
    function initModalFloatGuard() { return N.initModalFloatGuard.apply(this, arguments); }
    function initPianoRoll() { return N.initPianoRoll.apply(this, arguments); }
    function initPrivacyPopup() { return N.initPrivacyPopup.apply(this, arguments); }
    function initRadioTempoSlider() { return N.initRadioTempoSlider.apply(this, arguments); }
    function initSegSplitPopup() { return N.initSegSplitPopup.apply(this, arguments); }
    function initSegmentsUI() { return N.initSegmentsUI.apply(this, arguments); }
    function initTabs() { return N.initTabs.apply(this, arguments); }
    function initTabsUI() { return N.initTabsUI.apply(this, arguments); }
    function initTracks() { return N.initTracks.apply(this, arguments); }
    function initWelcomeScreen() { return N.initWelcomeScreen.apply(this, arguments); }
    function loadInstruments() { return N.loadInstruments.apply(this, arguments); }
    function loadNumpadRangeSettings() { return N.loadNumpadRangeSettings.apply(this, arguments); }
    function markDirty() { return N.markDirty.apply(this, arguments); }
    function migrateProjectsToIndexedDB() { return N.migrateProjectsToIndexedDB.apply(this, arguments); }
    function openPianoKeyboard() { return N.openPianoKeyboard.apply(this, arguments); }
    function openSettingsDialog() { return N.openSettingsDialog.apply(this, arguments); }
    function openSubstituteSettings() { return N.openSubstituteSettings.apply(this, arguments); }
    function performRedo() { return N.performRedo.apply(this, arguments); }
    function performUndo() { return N.performUndo.apply(this, arguments); }
    function pushUndo() { return N.pushUndo.apply(this, arguments); }
    function readSubstituteConfigFromUI() { return N.readSubstituteConfigFromUI.apply(this, arguments); }
    function renderSubstituteRows() { return N.renderSubstituteRows.apply(this, arguments); }
    function renderWelcomeRecent() { return N.renderWelcomeRecent.apply(this, arguments); }
    function resetStreamingLyrics() { return N.resetStreamingLyrics.apply(this, arguments); }
    function resetToNewFile() { return N.resetToNewFile.apply(this, arguments); }
    function restartPlayback() { return N.restartPlayback.apply(this, arguments); }
    function saveSubstituteConfig() { return N.saveSubstituteConfig.apply(this, arguments); }
    function showAppAlert() { return N.showAppAlert.apply(this, arguments); }
    function showAppConfirm() { return N.showAppConfirm.apply(this, arguments); }
    function showStorageManagerDialog() { return N.showStorageManagerDialog.apply(this, arguments); }
    function showFileMenu() { return N.showFileMenu.apply(this, arguments); }
    function showMidiNotice() { return N.showMidiNotice.apply(this, arguments); }
    function showSustainTracksDialog() { return N.showSustainTracksDialog.apply(this, arguments); }
    function startAutoSaveInterval() { return N.startAutoSaveInterval.apply(this, arguments); }
    function startFpsDisplayTimer() { return N.startFpsDisplayTimer.apply(this, arguments); }
    function startSfDownload() { return N.startSfDownload.apply(this, arguments); }
    function switchMidiSubTab() { return N.switchMidiSubTab.apply(this, arguments); }
    function switchMidiTab() { return N.switchMidiTab.apply(this, arguments); }
    function switchSubstituteTab() { return N.switchSubstituteTab.apply(this, arguments); }
    function syncSegmentToolbarTop() { return N.syncSegmentToolbarTop.apply(this, arguments); }
    function syncTrackPanelToggleButton() { return N.syncTrackPanelToggleButton.apply(this, arguments); }
    function togglePerformanceRecording() { return N.togglePerformanceRecording.apply(this, arguments); }
    function updateAutoScrollBtnIcon() { return N.updateAutoScrollBtnIcon.apply(this, arguments); }
    function updateChannelOctaveForMode() { return N.updateChannelOctaveForMode.apply(this, arguments); }
    function updateInstrumentSelectorUI() { return N.updateInstrumentSelectorUI.apply(this, arguments); }
    function updateOctaveModeHint() { return N.updateOctaveModeHint.apply(this, arguments); }
    function updatePianoKeyboardHighlight() { return N.updatePianoKeyboardHighlight.apply(this, arguments); }
    function updateProgressUI() { return N.updateProgressUI.apply(this, arguments); }
    function updateRadioTempoSlider() { return N.updateRadioTempoSlider.apply(this, arguments); }
    function updateSfStatusText() { return N.updateSfStatusText.apply(this, arguments); }
    function updateSustainTracksUI() { return N.updateSustainTracksUI.apply(this, arguments); }
    function updateWelcomeResumeHint() { return N.updateWelcomeResumeHint.apply(this, arguments); }


    // ============ 初始化 ============
    // init 会创建 DOM、绑定全局事件并启动渲染, 重复执行会导致双份 UI 与闪烁
    var _appInited = false;
    function init() {
        if (_appInited) return;
        _appInited = true;
        loadNumpadRangeSettings();
        if (window.WebNBSI18n) window.WebNBSI18n.init();
        document.addEventListener('webnbs:languagechange', function() {
            updateInstrumentSelectorUI();
            updatePianoKeyboardHighlight();
            if ($('file-menu')) showFileMenu();
            if (state.pianoRoll && state.pianoRoll.render) state.pianoRoll.render();
            if ($('welcome-screen')) {
                renderWelcomeRecent();
                updateWelcomeResumeHint();
            }
            // MIDI 导入弹窗内包含音色名等动态文案, 语言切换后重建相关列表
            var midiPopupEl = $('midi-popup');
            if (midiPopupEl && midiPopupEl.style.display !== 'none' && state._midiInfo) {
                buildTimbreFittingRows(state._midiInfo);
                fillChannelInstrumentNames();
            }
            var substPopupEl = $('midi-substitute-popup');
            if (substPopupEl && substPopupEl.style.display !== 'none' && typeof N.shared._substituteConfig !== 'undefined' && N.shared._substituteConfig) {
                renderSubstituteRows(N.shared._substituteConfig);
            }
        });
        // 创建 DOM 元素
        createContextMenuDOM();
        createInstrumentSelectorDOM();
        createPianoKeyboardDOM();
        createTrackPanelDOM();
        createLandscapeDrawerDOM();
        initMobileTempoControl();
        updateMobileProgress(true);
        // 手机横屏时把进度信息搬到底部工具栏 (竖屏/桌面搬回顶栏)
        if (N.syncMobileProgressHost) N.syncMobileProgressHost();
        initPrivacyPopup();

        // 初始化钢琴卷帘
        initPianoRoll();
        // 初始化底部浮动操作按钮
        createMobileFabBar();
        // 初始化移动端工具切换器 (+ 悬浮按钮下方)
        initMobileToolSwitcher();
        // 初始化功能菜单
        createFunctionsMenu();
        // 初始化片段分割弹窗
        initSegSplitPopup();
        // 初始化歌词标注 UI
        initLyricsUI();
        // 初始化片段编辑 UI
        initSegmentsUI();
        // 初始化多文件标签页
        initTabsUI();
        initTabs();
        // 初始化外部 MIDI 数据粘贴
        initClipboardPaste();
        initExternalClipboardPaste();
        // 初始化 MIDI 轨道播放器
        initMidiTrackPlayer();

        // 文件操作 (btn-open 已移入文件菜单)
        $('btn-file').addEventListener('click', function(e) {
            e.stopPropagation();
            var menu = document.getElementById('file-menu');
            if (menu) {
                hideFileMenu();
            } else {
                showFileMenu();
            }
        });
        $('file-input').addEventListener('change', handleFileOpen);
        var midiInput = $('midi-file-input');
        if (midiInput) midiInput.addEventListener('change', handleMidiFilePick);

        // 撤销重做
        $('btn-undo').addEventListener('click', performUndo);
        $('btn-redo').addEventListener('click', performRedo);

        // 顶部工具栏: 保存
        var saveBtn = $('btn-save');
        if (saveBtn) saveBtn.addEventListener('click', function() { N.handleSave(); });

        // 播放控制 (现在在状态栏)
        var playBtn = $('btn-play');
        if (playBtn) playBtn.addEventListener('click', handlePlayToggle);
        var performanceRecordBtn = $('btn-performance-record');
        if (performanceRecordBtn) {
            performanceRecordBtn.addEventListener('click', function(e) {
                e.preventDefault();
                togglePerformanceRecording();
            });
        }
        var stopBtn = $('btn-stop');
        if (stopBtn) stopBtn.addEventListener('click', handleStop);

        var tempoSlider = $('tempo-slider');
        if (tempoSlider) {
            tempoSlider.addEventListener('mousedown', function(e) {
                pushUndo(); // 开始拖拽时记录快照, 避免每次 input 事件都创建 undo
            });
            tempoSlider.addEventListener('input', function(e) {
                state.tempo = parseFloat(e.target.value);
                $('tempo-value').value = state.tempo;
                markDirty();
                if (state.isPlaying) restartPlayback();
                if (N.updateMobileProgress) N.updateMobileProgress(true);
            });
        }

        // 工具栏"调节速度"按钮已删除, 仅保留输入框

        // 键盘钢琴开关
        var btnKeyboardPiano = $('btn-keyboard-piano');
        if (btnKeyboardPiano) {
            btnKeyboardPiano.setAttribute('title', '钢琴键盘');
            btnKeyboardPiano.addEventListener('click', function() {
                state.keyboardPianoEnabled = !state.keyboardPianoEnabled;
                this.classList.toggle('active', state.keyboardPianoEnabled);
                if (state.pianoRoll && state.pianoRoll.setShowKeyLabels) {
                    state.pianoRoll.setShowKeyLabels(state.keyboardPianoEnabled);
                }
                if (state.keyboardPianoEnabled) {
                    openPianoKeyboard();
                }
                updatePianoKeyboardHighlight();
            });
        }

        // tempo-value 数字输入框
        var tempoValueInput = $('tempo-value');
        if (tempoValueInput) {
            tempoValueInput.addEventListener('focus', function(e) {
                pushUndo(); // 聚焦时记录快照, 避免每次 keystroke 都创建 undo
            });
            tempoValueInput.addEventListener('input', function(e) {
                var val = parseFloat(e.target.value);
                if (isNaN(val)) return;
                val = Math.max(0, Math.min(512, val));
                val = Math.round(val * 100) / 100;
                state.tempo = val;
                markDirty();
                if (state.isPlaying) restartPlayback();
                if (N.updateMobileProgress) N.updateMobileProgress(true);
            });
            tempoValueInput.addEventListener('blur', function(e) {
                var val = parseFloat(e.target.value);
                if (isNaN(val)) val = state.tempo;
                val = Math.max(0, Math.min(512, val));
                val = Math.round(val * 100) / 100;
                e.target.value = val;
            });
            tempoValueInput.addEventListener('keydown', function(e) {
                if (e.key === 'Enter') {
                    e.target.blur();
                }
            });
        }

        // 设置弹窗关闭按钮
        var settingsCloseBtn = $('settings-close-btn');
        if (settingsCloseBtn) {
            settingsCloseBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                closeSettingsDialog();
            });
        }

        // 速度弹窗关闭按钮
        var tempoCloseBtn = $('tempo-close-btn');
        if (tempoCloseBtn) {
            tempoCloseBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                closeTempoDialog();
            });
        }

        // 设置按钮 (工具栏)
        var btnSettings = $('btn-settings');
        if (btnSettings) {
            btnSettings.addEventListener('click', function(e) {
                e.stopPropagation();
                var popup = $('settings-popup');
                if (!popup) return;
                if (popup.classList.contains('active')) {
                    closeSettingsDialog();
                } else {
                    openSettingsDialog();
                }
            });
        }

        // 设置弹窗中的"关于"按钮 (移动端)
        var settingsAboutBtn = $('settings-about-btn');
        if (settingsAboutBtn) {
            settingsAboutBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                closeSettingsDialog();
                var aboutPopup = $('about-popup');
                if (aboutPopup) {
                    aboutPopup.style.display = 'flex';
                    aboutPopup.classList.add('active');
                }
            });
        }

        // 设置弹窗中的「清理本地缓存」按钮
        var settingsStorageBtn = $('settings-storage-clean-btn');
        if (settingsStorageBtn) {
            settingsStorageBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                showStorageManagerDialog();
            });
        }

        // 跟随播放指示器开关 (在设置弹窗里, 与时间栏右键菜单「播放时跟随进度条」同步)
        var smoothScrollChk = $('settings-smooth-scroll');
        if (smoothScrollChk) {
            smoothScrollChk.checked = state.followProgress !== false;
            smoothScrollChk.addEventListener('change', function(e) {
                e.stopPropagation();
                state.followProgress = this.checked;
                try { localStorage.setItem('noteblock.follow_progress', this.checked ? '1' : '0'); } catch (err) {}
                // 是否居中平滑由「跟随方式」决定, 这里只切换是否跟随
                if (N.syncFollowState) N.syncFollowState();
                markDirty();
            });
        }

        // 区间播放选项 (与时间栏右键菜单同一状态)
        var regionStartChk = $('settings-region-start-play');
        if (regionStartChk) {
            regionStartChk.checked = !!state.regionStartPlay;
            regionStartChk.addEventListener('change', function(e) {
                e.stopPropagation();
                state.regionStartPlay = this.checked;
                try { localStorage.setItem('noteblock.region_start_play', this.checked ? '1' : '0'); } catch (err) {}
                markDirty();
            });
        }
        var regionStopChk = $('settings-region-stop-after');
        if (regionStopChk) {
            regionStopChk.checked = !!state.regionStopAfter;
            regionStopChk.addEventListener('change', function(e) {
                e.stopPropagation();
                state.regionStopAfter = this.checked;
                try { localStorage.setItem('noteblock.region_stop_after', this.checked ? '1' : '0'); } catch (err) {}
                markDirty();
            });
        }

        var streamingLyricsChk = $('settings-streaming-lyrics');
        if (streamingLyricsChk) {
            try {
                var savedStreamingLyrics = localStorage.getItem('streaming_lyrics');
                state.streamingLyrics = savedStreamingLyrics === null ? true : savedStreamingLyrics === '1';
            } catch(e) {}
            streamingLyricsChk.checked = !!state.streamingLyrics;
            streamingLyricsChk.addEventListener('change', function() {
                state.streamingLyrics = this.checked;
                resetStreamingLyrics();
                try { localStorage.setItem('streaming_lyrics', this.checked ? '1' : '0'); } catch(e) {}
                if (!this.checked) hideLyricsOverlay();
            });
        }

        // 音效优化开关
        var audioEnhanceChk = $('settings-audio-enhance');
        if (audioEnhanceChk) {
            audioEnhanceChk.addEventListener('change', function(e) {
                e.stopPropagation();
                if (window.AudioEngine && AudioEngine.setEnhance) {
                    AudioEngine.setEnhance(this.checked);
                }
            });
        }

        var renderFpsSel = $('settings-render-fps');
        if (renderFpsSel) {
            try {
                var savedFps = localStorage.getItem('render_fps_limit');
                if (savedFps === '30' || savedFps === '60' || savedFps === '0') {
                    state.renderFpsLimit = parseInt(savedFps, 10);
                }
            } catch(e) {}
            renderFpsSel.value = String(state.renderFpsLimit);
            renderFpsSel.addEventListener('change', function() {
                var value = parseInt(this.value, 10);
                state.renderFpsLimit = value === 30 || value === 60 ? value : 0;
                try { localStorage.setItem('render_fps_limit', String(state.renderFpsLimit)); } catch(e) {}
            });
        }

        // 音符播放高亮动画开关
        var highlightChk = $('settings-highlight-animation');
        if (highlightChk) {
            try {
                var saved = localStorage.getItem('highlight_animation');
                highlightChk.checked = saved === null ? true : saved === '1';
            } catch(e) {
                highlightChk.checked = true;
            }
            state.highlightAnimationEnabled = highlightChk.checked;
            highlightChk.addEventListener('change', function() {
                state.highlightAnimationEnabled = this.checked;
                try { localStorage.setItem('highlight_animation', this.checked ? '1' : '0'); } catch(e) {}
            });
        }

        // 录制时音符动画: 现已常开 (原「录制时显示音符动画」开关已移除)
        state.recordingAnimationEnabled = true;

        // NBS 导出版本固定以 V6 为默认, 不再读取旧版设置留下的 nbs_export_version,
        // 否则残留的 4/5 会静默覆盖新默认值 (界面上已没有切换入口)

        // 音量透明度开关 (默认开启)
        var volOpacityChk = $('settings-volume-opacity');
        if (volOpacityChk) {
            try {
                var savedVolOp = localStorage.getItem('volume_opacity');
                volOpacityChk.checked = (savedVolOp === null) ? true : (savedVolOp === '1');
            } catch(e) { volOpacityChk.checked = true; }
            if (state.pianoRoll) state.pianoRoll.setVolumeOpacityEnabled(volOpacityChk.checked);
            volOpacityChk.addEventListener('change', function() {
                if (state.pianoRoll) state.pianoRoll.setVolumeOpacityEnabled(this.checked);
                try { localStorage.setItem('volume_opacity', this.checked ? '1' : '0'); } catch(e) {}
                if (N.renderNotePreview) N.renderNotePreview();
            });
        }

        // 时间栏视图高度 (顶部导航条 / 音符缩略 map): 小(默认) / 中 / 大
        var timelineHSelect = $('settings-timeline-height');
        function applyTimelineBarLevel(level) {
            if (level !== 'small' && level !== 'medium' && level !== 'large') level = 'small';
            if (state.pianoRoll) state.pianoRoll.setTimelineBarHeight(level);
            // 时间栏高度变化会影响片段工具栏与片段绘画区的位置
            if (state.segmentsEditMode) syncSegmentToolbarTop();
        }
        if (timelineHSelect) {
            var savedTimelineLevel = 'small';
            try {
                var stl = localStorage.getItem('timeline_view_height');
                if (stl === 'medium' || stl === 'large') savedTimelineLevel = stl;
            } catch(e) {}
            timelineHSelect.value = savedTimelineLevel;
            applyTimelineBarLevel(savedTimelineLevel);
            timelineHSelect.addEventListener('change', function() {
                var lv = this.value;
                if (lv !== 'small' && lv !== 'medium' && lv !== 'large') lv = 'small';
                try { localStorage.setItem('timeline_view_height', lv); } catch(e) {}
                applyTimelineBarLevel(lv);
            });
        }

        // 时间栏位置 (NBS / 片段 各自独立) + 缩略地图纵轴模式
        var timelinePosNbsSel = $('settings-timeline-pos-nbs');
        var timelinePosSegSel = $('settings-timeline-pos-seg');
        var timelineMapModeSel = $('settings-timeline-map-mode');
        var segmentPreviewModeSel = $('settings-segment-preview-mode');
        if (timelinePosNbsSel) {
            var posNbs = 'top';
            try {
                if (localStorage.getItem('timeline_pos_nbs') === 'bottom') posNbs = 'bottom';
            } catch (e1) {}
            timelinePosNbsSel.value = posNbs;
            if (!state.segmentsEditMode && state.pianoRoll && state.pianoRoll.setTimelinePosition) {
                state.pianoRoll.setTimelinePosition(posNbs);
            }
            timelinePosNbsSel.addEventListener('change', function() {
                try { localStorage.setItem('timeline_pos_nbs', this.value); } catch (e2) {}
                if (!state.segmentsEditMode && state.pianoRoll && state.pianoRoll.setTimelinePosition) {
                    state.pianoRoll.setTimelinePosition(this.value);
                }
            });
        }
        if (timelinePosSegSel) {
            var posSeg = 'bottom';
            try {
                if (localStorage.getItem('timeline_pos_segment') === 'top') posSeg = 'top';
            } catch (e3) {}
            timelinePosSegSel.value = posSeg;
            timelinePosSegSel.addEventListener('change', function() {
                try { localStorage.setItem('timeline_pos_segment', this.value); } catch (e4) {}
                if (state.segmentsEditMode && state.pianoRoll && state.pianoRoll.setTimelinePosition) {
                    state.pianoRoll.setTimelinePosition(this.value);
                }
                // 时间栏位置变化会影响片段工具栏的落点
                syncSegmentToolbarTop();
            });
        }
        if (timelineMapModeSel) {
            var mapMode = 'track';
            try {
                if (localStorage.getItem('timeline_map_mode') === 'pitch') mapMode = 'pitch';
            } catch (e5) {}
            timelineMapModeSel.value = mapMode;
            if (state.pianoRoll && state.pianoRoll.setTimelineMapMode) {
                state.pianoRoll.setTimelineMapMode(mapMode);
            }
            timelineMapModeSel.addEventListener('change', function() {
                try { localStorage.setItem('timeline_map_mode', this.value); } catch (e6) {}
                if (state.pianoRoll && state.pianoRoll.setTimelineMapMode) {
                    state.pianoRoll.setTimelineMapMode(this.value);
                }
            });
        }
        if (segmentPreviewModeSel) {
            // 默认「根据物理音调」; 支持 track / pitch / physical
            var SEG_PREVIEW_MODES = { track: 1, pitch: 1, physical: 1 };
            function applySegmentPreviewMode(mode) {
                if (state.pianoRoll && state.pianoRoll.setSegmentPreviewMode) {
                    state.pianoRoll.setSegmentPreviewMode(mode);
                }
                if (state.pianoRoll && state.pianoRoll.render) state.pianoRoll.render();
            }
            var segPrevMode = 'physical';
            try {
                var savedSegPrev = localStorage.getItem('noteblock.segment_preview_mode')
                    || localStorage.getItem('segment_preview_mode');
                if (savedSegPrev && SEG_PREVIEW_MODES[savedSegPrev]) segPrevMode = savedSegPrev;
            } catch (e7) {}
            segmentPreviewModeSel.value = segPrevMode;
            applySegmentPreviewMode(segPrevMode);
            segmentPreviewModeSel.addEventListener('change', function() {
                var mode = SEG_PREVIEW_MODES[this.value] ? this.value : 'physical';
                try {
                    localStorage.setItem('noteblock.segment_preview_mode', mode);
                    localStorage.setItem('segment_preview_mode', mode);
                } catch (e8) {}
                applySegmentPreviewMode(mode);
            });
        }

        // 标注片段轨道信息: both / lane / notes (默认仅音轨栏显示)
        var segAnnSel = $('settings-seg-annotation');
        if (segAnnSel) {
            var annMode = 'lane';
            try { annMode = localStorage.getItem('segment_annotation_mode') || 'lane'; } catch(e) {}
            if (['both', 'lane', 'notes'].indexOf(annMode) < 0) annMode = 'lane';
            segAnnSel.value = annMode;
            if (state.pianoRoll && state.pianoRoll.setSegmentAnnotationMode) {
                state.pianoRoll.setSegmentAnnotationMode(annMode);
            }
            segAnnSel.addEventListener('change', function() {
                var mode = ['both', 'lane', 'notes'].indexOf(this.value) >= 0 ? this.value : 'lane';
                try { localStorage.setItem('segment_annotation_mode', mode); } catch(e) {}
                if (state.pianoRoll && state.pianoRoll.setSegmentAnnotationMode) {
                    state.pianoRoll.setSegmentAnnotationMode(mode);
                }
            });
        }
        // 钢琴卷帘门 (浮动窗口): 时间栏 / 进度条地图 / 力度控制器 显隐
        (function () {
            var spw = window.SegmentPianoWindow;
            var current = (spw && spw.getSettings) ? spw.getSettings() : { ruler: true, minimap: true, velocity: true };
            function bind(id, key) {
                var el = $(id);
                if (!el) return;
                el.checked = current[key] !== false;
                el.addEventListener('change', function () {
                    if (spw && spw.setSettings) {
                        var patch = {};
                        patch[key] = this.checked;
                        spw.setSettings(patch);
                    }
                });
            }
            bind('settings-spw-ruler', 'ruler');
            bind('settings-spw-minimap', 'minimap');
            bind('settings-spw-velocity', 'velocity');
        })();

        if (state.pianoRoll) {
            if (state.pianoRoll.setSegmentLaneDividersEnabled) {
                state.pianoRoll.setSegmentLaneDividersEnabled(segLaneDivChk ? segLaneDivChk.checked : true);
            }
            if (state.pianoRoll.setSegmentBoundariesVisible) {
                state.pianoRoll.setSegmentBoundariesVisible(segBoundaryChk ? segBoundaryChk.checked : false);
            }
        }

        // 音符触发时轨道高亮 (总开关默认关闭; 用户开启后记住选择)
        var trackHlChk = $('settings-track-highlight');
        var trackHlColorChk = $('settings-track-highlight-color');
        var trackHlPosRadios = document.querySelectorAll('input[name="settings-track-highlight-pos"]');
        var trackHlPosVolume = $('settings-track-highlight-pos-volume');
        var trackHlPosPitch = $('settings-track-highlight-pos-pitch');
        if (trackHlChk) {
            try {
                var savedTHl = localStorage.getItem('track_highlight');
                trackHlChk.checked = (savedTHl === '1');
            } catch(e) { trackHlChk.checked = false; }
            try {
                var savedTHlColor = localStorage.getItem('track_highlight_color');
                if (trackHlColorChk) trackHlColorChk.checked = (savedTHlColor === null) ? true : (savedTHlColor === '1');
            } catch(e) { if (trackHlColorChk) trackHlColorChk.checked = true; }
            // 高亮位置模式: 'pitch' 根据音调(默认) / 'volume' 根据音量
            try {
                var savedPosMode = localStorage.getItem('track_highlight_position');
                state.trackHighlightPositionMode = (savedPosMode === 'volume') ? 'volume' : 'pitch';
            } catch(e) { state.trackHighlightPositionMode = 'pitch'; }
            for (var _hi = 0; _hi < trackHlPosRadios.length; _hi++) {
                trackHlPosRadios[_hi].checked = (trackHlPosRadios[_hi].value === state.trackHighlightPositionMode);
            }

            // 总开关关闭时, 子选项禁用并变暗 (表示当前不生效)
            function syncTrackHighlightRows() {
                syncTrackHighlightSubRow('settings-track-highlight-color-row', trackHlChk.checked, trackHlColorChk);
                syncTrackHighlightSubRow('settings-track-highlight-pos-row', trackHlChk.checked, trackHlPosVolume);
                syncTrackHighlightSubRow('settings-track-highlight-pos-pitch-row', trackHlChk.checked, trackHlPosPitch);
            }
            state.trackHighlightEnabled = trackHlChk.checked;
            state.trackHighlightColorEnabled = trackHlColorChk ? trackHlColorChk.checked : true;
            applyTrackHighlightSettings();
            syncTrackHighlightRows();

            trackHlChk.addEventListener('change', function() {
                state.trackHighlightEnabled = this.checked;
                try { localStorage.setItem('track_highlight', this.checked ? '1' : '0'); } catch(e) {}
                syncTrackHighlightRows();
                applyTrackHighlightSettings();
            });
            if (trackHlColorChk) trackHlColorChk.addEventListener('change', function() {
                state.trackHighlightColorEnabled = this.checked;
                try { localStorage.setItem('track_highlight_color', this.checked ? '1' : '0'); } catch(e) {}
                applyTrackHighlightSettings();
            });
            for (var _hj = 0; _hj < trackHlPosRadios.length; _hj++) {
                trackHlPosRadios[_hj].addEventListener('change', function() {
                    if (!this.checked) return;
                    state.trackHighlightPositionMode = (this.value === 'pitch') ? 'pitch' : 'volume';
                    try { localStorage.setItem('track_highlight_position', state.trackHighlightPositionMode); } catch(e) {}
                    applyTrackHighlightSettings();
                });
            }
        }

        // 音调文字显示八度数字开关 (默认开启)
        var showOctaveChk = $('settings-show-octave');
        if (showOctaveChk) {
            try {
                var savedOct = localStorage.getItem('show_octave_labels');
                showOctaveChk.checked = (savedOct === null || savedOct === '1');
            } catch(e) { showOctaveChk.checked = true; }
            N.shared.octaveLabelsEnabled = showOctaveChk.checked;
            applyOctaveLabelSetting(N.shared.octaveLabelsEnabled, false);
            showOctaveChk.addEventListener('change', function() {
                N.shared.octaveLabelsEnabled = this.checked;
                try { localStorage.setItem('show_octave_labels', this.checked ? '1' : '0'); } catch(e) {}
                applyOctaveLabelSetting(N.shared.octaveLabelsEnabled, true);
                renderNotePreview();
            });
        }

        // 音符上显示 点击次数 / 方块名 (两个独立开关, 默认关闭)
        var showNoteClicksChk = $('settings-show-note-clicks');
        var showNoteBlockChk = $('settings-show-note-block');

        function syncNoteExtraState() {
            if (state.pianoRoll) {
                state.pianoRoll.setNoteExtraEnabled(
                    showNoteClicksChk ? showNoteClicksChk.checked : false,
                    showNoteBlockChk ? showNoteBlockChk.checked : false
                );
            }
            renderNotePreview();
        }
        if (showNoteClicksChk) {
            try { showNoteClicksChk.checked = localStorage.getItem('noteblock.show_note_clicks') === '1'; } catch(e) {}
            showNoteClicksChk.addEventListener('change', function() {
                try { localStorage.setItem('noteblock.show_note_clicks', this.checked ? '1' : '0'); } catch(e) {}
                syncNoteExtraState();
            });
        }
        if (showNoteBlockChk) {
            try { showNoteBlockChk.checked = localStorage.getItem('noteblock.show_note_block') === '1'; } catch(e) {}
            showNoteBlockChk.addEventListener('change', function() {
                try { localStorage.setItem('noteblock.show_note_block', this.checked ? '1' : '0'); } catch(e) {}
                syncNoteExtraState();
            });
        }
        syncNoteExtraState();

        // ============ 显示标签页: 子标签切换 (音符显示 / 琴键) ============
        (function initDisplaySubtabs() {
            var btns = document.querySelectorAll('[data-display-subtab]');
            for (var i = 0; i < btns.length; i++) {
                btns[i].addEventListener('click', function() {
                    var name = this.getAttribute('data-display-subtab');
                    var allBtn = document.querySelectorAll('[data-display-subtab]');
                    for (var j = 0; j < allBtn.length; j++) allBtn[j].classList.toggle('active', allBtn[j] === this);
                    var panels = document.querySelectorAll('.settings-subpanel');
                    for (var k = 0; k < panels.length; k++) panels[k].classList.remove('active');
                    var p = $('settings-subpanel-' + name);
                    if (p) p.classList.add('active');
                    if (name === 'note') renderNotePreview();
                });
            }
        })();

        // ============ 显示 → 音符显示: 图标/文字 大小、位置、颜色 ============
        // 档位语义: 「小」= 旧版「中」的尺寸, 中/大整体上移一级
        var NOTE_DISPLAY_DEFAULTS = {
            iconSize: 'small', iconPos: 'bottom-right',
            pitchSize: 'small', pitchColor: '#ffffff', pitchPos: 'top-left',
            blockSize: 'small', blockColor: '#ffffff', blockPos: 'bottom-left',
            indexSize: 'small', indexColor: '#ffffff', indexPos: 'top-right',
            markOutOfRange: true, texture: 'default'
        };
        function readNoteDisplayCfg() {
            var cfg = {};
            for (var k in NOTE_DISPLAY_DEFAULTS) cfg[k] = NOTE_DISPLAY_DEFAULTS[k];
            // 优先使用钢琴卷帘当前配置 (单一真源: 含默认值迁移, 避免两边不一致)
            if (state.pianoRoll && state.pianoRoll.getNoteDisplayConfig) {
                try {
                    var live = state.pianoRoll.getNoteDisplayConfig();
                    for (var kl in cfg) {
                        if (live && live[kl] !== undefined && live[kl] !== null) cfg[kl] = live[kl];
                    }
                    return cfg;
                } catch (e) {}
            }
            try {
                var raw = localStorage.getItem('noteblock.note_display');
                if (raw) {
                    var obj = JSON.parse(raw);
                    for (var k2 in cfg) {
                        if (obj && obj[k2] !== undefined && obj[k2] !== null) cfg[k2] = obj[k2];
                    }
                }
            } catch (e) {}
            return cfg;
        }
        function applyNoteDisplay(partial) {
            if (state.pianoRoll && state.pianoRoll.setNoteDisplayConfig) {
                state.pianoRoll.setNoteDisplayConfig(partial);
            } else {
                var cfg = readNoteDisplayCfg();
                for (var key in partial) cfg[key] = partial[key];
                try { localStorage.setItem('noteblock.note_display', JSON.stringify(cfg)); } catch (e) {}
            }
            renderNotePreview();
        }
        function renderNotePreview() {
            var cv = $('note-display-preview');
            if (!cv || !cv.getContext) return;
            var ctx = cv.getContext('2d');
            var W = cv.width, H = cv.height;
            ctx.clearRect(0, 0, W, H);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
            ctx.fillRect(0, 0, W, H);
            if (!(state.pianoRoll && state.pianoRoll._drawNoteBlock)) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
                ctx.font = '12px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(N.i18nText('打开编辑器后可预览音符显示效果'), W / 2, H / 2);
                return;
            }
            // 以钢琴卷帘的真实音符单元为基准等比放大绘制,
            // 这样图标/文字的尺寸与位置和主画布保持同一比例
            var baseW = 32, baseH = 32;
            var pr = state.pianoRoll;
            try {
                if (pr._cfg) {
                    if (pr._cfg.cellW) baseW = pr._cfg.cellW;
                    if (pr._cfg.cellH) baseH = pr._cfg.cellH;
                }
            } catch (e) {}
            var scale = Math.max(1.4, Math.min(3.2, (H - 24) / baseH));
            var bw = baseW * scale;
            var bh = baseH * scale;
            var gap = Math.max(12, bw * 0.16);
            var totalW = bw * 3 + gap * 2;
            var startX = Math.max(8, (W - totalW) / 2);
            var startY = (H - bh) / 2;
            var insts = [0, 1, 7];
            var keys = [45, 60, 75];
            // 三个示例音符使用不同音量, 让「音符透明度跟随音量」也能在预览中体现
            var vels = [100, 76, 48];
            // 底色必须取该音色对应的乐器色, 否则预览里的图标(音色)与块颜色会对不上
            var colors = [];
            for (var ci = 0; ci < insts.length; ci++) {
                colors.push(pr._getInstrumentColor ? pr._getInstrumentColor(insts[ci])
                    : ((window.NOTE_COLORS || [])[insts[ci]] || '#888888'));
            }
            // _drawNoteBlock 的 scale 以传入单元格的中心为基准放大,
            // 因此把逻辑坐标向内偏移, 让放大后的可见块正好落在预览位置
            var offX = baseW * (scale - 1) / 2;
            var offY = baseH * (scale - 1) / 2;
            for (var i = 0; i < 3; i++) {
                var pitchLabel = N.getNbsKeyDisplayLabel(keys[i]);
                var note = { instrument: insts[i], key: keys[i], velocity: vels[i], pitch: 0, layer: i, tick: 0, id: 'preview_' + i };
                pr._drawNoteBlock(ctx, startX + offX + i * (bw + gap), startY + offY, baseW, baseH, colors[i], false, pitchLabel, note, scale, 0);
            }
            // 音色图标是异步加载的: 未就绪时预览会显示纯色方块, 加载完成后自动重绘
            hookPreviewImageLoad(pr);
        }
        var _previewReloadTimer = null;
        function hookPreviewImageLoad(pr) {
            if (!pr) return;
            // 音色图标与音符纹理都是异步加载: 未就绪时预览会退化成纯色块, 加载完成后补齐
            hookImageSet(pr._instrumentImages);
            hookImageSet(pr._noteBlockImgs);
        }
        function hookImageSet(imgs) {
            if (!imgs) return;
            for (var k in imgs) {
                var img = imgs[k];
                if (!img || typeof img.addEventListener !== 'function') continue;
                if (img.complete || img._nbPreviewHooked) continue;
                img._nbPreviewHooked = true;
                img.addEventListener('load', function() {
                    if (_previewReloadTimer) return;
                    _previewReloadTimer = setTimeout(function() {
                        _previewReloadTimer = null;
                        renderNotePreview();
                    }, 60);
                });
            }
        }
        N.renderNotePreview = renderNotePreview;
        var ndCfg = readNoteDisplayCfg();
        var ndSelects = [
            ['settings-note-icon-size', 'iconSize'],
            ['settings-note-icon-pos', 'iconPos'],
            ['settings-note-pitch-size', 'pitchSize'],
            ['settings-note-pitch-pos', 'pitchPos'],
            ['settings-note-block-size', 'blockSize'],
            ['settings-note-block-pos', 'blockPos'],
            ['settings-note-index-size', 'indexSize'],
            ['settings-note-index-pos', 'indexPos']
        ];
        for (var nsi = 0; nsi < ndSelects.length; nsi++) {
            (function(elId, key) {
                var el = $(elId);
                if (!el) return;
                el.value = ndCfg[key];
                el.addEventListener('change', function() {
                    var o = {};
                    o[key] = this.value;
                    applyNoteDisplay(o);
                });
            })(ndSelects[nsi][0], ndSelects[nsi][1]);
        }
        function bindNoteColor(btnId, key) {
            var btn = $(btnId);
            if (!btn) return;
            var dot = btn.querySelector('.settings-color-dot');
            var hexEl = btn.querySelector('.settings-color-hex');
            function sync(c) {
                if (dot) dot.style.background = c;
                if (hexEl) hexEl.textContent = c;
            }
            sync(ndCfg[key]);
            btn.addEventListener('click', function() {
                if (!N.openColorPicker) return;
                N.openColorPicker({
                    color: ndCfg[key],
                    anchorEl: btn,
                    title: N.i18nText('文字颜色'),
                    swatches: (N.SEG_LANE_COLORS || []).slice(),
                    onInput: function(hex) {
                        ndCfg[key] = hex;
                        sync(hex);
                        var o = {};
                        o[key] = hex;
                        applyNoteDisplay(o);
                    },
                    onCommit: function(hex) {
                        ndCfg[key] = hex;
                        sync(hex);
                        var o = {};
                        o[key] = hex;
                        applyNoteDisplay(o);
                    }
                });
            });
        }
        bindNoteColor('settings-note-pitch-color', 'pitchColor');
        bindNoteColor('settings-note-block-color', 'blockColor');
        bindNoteColor('settings-note-index-color', 'indexColor');
        var markRangeChk = $('settings-mark-out-of-range');
        if (markRangeChk) {
            markRangeChk.checked = ndCfg.markOutOfRange !== false;
            markRangeChk.addEventListener('change', function() {
                applyNoteDisplay({ markOutOfRange: this.checked });
            });
        }
        renderNotePreview();

        // 音符纹理选择器由 Vue 组件渲染, 此处只负责初始值下发与点选后的保存/重绘
        (function initNoteTexturePicker() {
            function onPick(name) {
                ndCfg.texture = name;
                applyNoteDisplay({ texture: name });
            }
            function sync() {
                var api = window.WebNBSVue;
                if (!api || !api.setNoteTexture) return;
                api.setNoteTexture(readNoteDisplayCfg().texture, onPick);
            }
            if (window.WebNBSVue) sync();
            else window.addEventListener('webnbs-vue-ready', sync);
        })();

        // ============ 显示 → 琴键: 使用降调记号 ============
        var flatNotationChk = $('settings-use-flat-notation');
        if (flatNotationChk) {
            flatNotationChk.checked = !!N.shared.flatNotationEnabled;
            flatNotationChk.addEventListener('change', function() {
                N.shared.flatNotationEnabled = this.checked;
                try { localStorage.setItem('noteblock.use_flat_notation', this.checked ? '1' : '0'); } catch (e) {}
                applyOctaveLabelSetting(N.shared.octaveLabelsEnabled, true);
                if (state.pianoRoll) {
                    state.pianoRoll._fullRedrawNeeded = true;
                    state.pianoRoll.render();
                }
                if (window.SegmentPianoWindow && window.SegmentPianoWindow.refresh) window.SegmentPianoWindow.refresh();
                renderNotePreview();
            });
        }

        function syncTrackHighlightSubRow(rowId, enabled, chk) {
            var row = $(rowId);
            if (!row) return;
            row.classList.toggle('is-disabled', !enabled);
            if (chk) chk.disabled = !enabled;
        }
        function applyTrackHighlightSettings() {
            if (!state.pianoRoll) return;
            state.pianoRoll.setTrackHighlightEnabled(state.trackHighlightEnabled);
            state.pianoRoll.setTrackHighlightColorEnabled(state.trackHighlightColorEnabled);
            state.pianoRoll.setTrackHighlightPositionMode(state.trackHighlightPositionMode);
        }

        // ============ 个性化: 网页背景层 (图片 + 视频) ============
        var bgLayer = $('page-bg');
        var bgVideo = $('page-bg-video');
        var panelOpacitySlider = $('settings-panel-opacity');
        var currentBgImage = null;   // 当前图片 DataURL
        var currentBgVideo = null;   // 当前视频 Blob
        var currentVideoUrl = null;  // 视频对象 URL (切换/清除时释放)

        // ---- 背景媒体持久化: IndexedDB (支持大图/大视频, 不写 localStorage) ----
        var BG_DB = 'webnbs_bg';
        function _bgOpenDb() {
            return new Promise(function(resolve, reject) {
                var req = indexedDB.open(BG_DB, 1);
                req.onupgradeneeded = function(e) {
                    var db = e.target.result;
                    if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
                };
                req.onsuccess = function(e) { resolve(e.target.result); };
                req.onerror = function(e) { reject(e.target.error); };
            });
        }
        function _bgGet(key) {
            return _bgOpenDb().then(function(db) {
                return new Promise(function(resolve) {
                    var tx = db.transaction(['kv'], 'readonly');
                    var req = tx.objectStore('kv').get(key);
                    req.onsuccess = function() { resolve(req.result || null); };
                    req.onerror = function() { resolve(null); };
                });
            }).catch(function() { return null; });
        }
        function _bgPut(key, value) {
            return _bgOpenDb().then(function(db) {
                return new Promise(function(resolve, reject) {
                    var tx = db.transaction(['kv'], 'readwrite');
                    tx.objectStore('kv').put(value, key);
                    tx.oncomplete = function() { resolve(); };
                    tx.onerror = function(e) { reject(e.target.error); };
                });
            });
        }
        function _bgDelete(key) {
            return _bgOpenDb().then(function(db) {
                return new Promise(function(resolve) {
                    var tx = db.transaction(['kv'], 'readwrite');
                    tx.objectStore('kv').delete(key);
                    tx.oncomplete = function() { resolve(); };
                    tx.onerror = function() { resolve(); };
                });
            }).catch(function() {});
        }

        // 同步面板透明度 (仅当背景图激活时生效, 否则面板完全不透明)
        function syncPanelAlpha() {
            var bgActive = document.body.classList.contains('bg-active');
            var v = panelOpacitySlider ? (parseInt(panelOpacitySlider.value) || 0) : 0;
            // 面板底色 alpha: 无背景=1.0 完全不透明; 有背景时 0%=1.0, 100%=0.3
            var alpha = bgActive ? (1.0 - (v / 100) * 0.7) : 1.0;
            document.documentElement.style.setProperty('--surface-bg-alpha', alpha.toFixed(3));
            if (state.pianoRoll) state.pianoRoll.setPanelAlpha(alpha);
            var pv = $('settings-panel-opacity-value');
            if (pv) pv.textContent = v + '%';
        }

        // 同步左侧音轨信息栏透明度 (独立于面板透明度, 仅当背景图激活时生效)
        var trackPanelOpacitySlider = $('settings-track-panel-opacity');
        function syncTrackPanelAlpha() {
            var bgActive = document.body.classList.contains('bg-active');
            var v = trackPanelOpacitySlider ? (parseInt(trackPanelOpacitySlider.value) || 0) : 0;
            // 音轨栏 alpha: 无背景=1.0 完全不透明; 有背景时 0%=1.0, 100%=0.3
            var alpha = bgActive ? (1.0 - (v / 100) * 0.7) : 1.0;
            if (state.pianoRoll) state.pianoRoll.setTrackPanelAlpha(alpha);
            var pv = $('settings-track-panel-opacity-value');
            if (pv) pv.textContent = v + '%';
        }

        // 背景媒体激活状态: 图片 / 视频任意存在即视为有背景 (面板透明、网格材质生效)
        function syncBgActiveState() {
            var hasVideo = !!currentBgVideo;
            var hasImage = !!currentBgImage;
            document.body.classList.toggle('bg-video-active', hasVideo);
            document.body.classList.toggle('bg-active', hasVideo || hasImage);
            syncPanelAlpha();
            syncTrackPanelAlpha();
        }

        // 应用背景图片到全网页层 (覆盖整个网页)
        function applyPageBgImage(dataUrl) {
            currentBgImage = dataUrl || null;
            if (bgLayer) bgLayer.style.backgroundImage = dataUrl ? 'url("' + dataUrl + '")' : '';
            syncBgActiveState();
        }

        // 释放旧的视频对象 URL, 避免内存泄漏
        function releaseVideoUrl() {
            if (currentVideoUrl) {
                try { URL.revokeObjectURL(currentVideoUrl); } catch (e) {}
                currentVideoUrl = null;
            }
        }

        // 应用背景视频 (Blob): 自动静音循环, 通过对象 URL 播放, 不写 base64
        function applyPageBgVideo(blob) {
            currentBgVideo = blob || null;
            if (!bgVideo) return;
            bgVideo.pause();
            bgVideo.removeAttribute('src');
            try { bgVideo.load(); } catch (e) {}
            releaseVideoUrl();
            if (blob) {
                currentVideoUrl = URL.createObjectURL(blob);
                bgVideo.src = currentVideoUrl;
                bgVideo.muted = true;
                bgVideo.loop = true;
                bgVideo.playsInline = true;
                bgVideo.setAttribute('playsinline', '');
                bgVideo.setAttribute('webkit-playsinline', '');
                var p = bgVideo.play();
                if (p && p.catch) p.catch(function() {});
            }
            syncBgActiveState();
        }

        // 填充方式: 填满 / 适应 / 拉伸 / 平铺 / 居中 (兼容旧版 fit)
        var BG_FILL_MODES = ['cover', 'contain', 'stretch', 'tile', 'center'];
        function normalizeBgFill(mode) {
            if (mode === 'fit') return 'contain';
            return BG_FILL_MODES.indexOf(mode) >= 0 ? mode : 'cover';
        }
        function applyPageBgMode(mode) {
            mode = normalizeBgFill(mode);
            for (var i = 0; i < BG_FILL_MODES.length; i++) {
                document.body.classList.remove('bg-mode-' + BG_FILL_MODES[i]);
            }
            document.body.classList.add('bg-mode-' + mode);
            var cards = document.querySelectorAll('#settings-bg-fill .bg-fill-card');
            for (var j = 0; j < cards.length; j++) {
                var on = cards[j].getAttribute('data-fill') === mode;
                cards[j].classList.toggle('active', on);
                cards[j].setAttribute('aria-checked', on ? 'true' : 'false');
            }
            return mode;
        }

        // 背景不透明度: 0%=完全不透明, 100%=完全透明, 通过 CSS 变量控制 (图片与视频共用)
        function applyBgOpacity(v) {
            var opacity = Math.max(0, Math.min(100, parseInt(v) || 0));
            document.documentElement.style.setProperty('--bg-image-opacity', ((100 - opacity) / 100).toFixed(3));
            var valEl = $('settings-bg-opacity-value');
            if (valEl) valEl.textContent = opacity + '%';
            return opacity;
        }

        // 背景底色: 图片未铺满区域 (适应/居中) 或没有媒体时显示
        var BG_DEFAULT_COLOR = '#1a1a2e';
        function applyBgColor(color) {
            document.documentElement.style.setProperty('--page-bg-color', color || BG_DEFAULT_COLOR);
        }

        // 显示已选择背景图片的文件名 (标记"确实选择了图片", 刷新后依然显示)
        function updateBgFilename(name) {
            var el = $('settings-bg-filename');
            if (el) el.textContent = name ? ('已选择: ' + name) : '';
        }

        // 视频文件名 + 体积提示 (体积较大时给出建议, 数据只存本地)
        function updateBgVideoMeta(name, size, extra) {
            var nameEl = $('settings-bg-video-filename');
            var row = $('settings-bg-video-meta-row');
            var meta = $('settings-bg-video-meta');
            if (!name) {
                if (nameEl) nameEl.textContent = '';
                if (row) row.style.display = 'none';
                if (meta) meta.textContent = '';
                return;
            }
            if (nameEl) nameEl.textContent = '已选择: ' + name;
            if (row) row.style.display = '';
            if (meta) {
                var mb = (size || 0) / 1048576;
                var s = '视频 ' + (mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)) + ' MB';
                s += ' · 自动静音循环 · 仅保存在本机';
                if (extra) s += ' · ' + extra;
                if (mb > 30) s += ' · 体积较大，建议换成 10 秒内的短循环视频';
                meta.textContent = s;
            }
        }

        // 视频压缩: 截取前 N 秒 + 限制最长边, 用 MediaRecorder 重新编码为体积更小的 WebM。
        // 浏览器不支持时 reject, 调用方回退使用原文件。
        function optimizeBgVideo(file) {
            return new Promise(function(resolve, reject) {
                if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
                    reject(new Error('当前浏览器不支持视频转码'));
                    return;
                }
                var video = document.createElement('video');
                video.muted = true;
                video.playsInline = true;
                video.preload = 'auto';
                var srcUrl = URL.createObjectURL(file);
                var settled = false;
                var timer = null;
                var cleanup = function() {
                    if (timer) { clearTimeout(timer); timer = null; }
                    try { URL.revokeObjectURL(srcUrl); } catch (e) {}
                    video.removeAttribute('src');
                    try { video.load(); } catch (e) {}
                };
                var fail = function(err) {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    reject(err);
                };
                var done = function(blob) {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    resolve(blob);
                };
                video.onerror = function() { fail(new Error('视频解码失败')); };
                video.onloadedmetadata = function() {
                    var duration = Math.min(video.duration || BG_VIDEO_MAX_SECONDS, BG_VIDEO_MAX_SECONDS);
                    var scale = Math.min(1, BG_VIDEO_MAX_WIDTH / (video.videoWidth || BG_VIDEO_MAX_WIDTH));
                    var w = Math.max(2, Math.round((video.videoWidth || BG_VIDEO_MAX_WIDTH) * scale));
                    var h = Math.max(2, Math.round((video.videoHeight || 720) * scale));
                    var canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    var ctx = canvas.getContext('2d');
                    var stream;
                    try {
                        stream = canvas.captureStream(24);
                    } catch (e) {
                        fail(e);
                        return;
                    }
                    var mime = '';
                    var candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
                    for (var i = 0; i < candidates.length; i++) {
                        if (MediaRecorder.isTypeSupported(candidates[i])) { mime = candidates[i]; break; }
                    }
                    var recorder;
                    try {
                        recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1500000 } : undefined);
                    } catch (e2) {
                        fail(e2);
                        return;
                    }
                    var chunks = [];
                    recorder.ondataavailable = function(ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
                    recorder.onstop = function() {
                        var blob = new Blob(chunks, { type: 'video/webm' });
                        if (!blob.size) { fail(new Error('转码结果为空')); return; }
                        done(blob);
                    };
                    var draw = function() {
                        if (settled || video.paused || video.ended) return;
                        ctx.drawImage(video, 0, 0, w, h);
                        requestAnimationFrame(draw);
                    };
                    video.onended = function() {
                        if (recorder.state !== 'inactive') recorder.stop();
                    };
                    recorder.start();
                    video.play().then(function() {
                        draw();
                        timer = setTimeout(function() {
                            if (recorder.state !== 'inactive') recorder.stop();
                        }, duration * 1000 + 200);
                    }).catch(fail);
                };
                video.src = srcUrl;
            });
        }

        // 背景图片选择
        var bgImageInput = $('settings-bg-image');
        if (bgImageInput) {
            bgImageInput.addEventListener('change', function(e) {
                var file = e.target.files && e.target.files[0];
                if (!file) return;
                var reader = new FileReader();
                reader.onload = function(ev) {
                    var dataUrl = ev.target.result;
                    applyPageBgImage(dataUrl);
                    _bgPut('image', dataUrl).catch(function() {}); // 大图也能可靠持久化
                    // 记住文件名, 刷新后仍显示 (标记已选择图片)
                    updateBgFilename(file.name);
                    try { localStorage.setItem('bg_filename', file.name); } catch(err) {}
                };
                reader.readAsDataURL(file);
            });
        }

        // 清除背景图片
        var bgClearBtn = $('settings-bg-clear');
        if (bgClearBtn) {
            bgClearBtn.addEventListener('click', function() {
                applyPageBgImage(null);
                _bgDelete('image');
                if (bgImageInput) bgImageInput.value = '';
                updateBgFilename('');
                try { localStorage.removeItem('bg_filename'); } catch(err) {}
            });
        }

        // 背景视频选择: 直接以 Blob 存入 IndexedDB (避免 base64 膨胀数倍)
        // 选择/确认/压缩逻辑见 initBackgroundVideoPicker (独立绑定, 不受 init 异常影响)
        var bgVideoInput = $('settings-bg-video');
        // 清除背景视频
        var bgVideoClearBtn = $('settings-bg-video-clear');
        if (bgVideoClearBtn) {
            bgVideoClearBtn.addEventListener('click', function() {
                applyPageBgVideo(null);
                _bgDelete('video');
                if (bgVideoInput) bgVideoInput.value = '';
                updateBgVideoMeta('', 0);
                try {
                    localStorage.removeItem('bg_video_name');
                    localStorage.removeItem('bg_video_size');
                } catch(err) {}
            });
        }

        // 背景不透明度滑块 (0-100, 0=不透明, 100=完全透明)
        var bgOpacitySlider = $('settings-bg-opacity');
        if (bgOpacitySlider) {
            try {
                var savedBgOp = localStorage.getItem('bg_opacity');
                if (savedBgOp !== null) {
                    var bop = parseInt(savedBgOp);
                    if (!isNaN(bop)) bgOpacitySlider.value = bop;
                }
            } catch(e) {}
            applyBgOpacity(bgOpacitySlider.value);
            bgOpacitySlider.addEventListener('input', function() {
                applyBgOpacity(this.value);
            });
            bgOpacitySlider.addEventListener('change', function() {
                try { localStorage.setItem('bg_opacity', this.value); } catch(e) {}
            });
        }

        // 填充方式选择 (可视化卡片)
        var bgFillWrap = $('settings-bg-fill');
        if (bgFillWrap) {
            var savedBgMode = 'cover';
            try { savedBgMode = localStorage.getItem('bg_mode') || 'cover'; } catch(e) {}
            applyPageBgMode(savedBgMode);
            bgFillWrap.addEventListener('click', function(e) {
                var card = e.target.closest ? e.target.closest('.bg-fill-card') : null;
                if (!card) return;
                var mode = applyPageBgMode(card.getAttribute('data-fill'));
                try { localStorage.setItem('bg_mode', mode); } catch(err) {}
            });
        } else {
            applyPageBgMode('cover');
        }

        // 背景底色选择
        var bgColorInput = $('settings-bg-color');
        if (bgColorInput) {
            try {
                var savedColor = localStorage.getItem('bg_color');
                if (savedColor) bgColorInput.value = savedColor;
            } catch(e) {}
            applyBgColor(bgColorInput.value);
            bgColorInput.addEventListener('input', function() {
                applyBgColor(this.value);
            });
            bgColorInput.addEventListener('change', function() {
                try { localStorage.setItem('bg_color', this.value); } catch(e) {}
            });
            var bgColorReset = $('settings-bg-color-reset');
            if (bgColorReset) {
                bgColorReset.addEventListener('click', function() {
                    bgColorInput.value = BG_DEFAULT_COLOR;
                    applyBgColor(BG_DEFAULT_COLOR);
                    try { localStorage.removeItem('bg_color'); } catch(e) {}
                });
            }
        }

        // 页面隐藏时暂停背景视频, 降低解码与电量消耗
        document.addEventListener('visibilitychange', function() {
            if (!bgVideo || !currentBgVideo) return;
            if (document.hidden) {
                bgVideo.pause();
            } else {
                var p = bgVideo.play();
                if (p && p.catch) p.catch(function() {});
            }
        });

        // 启动时恢复已保存的背景图片 / 视频: 统一在 initBackgroundMedia() 中处理

        // UI 配色主题: 渲染预设色卡并绑定选择
        initUiTheme();

        // 表面材质选择 (普通半透明/毛玻璃/亚克力)
        var bgMaterialSelect = $('settings-bg-material');
        if (bgMaterialSelect) {
            function applyMaterial(mat) {
                document.body.classList.remove('material-plain', 'material-frosted', 'material-acrylic');
                if (mat === 'plain' || mat === 'frosted' || mat === 'acrylic') {
                    document.body.classList.add('material-' + mat);
                }
            }
            try {
                var savedMat = localStorage.getItem('bg_material');
                if (savedMat && (savedMat === 'plain' || savedMat === 'frosted' || savedMat === 'acrylic')) {
                    bgMaterialSelect.value = savedMat;
                }
            } catch(e) {}
            applyMaterial(bgMaterialSelect.value);
            bgMaterialSelect.addEventListener('change', function() {
                applyMaterial(this.value);
                try { localStorage.setItem('bg_material', this.value); } catch(e) {}
            });
        }

        // 网格材质选择 (独立于工具栏材质, 控制音符网格区域)
        var gridMaterialSelect = $('settings-grid-material');
        if (gridMaterialSelect) {
            function applyGridMaterial(mat) {
                document.body.classList.remove('grid-material-plain', 'grid-material-frosted', 'grid-material-acrylic');
                if (mat === 'plain' || mat === 'frosted' || mat === 'acrylic') {
                    document.body.classList.add('grid-material-' + mat);
                }
            }
            try {
                var savedGridMat = localStorage.getItem('grid_material');
                if (savedGridMat && (savedGridMat === 'plain' || savedGridMat === 'frosted' || savedGridMat === 'acrylic')) {
                    gridMaterialSelect.value = savedGridMat;
                }
            } catch(e) {}
            applyGridMaterial(gridMaterialSelect.value);
            gridMaterialSelect.addEventListener('change', function() {
                applyGridMaterial(this.value);
                try { localStorage.setItem('grid_material', this.value); } catch(e) {}
            });
        }

        // 面板透明度滑块 (0-100, 100=面板几乎透明露出背景, 0=不透明)
        if (panelOpacitySlider) {
            try {
                var savedPanelOp = localStorage.getItem('panel_opacity');
                if (savedPanelOp !== null) {
                    var pop = parseInt(savedPanelOp);
                    if (!isNaN(pop)) panelOpacitySlider.value = pop;
                }
            } catch(e) {}
            syncPanelAlpha();
            panelOpacitySlider.addEventListener('input', function() {
                syncPanelAlpha();
            });
            panelOpacitySlider.addEventListener('change', function() {
                try { localStorage.setItem('panel_opacity', this.value); } catch(e) {}
            });
        }

        // 音轨信息栏透明度滑块 (独立于面板透明度, 0-100, 100=几乎透明, 0=不透明)
        if (trackPanelOpacitySlider) {
            try {
                var savedTrackPanelOp = localStorage.getItem('track_panel_opacity');
                if (savedTrackPanelOp !== null) {
                    var tpop = parseInt(savedTrackPanelOp);
                    if (!isNaN(tpop)) trackPanelOpacitySlider.value = tpop;
                }
            } catch(e) {}
            syncTrackPanelAlpha();
            trackPanelOpacitySlider.addEventListener('input', function() {
                syncTrackPanelAlpha();
            });
            trackPanelOpacitySlider.addEventListener('change', function() {
                try { localStorage.setItem('track_panel_opacity', this.value); } catch(e) {}
            });
        }

        // 网格透明度滑块
        var gridOpacitySlider = $('settings-grid-opacity');
        var gridOpacityValue = $('settings-grid-opacity-value');
        if (gridOpacitySlider) {
            try {
                var savedGridOp = localStorage.getItem('grid_opacity');
                if (savedGridOp !== null) {
                    gridOpacitySlider.value = parseFloat(savedGridOp) || 0;
                }
            } catch(e) {}
            var gop = Math.max(0, Math.min(1, parseFloat(gridOpacitySlider.value) || 0));
            if (state.pianoRoll) state.pianoRoll.setGridOpacity(gop);
            if (gridOpacityValue) gridOpacityValue.textContent = Math.round(gop * 100) + '%';
            gridOpacitySlider.addEventListener('input', function() {
                var op = Math.max(0, Math.min(1, parseFloat(this.value) || 0));
                if (state.pianoRoll) state.pianoRoll.setGridOpacity(op);
                if (gridOpacityValue) gridOpacityValue.textContent = Math.round(op * 100) + '%';
            });
            gridOpacitySlider.addEventListener('change', function() {
                try { localStorage.setItem('grid_opacity', this.value); } catch(e) {}
            });
        }

        // MIDI 音色库: 下载/加载策略 (播放时询问/自动后台下载/不使用)
        var sfModeSelect = $('settings-midi-sf-mode');
        if (sfModeSelect) {
            try {
                var savedSfMode = localStorage.getItem('midi_sf_mode');
                if (savedSfMode && (savedSfMode === 'ask' || savedSfMode === 'auto' || savedSfMode === 'off')) {
                    sfModeSelect.value = savedSfMode;
                }
            } catch(e) {}
            sfModeSelect.addEventListener('change', function() {
                try { localStorage.setItem('midi_sf_mode', this.value); } catch(e) {}
            });
        }
        var sfDownloadBtn = $('settings-midi-sf-download');
        if (sfDownloadBtn) {
            sfDownloadBtn.addEventListener('click', function() {
                if (!N.shared._sfConfig) {
                    showAppAlert('未配置 MIDI 音色库下载地址 (服务端 config.yaml)', { icon: 'fa-solid fa-circle-info' });
                    return;
                }
                startSfDownload();
            });
        }
        var sfClearBtn = $('settings-midi-sf-clear');
        if (sfClearBtn) {
            sfClearBtn.addEventListener('click', function() {
                showAppConfirm('确定清除已下载的 MIDI 音色库缓存吗？清除后需重新下载。', {
                    title: '清除音色库缓存', icon: 'fa-solid fa-trash-can'
                }).then(function(ok) {
                    if (!ok) return;
                    if (window.SoundfontLoader) SoundfontLoader.clearCache();
                    updateSfStatusText('idle');
                });
            });
        }
        // 初始化状态文字
        if (window.SoundfontLoader) {
            updateSfStatusText(SoundfontLoader.getStatus());
        } else {
            updateSfStatusText('idle');
        }

        // ---- 背景图片/视频的恢复统一在 initBackgroundMedia() 中处理 (只执行一次), 这里不再重复读取 ----

        // 设置弹窗标签页切换
        var settingsTabs = document.querySelectorAll('.settings-tab');
        for (var st = 0; st < settingsTabs.length; st++) {
            (function(tab) {
                tab.addEventListener('click', function() {
                    var target = tab.getAttribute('data-settings-tab');
                    document.querySelectorAll('.settings-tab').forEach(function(t) { t.classList.toggle('active', t === tab); });
                    document.querySelectorAll('.settings-tab-panel').forEach(function(p) {
                        p.classList.toggle('active', p.id === 'settings-tab-' + target);
                    });
                });
            })(settingsTabs[st]);
        }

        // 收音机式 (指针居中) 速度滑块
        var settingsTempoSlider = $('settings-tempo-slider');
        if (settingsTempoSlider) {
            // 旧版 range 隐藏 (但保留 DOM, 兼容旧引用)
            settingsTempoSlider.style.display = 'none';
        }
        initRadioTempoSlider();

        // 速度直接输入 (最多 3 位小数, 范围 1-512)
        var settingsTempoInput = $('settings-tempo-input');
        if (settingsTempoInput) {
            settingsTempoInput.addEventListener('input', function(e) {
                var rawStr = e.target.value;
                // 限制输入最多 3 位小数: 只允许数字 + 一个小数点 + 至多 3 位小数
                if (!/^\d*\.?\d{0,3}$/.test(rawStr)) {
                    // 回退到上次的合法值
                    e.target.value = (Math.round(state.tempo * 1000) / 1000).toString();
                    return;
                }
                var raw = parseFloat(rawStr);
                if (isNaN(raw)) return;
                // 限制范围 1 - 512
                var v = Math.max(1, Math.min(512, raw));
                state.tempo = v;
                $setText('settings-tempo-value', v.toFixed(3).replace(/\.?0+$/, ''));
                updateRadioTempoSlider();
                $('tempo-value').value = v.toFixed(1);
                markDirty();
                if (state.isPlaying) restartPlayback();
            });
        }

        // 自动翻页模式切换 (工具栏旧按钮, 若存在)
        var autoScrollBtn = $('btn-auto-scroll');
        if (autoScrollBtn) {
            autoScrollBtn.addEventListener('click', function() {
                // 只切换「是否跟随」; 居中与否由跟随方式决定
                state.followProgress = !(state.followProgress !== false);
                try { localStorage.setItem('noteblock.follow_progress', state.followProgress ? '1' : '0'); } catch (err) {}
                if (N.syncFollowState) N.syncFollowState();
                markDirty();
            });
        }

        // MIDI 弹窗事件
        var midiImportBtn = $('midi-import-btn');
        if (midiImportBtn) midiImportBtn.addEventListener('click', doImportMidi);
        var midiCancelBtn = $('midi-cancel-btn');
        if (midiCancelBtn) midiCancelBtn.addEventListener('click', closeMidiPopup);
        var midiCloseBtn = $('midi-close-btn');
        if (midiCloseBtn) midiCloseBtn.addEventListener('click', closeMidiPopup);
        var keepNoteLengthSelect = $('midi-keep-note-length');
        if (keepNoteLengthSelect) keepNoteLengthSelect.addEventListener('change', updateSustainTracksUI);
        var sustainTracksBtn = $('midi-sustain-tracks-btn');
        if (sustainTracksBtn) sustainTracksBtn.addEventListener('click', showSustainTracksDialog);
        // 「带音量变化的延音」开关与自动延音轨道联动:
        //   开 -> 尽可能多保留持续型/长尾音色; 关 -> 仅明显持续型 (避免钢琴/拨弦被拉长)
        var sustainFadeChk = $('midi-sustain-volume-fade');
        if (sustainFadeChk) {
            sustainFadeChk.addEventListener('change', function() {
                var sel = $('midi-keep-note-length');
                if (!sel || sel.value !== 'sustain' || !state._midiInfo) return;
                N.shared._sustainTrackIndices = N.detectSustainTrackIndices(
                    state._midiInfo,
                    this.checked ? 'all' : 'obvious'
                );
                updateSustainTracksUI();
                if (N.showMidiNotice) {
                    showMidiNotice(this.checked
                        ? '已按「全部可能的延音」重新选择轨道'
                        : '已按「仅明显的延音」重新选择轨道');
                }
            });
        }

        // 音域处理模式切换
        var octaveModeSel = $('midi-octave-mode');
        if (octaveModeSel) {
            octaveModeSel.addEventListener('change', function() {
                var mode = parseInt(this.value) || 0;
                updateOctaveModeHint(mode);
                // 模式切换时重新计算通道映射表的默认八度
                updateChannelOctaveForMode(mode);
            });
            // 触发一次以初始化提示状态
            var initMode = parseInt(octaveModeSel.value) || 0;
            updateOctaveModeHint(initMode);
            // 初始化强制折叠 checkbox 可见性
            updateChannelOctaveForMode(initMode);
        }

        // 智能音色替代开关: 改变时重新计算偏移和提示 (仅在模式 2/3 下生效)
        var smartSubstituteCheck = $('midi-smart-substitute');
        if (smartSubstituteCheck) {
            smartSubstituteCheck.addEventListener('change', function() {
                if (this.disabled) return;
                var mode = parseInt(octaveModeSel ? octaveModeSel.value : 0) || 0;
                if (mode === 2 || mode === 3) {
                    updateChannelOctaveForMode(mode);
                }
                updateOctaveModeHint(mode);
            });
        }

        // 强制归位开关: 改变时仅刷新提示 (不影响偏移计算)
        var forceFoldCheck = $('midi-force-fold');
        if (forceFoldCheck) {
            forceFoldCheck.addEventListener('change', function() {
                if (this.disabled) return;
                var mode = parseInt(octaveModeSel ? octaveModeSel.value : 0) || 0;
                updateOctaveModeHint(mode);
            });
        }

        // 音色替代设置按钮
        var substituteBtn = $('midi-substitute-settings-btn');
        if (substituteBtn) substituteBtn.addEventListener('click', openSubstituteSettings);
        var substituteCloseBtn = $('midi-substitute-close-btn');
        if (substituteCloseBtn) substituteCloseBtn.addEventListener('click', closeSubstituteSettings);
        var substituteCancelBtn = $('midi-substitute-cancel-btn');
        if (substituteCancelBtn) substituteCancelBtn.addEventListener('click', closeSubstituteSettings);
        var substituteSaveBtn = $('midi-substitute-save-btn');
        if (substituteSaveBtn) substituteSaveBtn.addEventListener('click', function() {
            var config = readSubstituteConfigFromUI();
            saveSubstituteConfig(config);
            closeSubstituteSettings();
            showMidiNotice('音色替代配置已保存', 'success');
            // 替代配置变化后刷新通道映射偏移和音域提示
            var _mode = $('midi-octave-mode') ? (parseInt($('midi-octave-mode').value) || 0) : 0;
            if (_mode === 2 || _mode === 3) {
                updateChannelOctaveForMode(_mode);
            }
            updateOctaveModeHint(_mode);
        });
        var substituteResetBtn = $('midi-substitute-reset-btn');
        if (substituteResetBtn) substituteResetBtn.addEventListener('click', function() {
            N.shared._substituteConfig = JSON.parse(JSON.stringify(N.shared.DEFAULT_SUBSTITUTE));
            saveSubstituteConfig(N.shared._substituteConfig);
            renderSubstituteRows(N.shared._substituteConfig);
            showMidiNotice('已恢复默认替代配置', 'info');
        });
        // 点击遮罩关闭
        var substitutePopup = $('midi-substitute-popup');
        if (substitutePopup) substitutePopup.addEventListener('click', function(e) {
            if (e.target === this) closeSubstituteSettings();
        });

        // Tab 切换事件
        var subTabBtns = document.querySelectorAll('#midi-substitute-popup .midi-sub-tab');
        for (var sti = 0; sti < subTabBtns.length; sti++) {
            subTabBtns[sti].addEventListener('click', function(e) {
                e.stopPropagation();
                var tabName = this.getAttribute('data-subtab');
                if (tabName) switchSubstituteTab(tabName);
            });
        }

        // MIDI 标签页切换
        var midiTabs = document.querySelectorAll('.midi-tab');
        for (var ti = 0; ti < midiTabs.length; ti++) {
            midiTabs[ti].addEventListener('click', function() {
                switchMidiTab(this.getAttribute('data-tab'));
            });
        }

        // MIDI 子标签页切换
        var midiSubTabs = document.querySelectorAll('.midi-sub-tab');
        for (var si = 0; si < midiSubTabs.length; si++) {
            midiSubTabs[si].addEventListener('click', function() {
                switchMidiSubTab(this.getAttribute('data-subtab'));
            });
        }

        // MIDI 导入配置按文件哈希保存在内存, 打开文件时再应用 (此处不预加载)

        // 音色拟合「推荐选项」档位控件 (档位缩放拟合槽数)
        initFittingLevelControl();

        // 八度警告
        var octaveCloseBtn = $('octave-close-btn');
        var octaveCloseX = $('octave-close-x');
        function closeOctavePopup() {
            var p = $('octave-popup');
            if (p) { p.style.display = ''; p.classList.remove('active'); }
        }
        if (octaveCloseBtn) octaveCloseBtn.addEventListener('click', closeOctavePopup);
        if (octaveCloseX) octaveCloseX.addEventListener('click', closeOctavePopup);

        // 关于我们弹窗
        var aboutBtn = $('btn-about');
        var aboutPopup = $('about-popup');
        var aboutClose = $('about-close-btn');
        var aboutCloseX = $('about-close-x');
        if (aboutBtn && aboutPopup) {
            aboutBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                var isVisible = aboutPopup.style.display === 'flex';
                if (isVisible) {
                    aboutPopup.style.display = '';
                    aboutPopup.classList.remove('active');
                } else {
                    aboutPopup.style.display = 'flex';
                    aboutPopup.classList.add('active');
                }
            });
        }
        function closeAboutPopup(e) {
            if (e) e.stopPropagation();
            if (aboutPopup) {
                aboutPopup.style.display = '';
                aboutPopup.classList.remove('active');
            }
        }
        if (aboutClose) aboutClose.addEventListener('click', closeAboutPopup);
        if (aboutCloseX) aboutCloseX.addEventListener('click', closeAboutPopup);

        // ============ 工具栏响应式折叠：自动把溢出项收进"更多"菜单 ============
        function refreshToolbarLayout() {
            var toolbar = $('toolbar');
            var moreBtn = $('btn-toolbar-more');
            var moreMenu = $('toolbar-more-menu');
            if (!toolbar || !moreBtn || !moreMenu) return;
            // 先把进度信息放到正确的宿主里 (手机横屏: 底部状态栏), 再测量宽度
            if (N.syncMobileProgressHost) N.syncMobileProgressHost();

            // 只折叠带有 data-group="overflow" 的项; 不带这个属性的始终保留 (例如速度按钮)
            // 排除 btn-settings 和 btn-functions, 它们在移动端始终可见
            var allCollapsibles = toolbar.querySelectorAll('.toolbar-collapsible[data-group="overflow"]');
            var collapsibles = [];
            for (var ai = 0; ai < allCollapsibles.length; ai++) {
                var cid = allCollapsibles[ai].id;
                if (cid !== 'btn-settings' && cid !== 'btn-functions') {
                    collapsibles.push(allCollapsibles[ai]);
                }
            }
            var rightSection = toolbar.querySelector('.toolbar-right');
            if (!rightSection) return;

            // 先恢复所有 collapsible 可见
            for (var ci = 0; ci < collapsibles.length; ci++) {
                collapsibles[ci].style.display = '';
            }
            moreBtn.style.display = 'none';
            moreMenu.style.display = 'none';

            // 移动端: 工具栏更紧凑
            if (window.innerWidth <= 768) {
                toolbar.classList.add('toolbar-compact');
            } else {
                toolbar.classList.remove('toolbar-compact');
            }

            // 测量实际剩余宽度
            var toolbarW = toolbar.clientWidth;
            var leftSection = toolbar.querySelector('.toolbar-section');
            var usedW = (leftSection ? leftSection.offsetWidth : 0);
            // 估算右侧"必须"宽度: undo/redo + 速度按钮 + 进度信息 + margin
            var progressEl = $('mobile-bar-progress');
            var progressW = (progressEl && progressEl.offsetWidth) ? progressEl.offsetWidth : 0;
            var minRightFixed = 200 + progressW;
            var availableForOverflow = toolbarW - usedW - minRightFixed - 60;

            // 如果 collapsibles 总宽度超过可用空间，则逐个收起
            var collapsibleWidths = [];
            var totalCollapsibleW = 0;
            for (var cj = 0; cj < collapsibles.length; cj++) {
                var w = collapsibles[cj].offsetWidth || 60;
                collapsibleWidths.push(w);
                totalCollapsibleW += w;
            }

            if (availableForOverflow < totalCollapsibleW && collapsibles.length > 0) {
                moreBtn.style.display = '';
                var collectedItems = [];
                var overflowW = totalCollapsibleW - availableForOverflow;
                // 倒序检测, 优先收起靠后的按钮; 溢出宽度补偿完即停,
                // 不能因 collectedItems 非空就继续把其余按钮也全部收走
                for (var ck = collapsibles.length - 1; ck >= 0; ck--) {
                    if (overflowW <= 0) break;
                    collectedItems.push(collapsibles[ck]);
                    overflowW -= collapsibleWidths[ck];
                }
                // 小屏幕 (<=560px) 且有 collected, 全部收起
                if (toolbarW <= 560) {
                    collectedItems = Array.prototype.slice.call(collapsibles);
                }
                if (collectedItems.length > 0) {
                    renderMoreMenu(collectedItems);
                    for (var cm = 0; cm < collectedItems.length; cm++) {
                        collectedItems[cm].style.display = 'none';
                    }
                }
            }

            // 移动端顶栏进度信息: 折叠结果确定后再按实际宽度做一次逐级压缩
            if (N.refreshMobileProgressLayout) N.refreshMobileProgressLayout();
        }

        function renderMoreMenu(items) {
            var moreBtn = $('btn-toolbar-more');
            var moreMenu = $('toolbar-more-menu');
            if (!moreBtn || !moreMenu) return;

            moreMenu.innerHTML = '';
            for (var ii = 0; ii < items.length; ii++) {
                var el = items[ii];
                var menuItem = document.createElement('div');
                menuItem.className = 'toolbar-more-item';
                if (el.classList && el.classList.contains('toolbar-tempo')) {
                    menuItem.innerHTML = el.innerHTML;
                    var slider = menuItem.querySelector('input[type="range"]');
                    if (slider) {
                        slider.value = el.querySelector('input[type="range"]').value;
                        slider.addEventListener('input', function(e) {
                            var mainSlider = $('tempo-slider');
                            if (mainSlider) {
                                mainSlider.value = e.target.value;
                                var evt = new Event('input', { bubbles: true });
                                mainSlider.dispatchEvent(evt);
                            }
                        });
                    }
                    var valLabel = menuItem.querySelector('#tempo-value');
                    if (valLabel) valLabel.id = 'tempo-value-menu';
                } else {
                    var iconEl = el.querySelector('.icon');
                    var iconHtml = iconEl ? iconEl.outerHTML : '';
                    // 纯图标工具栏按钮的 title 已被自定义 tooltip 迁移为 data-tip,
                    // 因此标签需按 title -> data-tip -> aria-label -> textContent 依次取;
                    // 若都不存在则跳过该项, 避免出现只有图标没有文字的空白菜单项
                    var label = (el.title || el.getAttribute('data-tip') || el.getAttribute('aria-label') || el.textContent || '').trim();
                    if (!label && !iconHtml) continue;
                    menuItem.innerHTML = iconHtml + '<span></span>';
                    var labelSpan = menuItem.querySelector('span');
                    if (labelSpan) labelSpan.textContent = label;
                    menuItem.addEventListener('click', function(srcEl) {
                        return function() {
                            srcEl.click();
                            moreMenu.style.display = 'none';
                        };
                    }(el));
                }
                moreMenu.appendChild(menuItem);
            }
        }

        // 更多按钮切换显示
        (function setupMoreBtn() {
            var moreBtn = $('btn-toolbar-more');
            var moreMenu = $('toolbar-more-menu');
            if (!moreBtn || !moreMenu) return;
            moreBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                var isVisible = moreMenu.style.display === 'block';
                moreMenu.style.display = isVisible ? 'none' : 'block';
                // 定位到按钮下方
                if (!isVisible) {
                    var rect = moreBtn.getBoundingClientRect();
                    window.WebNBSPositionFlyout(moreMenu, rect, { placement: 'bottom-end' });
                }
            });
            document.addEventListener('click', function(e) {
                if (!moreMenu.contains(e.target) && e.target !== moreBtn) {
                    moreMenu.style.display = 'none';
                }
            });
        })();

        // 初始刷新 & 窗口变化时再次刷新
        // 注: 不再以初始宽度是否为移动端为条件 —— 桌面/移动之间来回切换时也必须重算,
        //     否则先前被收进"更多"的按钮会残留在隐藏状态。
        var _toolbarRefreshTimer = null;
        function scheduleToolbarRefresh() {
            if (_toolbarRefreshTimer) return;
            _toolbarRefreshTimer = setTimeout(function() {
                _toolbarRefreshTimer = null;
                refreshToolbarLayout();
            }, 80);
        }
        scheduleToolbarRefresh();
        window.addEventListener('resize', scheduleToolbarRefresh);
        window.addEventListener('orientationchange', scheduleToolbarRefresh);
        // 图标字体加载完成后按钮实际宽度会变化, 需重新测量一次, 避免折叠结果与实际宽度不符
        if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
            document.fonts.ready.then(function() { refreshToolbarLayout(); });
        }

        updateProgressUI();

        // 键盘快捷键
        initKeyboardShortcuts();
        startFpsDisplayTimer();
        // 模态弹窗打开时自动关闭残留的悬浮菜单
        initModalFloatGuard();

        // 创作辅助悬浮窗 + 音符查找/替换浮层
        initCreativeAssist();
        initFindPanel();

        // 自定义音色系统
        initCustomInstrumentsUI();
        if (window.CustomInstruments) {
            CustomInstruments.init(function() {
                // 启动后懒加载注册全部自定义音色缓冲 (供播放)
                CustomInstruments.setReservedNames(getInstrumentNames());
                // 等待首次交互音频初始化后再解码注册, 避免页面加载即建 AudioContext
            });
        }

        // 全局点击/触摸关闭上下文菜单 + 其他弹窗
        // 使用 capture 阶段拦截, 关闭菜单时阻止事件继续传播到 canvas (避免误放置音符)
        var suppressNextCanvasClick = false;
        var closeAllPopups = function(e) {
            // 取色器浮层 (挂在 body 上): 点击其内部/遮罩时不应关闭任何下层弹窗
            if (e.target && e.target.closest && e.target.closest('.wn-cp-overlay')) {
                return;
            }
            // 歌词编辑小悬浮窗 (挂在 body 上): 点击内部不关闭
            var lyricEditorPop = document.getElementById('lyric-editor-pop');
            if (lyricEditorPop && lyricEditorPop.contains(e.target)) {
                return;
            }
            if (lyricEditorPop) {
                closeLyricEditorPop();
                suppressNextCanvasClick = true;
            }
            // 音色子菜单项被触摸/点击时, 不关闭任何弹窗 (优先判断, 避免 capture 阶段误删子菜单)
            var instSubMenu = $('instrument-submenu');
            if (instSubMenu && instSubMenu.contains(e.target)) {
                return;
            }
            // 音色槽子菜单同理
            var timbreSlotMenu = $('timbre-slot-menu');
            if (timbreSlotMenu && timbreSlotMenu.contains(e.target)) {
                return;
            }
            // 右键菜单
            var menu = $('context-menu');
            if (menu && menu.style.display === 'block' && !menu.contains(e.target)) {
                hideContextMenu();
                suppressNextCanvasClick = true;
            }
            // 乐器选择弹窗
            var instPopup = $('instrument-popup');
            if (instPopup && instPopup.classList.contains('visible')
                && !instPopup.contains(e.target) && e.target.id !== 'btn-instrument-selector'
                && !(e.target.parentElement && e.target.parentElement.id === 'btn-instrument-selector')) {
                instPopup.classList.remove('visible');
                suppressNextCanvasClick = true;
            }
            // 乐器浮动窗口 (桌面端): 不再因点击外部而关闭
            // 仅通过再次点击乐器选择器按钮来切换 (toggleInstrumentPopup)
            // 乐器子菜单
            var subMenu = $('instrument-submenu');
            if (subMenu && !subMenu.contains(e.target) && (!menu || !menu.contains(e.target))) {
                subMenu.remove();
                suppressNextCanvasClick = true;
            }
            // 关于我们弹窗
            var aboutPopup = $('about-popup');
            if (aboutPopup && aboutPopup.classList.contains('active')
                && !aboutPopup.contains(e.target) && e.target.id !== 'btn-about') {
                // 检查点击是否在其他弹窗内部 (避免误关闭)
                if (!(e.target.closest && (e.target.closest('#midi-substitute-popup') || e.target.closest('.cdd-list.cdd-visible') || e.target.closest('.app-dialog-overlay')))) {
                    aboutPopup.classList.remove('active');
                    aboutPopup.style.display = '';
                }
            }
            // 延音轨道弹窗：点击其内部时不关闭 MIDI 导入弹窗
            if (e.target.closest && e.target.closest('#sustain-tracks-popup')) {
                return;
            }
            // 音色替代设置弹窗：点击其内部时不关闭 MIDI 导入弹窗
            if (e.target.closest && e.target.closest('#midi-substitute-popup')) {
                return;
            }
            // 自定义下拉框列表：点击下拉框内部时不关闭弹窗 (cdd-list 挂载在 body 上)
            if (e.target.closest && e.target.closest('.cdd-list.cdd-visible')) {
                return;
            }
            // 音色槽菜单挂载在 body 上，点击菜单内部时不关闭弹窗
            if (e.target.closest && e.target.closest('#substitute-slot-menu')) {
                return;
            }
            if (e.target.closest && e.target.closest('#timbre-slot-menu')) {
                return;
            }
            // AppDialog 弹窗：点击 AppDialog 内部时不关闭 MIDI 弹窗
            if (e.target.closest && e.target.closest('.app-dialog-overlay')) {
                return;
            }
            // MIDI 导入弹窗
            var midiPopup = $('midi-popup');
            var midiOverrideWarning = $('midi-override-warning-popup');
            if (midiPopup && midiPopup.classList.contains('active')
                && !midiPopup.contains(e.target) && e.target.id !== 'midi-close-btn'
                && !(midiOverrideWarning && midiOverrideWarning.contains(e.target))) {
                closeMidiPopup();
            }
            // 设置弹窗
            var settingsPopup = $('settings-popup');
            if (settingsPopup && (settingsPopup.classList.contains('active') || settingsPopup.style.display === 'flex')
                && !settingsPopup.contains(e.target)
                && e.target.id !== 'btn-settings' && !(e.target.closest && e.target.closest('#btn-settings'))) {
                // 检查点击是否在其他弹窗内部 (避免误关闭)
                if (!(e.target.closest && (e.target.closest('#midi-substitute-popup') || e.target.closest('.cdd-list.cdd-visible') || e.target.closest('.app-dialog-overlay')))) {
                    settingsPopup.classList.remove('active');
                    settingsPopup.style.display = 'none';
                }
            }
            // 速度弹窗 (btn-open-tempo 已删除, 保留关闭逻辑兼容)
            var tempoPopup = $('tempo-popup');
            if (tempoPopup && (tempoPopup.classList.contains('active') || tempoPopup.style.display === 'flex')
                && !tempoPopup.contains(e.target)) {
                tempoPopup.classList.remove('active');
                tempoPopup.style.display = 'none';
            }
            // 自定义音色管理弹窗
            var ciPopup = $('custom-instruments-popup');
            if (ciPopup && ciPopup.classList.contains('active')
                && !ciPopup.contains(e.target)
                && e.target.id !== 'btn-custom-instruments'
                && !(e.target.closest && e.target.closest('#btn-custom-instruments'))) {
                closeCustomInstPopup();
            }
            // 自定义音色信息设置弹窗: 点击外部 = 取消导入
            var ciInfoPopup = $('custom-inst-info-popup');
            if (ciInfoPopup && ciInfoPopup.classList.contains('active') && !ciInfoPopup.contains(e.target)) {
                ciCloseImportInfo(true);
            }
            // 音频修正窗口: 点击外部 = 取消导入
            var ciFixPopup = $('custom-inst-fix-popup');
            if (ciFixPopup && ciFixPopup.classList.contains('active') && !ciFixPopup.contains(e.target)) {
                ciFixCloseWindow(true);
            }
            // 文件菜单 (点击历史子菜单内不关闭文件菜单, 由子菜单项自行处理)
            var fileMenu = document.getElementById('file-menu');
            var historySub = document.getElementById('history-submenu');
            if (fileMenu && !fileMenu.contains(e.target)
                && (!historySub || !historySub.contains(e.target))
                && !fileMenu.hasAttribute('data-drawer-embedded')
                && e.target.id !== 'btn-file') {
                hideFileMenu();
            }
            // 创作辅助悬浮窗: 常驻面板, 不因点击外部关闭 (仅通过按钮/Esc/×关闭)
            // 音符查找/替换浮层: 点击面板外部区域关闭
            // (悬浮选择窗 #find-pick-pop 挂在 body 上, 视觉上是面板的一部分, 需一并视为「内部」)
            var findPick = findPickPop();
            if (findPanelVisible() && !$('find-panel').contains(e.target)
                && !(findPick && findPick.style.display !== 'none' && findPick.contains(e.target))) {
                closeFindPanel();
            }
            // 历史对话框
            var historyDialog = document.getElementById('history-dialog');
            if (historyDialog && !historyDialog.contains(e.target)) {
                historyDialog.remove();
            }
        };
        document.addEventListener('click', closeAllPopups, true);   // capture 阶段
        document.addEventListener('touchstart', closeAllPopups, true, { passive: true });

        // 让 piano_roll 知道"刚关闭菜单" - 抑制下一次 canvas mousedown 触发放置
        if (state.pianoRoll) {
            state.pianoRoll._suppressNextClick = false;
        }
        document.addEventListener('mousedown', function(e) {
            if (suppressNextCanvasClick) {
                suppressNextCanvasClick = false;
                if (state.pianoRoll) {
                    state.pianoRoll._suppressNextClick = true;
                    setTimeout(function() { if (state.pianoRoll) state.pianoRoll._suppressNextClick = false; }, 250);
                }
            }
        }, true);

        // AudioContext 初始化
        var audioInit = false;
        function onFirstInteract() {
            if (audioInit) return;
            audioInit = true;
            if (window.AudioEngine && AudioEngine.init) AudioEngine.init();
            // 首次交互后懒加载注册自定义音色 (解码为 AudioBuffer 供播放)
            if (window.CustomInstruments) {
                CustomInstruments.registerAll();
            }
            document.removeEventListener('click', onFirstInteract);
            document.removeEventListener('touchstart', onFirstInteract);
            document.removeEventListener('keydown', onFirstInteract);
        }
        document.addEventListener('click', onFirstInteract);
        document.addEventListener('touchstart', onFirstInteract);
        document.addEventListener('keydown', onFirstInteract);

        // 全局禁用键盘控制 HTML 控件 (标准程序设计: 控件只响应鼠标/触摸)
        // - 按钮/复选框/滑块: 屏蔽 Space/Enter 触发与方向键调节
        // - 下拉框: 屏蔽方向键/字母选中等全部按键控制
        // - Tab 焦点移动: 全局屏蔽
        // - 文本输入框 (input text/textarea): 允许正常打字与光标移动, 不算控件控制
        // 只 preventDefault 不 stopPropagation, 应用自身快捷键 (播放/暂停等) 不受影响。
        function isTextEntryEl(el) {
            if (!el || !el.tagName) return false;
            var tag = el.tagName;
            if (tag === 'TEXTAREA') return true;
            if (el.isContentEditable) return true;
            if (tag === 'INPUT') {
                var t = (el.type || 'text').toLowerCase();
                return t === 'text' || t === 'search' || t === 'password'
                    || t === 'email' || t === 'url' || t === 'tel';
            }
            return false;
        }
        document.addEventListener('keydown', function(e) {
            var t = e.target;
            if (!t || !t.tagName) return;
            var tag = t.tagName;
            var key = e.key;
            // Tab 一律禁止 (不做键盘焦点导航)
            if (key === 'Tab') {
                e.preventDefault();
                return;
            }
            if (tag === 'SELECT') {
                e.preventDefault();
                return;
            }
            if (tag === 'BUTTON' || (tag === 'INPUT' && !isTextEntryEl(t))) {
                if (key === ' ' || key === 'Enter'
                    || key === 'ArrowUp' || key === 'ArrowDown'
                    || key === 'ArrowLeft' || key === 'ArrowRight') {
                    e.preventDefault();
                }
                return;
            }
            // 文本输入: 放行 (打字/光标键), 仅 Tab 已在上方拦截
        }, true);

        // 加载乐器
        loadInstruments();

        // 初始化轨道
        initTracks();

        updateProgressUI();
        updateInstrumentSelectorUI();

        // 轨道面板折叠按钮
        var trackPanelToggle = $('track-panel-toggle');
        if (trackPanelToggle) {
            var _panelToggleLastTime = 0;
            var _panelToggleHandler = function(e) {
                e.stopPropagation();
                e.preventDefault();
                if (!state.pianoRoll) return;
                // 防止移动端 touchend + click 双重触发 (350ms 内只响应一次)
                var now = Date.now();
                if (now - _panelToggleLastTime < 350) return;
                _panelToggleLastTime = now;

                // 判断当前是否已折叠 (注意: 0 是有效值, 不能用 ||)
                var currentWidth = state.pianoRoll._currentPanelWidth;
                if (currentWidth === undefined || currentWidth === null) {
                    currentWidth = state.pianoRoll._cfg.sidePanelWidth;
                }
                if (currentWidth === undefined || currentWidth === null) currentWidth = 134;
                var collapsed = currentWidth > 10;
                // 调用 setPanelCollapsed (若存在), 否则回退到直接修改 _cfg.sidePanelWidth
                if (typeof state.pianoRoll.setPanelCollapsed === 'function') {
                    state.pianoRoll.setPanelCollapsed(collapsed);
                } else {
                    if (collapsed) {
                        state.pianoRoll._cfg.sidePanelWidth = 0;
                    } else {
                        state.pianoRoll._cfg.sidePanelWidth = 200;
                    }
                    state.pianoRoll.render();
                }
                // 更新图标
                setTimeout(syncTrackPanelToggleButton, 0);
            };
            trackPanelToggle.addEventListener('click', _panelToggleHandler);
            // 移动端 touchend 也处理, 但通过时间戳防抖避免与 click 重复
            trackPanelToggle.addEventListener('touchend', function(e) {
                e.stopPropagation();
                e.preventDefault();
                _panelToggleHandler.call(this, e);
            });
            syncTrackPanelToggleButton();
        }

        // 建立干净的初始状态 (不自动恢复上次内容, 由欢迎引导层决定进入方式)
        resetToNewFile(false);
        syncTrackPanelToggleButton();

        // 嵌入模式不启动本地自动保存、欢迎层与历史迁移 (由宿主页面管理数据)
        var embedded = !!(N.shared.embed && N.shared.embed.enabled);
        if (!embedded) {
            // 启动自动保存定时器 (每 15 秒)
            startAutoSaveInterval();

            // 显示欢迎引导界面 (每次打开都显示, 可从引导层恢复上一次的项目)
            initWelcomeScreen();

            // 迁移旧版 localStorage 历史数据到 IndexedDB, 再清理孤儿文件。
            // 迁移完成后刷新最近歌曲列表, 之前被标记「已清理」的作品会重新可用。
            migrateProjectsToIndexedDB().then(function(migrated) {
                cleanupOrphanedFiles();
                if (migrated && $('welcome-screen')) {
                    renderWelcomeRecent();
                    updateWelcomeResumeHint();
                }
            }).catch(function() {
                cleanupOrphanedFiles();
            });

            // 本地缓存占用检查 (超过阈值时提示用户清理)
            checkStorageUsage();
        }

        // 初始化按钮 Tooltip 系统
        if (window.attachTooltips) window.attachTooltips();

        // 背景视频选择 (独立绑定, 放在 init 末尾, 避免前面任何异常导致无法选择视频)
        initBackgroundVideoPicker();
        // 恢复已保存的背景图片 / 视频 (只执行一次)
        initBackgroundMedia();

        // 通知嵌入桥接层: 应用已初始化完成, 可以接收文件
        N.__inited = true;
        try {
            window.dispatchEvent(new CustomEvent('webnbs:ready'));
        } catch (e) {
            console.warn('[MiauNoteBlock] 派发 ready 事件失败:', e);
        }
    }

    // 视频压缩: 截取前 N 秒 + 限制最长边, 用 MediaRecorder 重新编码为体积更小的 WebM。
    // 浏览器不支持时 reject, 调用方回退使用原文件。
    function optimizeBgVideo(file) {
        var BG_VIDEO_MAX_SECONDS = 12;
        var BG_VIDEO_MAX_WIDTH = 1280;
        return new Promise(function(resolve, reject) {
            if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
                reject(new Error('当前浏览器不支持视频转码'));
                return;
            }
            var video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';
            var srcUrl = URL.createObjectURL(file);
            var settled = false;
            var timer = null;
            var cleanup = function() {
                if (timer) { clearTimeout(timer); timer = null; }
                try { URL.revokeObjectURL(srcUrl); } catch (e) {}
                video.removeAttribute('src');
                try { video.load(); } catch (e) {}
            };
            var fail = function(err) {
                if (settled) return;
                settled = true;
                cleanup();
                reject(err);
            };
            var done = function(blob) {
                if (settled) return;
                settled = true;
                cleanup();
                resolve(blob);
            };
            video.onerror = function() { fail(new Error('视频解码失败')); };
            video.onloadedmetadata = function() {
                var duration = Math.min(video.duration || BG_VIDEO_MAX_SECONDS, BG_VIDEO_MAX_SECONDS);
                var scale = Math.min(1, BG_VIDEO_MAX_WIDTH / (video.videoWidth || BG_VIDEO_MAX_WIDTH));
                var w = Math.max(2, Math.round((video.videoWidth || BG_VIDEO_MAX_WIDTH) * scale));
                var h = Math.max(2, Math.round((video.videoHeight || 720) * scale));
                var canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                var ctx = canvas.getContext('2d');
                var stream;
                try {
                    stream = canvas.captureStream(24);
                } catch (e) {
                    fail(e);
                    return;
                }
                var mime = '';
                var candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
                for (var i = 0; i < candidates.length; i++) {
                    if (MediaRecorder.isTypeSupported(candidates[i])) { mime = candidates[i]; break; }
                }
                var recorder;
                try {
                    recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1500000 } : undefined);
                } catch (e2) {
                    fail(e2);
                    return;
                }
                var chunks = [];
                recorder.ondataavailable = function(ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
                recorder.onstop = function() {
                    var blob = new Blob(chunks, { type: 'video/webm' });
                    if (!blob.size) { fail(new Error('转码结果为空')); return; }
                    done(blob);
                };
                var draw = function() {
                    if (settled || video.paused || video.ended) return;
                    ctx.drawImage(video, 0, 0, w, h);
                    requestAnimationFrame(draw);
                };
                video.onended = function() {
                    if (recorder.state !== 'inactive') recorder.stop();
                };
                recorder.start();
                video.play().then(function() {
                    draw();
                    timer = setTimeout(function() {
                        if (recorder.state !== 'inactive') recorder.stop();
                    }, duration * 1000 + 200);
                }).catch(fail);
            };
            video.src = srcUrl;
        });
    }

    // 兼容旧入口: 背景图片/视频的选择与恢复统一由 initBackgroundMedia() 处理
    function initBackgroundVideoPicker() {
        initBackgroundMedia();
    }

    // 恢复已保存的背景图片 / 视频 (IndexedDB), 并迁移旧版 localStorage 图片。
    // 独立于 init() 且只执行一次, 避免重复应用导致背景闪烁或渲染异常。
    var _bgMediaRestored = false;
    function initBackgroundMedia() {
        if (_bgMediaRestored) return;
        _bgMediaRestored = true;
        var bgLayer = $('page-bg');
        var bgVideo = $('page-bg-video');
        var bgMediaInput = $('settings-bg-media');
        var bgMediaClear = $('settings-bg-media-clear');
        var panelOpacitySlider = $('settings-panel-opacity');
        var trackPanelOpacitySlider = $('settings-track-panel-opacity');
        var currentBgImage = null;
        var currentBgVideo = null;
        var currentVideoUrl = null;
        var BG_VIDEO_LIMIT_MB = 200;
        // 视频体积优化: 超过该体积时自动转码为短循环片段 (降低分辨率/码率)
        var BG_VIDEO_OPTIMIZE_MB = 8;

        var BG_DB = 'webnbs_bg';
        function openDb() {
            return new Promise(function(resolve, reject) {
                var req = indexedDB.open(BG_DB, 1);
                req.onupgradeneeded = function(e) {
                    var db = e.target.result;
                    if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
                };
                req.onsuccess = function(e) { resolve(e.target.result); };
                req.onerror = function(e) { reject(e.target.error); };
            });
        }
        function bgGet(key) {
            return openDb().then(function(db) {
                return new Promise(function(resolve) {
                    var tx = db.transaction(['kv'], 'readonly');
                    var req = tx.objectStore('kv').get(key);
                    req.onsuccess = function() { resolve(req.result || null); };
                    req.onerror = function() { resolve(null); };
                });
            }).catch(function() { return null; });
        }
        function bgPut(key, value) {
            return openDb().then(function(db) {
                return new Promise(function(resolve, reject) {
                    var tx = db.transaction(['kv'], 'readwrite');
                    tx.objectStore('kv').put(value, key);
                    tx.oncomplete = function() { resolve(); };
                    tx.onerror = function(e) { reject(e.target.error); };
                });
            });
        }
        function bgDelete(key) {
            return openDb().then(function(db) {
                return new Promise(function(resolve) {
                    var tx = db.transaction(['kv'], 'readwrite');
                    tx.objectStore('kv').delete(key);
                    tx.oncomplete = function() { resolve(); };
                    tx.onerror = function() { resolve(); };
                });
            }).catch(function() {});
        }

        function syncPanelAlpha() {
            var bgActive = document.body.classList.contains('bg-active');
            var v = panelOpacitySlider ? (parseInt(panelOpacitySlider.value) || 0) : 0;
            var alpha = bgActive ? (1.0 - (v / 100) * 0.7) : 1.0;
            document.documentElement.style.setProperty('--surface-bg-alpha', alpha.toFixed(3));
            if (state.pianoRoll) state.pianoRoll.setPanelAlpha(alpha);
            var pv = $('settings-panel-opacity-value');
            if (pv) pv.textContent = v + '%';
        }
        function syncTrackPanelAlpha() {
            var bgActive = document.body.classList.contains('bg-active');
            var v = trackPanelOpacitySlider ? (parseInt(trackPanelOpacitySlider.value) || 0) : 0;
            var alpha = bgActive ? (1.0 - (v / 100) * 0.7) : 1.0;
            if (state.pianoRoll) state.pianoRoll.setTrackPanelAlpha(alpha);
            var pv = $('settings-track-panel-opacity-value');
            if (pv) pv.textContent = v + '%';
        }
        function syncBgActiveState() {
            var hasVideo = !!currentBgVideo;
            var hasImage = !!currentBgImage;
            document.body.classList.toggle('bg-video-active', hasVideo);
            document.body.classList.toggle('bg-active', hasVideo || hasImage);
            syncPanelAlpha();
            syncTrackPanelAlpha();
        }
        function applyImage(dataUrl) {
            currentBgImage = dataUrl || null;
            if (bgLayer) bgLayer.style.backgroundImage = dataUrl ? 'url("' + dataUrl + '")' : '';
            syncBgActiveState();
        }
        function releaseVideoUrl() {
            if (currentVideoUrl) {
                try { URL.revokeObjectURL(currentVideoUrl); } catch (e) {}
                currentVideoUrl = null;
            }
        }
        function applyVideo(blob) {
            currentBgVideo = blob || null;
            if (!bgVideo) return;
            bgVideo.pause();
            bgVideo.removeAttribute('src');
            try { bgVideo.load(); } catch (e) {}
            releaseVideoUrl();
            if (blob) {
                currentVideoUrl = URL.createObjectURL(blob);
                bgVideo.src = currentVideoUrl;
                bgVideo.muted = true;
                bgVideo.loop = true;
                bgVideo.playsInline = true;
                bgVideo.setAttribute('playsinline', '');
                bgVideo.setAttribute('webkit-playsinline', '');
                var p = bgVideo.play();
                if (p && p.catch) p.catch(function() {});
            }
            syncBgActiveState();
        }
        function updateFilename(name) {
            var el = $('settings-bg-media-filename');
            if (el) el.textContent = name ? ('已选择: ' + name) : '';
        }
        function updateVideoMeta(name, size, extra) {
            var nameEl = $('settings-bg-media-filename');
            var row = $('settings-bg-video-meta-row');
            var meta = $('settings-bg-video-meta');
            if (!name) {
                if (row) row.style.display = 'none';
                if (meta) meta.textContent = '';
                return;
            }
            if (nameEl) nameEl.textContent = '已选择: ' + name;
            if (row) row.style.display = '';
            if (meta) {
                var mb = (size || 0) / 1048576;
                var s = '视频 ' + (mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)) + ' MB';
                s += ' · 自动静音循环 · 仅保存在本机';
                if (extra) s += ' · ' + extra;
                if (mb > 30) s += ' · 体积较大，建议换成 10 秒内的短循环视频';
                meta.textContent = s;
            }
        }

        // 旧版本把图片存在 localStorage: 迁移到 IndexedDB 后删除
        var oldBg = null;
        try { oldBg = localStorage.getItem('bg_image_data'); } catch (e) {}
        var imageP;
        if (oldBg) {
            imageP = bgPut('image', oldBg).then(function() {
                try {
                    localStorage.removeItem('bg_image_data');
                    localStorage.setItem('bg_migrated_v2', '1');
                } catch (e) {}
                return oldBg;
            }).catch(function() { return oldBg; });
        } else {
            imageP = bgGet('image');
        }

        Promise.all([imageP, bgGet('video')]).then(function(res) {
            var img = res[0];
            var vid = res[1];
            if (img) {
                applyImage(img);
                var imgName = '';
                try { imgName = localStorage.getItem('bg_filename') || ''; } catch (e) {}
                updateFilename(imgName);
            }
            if (vid) {
                applyVideo(vid);
                var vName = '', vSize = 0;
                try {
                    vName = localStorage.getItem('bg_video_name') || '';
                    vSize = parseInt(localStorage.getItem('bg_video_size'), 10) || 0;
                } catch (e) {}
                updateVideoMeta(vName, vSize);
            }
        }).catch(function(err) {
            console.warn('[Background] 恢复背景媒体失败:', err);
        });

        // ---- 选择背景图片 ----
        // 图片与视频互斥: 选图片会清掉已有视频, 避免两层背景叠加
        function selectImage(file) {
            var reader = new FileReader();
            reader.onload = function(ev) {
                var dataUrl = ev.target.result;
                applyImage(dataUrl);
                bgPut('image', dataUrl).catch(function() {});
                updateFilename(file.name);
                try { localStorage.setItem('bg_filename', file.name); } catch (e) {}
                // 清除视频背景
                applyVideo(null);
                bgDelete('video');
                updateVideoMeta('', 0);
                try {
                    localStorage.removeItem('bg_video_name');
                    localStorage.removeItem('bg_video_size');
                } catch (e) {}
            };
            reader.onerror = function() {
                if (N.showAppAlert) N.showAppAlert('无法读取该图片文件，请换一个试试。', { title: '背景图片' });
            };
            reader.readAsDataURL(file);
        }

        // ---- 选择背景视频: 先提示性能开销, 体积偏大时自动压缩 ----
        function selectVideo(file) {
            var mb = file.size / 1048576;
            if (mb > BG_VIDEO_LIMIT_MB) {
                if (N.showAppAlert) N.showAppAlert('视频体积约 ' + mb.toFixed(1) + ' MB，超过 ' + BG_VIDEO_LIMIT_MB + ' MB 上限。\n请先用视频工具压缩或截取更短的循环片段。', { title: '背景视频' });
                return;
            }
            var warnMsg = '动态视频背景会持续解码播放，可能带来额外的 CPU/GPU 占用、耗电与发热，'
                + '低端设备或移动端可能出现卡顿。\n\n当前视频约 ' + mb.toFixed(1) + ' MB。';
            if (mb > BG_VIDEO_OPTIMIZE_MB) {
                warnMsg += '\n体积偏大，继续后将自动压缩为 12 秒内的短循环片段（最长边 1280px），以降低开销。';
            }
            warnMsg += '\n\n是否继续使用该视频作为背景？';
            var confirmP = N.showAppConfirm
                ? N.showAppConfirm(warnMsg, { title: '背景视频', icon: 'fa-solid fa-triangle-exclamation', okText: '继续使用' })
                : Promise.resolve(true);
            confirmP.then(function(ok) {
                if (!ok) return;
                // 体积较大时先转码压缩, 失败则回退使用原文件
                var prepareP = (mb > BG_VIDEO_OPTIMIZE_MB)
                    ? optimizeBgVideo(file).catch(function(err) {
                        console.warn('[Background] 视频压缩失败, 使用原文件:', err);
                        return null;
                    })
                    : Promise.resolve(null);
                return prepareP.then(function(optimized) {
                    var useFile = optimized || file;
                    var note = optimized
                        ? '已压缩: ' + mb.toFixed(1) + ' MB → ' + (optimized.size / 1048576).toFixed(1) + ' MB'
                        : '';
                    // 清除图片背景
                    applyImage(null);
                    bgDelete('image');
                    updateFilename('');
                    try { localStorage.removeItem('bg_filename'); } catch (e) {}
                    applyVideo(useFile);
                    return bgPut('video', useFile).then(function() {
                        updateVideoMeta(file.name, useFile.size, note);
                        try {
                            localStorage.setItem('bg_video_name', file.name);
                            localStorage.setItem('bg_video_size', String(useFile.size));
                        } catch (err) {}
                    }).catch(function() {
                        // 存储失败 (配额不足): 本次仍可预览, 但刷新后失效
                        updateVideoMeta(file.name, useFile.size, note);
                        var meta = $('settings-bg-video-meta');
                        if (meta) meta.textContent += ' · 本地存储空间不足，刷新后需重新选择';
                    });
                });
            }).catch(function(err) {
                console.warn('[Background] 应用背景视频失败:', err);
                if (N.showAppAlert) N.showAppAlert('无法使用该视频作为背景，请换一个视频文件。', { title: '背景视频' });
            });
        }

        // ---- 统一文件选择器: 按文件类型分流到图片 / 视频 ----
        if (bgMediaInput && !bgMediaInput._bgBound) {
            bgMediaInput._bgBound = true;
            bgMediaInput.addEventListener('change', function(e) {
                var file = e.target.files && e.target.files[0];
                if (!file) return;
                var type = file.type || '';
                var name = (file.name || '').toLowerCase();
                if (type.indexOf('image/') === 0) {
                    selectImage(file);
                } else if (type.indexOf('video/') === 0) {
                    selectVideo(file);
                } else if (/\.(png|jpe?g|gif|webp|bmp|avif|svg)$/.test(name)) {
                    // 部分系统对未知扩展名返回空 type, 用扩展名兜底
                    selectImage(file);
                } else if (/\.(mp4|webm|mov|m4v|ogv|avi|mkv)$/.test(name)) {
                    selectVideo(file);
                } else if (N.showAppAlert) {
                    N.showAppAlert('请选择图片或视频文件。', { title: '背景' });
                }
                // 允许重复选择同一个文件
                bgMediaInput.value = '';
            });
        }

        // ---- 清除背景: 图片与视频一起移除 ----
        if (bgMediaClear && !bgMediaClear._bgBound) {
            bgMediaClear._bgBound = true;
            bgMediaClear.addEventListener('click', function() {
                applyImage(null);
                applyVideo(null);
                bgDelete('image');
                bgDelete('video');
                updateFilename('');
                updateVideoMeta('', 0);
                if (bgMediaInput) bgMediaInput.value = '';
                try {
                    localStorage.removeItem('bg_filename');
                    localStorage.removeItem('bg_video_name');
                    localStorage.removeItem('bg_video_size');
                } catch (e) {}
            });
        }

        // 页面隐藏时暂停背景视频, 降低解码与电量消耗
        document.addEventListener('visibilitychange', function() {
            if (!bgVideo || !currentBgVideo) return;
            if (document.hidden) {
                bgVideo.pause();
            } else {
                var p = bgVideo.play();
                if (p && p.catch) p.catch(function() {});
            }
        });
    }

    // ---- UI 配色主题 (个性化) ----
    // 预设主题: id 对应 CSS 中 :root[data-ui-theme=...] 的变量覆盖
    var UI_THEMES = [
        { id: 'default', name: '云青', color: '#4cc2ff' },
        { id: 'teal',    name: '薄荷', color: '#4ecdc4' },
        { id: 'violet',  name: '紫罗兰', color: '#a78bfa' },
        { id: 'sunset',  name: '落日', color: '#ffa94d' },
        { id: 'rose',    name: '玫瑰', color: '#ff6b7d' },
        { id: 'forest',  name: '森绿', color: '#51cf66' },
        { id: 'mono',    name: '石墨', color: '#9aa8b5' }
    ];
    var UI_THEME_CUSTOM_KEY = 'ui_theme_custom';
    var UI_THEME_ACCENT_VARS = ['--accent', '--accent-hover', '--accent-pressed', '--accent-secondary', '--accent-tertiary'];

    function normalizeThemeHex(hex) {
        var v = String(hex || '').trim().toLowerCase();
        if (v && v.charAt(0) !== '#') v = '#' + v;
        return /^#[0-9a-f]{6}$/.test(v) ? v : null;
    }

    function getSavedCustomThemeColor() {
        try {
            var v = normalizeThemeHex(localStorage.getItem(UI_THEME_CUSTOM_KEY));
            if (v) return v;
        } catch (e) {}
        return '#4cc2ff';
    }

    // 按比例向白色(255)或黑色(0)混合, 生成强调色的 hover/pressed/次要色
    function blendThemeColor(hex, target, amount) {
        var r = parseInt(hex.slice(1, 3), 16);
        var g = parseInt(hex.slice(3, 5), 16);
        var b = parseInt(hex.slice(5, 7), 16);
        function mix(c) { return Math.round(c + (target - c) * amount); }
        function pad(n) { return (n < 16 ? '0' : '') + n.toString(16); }
        return '#' + pad(mix(r)) + pad(mix(g)) + pad(mix(b));
    }

    function clearCustomThemeVars() {
        var st = document.documentElement.style;
        for (var i = 0; i < UI_THEME_ACCENT_VARS.length; i++) {
            st.removeProperty(UI_THEME_ACCENT_VARS[i]);
        }
    }

    // 应用自定义强调色: 用内联 CSS 变量覆盖预设, 无需新增主题样式表
    function applyCustomTheme(hex) {
        hex = normalizeThemeHex(hex) || '#4cc2ff';
        var st = document.documentElement.style;
        st.setProperty('--accent', hex);
        st.setProperty('--accent-hover', blendThemeColor(hex, 255, 0.22));
        st.setProperty('--accent-pressed', blendThemeColor(hex, 0, 0.22));
        st.setProperty('--accent-secondary', blendThemeColor(hex, 255, 0.38));
        st.setProperty('--accent-tertiary', blendThemeColor(hex, 255, 0.66));
        document.documentElement.setAttribute('data-ui-theme', 'custom');
    }

    function applyUiTheme(id) {
        if (id === 'custom') {
            applyCustomTheme(getSavedCustomThemeColor());
            return;
        }
        var known = false;
        for (var i = 0; i < UI_THEMES.length; i++) {
            if (UI_THEMES[i].id === id) { known = true; break; }
        }
        if (!known) id = 'default';
        clearCustomThemeVars();
        if (id === 'default') document.documentElement.removeAttribute('data-ui-theme');
        else document.documentElement.setAttribute('data-ui-theme', id);
    }

    function initUiTheme() {
        var saved = 'default';
        try { saved = localStorage.getItem('ui_theme') || 'default'; } catch (e) {}
        applyUiTheme(saved);
        var grid = $('settings-theme-grid');
        if (!grid || grid._bound) return;
        grid._bound = true;
        var html = '';
        for (var i = 0; i < UI_THEMES.length; i++) {
            var t = UI_THEMES[i];
            html += '<button type="button" class="settings-theme-card" data-theme="' + t.id
                + '" style="--theme-color:' + t.color + '" title="' + t.name + '">'
                + '<span class="theme-swatch"></span><span class="theme-name">' + t.name + '</span></button>';
        }
        // 自定义主题色卡片: 显示当前自定义色, 点击打开统一取色器
        var customColor = getSavedCustomThemeColor();
        html += '<button type="button" class="settings-theme-card settings-theme-custom" data-theme="custom"'
            + ' data-theme-color="' + customColor + '" style="--theme-color:' + customColor + '" title="' + N.i18nText('自定义主题色') + '">'
            + '<span class="theme-swatch"></span><span class="theme-name">' + N.i18nText('自定义') + '</span></button>';
        grid.innerHTML = html;
        var sync = function() {
            var cur = 'default';
            try { cur = localStorage.getItem('ui_theme') || 'default'; } catch (e) {}
            var cards = grid.querySelectorAll('.settings-theme-card');
            var customHex = getSavedCustomThemeColor();
            for (var c = 0; c < cards.length; c++) {
                var cid = cards[c].getAttribute('data-theme');
                cards[c].classList.toggle('active', cid === cur);
                if (cid === 'custom') {
                    cards[c].setAttribute('data-theme-color', customHex);
                    cards[c].style.setProperty('--theme-color', customHex);
                }
            }
        };
        grid.addEventListener('click', function(e) {
            var card = e.target.closest ? e.target.closest('.settings-theme-card') : null;
            if (!card) return;
            var id = card.getAttribute('data-theme');
            if (id === 'custom') {
                // 取色器实时预览会重绘主题, 确定后才持久化
                if (!N.openColorPicker) return;
                N.openColorPicker({
                    color: getSavedCustomThemeColor(),
                    anchorEl: card,
                    title: N.i18nText('自定义主题色'),
                    onCommit: function(hex) {
                        hex = normalizeThemeHex(hex);
                        if (!hex) return;
                        try { localStorage.setItem(UI_THEME_CUSTOM_KEY, hex); } catch (er) {}
                        try { localStorage.setItem('ui_theme', 'custom'); } catch (er) {}
                        applyUiTheme('custom');
                        sync();
                    }
                });
                return;
            }
            applyUiTheme(id);
            try { localStorage.setItem('ui_theme', id); } catch (er) {}
            sync();
        });
        sync();
    }

    // 模块加载即应用已保存的配色, 避免启动闪烁
    try {
        var _savedTheme = localStorage.getItem('ui_theme');
        if (_savedTheme === 'custom') {
            applyCustomTheme(getSavedCustomThemeColor());
        } else if (_savedTheme && _savedTheme !== 'default') {
            document.documentElement.setAttribute('data-ui-theme', _savedTheme);
        }
    } catch (e) {}

    // ---- 声音数状态栏: 每 200ms 刷新仍在发声的音源数量 ----
    (function initVoiceStatus() {
        var el = $('voice-count');
        var wrap = $('voice-status');
        if (!el) return;
        var last = -1;
        setInterval(function() {
            var count = 0;
            if (window.AudioEngine && AudioEngine.getActiveVoiceCount) {
                try { count = AudioEngine.getActiveVoiceCount(); } catch (e) { count = 0; }
            }
            if (count !== last) {
                last = count;
                el.textContent = String(count);
                if (wrap) wrap.classList.toggle('active', count > 0);
            }
        }, 200);
    })();

    // ---- 导出 ----
    N.applyUiTheme = applyUiTheme;
    N.initUiTheme = initUiTheme;
    N.init = init;
    N.initBackgroundVideoPicker = initBackgroundVideoPicker;
    N.initBackgroundMedia = initBackgroundMedia;
})(window.WebNBS);
