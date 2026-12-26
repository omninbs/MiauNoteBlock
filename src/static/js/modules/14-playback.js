/* 14-playback.js — MiauNoteBlock 功能模块
   来源: 原 main.js L7567-L8009; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function $() { return N.$.apply(this, arguments); }
    function $setText() { return N.$setText.apply(this, arguments); }
    function $setValue() { return N.$setValue.apply(this, arguments); }
    function buildNoteIndex() { return N.buildNoteIndex.apply(this, arguments); }
    function commitPerformanceNotes() { return N.commitPerformanceNotes.apply(this, arguments); }
    function getNotesAtTick() { return N.getNotesAtTick.apply(this, arguments); }
    function hideLyricsOverlay() { return N.hideLyricsOverlay.apply(this, arguments); }
    function isChannelAudible() { return N.isChannelAudible.apply(this, arguments); }
    function isTrackAudible() { return N.isTrackAudible.apply(this, arguments); }
    function processLyricsAtTick() { return N.processLyricsAtTick.apply(this, arguments); }
    function resetStreamingLyrics() { return N.resetStreamingLyrics.apply(this, arguments); }
    function saveOnPlay() { return N.saveOnPlay.apply(this, arguments); }
    function startPerformanceRecordingSetup() { return N.startPerformanceRecordingSetup.apply(this, arguments); }
    function stopContinuousMetronome() { return N.stopContinuousMetronome.apply(this, arguments); }
    function stopPerformanceRecording() { return N.stopPerformanceRecording.apply(this, arguments); }
    function stopPerformanceTickCounter() { return N.stopPerformanceTickCounter.apply(this, arguments); }
    function updatePlayButtonForRecording() { return N.updatePlayButtonForRecording.apply(this, arguments); }
    function formatTime() { return N.formatTime.apply(this, arguments); }

    // ---- 播放跟随 / 区间 相关状态 (时间栏右键菜单控制, 持久化到本地) ----
    function readBoolSetting(key, def) {
        try {
            var v = localStorage.getItem(key);
            if (v === null) return def;
            return v === '1';
        } catch (e) { return def; }
    }
    if (state.followProgress === undefined) state.followProgress = readBoolSetting('noteblock.follow_progress', true);
    var _savedFollowMode = null;
    try { _savedFollowMode = localStorage.getItem('noteblock.follow_mode'); } catch (e) { _savedFollowMode = null; }
    if (!state.followMode) state.followMode = _savedFollowMode || 'frame';
    // 手机 (窄屏 / 触屏) 首次进入默认「按页」翻页跟随:
    // 居中跟随 (按刻/按帧) 会把播放头钉在视口 1/3 不动, 小屏上看起来像播放进度卡住;
    // 按页模式下播放头在页内正常移动, 越过右边界才整页翻动。
    // 用户手动选过跟随方式时 (已写入 localStorage) 一律尊重其选择。
    (function () {
        if (_savedFollowMode) return;
        if (state.followMode !== 'frame' && state.followMode !== 'tick') return;
        var narrow = window.innerWidth <= 768;
        var coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
        if (narrow || coarse) state.followMode = 'page';
    })();
    // smoothScroll 不是独立开关, 只表示「是否居中跟随」= 跟随开启 且 非按页;
    // 「按页」是书本翻页, 播放头随播放移动, 不固定居中
    state.smoothScroll = state.followProgress !== false &&
        (state.followMode === 'frame' || state.followMode === 'tick');
    // 区间播放选项默认开启
    if (state.regionStartPlay === undefined) state.regionStartPlay = readBoolSetting('noteblock.region_start_play', true);
    if (state.regionStopAfter === undefined) state.regionStopAfter = readBoolSetting('noteblock.region_stop_after', true);
    // 方向键临时控制: 倍速与倒放
    state._playbackRate = 1;
    state._playbackReverse = false;

    // ---- 音频主时钟: tick 与 AudioContext 绝对秒的映射 (播放循环与调度器共用) ----
    // _clock.audioTime = 基准时刻 (AudioContext 秒); _clock.tick = 该时刻对应的 tick
    var _clock = { audioTime: 0, tick: 0 };
    // 建立 _clock 时使用的节拍/倍速, 变化后需要重设基准
    var _clockTempo = 20;
    var _clockRate = 1;
    // 前瞻调度指针: 下一个待排定的 tick, 与 state.currentTick (画面/逻辑位置) 分离
    var _schedTick = 0;
    // 最后已排定 tick 的绝对时刻, 节拍/倍速变化时用它把新节奏接在旧前瞻窗口之后
    var _schedLastTime = 0;
    // 已起播的音频块 (id → true), seek/回绕后清空以便重新起播
    var _schedClips = {};
    // 已处理过视觉/歌词逻辑的 tick, rAF 每帧只补处理新跨过的 tick
    var _visualTick = -1;
    var _schedTimer = null;
    // 待创建节点的音符队列与分片定时器: 高密度 tick 的音符分多批交给引擎,
    // 避免单个 20ms 定时回调里连续创建数百节点把主线程卡住
    var _noteQueue = [];
    var _noteDrainTimer = null;
    // 单个 tick 最多创建的声部数: 与音频引擎的同时发声上限匹配, 避免为注定被裁掉的音符建节点
    var MAX_NOTES_PER_TICK = 128;
    // 当前 _clock 是否由处于 running 的 AudioContext 建立 (suspended 时走旧累加器)
    var _clockRunning = false;

    // 取当前 AudioContext: 未初始化或引擎缺失时返回 null, 调用方据此降级旧路径
    function getPlaybackAudioContext() {
        return (window.AudioEngine && AudioEngine.getContext) ? AudioEngine.getContext() : null;
    }

    // 音频时钟是否可用: AudioContext 存在且处于 running
    //
    // 设计目的: suspended/interrupted 时 currentTime 不前进, 用它当时钟会让画面卡死.
    // 约定: state 缺失 (旧实现/测试桩) 视为 running, 显式非 running 一律回退旧路径.
    function isAudioClockRunning(audioCtx) {
        if (!audioCtx) return false;
        var clockState = audioCtx.state;
        return clockState === undefined || clockState === 'running';
    }

    // 时钟源切换检测: 恢复 running 时以当前 tick 重建基准
    //
    // 设计目的: 自动播放策略导致起播时 suspended, 恢复后不能沿用冻结的 currentTime.
    // 约定: 返回本次是否可用音频时钟, 供调度器/rAF 选择路径.
    function syncPlaybackClockSource(audioCtx) {
        var running = isAudioClockRunning(audioCtx);
        if (running && !_clockRunning) {
            resetPlaybackClock(state.currentTick);
            _clockRunning = true;
        } else if (!running) {
            _clockRunning = false;
        }
        return running;
    }

    // 当前每秒推进的 tick 数 (节拍 × 倍速)
    //
    // 设计目的: 音符提前调度与播放头插值共用同一斜率, 倍速切换后两者仍同速.
    // 约定: 非法节拍回退 20, 结果下限 0.001 防止除零.
    function ticksPerSecond() {
        var tempo = parseFloat(state.tempo);
        if (!isFinite(tempo)) tempo = 20;
        var rate = state._playbackRate > 0 ? state._playbackRate : 1;
        return Math.max(0.001, tempo * rate);
    }

    // tick → 绝对 AudioContext 秒: 从 _clock 基准按当前斜率线性外推
    //
    // 设计目的: 调度器排定的时刻与画面推算的拍位同源, 音频即主时钟.
    // 约定: tick 可小于 _clock.tick (用于计算回绕边界), 不做钳制.
    function tickTime(tick) {
        var tempoSec = ticksPerSecond();
        return _clock.audioTime + (tick - _clock.tick) / tempoSec;
    }

    // 绝对 AudioContext 秒 → 连续 tick: tickTime 的逆映射
    //
    // 设计目的: rAF 只读音频时间推导播放位置, 不再自己数 tick 当作音频时钟.
    // 约定: 返回值可能为负 (回绕后的旧时间), 调用方自行 max(0, ...).
    function tickForAudioTime(audioTime) {
        return _clock.tick + (audioTime - _clock.audioTime) * ticksPerSecond();
    }

    // 立即重设时钟基准 (起播 / seek / 停止 / 回绕): 允许向前或向后跳
    //
    // 设计目的: 这些操作会停掉全部音源, 旧排定作废, 必须以新位置重新排定.
    // 约定: baseTime 可传入回绕边界的绝对秒; 缺省取 AudioContext 当前时间.
    function resetPlaybackClock(tick, baseTime) {
        var ctx = getPlaybackAudioContext();
        var at = (typeof baseTime === 'number' && isFinite(baseTime))
            ? baseTime
            : (ctx ? ctx.currentTime : 0);
        _clock.audioTime = at;
        _clock.tick = Math.max(0, Math.floor(tick) || 0);
        _schedTick = _clock.tick;
        // 下一待排 tick 的"上一拍"时刻: 新基准下 tickTime(_schedTick) 仍为 at
        _schedLastTime = at - 1 / ticksPerSecond();
        _visualTick = _clock.tick - 1;
        _schedClips = {};
        _clockTempo = state.tempo;
        _clockRate = state._playbackRate > 0 ? state._playbackRate : 1;
        _clockRunning = isAudioClockRunning(ctx);
    }

    // 节拍/倍速变化后重设基准: 锚定当前 tick, 调度指针只前进不倒退
    //
    // 设计目的: 新节奏接在已排定窗口之后, 避免降速/松开倍速键时出现静默空拍.
    // 约定: 解出的基准若会让画面倒退, 则退回当前时间 (允许旧窗口内轻微重叠).
    function rebasePlaybackClock() {
        var ctx = getPlaybackAudioContext();
        var now = ctx ? ctx.currentTime : 0;
        var anchor = Math.max(0, Math.floor(state.currentTick) || 0);
        if (_schedTick < anchor) _schedTick = anchor;
        // 新斜率下, 下一待排 tick 应恰好落在最后已排 tick 之后一个新间距
        var spacing = 1 / ticksPerSecond();
        var nextWhen = _schedLastTime + spacing;
        var solvedBase = nextWhen - (_schedTick - anchor) * spacing;
        _clock.tick = anchor;
        _clock.audioTime = solvedBase <= now ? solvedBase : now;
        _clockTempo = state.tempo;
        _clockRate = state._playbackRate > 0 ? state._playbackRate : 1;
    }

    // 检测节拍/倍速是否变化, 变化时重设时钟基准
    //
    // 设计目的: 设置面板/方向键只改 state, 播放循环在此统一感知并重映射.
    // 约定: 只在值真的变化时重设, 避免每帧抖动基准.
    function syncPlaybackClockTempo() {
        var rate = state._playbackRate > 0 ? state._playbackRate : 1;
        if (state.tempo !== _clockTempo || rate !== _clockRate) {
            rebasePlaybackClock();
        }
    }

    // ============ 进度条 ============
    // 歌曲总长度 (tick): 音符末尾 + 4 tick, 且至少覆盖所有音频块 (伴奏常比歌曲本身更长)
    function getSongLengthTicks() {
        var end = state.maxTick + 4;
        var clips = state.audioClips;
        if (clips && clips.length) {
            for (var i = 0; i < clips.length; i++) {
                var c = clips[i];
                if (!c) continue;
                var startTick = parseInt(c.tick, 10);
                var dur = parseInt(c.dur, 10);
                if (!isFinite(startTick) || startTick < 0) startTick = 0;
                if (!isFinite(dur) || dur < 1) dur = 1;
                if (startTick + dur > end) end = startTick + dur;
            }
        }
        return Math.max(end, 64);
    }

    // 跟随播放指示器相关状态统一入口:
    // followProgress = 是否跟随; followMode = 跟随方式 (page 书本翻页 / tick 按刻 / frame 按帧);
    // smoothScrollEnabled 仅表示「居中平滑跟随」, 由模式推导, 不与跟随开关混同
    function syncFollowState() {
        var centered = state.followProgress !== false &&
            (state.followMode === 'frame' || state.followMode === 'tick');
        state.smoothScroll = centered;
        if (state.pianoRoll) state.pianoRoll.smoothScrollEnabled = centered;
        var smoothChk = $('settings-smooth-scroll');
        if (smoothChk) smoothChk.checked = state.followProgress !== false;
        var btn = $('btn-auto-scroll');
        if (btn) {
            var ic = btn.querySelector('i');
            if (state.followProgress !== false) {
                if (ic) ic.className = 'fa-solid fa-arrows-to-dot icon';
                btn.title = '跟随播放指示器: 开启';
            } else {
                if (ic) ic.className = 'fa-solid fa-forward-step icon';
                btn.title = '跟随播放指示器: 关闭';
            }
        }
        return centered;
    }

    function updateAutoScrollBtnIcon() {
        // 工具栏上的旧按钮已移入设置弹窗，这里主要同步设置弹窗 UI
        syncFollowState();
    }

    // 打开设置弹窗 (不含速度控制)
    function openSettingsDialog(focus) {
        var popup = $('settings-popup');
        if (popup) {
            popup.style.display = 'flex';
            popup.classList.add('active');
        }
        // 同步当前状态
        updateAutoScrollBtnIcon();
        // 同步跟随开关
        var smoothChk = $('settings-smooth-scroll');
        if (smoothChk) smoothChk.checked = state.followProgress !== false;
        // 同步区间播放选项 (与时间栏右键菜单同一状态)
        var regionStartChk = $('settings-region-start-play');
        if (regionStartChk) regionStartChk.checked = !!state.regionStartPlay;
        var regionStopChk = $('settings-region-stop-after');
        if (regionStopChk) regionStopChk.checked = !!state.regionStopAfter;
        var streamingChk = $('settings-streaming-lyrics');
        if (streamingChk) streamingChk.checked = !!state.streamingLyrics;
        var renderFpsSel = $('settings-render-fps');
        if (renderFpsSel) renderFpsSel.value = String(state.renderFpsLimit);
        // 同步音效开关
        var audioChk = $('settings-audio-enhance');
        if (audioChk && window.AudioEngine && typeof AudioEngine.isEnhanceEnabled === 'function') {
            try { audioChk.checked = AudioEngine.isEnhanceEnabled(); } catch(e) {}
        }
        // 同步音调文字八度数字开关
        var octChk = $('settings-show-octave');
        if (octChk) octChk.checked = N.shared.octaveLabelsEnabled;
        // 音符显示预览需在弹窗完成布局后重绘, 避免尺寸为 0 时绘制
        if (N.renderNotePreview) {
            setTimeout(function() { try { N.renderNotePreview(); } catch (e) {} }, 0);
        }
    }

    function closeSettingsDialog() {
        var popup = $('settings-popup');
        if (popup) {
            popup.classList.remove('active');
            popup.style.display = 'none';
        }
    }

    // 打开速度弹窗
    function openTempoDialog() {
        var popup = $('tempo-popup');
        if (popup) {
            popup.style.display = 'flex';
            popup.classList.add('active');
        }
        // 同步当前速度值
        var tempoVal = parseFloat(state.tempo) || 20;
        $setValue('settings-tempo-slider', Math.max(5, Math.min(655, tempoVal)));
        $setValue('settings-tempo-input', tempoVal);
        $setText('settings-tempo-value', tempoVal.toFixed(1));
    }

    function closeTempoDialog() {
        var popup = $('tempo-popup');
        if (popup) {
            popup.classList.remove('active');
            popup.style.display = 'none';
        }
    }

    // #progress-time 上次写入的文本: 播放循环每个 tick 都会算出同一串数字,
    // 内容不变时跳过赋值, 避免无意义的 DOM 变更再次触发 i18n 观察与布局.
    var _lastProgressText = null;

    function updateProgressUI() {
        var totalTicks = getSongLengthTicks();
        // 同步 pianoRoll 的总 tick 数, 保证进度条/时间轴比例正确
        if (state.pianoRoll) {
            state.pianoRoll.totalTicks = totalTicks;
            // 歌曲变短后 scrollX 可能越界, 钳制回合法范围
            if (state.pianoRoll._clampScrollX) state.pianoRoll._clampScrollX();
        }
        // 离散刷新 (seek/暂停/停止): 直接写并同步缓存, 不依赖上一帧的逐 tick 值
        var timeEl = $('progress-time');
        if (timeEl) {
            timeEl.textContent = Math.floor(state.currentTick) + ' / ' + Math.floor(totalTicks) + ' tick';
            _lastProgressText = timeEl.textContent;
        }
        // 移动端顶栏的进度信息 (实际秒数 / 节拍进度) 与绝对 tick 同步刷新
        if (N.updateMobileProgress) N.updateMobileProgress(true);
    }

    function updatePlayheadPosition() {
        if (!state.pianoRoll) return;
        var pr = state.pianoRoll;
        if (pr.playheadTick === null) return;
        pr.playheadTick = state.currentTick;
    }

    function seekToTick(tick, immediate) {
        // seek 可能跳过正在播放的音频块, 清掉所有音频轨道层避免长音频残留
        stopAllAudioClipLayers();
        // 尚未排出的旧位置音符作废, 避免 seek 后旧音符在别处响起
        _noteQueue.length = 0;
        // 前瞻窗口内旧位置的音符已交给音频线程, seek 时一并停掉, 避免旧位置串音
        if (state.isPlaying && window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
        var totalTicks = getSongLengthTicks();
        if (tick < 0) tick = 0;
        if (tick > totalTicks) tick = totalTicks;
        state.currentTick = tick;
        // 音频时钟一并重设: 旧前瞻排定全部作废, 从新位置重新调度
        resetPlaybackClock(tick);
        // 记录用户主动 seek 的位置 (用于暂停后重新播放时跳回此位置)
        state._lastSeekTick = tick;
        updateProgressUI();
        if (state.pianoRoll) {
            state.pianoRoll.playheadTick = tick;
            state.pianoRoll.currentTick = tick;
            state.pianoRoll._smoothedProgressTick = tick;
            // 非播放状态下用补间动画平滑移动播放头; 播放中直接同步, 避免与播放循环冲突
            if (state.pianoRoll.isPlaying || immediate) {
                state.pianoRoll._smoothedPlayheadTick = tick;
            }
            state.pianoRoll._lastTickTime = 0;
            state.pianoRoll.render();
            if (!state.pianoRoll.isPlaying) {
                if (immediate) state.pianoRoll.redrawPlaybackOverlay();
                else state.pianoRoll.animatePlayheadTo(tick);
            }
        }
    }

    // ============ 播放控制 ============
    function setPlayButtonIcon(playing) {
        var pb = $('btn-play');
        if (pb) {
            var ic = pb.querySelector('i');
            if (ic) ic.className = playing ? 'fa-solid fa-pause' : 'fa-solid fa-play';
            if (playing) pb.classList.add('playing');
            else pb.classList.remove('playing');
        }
    }

    function handlePlayToggle() {
        // 方向键走带与正式播放互斥, 避免两个循环同时推进播放头
        stopArrowScrub();
        // 播放前同步跟随状态 (开关 + 翻页方式), 保证与设置/右键菜单一致
        syncFollowState();
        if (state.isPlaying) {
            // 暂停: 保持 currentTick 和 playhead 位置, 不重置
            state.isPlaying = false;
            stopPlaybackLoop();
            if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
            stopAllAudioClipLayers();
            setPlayButtonIcon(false);
            // 把钢琴卷帘播放头锁定在当前 tick
            if (state.pianoRoll) {
                state.pianoRoll.isPlaying = false;
                state.pianoRoll.playheadTick = state.currentTick;
                state.pianoRoll._smoothedPlayheadTick = state.currentTick;
            }
            updateProgressUI();
        } else {
            // 开始播放: 播放时自动保存
            saveOnPlay();
            if (window.AudioEngine && AudioEngine.init) AudioEngine.init();
            // 暂停后重新播放: 跳转到上次 seek 的位置 (用户点击时间栏的位置)
            if (typeof state._lastSeekTick === 'number' && state._lastSeekTick >= 0) {
                state.currentTick = state._lastSeekTick;
            }
            // 区间: 开启「在区间时开始播放」时从区间起点开始
            if (state.regionStartPlay && state.pianoRoll && state.pianoRoll.hasRegion && state.pianoRoll.hasRegion()) {
                state.currentTick = state.pianoRoll.regionStart;
            }
            // 开始播放时的视图对齐:
            // - 开启跟随: 居中(按刻/按帧)固定 1/3 位置, 按页则页对齐
            // - 未开启跟随: 完全保留用户当前滚动位置, 不按页对齐、不居中、不回弹
            if (state.pianoRoll) {
                var pr = state.pianoRoll;
                pr.isPlaying = true;
                var cfg = pr._cfg;
                // 片段模式使用侧边板宽度作为编辑区原点
                var originX = pr._editOriginX ? pr._editOriginX() : pr._currentPanelWidth;
                var dw = pr.displayWidth;
                // 使用统一的 _zoomX(): 片段模式走独立横向缩放, 避免 scrollX 计算错误跳到极端位置
                var cellW = cfg.cellW * pr._zoomX();
                var visible = dw - originX;
                var fs = pr._followState ? pr._followState() : null;
                if (fs && fs.enabled && visible > 1 && cellW > 0) {
                    var targetScrollX = fs.centered
                        // 按刻/按帧居中跟随: 播放头固定视口 1/3
                        ? state.currentTick * cellW - visible / 3
                        // 按页: 以可视内容宽度为一页做页对齐
                        : visible * Math.floor((state.currentTick * cellW) / visible);
                    if (targetScrollX < 0) targetScrollX = 0;
                    var maxSX = pr._getMaxScrollX ? pr._getMaxScrollX() : NaN;
                    if (isFinite(maxSX) && maxSX >= 0 && targetScrollX > maxSX) targetScrollX = maxSX;
                    if (Math.abs(targetScrollX - pr.scrollX) >= 2) pr.scrollX = targetScrollX;
                }
                pr.playheadTick = state.currentTick;
                pr._smoothedPlayheadTick = state.currentTick;
                pr._lastTickTime = performance.now();
            }
            state.isPlaying = true;
            setPlayButtonIcon(true);
            startPlaybackLoop();
            updateProgressUI();
        }
    }

    function togglePerformanceRecording() {
        if (!state.performanceMode) return;
        if (state.performanceRecording) {
            stopPerformanceRecording();
        } else {
            startPerformanceRecordingSetup();
        }
    }

    function handleStop() {
        state.isPlaying = false;
        stopArrowScrub();
        stopPlaybackLoop();
        if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
        stopAllAudioClipLayers();
        setPlayButtonIcon(false);
        state.currentTick = 0;
        // 停止后时钟归零, 下次起播从 tick 0 重新建基准
        resetPlaybackClock(0);
        // 清除上次 seek 位置 (停止后从头开始, 暂停重播才跳回 seek 位置)
        state._lastSeekTick = null;
        updateProgressUI();
        if (state.performanceRecording) {
            commitPerformanceNotes();
            state.performanceRecording = false;
            state.performanceActiveKeys = {};
            stopPerformanceTickCounter();
            var cdEl = $('performance-countdown');
            if (cdEl) cdEl.style.display = 'none';
            updatePlayButtonForRecording();
        }
        stopContinuousMetronome();
        // 隐藏钢琴卷帘播放头 (null = 隐藏)
        if (state.pianoRoll) {
            state.pianoRoll.playheadTick = null;
            state.pianoRoll.currentTick = 0;
            state.pianoRoll.isPlaying = false;
            state.pianoRoll.scrollToTick(0);
            state.pianoRoll.render();
        }
    }

    // 起播循环: setInterval 前瞻排音符 (音频主时钟), rAF 只按音频时间推进画面
    //
    // 设计目的: 发声不再由帧驱动, 迟到帧只影响画面, 不会把多个 tick 挤在同一刻发声.
    // 约定: seek/停止/回绕/节拍/倍速变化都会重设 _clock; 倒放与无 AudioContext 走旧累加器.
    function startPlaybackLoop() {
        stopPlaybackLoop();
        if (!state.noteIndex || state.noteIndex.size === 0) {
            buildNoteIndex(state.notes);
        }
        // 片段侧栏电平表: 立刻从空闲轮询切到 rAF, 避免起播后头 100~150ms 没有电平
        if (N.wakeLaneMeter) N.wakeLaneMeter();
        if (state.pianoRoll) state.pianoRoll._smoothedPlayheadTick = state.currentTick;

        var tickMs = Math.max(10, Math.floor(1000 / Math.max(1, state.tempo)));
        var totalTicks = getSongLengthTicks();
        // 前瞻窗口: 音频事件提前排定, 迟到帧不再吞拍或连发
        var LOOKAHEAD_SEC = 0.12;

        // 起播基准: 以当前 tick 重建音频时钟, 并清掉上一轮的音频块起播表
        resetPlaybackClock(state.currentTick);
        if (state.pianoRoll) {
            state.pianoRoll._tickDuration = tickMs;
            state.pianoRoll._lastTickTime = performance.now();
        }

        var _accumulator = 0;
        var _lastFrameTime = performance.now();
        var _nextVisualFrame = 0;
        var _lastProgressUI = -Infinity;
        var _lastReverse = !!state._playbackReverse;

        // 每次调度前重建轨道映射: 播放中切换静音/独奏需尽快生效
        // (rebuildTracks 会替换 state.tracks 中的对象, 缓存引用会导致状态滞后, 独奏时全部静音)
        function buildTrackMap() {
            var trackByLayer = {};
            for (var trackIndex = 0; trackIndex < state.tracks.length; trackIndex++) {
                trackByLayer[state.tracks[trackIndex].layer] = state.tracks[trackIndex];
            }
            return trackByLayer;
        }

        // 播放一个 tick 的可听音符; when 为绝对 AudioContext 秒, 省略则立即播放
        //
        // 设计目的: 前瞻调度与倒放/无音频上下文旧路径共用同一套静音、独奏、声道判定.
        // 约定: 返回该 tick 的音符数组, 供视觉高亮复用, 避免重复查索引.
        function playNotesAt(tick, trackByLayer, when) {
            var notesAtTick = getNotesAtTick(tick);
            for (var i = 0; i < notesAtTick.length; i++) {
                var n = notesAtTick[i];
                var audible = true;
                var track = trackByLayer[n.layer];
                if (track) {
                    audible = isTrackAudible(track);
                }
                if (audible && state.layerChannelMap) {
                    var midiCh = state.layerChannelMap[n.layer];
                    if (midiCh !== undefined && !isChannelAudible(midiCh)) {
                        audible = false;
                    }
                }
                if (audible && window.AudioEngine && AudioEngine.playNote) {
                    var trackVolume = track && track.volume !== undefined ? Number(track.volume) : 100;
                    trackVolume = isFinite(trackVolume) ? Math.max(0, Math.min(100, trackVolume)) : 100;
                    var noteVelocity = n.velocity === undefined ? 100 : n.velocity;
                    AudioEngine.playNote(n.instrument, n.key, noteVelocity * trackVolume / 100,
                        isFinite(n.pan) ? n.pan : 50, n.pitch, n.layer, when);
                }
            }
            return notesAtTick;
        }

        // 前瞻路径的音符入队: 同一 tick 内相同(乐器,音高,微调,声像)的音符合并成一个声部
        //
        // 设计目的: 黑乐谱一个 tick 可能有成百上千音符, 逐个建节点会卡住主线程, 且同音叠加会溢出削波.
        // 约定: 合并后力度按能量叠加 (sqrt(sum g^2), 上限 150%), 实际发声由 drainNoteQueue 分片完成.
        function enqueueNotesAt(tick, trackByLayer, when) {
            var notesAtTick = getNotesAtTick(tick);
            var count = notesAtTick.length;
            if (!count) return notesAtTick;
            var merge = null;
            for (var i = 0; i < count; i++) {
                var n = notesAtTick[i];
                var audible = true;
                var track = trackByLayer[n.layer];
                if (track) {
                    audible = isTrackAudible(track);
                }
                if (audible && state.layerChannelMap) {
                    var midiCh = state.layerChannelMap[n.layer];
                    if (midiCh !== undefined && !isChannelAudible(midiCh)) {
                        audible = false;
                    }
                }
                if (!audible) continue;
                var trackVolume = track && track.volume !== undefined ? Number(track.volume) : 100;
                trackVolume = isFinite(trackVolume) ? Math.max(0, Math.min(100, trackVolume)) : 100;
                var noteVelocity = n.velocity === undefined ? 100 : n.velocity;
                var vel = noteVelocity * trackVolume / 100;
                if (!(vel > 0)) continue;
                if (!merge) merge = {};
                var key = (n.instrument | 0) + '|' + (n.key | 0) + '|'
                    + (n.pitch || 0) + '|' + (n.pan === undefined ? 50 : n.pan);
                var job = merge[key];
                if (job) {
                    job.energy += vel * vel;
                } else {
                    merge[key] = {
                        instrument: n.instrument,
                        key: n.key,
                        velocity: vel,
                        pan: n.pan === undefined ? 50 : n.pan,
                        pitch: n.pitch,
                        layer: n.layer,
                        when: when,
                        energy: vel * vel
                    };
                }
            }
            if (!merge) return notesAtTick;
            var jobs = [];
            for (var k in merge) {
                if (!Object.prototype.hasOwnProperty.call(merge, k)) continue;
                jobs.push(merge[k]);
            }
            // 万音符级黑乐谱单 tick 可能有上千个不同音高: 引擎同时发声上限约 96,
            // 多建的节点会被立刻裁掉, 白白占用主线程; 这里只保留能量最高的 128 个声部
            if (jobs.length > MAX_NOTES_PER_TICK) {
                jobs.sort(function(a, b) { return b.energy - a.energy; });
                jobs.length = MAX_NOTES_PER_TICK;
            }
            for (var ji = 0; ji < jobs.length; ji++) {
                var j = jobs[ji];
                var g = Math.sqrt(j.energy);
                if (g > 150) g = 150;
                j.velocity = g;
                _noteQueue.push(j);
            }
            if (_noteQueue.length && !_noteDrainTimer) {
                _noteDrainTimer = setTimeout(drainNoteQueue, 0);
            }
            return notesAtTick;
        }

        // 分片消费音符队列: 每片最多约 5ms, 片间让出主线程, 保持界面与渲染 60FPS
        function drainNoteQueue() {
            _noteDrainTimer = null;
            if (!state.isPlaying) {
                _noteQueue.length = 0;
                return;
            }
            var started = performance.now();
            var AE = window.AudioEngine;
            var q = _noteQueue;
            var i = 0;
            while (i < q.length) {
                var j = q[i++];
                if (AE && AE.playNote) {
                    AE.playNote(j.instrument, j.key, j.velocity, j.pan, j.pitch, j.layer, j.when);
                }
                if ((i & 15) === 0 && performance.now() - started > 5) break;
            }
            if (i < q.length) {
                _noteQueue = q.slice(i);
                _noteDrainTimer = setTimeout(drainNoteQueue, 0);
            } else {
                q.length = 0;
            }
        }

        // 起播落在该 tick 的音频块; when 为绝对 AudioContext 秒, 省略则立即起播
        //
        // 设计目的: 音频块与音符共用同一张时刻表, 在提前窗口内一次起播, 不逐帧重复.
        // 约定: 每块每轮只起播一次; _schedClips 由 resetPlaybackClock 在 seek/回绕时清空.
        function startClipsAt(tick, when) {
            var audioCtx = getPlaybackAudioContext();
            if (!audioCtx || !state.audioClips || !state.audioClips.length) return;
            var startAt = (typeof when === 'number' && isFinite(when)) ? when : audioCtx.currentTime;
            var secPerTick = 1 / Math.max(0.001, state.tempo || 20);
            for (var ci = 0; ci < state.audioClips.length; ci++) {
                var clip = state.audioClips[ci];
                if (!clip || _schedClips[clip.id]) continue;
                var clipStart = Math.max(0, Math.floor(clip.tick || 0));
                var clipDur = Math.max(1, Math.floor(clip.dur || 1));
                if (tick < clipStart || tick >= clipStart + clipDur) continue;
                try {
                    var clipLane = state.audioLanes ? state.audioLanes[clip.lane] : null;
                    if (clipLane && clipLane.muted) continue;
                    var clipBuf = (state.audioBuffers && state.audioBuffers[clip.bufferId]) || null;
                    if (!clipBuf || !clipBuf.buffer) continue;
                    var clipGain = (clip.gain != null ? clip.gain : 1)
                        * (clipLane && clipLane.volume != null ? clipLane.volume / 100 : 1);
                    // 层标识必须用 lane.id (与 stopAllAudioClipLayers 的 'audio:'+lane.id 一致),
                    // 否则暂停/跳转时无法按层停止已启动的音频
                    var clipLayerId = (clipLane && clipLane.id != null) ? clipLane.id : clip.lane;
                    var clipOffset = (typeof clip.offsetSec === 'number' && isFinite(clip.offsetSec) ? clip.offsetSec : 0)
                        + Math.max(0, tick - clipStart) * secPerTick;
                    if (window.AudioEngine && AudioEngine.playClip) {
                        var started = AudioEngine.playClip(clipBuf.buffer, startAt,
                            clipOffset, clipGain, 0, 'audio:' + clipLayerId);
                        if (started) _schedClips[clip.id] = true;
                    }
                } catch (e) {}
            }
        }

        // 单个 tick 的视觉副作用: 高亮、歌词、进度文字
        //
        // 设计目的: 音频主时钟与旧累加器路径共用同一套界面逻辑, 避免两处行为漂移.
        // 约定: 每个 tick 只调用一次 (由 _visualTick 保证); 本函数不触发任何音频.
        function processTickVisual(tick, notesAtTick) {
            if (!notesAtTick) notesAtTick = getNotesAtTick(tick);
            if (state.pianoRoll && state.highlightAnimationEnabled) {
                state.pianoRoll.highlightPlayingNotes(notesAtTick);
            }
            if (state.pianoRoll && state.trackHighlightEnabled) {
                state.pianoRoll.highlightTriggeredTracks(notesAtTick);
            }
            // 歌词浮层: 触发该 tick 的歌词 / 处理到期隐藏
            processLyricsAtTick(tick);
            if (tick - _lastProgressUI >= 2 || tick === 0) {
                // 逐 tick 的进度文本: 只有值变化才写 DOM, 重复赋值同样会触发观察器
                var progressText = Math.floor(tick) + ' / ' + Math.floor(totalTicks) + ' tick';
                if (progressText !== _lastProgressText) {
                    var timeEl = $('progress-time');
                    if (timeEl) timeEl.textContent = progressText;
                    _lastProgressText = progressText;
                }
                // 移动端顶栏进度信息 (内部自带节流, 播放时逐 tick 调用不划算)
                if (N.updateMobileProgress) N.updateMobileProgress();
                _lastProgressUI = tick;
            }
        }

        // 播放跟随滚动: 统一处理三种模式, 避免起播与逐帧逻辑重复
        // - 居中跟随 (按刻/按帧): 播放头固定可视区 1/3, 逐帧平滑跟随
        // - 按页: 播放头越过当前页时整页翻动
        // - 未跟随: 不逐帧跟随, 仅当播放头越出可视区左右边界时滚动一次 (留 1/6 屏边距)
        function applyFollowScroll(tick, cellW) {
            var pr = state.pianoRoll;
            if (!pr || !isFinite(tick) || !(cellW > 0)) return;
            // 播放中用户正在拖动查看: 交还控制权, 不做自动滚动
            if (pr._playbackViewHold || pr._playbackReturnRAF) return;
            var w = pr.displayWidth;
            var originX = pr._editOriginX ? pr._editOriginX() : pr._currentPanelWidth;
            var visible = w - originX;
            if (!(visible > 1)) return;
            var fs = pr._followState ? pr._followState() : null;
            var maxSX = pr._getMaxScrollX ? pr._getMaxScrollX() : NaN;
            var target;
            if (!fs || !fs.enabled) {
                var screenX = tick * cellW - pr.scrollX + originX;
                if (screenX >= originX + 8 && screenX <= w - 8) return;
                target = screenX > w - 8
                    // 出右边界: 回到可视区左侧 1/6 处 (前进约 5/6 屏)
                    ? tick * cellW - visible / 6
                    // 出左边界: 回到可视区右侧 1/6 处 (后退约 5/6 屏)
                    : tick * cellW - visible * 5 / 6;
            } else if (fs.centered) {
                // 按刻量化到整 tick, 按帧连续
                var t = fs.mode === 'tick' ? Math.floor(tick) : tick;
                target = t * cellW - visible / 3;
            } else {
                target = visible * Math.floor((tick * cellW) / visible);
            }
            if (target < 0) target = 0;
            if (isFinite(maxSX) && maxSX >= 0 && target > maxSX) target = maxSX;
            // 最小滚动阈值, 防止亚像素抖动
            if (Math.abs(target - pr.scrollX) < 2) return;
            pr.scrollX = target;
            pr._fullRedrawNeeded = true;
        }

        // 回绕到开头: 停掉音频块层, 以回绕边界重建时钟并立即排定新一轮
        //
        // 设计目的: 旧 clip 不残留, 下一轮 tick 0 的时间不随帧延迟漂移.
        // 约定: 边界不早于当前音频时间, 迟到帧回绕时不会把多个 tick 夹到同一刻.
        function wrapPlayback(audioCtx) {
            var wrapTime;
            if (audioCtx) {
                wrapTime = Math.max(tickTime(totalTicks + 1), audioCtx.currentTime);
            }
            stopAllAudioClipLayers();
            resetPlaybackClock(0, wrapTime);
            state.currentTick = 0;
            resetStreamingLyrics();
            hideLyricsOverlay();
            if (audioCtx) scheduleNotes();
        }

        // 前瞻调度: 每次把 [现在, 现在+LOOKAHEAD_SEC) 内到期的 tick 排给 AudioEngine
        //
        // 设计目的: 音频事件由定时器提前排定, 不再依赖 rAF 帧率, 迟到帧不会吞拍或连发.
        // 约定: 只负责发声; 歌词/高亮/进度仍由 rAF 在播放头真正到达该 tick 时处理.
        function scheduleNotes() {
            if (!state.isPlaying || state._playbackReverse || _lastReverse) return;
            var audioCtx = getPlaybackAudioContext();
            if (!syncPlaybackClockSource(audioCtx)) return;
            syncPlaybackClockTempo();
            var trackByLayer = buildTrackMap();
            var horizon = audioCtx.currentTime + LOOKAHEAD_SEC;
            var limit = totalTicks;
            // 区间后停止: 调度上限也收在区间终点, 避免提前排定区间外音符
            if (state.regionStopAfter && state.pianoRoll && state.pianoRoll.hasRegion
                    && state.pianoRoll.hasRegion()) {
                limit = Math.min(limit, state.pianoRoll.regionEnd);
            }
            // 定时器被节流或主线程长时间卡住时, 追不上的 tick 直接跳过: 补发只会挤在同一刻成和弦
            var nowTime = audioCtx.currentTime;
            if (_schedTick <= limit && tickTime(_schedTick) < nowTime - 0.02) {
                var skipTo = Math.ceil(tickForAudioTime(nowTime));
                if (skipTo > _schedTick) _schedTick = Math.min(skipTo, limit + 1);
            }
            while (_schedTick <= limit && tickTime(_schedTick) < horizon) {
                var tick = _schedTick;
                var when = tickTime(tick);
                enqueueNotesAt(tick, trackByLayer, when);
                startClipsAt(tick, when);
                _schedLastTime = when;
                _schedTick = tick + 1;
            }
        }

        function playbackFrame(now) {
            if (!state.isPlaying) return;

            var rate = state._playbackRate > 0 ? state._playbackRate : 1;
            var reverse = !!state._playbackReverse;
            var audioCtx = getPlaybackAudioContext();
            // suspended/interrupted 的 AudioContext 当不可用, 与无上下文一样走旧累加器
            var audioRunning = syncPlaybackClockSource(audioCtx);

            // 节拍/倍速变化: 在读取音频时间前重设基准, 本帧即按新斜率换算
            syncPlaybackClockTempo();

            // 倒放 / 音频时钟不可用: 沿用 performance.now() 累加器即时触发的旧路径
            if (!audioRunning || reverse) {
                if (reverse !== _lastReverse) {
                    _lastReverse = reverse;
                    _accumulator = 0;
                    _lastFrameTime = now;
                    // 退出倒放回到正放: 以当前 tick 重设基准与调度指针 (允许回退重排)
                    if (!reverse) resetPlaybackClock(state.currentTick);
                }
                var trackByLayer = buildTrackMap();
                var elapsed = now - _lastFrameTime;
                _lastFrameTime = now;
                if (elapsed > 200) elapsed = tickMs;
                _accumulator += elapsed;
                var stepMs = tickMs / rate;
                while (_accumulator >= stepMs) {
                    _accumulator -= stepMs;
                    var tick = state.currentTick;
                    var notesAtTick = playNotesAt(tick, trackByLayer);
                    // 步进后的累积残差秒 (等价于步进前 (_accumulator - stepMs) / 1000)
                    startClipsAt(tick, audioCtx ? audioCtx.currentTime + Math.max(0, _accumulator / 1000) : null);
                    processTickVisual(tick, notesAtTick);
                    if (state.pianoRoll) state.pianoRoll.playheadTick = tick;

                    if (reverse) {
                        // 倒放: 到开头即停止
                        if (tick <= 0) {
                            state.currentTick = 0;
                            state.isPlaying = false;
                            stopPlaybackLoop();
                            if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
                            stopAllAudioClipLayers();
                            setPlayButtonIcon(false);
                            if (state.pianoRoll) {
                                state.pianoRoll.isPlaying = false;
                                state.pianoRoll.playheadTick = 0;
                            }
                            updateProgressUI();
                            return;
                        }
                        state.currentTick = tick - 1;
                    } else {
                        var nextTick = tick + 1;
                        // 区间: 开启「在区间后停止播放」时, 到区间终点停止
                        if (state.regionStopAfter && state.pianoRoll && state.pianoRoll.hasRegion
                                && state.pianoRoll.hasRegion() && nextTick > state.pianoRoll.regionEnd) {
                            state.currentTick = state.pianoRoll.regionEnd;
                            state.isPlaying = false;
                            stopPlaybackLoop();
                            if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
                            stopAllAudioClipLayers();
                            setPlayButtonIcon(false);
                            if (state.pianoRoll) {
                                state.pianoRoll.isPlaying = false;
                                state.pianoRoll.playheadTick = state.pianoRoll.regionEnd;
                            }
                            updateProgressUI();
                            return;
                        }
                        state.currentTick = nextTick;
                        if (state.currentTick > totalTicks) {
                            // 循环回绕: 清旧音频块层并重建时钟/调度指针
                            wrapPlayback(audioCtx);
                        }
                    }
                }
                // 播放头平滑插值: 保留累加器残差作为 tick 内进度
                if (state.pianoRoll) {
                    state.pianoRoll._tickDuration = stepMs;
                    state.pianoRoll._lastTickTime = now - _accumulator;
                }
            } else {
                // ===== 音频主时钟路径: rAF 只推导画面, 发声全部交给 scheduleNotes =====
                if (_lastReverse) {
                    _lastReverse = false;
                    resetPlaybackClock(state.currentTick);
                }
                var audioTime = audioCtx.currentTime;
                var rawTick = Math.max(0, Math.floor(tickForAudioTime(audioTime)));
                var hasRegion = state.regionStopAfter && state.pianoRoll && state.pianoRoll.hasRegion
                    && state.pianoRoll.hasRegion();
                var regionEnd = hasRegion ? state.pianoRoll.regionEnd : -1;

                if (hasRegion && rawTick > regionEnd) {
                    // 先把区间终点的歌词/高亮补上, 再按旧逻辑停在区间终点
                    while (_visualTick < regionEnd) {
                        _visualTick++;
                        state.currentTick = _visualTick;
                        processTickVisual(_visualTick);
                    }
                    state.currentTick = regionEnd;
                    state.isPlaying = false;
                    stopPlaybackLoop();
                    if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
                    stopAllAudioClipLayers();
                    setPlayButtonIcon(false);
                    if (state.pianoRoll) {
                        state.pianoRoll.isPlaying = false;
                        state.pianoRoll.playheadTick = regionEnd;
                    }
                    updateProgressUI();
                    return;
                }

                if (rawTick > totalTicks) {
                    // 先把最后一拍的歌词/高亮补上, 再回绕
                    while (_visualTick < totalTicks) {
                        _visualTick++;
                        state.currentTick = _visualTick;
                        processTickVisual(_visualTick);
                    }
                    wrapPlayback(audioCtx);
                    audioTime = audioCtx.currentTime;
                } else {
                    // 逐个补处理新跨过的 tick, 保证歌词/高亮/进度不跳拍
                    while (_visualTick < rawTick) {
                        _visualTick++;
                        state.currentTick = _visualTick;
                        processTickVisual(_visualTick);
                    }
                    state.currentTick = rawTick;
                }

                // 播放头位置由音频时间反推: playheadTick 取整, 小数部分交给
                // PianoRoll._getDisplayTick() 用 _lastTickTime/_tickDuration 插值
                var tickPos = tickForAudioTime(audioTime);
                if (tickPos < 0) tickPos = 0;
                var displayTick = Math.floor(tickPos);
                if (displayTick > totalTicks) displayTick = totalTicks;
                var tickDuration = 1000 / ticksPerSecond();
                state.currentTick = displayTick;
                if (state.pianoRoll) {
                    state.pianoRoll._tickDuration = tickDuration;
                    state.pianoRoll.playheadTick = displayTick;
                    state.pianoRoll._lastTickTime = now - (tickPos - displayTick) * tickDuration;
                }
            }

            // 渲染节流: 允许 2ms 容差; 落后时重新对齐, 避免追帧连画
            var visualFrameMs = state.renderFpsLimit > 0 ? 1000 / state.renderFpsLimit : 0;
            var shouldRenderVisual = visualFrameMs === 0 || now >= _nextVisualFrame - 2;
            if (state.pianoRoll && shouldRenderVisual) {
                // 播放跟随滚动: 居中/按页/未跟随三套策略在此统一分派
                var followTick = state.pianoRoll._getDisplayTick
                    ? state.pianoRoll._getDisplayTick()
                    : state.currentTick;
                applyFollowScroll(followTick, state.pianoRoll._cfg.cellW * state.pianoRoll._zoomX());
                // piano_roll.js 播放中自行绘制播放头, 这里不再重复 redrawPlaybackOverlay;
                // 钢琴视图下 NBS 画布不可见, 跳过整幅重绘
                if (!document.body.classList.contains('view-piano')) {
                    state.pianoRoll.render();
                    state._fpsFrames++;
                }
                if (visualFrameMs > 0) {
                    if (_nextVisualFrame === 0) {
                        _nextVisualFrame = now + visualFrameMs;
                    } else {
                        _nextVisualFrame += visualFrameMs;
                        if (_nextVisualFrame < now - 2) _nextVisualFrame = now + visualFrameMs;
                    }
                }
            }

            state._playbackRAF = requestAnimationFrame(playbackFrame);
        }

        // 先排定首帧再进 rAF: 起播时已有音符/音频块落在前瞻窗口内, 避免头一帧静音
        _schedTimer = setInterval(scheduleNotes, 20);
        scheduleNotes();
        state._playbackRAF = requestAnimationFrame(playbackFrame);
    }

    function stopPlaybackLoop() {
        if (_schedTimer) {
            clearInterval(_schedTimer);
            _schedTimer = null;
        }
        // 丢弃尚未创建的音符, 避免停止后仍在发声
        _noteQueue.length = 0;
        if (_noteDrainTimer) {
            clearTimeout(_noteDrainTimer);
            _noteDrainTimer = null;
        }
        if (state._playbackRAF) {
            cancelAnimationFrame(state._playbackRAF);
            state._playbackRAF = null;
        }
        // 停止/暂停时清除歌词浮层与流式累积 (避免再次播放时残留上一段文字)
        resetStreamingLyrics();
        hideLyricsOverlay();
        // 电平表立即进入淡出阶段, 而不是等空闲轮询到点才归零
        if (N.wakeLaneMeter) N.wakeLaneMeter();
        if (state.pianoRoll) {
            state.pianoRoll.clearPlayHighlights();
            if (state.pianoRoll.redrawPlaybackOverlay) {
                state.pianoRoll.redrawPlaybackOverlay();
            }
        }
    }

    function restartPlayback() {
        if (!state.isPlaying) return;
        // 音频主时钟可原地重设斜率: 不重建循环, 避免已排定的音符被重复触发
        // (拖动速度条会连续调用本函数; 无 AudioContext / 倒放时仍需重建累加器)
        var audioCtx = getPlaybackAudioContext();
        if (isAudioClockRunning(audioCtx) && state._playbackRAF && !state._playbackReverse) {
            syncPlaybackClockTempo();
            return;
        }
        startPlaybackLoop();
    }

    // ============ 方向键临时控制进度 ============
    // 暂停时: 按住方向键以歌曲原速前进/倒放并试听
    function stopArrowScrub() {
        if (state._arrowScrubRAF) {
            cancelAnimationFrame(state._arrowScrubRAF);
            state._arrowScrubRAF = null;
        }
        var wasActive = !!state._arrowScrubDir;
        state._arrowScrubDir = 0;
        if (!wasActive) return;
        if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
        if (state.pianoRoll) {
            state.pianoRoll.clearPlayHighlights();
            if (state.pianoRoll.redrawPlaybackOverlay) state.pianoRoll.redrawPlaybackOverlay();
            state.pianoRoll.render();
        }
    }

    function startArrowScrub(dir) {
        if (state.isPlaying || !state.pianoRoll) return;
        if (state._arrowScrubDir === dir && state._arrowScrubRAF) return;
        stopArrowScrub();
        if (window.AudioEngine && AudioEngine.init) AudioEngine.init();
        var tickMs = Math.max(10, Math.floor(1000 / Math.max(1, state.tempo)));
        var acc = 0;
        var last = performance.now();
        var trackByLayer = {};
        for (var ti = 0; ti < state.tracks.length; ti++) {
            trackByLayer[state.tracks[ti].layer] = state.tracks[ti];
        }
        function playAtTick(tick) {
            var notesAtTick = getNotesAtTick(tick);
            for (var k = 0; k < notesAtTick.length; k++) {
                var n = notesAtTick[k];
                var track = trackByLayer[n.layer];
                if (track && !isTrackAudible(track)) continue;
                if (state.layerChannelMap) {
                    var midiCh = state.layerChannelMap[n.layer];
                    if (midiCh !== undefined && !isChannelAudible(midiCh)) continue;
                }
                if (window.AudioEngine && AudioEngine.playNote) {
                    var trackVolume = track && track.volume !== undefined ? Number(track.volume) : 100;
                    trackVolume = isFinite(trackVolume) ? Math.max(0, Math.min(100, trackVolume)) : 100;
                    var noteVelocity = n.velocity === undefined ? 100 : n.velocity;
                    AudioEngine.playNote(n.instrument, n.key, noteVelocity * trackVolume / 100, isFinite(n.pan) ? n.pan : 50, n.pitch, n.layer);
                }
            }
            if (state.pianoRoll && state.highlightAnimationEnabled) state.pianoRoll.highlightPlayingNotes(notesAtTick);
            if (state.pianoRoll && state.trackHighlightEnabled) state.pianoRoll.highlightTriggeredTracks(notesAtTick);
        }
        function frame(now) {
            if (state._arrowScrubDir !== dir) return;
            var elapsed = now - last;
            last = now;
            if (elapsed > 200) elapsed = tickMs;
            acc += elapsed;
            while (acc >= tickMs) {
                acc -= tickMs;
                var nt = state.currentTick + dir;
                if (nt < 0) nt = 0;
                var scrubLimit = getSongLengthTicks();
                if (nt > scrubLimit) nt = scrubLimit;
                if (nt === state.currentTick) {
                    stopArrowScrub();
                    return;
                }
                state.currentTick = nt;
                playAtTick(nt);
                var pr = state.pianoRoll;
                pr.playheadTick = nt;
                pr.currentTick = nt;
                pr._smoothedPlayheadTick = nt;
                pr._lastTickTime = performance.now();
                pr._fullRedrawNeeded = true;
                pr.render();
                // 进度文本统一由 updateProgressUI 写入, 避免同一次 tick 写两遍 DOM
                updateProgressUI();
            }
            state._arrowScrubRAF = requestAnimationFrame(frame);
        }
        state._arrowScrubDir = dir;
        state._arrowScrubRAF = requestAnimationFrame(frame);
    }

    // 播放中: 右方向键临时 2 倍速 / 左方向键临时倒放 (均保持原速基础上)
    function setArrowPlaybackModifier(dir) {
        if (dir > 0) {
            state._playbackRate = 2;
            state._playbackReverse = false;
        } else {
            state._playbackRate = 1;
            state._playbackReverse = true;
        }
    }

    function clearArrowPlaybackModifier() {
        state._playbackRate = 1;
        state._playbackReverse = false;
    }

    // ============ 轨道管理 ============
    function findTrackByLayer(layer) {
        for (var i = 0; i < state.tracks.length; i++) {
            if (state.tracks[i].layer === layer) return state.tracks[i];
        }
        return null;
    }

    // NBS lock 只表达静音，独奏由歌曲扩展字段单独保存
    function lockToMutedSolo(lock) {
        lock = parseInt(lock) || 0;
        return { muted: lock === 1, solo: false };
    }

    function mutedSoloToLock(muted, solo) {
        return muted ? 1 : 0;
    }

    function getSoloLayerMap() {
        var map = {};
        var layers = state.song && Array.isArray(state.song.solo_layers) ? state.song.solo_layers : [];
        for (var i = 0; i < layers.length; i++) map[parseInt(layers[i], 10)] = true;
        return map;
    }

    function syncSoloLayersToSong() {
        if (!state.song) state.song = {};
        state.song.solo_layers = [];
        for (var i = 0; i < state.tracks.length; i++) {
            if (state.tracks[i].solo) state.song.solo_layers.push(state.tracks[i].layer);
        }
        state.soloActive = state.song.solo_layers.length > 0;
    }

    // 停止所有音频轨道 clip 层 (playClip 使用 'audio:<laneId>' 作为层标识)
    function stopAllAudioClipLayers() {
        if (!window.AudioEngine || !AudioEngine.stopLayer) return;
        var lanes = state.audioLanes || [];
        for (var i = 0; i < lanes.length; i++) {
            try { AudioEngine.stopLayer('audio:' + lanes[i].id); } catch (e) {}
        }
    }

    function stopUnaudibleTrackAudio() {
        if (!window.AudioEngine || !AudioEngine.stopLayer) return;
        for (var i = 0; i < state.tracks.length; i++) {
            if (!isTrackAudible(state.tracks[i])) AudioEngine.stopLayer(state.tracks[i].layer);
        }
    }

    // 从 state.song.layers 读取指定 layer 的 lock 值
    function getLayerLock(layer) {
        if (!state.song || !state.song.layers || !state.song.layers[layer]) return 0;
        return parseInt(state.song.layers[layer].lock) || 0;
    }

    // 更新 state.song.layers 中指定 layer 的 lock 值
    function setLayerLock(layer, lock) {
        if (!state.song) state.song = {};
        if (!state.song.layers) state.song.layers = [];
        if (!state.song.layers[layer]) {
            state.song.layers[layer] = { name: 'Layer ' + (layer + 1), volume: 100, stereo: 100, lock: 0 };
        }
        state.song.layers[layer].lock = parseInt(lock) || 0;
    }

    // ---- 导出 ----
    N.getSongLengthTicks = getSongLengthTicks;
    N.updateAutoScrollBtnIcon = updateAutoScrollBtnIcon;
    N.syncFollowState = syncFollowState;
    N.openSettingsDialog = openSettingsDialog;
    N.closeSettingsDialog = closeSettingsDialog;
    N.openTempoDialog = openTempoDialog;
    N.closeTempoDialog = closeTempoDialog;
    N.updateProgressUI = updateProgressUI;
    N.updatePlayheadPosition = updatePlayheadPosition;
    N.seekToTick = seekToTick;
    N.setPlayButtonIcon = setPlayButtonIcon;
    N.handlePlayToggle = handlePlayToggle;
    N.togglePerformanceRecording = togglePerformanceRecording;
    N.handleStop = handleStop;
    N.startPlaybackLoop = startPlaybackLoop;
    N.stopPlaybackLoop = stopPlaybackLoop;
    N.restartPlayback = restartPlayback;
    N.startArrowScrub = startArrowScrub;
    N.stopArrowScrub = stopArrowScrub;
    N.setArrowPlaybackModifier = setArrowPlaybackModifier;
    N.clearArrowPlaybackModifier = clearArrowPlaybackModifier;
    N.findTrackByLayer = findTrackByLayer;
    N.lockToMutedSolo = lockToMutedSolo;
    N.mutedSoloToLock = mutedSoloToLock;
    N.getSoloLayerMap = getSoloLayerMap;
    N.syncSoloLayersToSong = syncSoloLayersToSong;
    N.stopUnaudibleTrackAudio = stopUnaudibleTrackAudio;
    N.getLayerLock = getLayerLock;
    N.setLayerLock = setLayerLock;
})(window.WebNBS);
