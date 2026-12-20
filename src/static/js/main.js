/**
 * MiauNoteBlock 装配入口
 *
 * 原 2 万行的单体 main.js 已按功能拆分到 static/js/modules/*.js，
 * 各模块通过 window.WebNBS 命名空间协作，加载顺序见 index.html。
 * 本文件只负责在 DOMContentLoaded 时启动应用。
 */
(function () {
    'use strict';

    window.WebNBS = window.WebNBS || {};
    window.WebNBS.shared = window.WebNBS.shared || {};

    // 全局拦截浏览器原生右键菜单 (捕获阶段, 不阻断冒泡):
    // 有自定义菜单的区域 (钢琴卷帘 / 歌词轨道 / 音色按钮等) 自己会弹出应用内菜单,
    // 其余位置右键一律不弹浏览器菜单 (表现为"右键没反应")
    document.addEventListener('contextmenu', function (e) {
        e.preventDefault();
    }, true);

    // 与原实现一致: 以 document 作为 this 调用 init
    function boot() {
        try {
            var init = window.WebNBS.init;
            if (typeof init === 'function') {
                try {
                    init.call(document);
                } catch (err) {
                    // init 中途异常不应导致整个应用不可用 (例如背景视频选择等独立功能)
                    console.error('[MiauNoteBlock] 初始化过程中出现异常:', err);
                }
            }
            // 独立功能兜底绑定: 即使 init 抛错也能正常选择背景视频
            try {
                if (typeof window.WebNBS.initBackgroundVideoPicker === 'function') {
                    window.WebNBS.initBackgroundVideoPicker();
                }
            } catch (err2) {
                console.error('[MiauNoteBlock] 背景视频初始化失败:', err2);
            }
            // MCP 实时桥接: 挂载页面内置“连接本地 MCP”按钮, 并尝试同源 HTTP 桥接
            try {
                if (window.WebNBS.mcpBridge && typeof window.WebNBS.mcpBridge.mountLocalButton === 'function') {
                    window.WebNBS.mcpBridge.mountLocalButton();
                }
                if (window.WebNBS.mcpBridge && typeof window.WebNBS.mcpBridge.start === 'function') {
                    window.WebNBS.mcpBridge.start();
                }
            } catch (err4) {
                console.error('[MiauNoteBlock] MCP 桥接启动失败:', err4);
            }
            // 恢复已保存的背景图片/视频 (只执行一次)
            try {
                if (typeof window.WebNBS.initBackgroundMedia === 'function') {
                    window.WebNBS.initBackgroundMedia();
                }
            } catch (err3) {
                console.error('[MiauNoteBlock] 背景媒体恢复失败:', err3);
            }
        } finally {
            // 无论初始化是否抛错都要收起启动加载层, 避免永远卡在加载页
            if (window.BootProgress) window.BootProgress.done();
        }
    }

    // 先用一帧把「正在初始化界面」画到加载层上, 再执行同步的 init
    // (init 是一大段同步逻辑, 直接调用会让加载层停留在上一阶段)
    function scheduleBoot() {
        if (window.BootProgress) window.BootProgress.step('正在初始化界面', 96);
        requestAnimationFrame(function () {
            requestAnimationFrame(boot);
        });
    }

    document.addEventListener('DOMContentLoaded', scheduleBoot);
})();
