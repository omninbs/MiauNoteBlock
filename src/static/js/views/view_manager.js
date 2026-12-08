/**
 * View manager: switches between the NBS view, the segment view and the piano roll view.
 *
 * The manager owns the top-level view state so the three views stay independent modules.
 * A view exposes enter(opts)/exit(opts) and may expose reenter(opts); the manager keeps
 * the status-bar switch, body classes and state.activeView in sync.
 * A view may also expose suspend()/resume(); the manager pauses repaint while the tab hides.
 */
(function () {
    'use strict';

    var N = window.WebNBS;
    var views = {};
    var current = 'nbs';
    var MODE_ORDER = ['nbs', 'segment', 'piano'];
    var applying = false;
    var inited = false;

    // 同步状态栏三档切换器 (NBS / 片段 / 钢琴窗)
    function syncSwitch(name) {
        var sw = document.getElementById('edit-mode-switch');
        if (sw) {
            sw.setAttribute('data-mode', name);
            var opts = sw.querySelectorAll('.ems-opt');
            for (var i = 0; i < opts.length; i++) {
                var on = opts[i].getAttribute('data-mode') === name;
                opts[i].classList.toggle('active', on);
                opts[i].setAttribute('aria-selected', on ? 'true' : 'false');
            }
        }
        if (document.body) {
            document.body.classList.remove('view-nbs', 'view-segment', 'view-piano');
            document.body.classList.add('view-' + name);
        }
        if (N && N.state) N.state.activeView = name;
    }

    // 调用当前视图的可选生命周期钩子 (suspend / resume)
    //
    // 设计: 只有导出该钩子的视图才参与, NBS/片段视图不受影响;
    // 钩子异常不能中断视图切换, 统一捕获并记录。
    // 契约: view 不存在或未导出对应函数时静默跳过。
    function callViewHook(name) {
        var view = views[current];
        if (!view || typeof view[name] !== 'function') return;
        try {
            view[name]();
        } catch (err) {
            console.error('[views] ' + name + ' of ' + current + ' failed:', err);
        }
    }

    // 视图切换后恢复其渲染循环; 标签页隐藏时不抢跑, 交给 visibilitychange
    function resumeActive() {
        if (document.hidden) return;
        callViewHook('resume');
    }

    // 标签页隐藏时挂起当前视图, 重新可见时恢复; 只影响当前视图
    function onVisibilityChange() {
        callViewHook(document.hidden ? 'suspend' : 'resume');
    }

    // 切换视图: 先退出旧视图, 再进入新视图; 同一视图交给 reenter 处理
    function switchTo(name, opts) {
        if (!views[name]) return false;
        opts = opts || {};
        if (current === name) {
            if (views[name].reenter) views[name].reenter(opts);
            syncSwitch(name);
            resumeActive();
            return true;
        }
        var from = current;
        var switched = false;
        applying = true;
        try {
            if (views[from] && views[from].exit) views[from].exit({ to: name, from: from });
            current = name;
            switched = true;
            syncSwitch(name);
            var nextOpts = {};
            for (var k in opts) {
                if (opts.hasOwnProperty(k)) nextOpts[k] = opts[k];
            }
            nextOpts.from = from;
            // 钢琴窗退出时已把片段数据同步好, 片段视图直接复用, 不再从歌曲重捕获
            if (from === 'piano' && name === 'segment') nextOpts.resume = true;
            if (views[name].enter) views[name].enter(nextOpts);
        } catch (err) {
            console.error('[views] switch to ' + name + ' failed:', err);
        } finally {
            applying = false;
        }
        syncSwitch(switched ? name : from);
        if (switched) resumeActive();
        return switched;
    }

    // 片段模式可能由其它模块直接进入/退出, 这里跟随状态, 避免视图状态失配
    function notifySegmentMode(on) {
        if (applying || current === 'piano') return;
        var target = on ? 'segment' : 'nbs';
        if (current !== target) {
            current = target;
            syncSwitch(target);
        }
    }

    // 歌曲数据即将整体替换 (新建/打开/切换标签页) 时先回到 NBS 视图
    function leavePiano() {
        if (current !== 'piano') return false;
        return switchTo('nbs', { origin: 'nbs' });
    }

    function openPianoSegment(seg) {
        if (!seg) return false;
        return switchTo('piano', { scope: 'segment', segId: seg.id, origin: current });
    }

    function onSwitchClick(e) {
        var opt = e.target.closest ? e.target.closest('.ems-opt') : null;        if (!opt) return;
        var mode = opt.getAttribute('data-mode');
        if (!mode) return;
        if (mode === current) {
            if (views[mode] && views[mode].reenter) views[mode].reenter({ origin: current });
            return;
        }
        switchTo(mode, { origin: current });
    }

    // 方向键在 NBS / 片段 / 钢琴窗 三档间循环, 与点击等效
    function onSwitchKeydown(e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        var step = e.key === 'ArrowRight' ? 1 : -1;
        var at = MODE_ORDER.indexOf(current);
        if (at < 0) at = 0;
        var next = MODE_ORDER[(at + step + MODE_ORDER.length) % MODE_ORDER.length];
        switchTo(next, { origin: current });
    }

    // Home: 交给当前视图把音符铺满画布; 视图未实现时静默跳过
    function fit() {
        var view = views[current];
        if (!view || typeof view.fit !== 'function') return false;
        try {
            return view.fit();
        } catch (err) {
            console.error('[views] fit of ' + current + ' failed:', err);
            return false;
        }
    }

    function init() {
        if (inited) return;
        inited = true;
        var sw = document.getElementById('edit-mode-switch');
        if (sw) {
            sw.addEventListener('click', onSwitchClick);
            sw.addEventListener('keydown', onSwitchKeydown);
        }
        document.addEventListener('visibilitychange', onVisibilityChange);
        if (N && N.state && N.state.segmentsEditMode) current = 'segment';
        syncSwitch(current);
        window.WebNBSViews.ready = true;
    }

    window.WebNBSViews = {
        register: function (name, view) {
            if (name && view) views[name] = view;
        },
        switchTo: switchTo,
        fit: fit,
        openPianoSegment: openPianoSegment,
        leavePiano: leavePiano,
        notifySegmentMode: notifySegmentMode,
        current: function () { return current; },
        get: function (name) { return views[name]; },
        syncSwitch: syncSwitch,
        ready: false
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 0); });
    } else {
        setTimeout(init, 0);
    }
})();
