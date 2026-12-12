/* 18-toast.js — MiauNoteBlock 功能模块
   来源: 原 main.js L9685-L9737; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // 提示类浮层 (toast / 顶部居中 poptip) 已迁至 Vue, 见
    // src/static/vue/components/ToastHost.vue 与 CenterPoptip.vue。
    // 这里只保留对外函数名与参数契约, 其余模块不需要知道渲染层换了实现。
    function vueToast() {
        var api = window.WebNBSVue && window.WebNBSVue.toast;
        if (!api) throw new Error('Vue toast 未就绪');
        return api;
    }

    // showToast(message, options) -> toast 句柄
    // options: { type, icon, progress, duration }
    function showToast(message, options) {
        return vueToast().show(message, options);
    }

    // updateToast(handle, message, progress)
    function updateToast(toast, message, progress) {
        return vueToast().update(toast, message, progress);
    }

    // dismissToast(handle, delay)
    function dismissToast(toast, delay) {
        return vueToast().dismiss(toast, delay);
    }

    // 屏幕顶部居中提示: showCenterPoptip(message, { icon, duration })
    function showCenterPoptip(message, options) {
        return vueToast().centerPoptip(message, options);
    }

    // ============ SoundFont 音色库初始化 ============
    // 策略: 页面加载只读取本地缓存; 下载由设置决定
    //   'ask'  (默认) 真正播放 MIDI 音符时弹窗询问
    //   'auto'         真正播放 MIDI 音符时静默后台下载

    // ---- 导出 ----
    N.showToast = showToast;
    N.showCenterPoptip = showCenterPoptip;
    N.updateToast = updateToast;
    N.dismissToast = dismissToast;
})(window.WebNBS);
