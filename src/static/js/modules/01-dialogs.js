/* 01-dialogs.js — MiauNoteBlock 功能模块
   来源: 原 main.js L380-L987; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    function i18nText() { return N.i18nText.apply(this, arguments); }

    // 通用对话框 (提示/确认/输入/音频导出/导出元数据) 已迁至 Vue, 见
    // src/static/vue/components/dialogs/。这里只保留对外的函数名与参数契约,
    // 其余模块仍按 N.showAppAlert 等调用, 不需要知道渲染层换了实现。
    function vueDialog() {
        return (window.WebNBSVue && window.WebNBSVue.dialog) || null;
    }

    function showAppAlert(message, options) {
        options = options || {};
        return vueDialog().alert(message, {
            title: i18nText(options.title || '提示'),
            icon: options.icon || 'fa-solid fa-circle-info',
            okText: i18nText(options.okText || '确定'),
            maxWidth: options.maxWidth
        });
    }

    // showAppConfirm(message, options) -> Promise<boolean> (无 checkbox) | Promise<{ok, checked}>
    // options: { title, icon, okText, cancelText, checkbox: { label, checked } }
    function showAppConfirm(message, options) {
        options = options || {};
        var checkbox = null;
        if (options.checkbox) {
            checkbox = {
                checked: !!options.checkbox.checked,
                label: i18nText(options.checkbox.label || ''),
                title: i18nText(options.checkbox.title || '')
            };
        }
        return vueDialog().confirm(message, {
            title: i18nText(options.title || '确认'),
            icon: options.icon || 'fa-solid fa-circle-question',
            okText: i18nText(options.okText || '确定'),
            cancelText: i18nText(options.cancelText || '取消'),
            maxWidth: options.maxWidth,
            checkbox: checkbox
        });
    }

    // showAppPrompt(message, defaultValue, options) -> Promise<string|null>
    // options: { title, icon, okText, cancelText, placeholder, anchor }
    function showAppPrompt(message, defaultValue, options) {
        options = options || {};
        return vueDialog().prompt(message, defaultValue, {
            title: i18nText(options.title || '输入'),
            icon: options.icon || 'fa-solid fa-keyboard',
            okText: i18nText(options.okText || '确定'),
            cancelText: i18nText(options.cancelText || '取消'),
            placeholder: i18nText(options.placeholder || ''),
            maxWidth: options.maxWidth,
            anchor: options.anchor || null
        });
    }

    // showAudioExportDialog() -> 独立的音频导出弹窗 (MP3/WAV + 音效风格 + 渲染进度)
    function showAudioExportDialog() {
        var state = N.state;
        var defaultName = (state.importedFileName || (state.song.name || state.song.song_name || 'song'))
            .replace(/\.(nbs|mp3|wav)$/i, '');
        return vueDialog().audioExport({ defaultName: defaultName || 'song' });
    }

    // 导出 NBS / MNB 前的元数据弹窗 (文件名 / 作者 / 描述)
    // resolve(null) = 取消; resolve({name, author, description}) = 确认导出
    function showExportMetaDialog(defaults, format) {
        return vueDialog().exportMeta(defaults || {}, format || 'nbs');
    }

    N.showAppAlert = showAppAlert;
    N.showAppConfirm = showAppConfirm;
    N.showAppPrompt = showAppPrompt;
    N.showAudioExportDialog = showAudioExportDialog;
    N.showExportMetaDialog = showExportMetaDialog;
})(window.WebNBS);
