/* ==================================================================
   36-color-picker.js — 统一取色器浮层 (基于 iro.js)
   提供 WebNBS.openColorPicker(opts), 供片段轨道颜色 / 设置配色等复用。
   opts = { color, anchorEl, title, swatches: ['#hex',...],
            onInput(hex), onCommit(hex), onCancel() }
   - swatches: 预设色板 (如片段轨道原始配色), 点击即选中
   - onCancel: 未点「确定」而关闭 (取消/遮罩/Esc) 时回调, 供调用方撤回预览
   渲染已迁至 Vue, 见 src/static/vue/components/dialogs/ColorPickerDialog.vue,
   这里只保留参数契约与回调转译。
   ================================================================== */
(function() {
    'use strict';

    var N = window.WebNBS;

    function normalizeHex(value) {
        var v = String(value || '').trim();
        if (v.charAt(0) !== '#') v = '#' + v;
        if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
        if (/^#[0-9a-fA-F]{3}$/.test(v)) {
            return ('#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
        }
        return null;
    }

    // 锚点既可以是元素也可以是 {left, top, ...}; 统一转成纯对象交给 Vue,
    // 避免把 DOM 节点放进对话框记录里
    function anchorRectOf(anchorEl) {
        if (!anchorEl) return null;
        var r = anchorEl.getBoundingClientRect
            ? anchorEl.getBoundingClientRect()
            : (isFinite(anchorEl.left) ? anchorEl : null);
        if (!r) return null;
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }

    function dialogApi() {
        return (window.WebNBSVue && window.WebNBSVue.dialog) || null;
    }

    var _ctl = null;   // 当前打开中的取色器 { view, promise }

    function openColorPicker(opts) {
        opts = opts || {};
        var api = dialogApi();
        if (!window.iro || !window.iro.ColorPicker || !api) {
            console.warn('iro.js 未加载, 无法打开取色器');
            return false;
        }
        // 同一时间只保留一个取色器: 旧的按「未确认关闭」处理, 调用方会撤回预览
        closeColorPicker();

        var swatches = [];
        if (Array.isArray(opts.swatches)) {
            for (var i = 0; i < opts.swatches.length; i++) {
                var hex = normalizeHex(opts.swatches[i]);
                if (hex) swatches.push(hex);
            }
        }

        _ctl = api.custom({
            type: 'colorPicker',
            title: opts.title || N.i18nText('选择颜色'),
            color: normalizeHex(opts.color) || '#4cc2ff',
            swatches: swatches,
            anchorRect: anchorRectOf(opts.anchorEl),
            t: {
                close: N.i18nText('关闭'),
                hue: N.i18nText('色相'),
                hex: N.i18nText('十六进制'),
                cancel: N.i18nText('取消'),
                ok: N.i18nText('确定')
            },
            handlers: {
                onInput: function(hex) {
                    if (typeof opts.onInput !== 'function') return;
                    try { opts.onInput(hex); } catch (e) { console.warn('取色器 onInput 回调异常:', e); }
                }
            }
        });

        // 确认 → onCommit(hex); 其余关闭方式 → onCancel(), 由调用方撤回实时预览
        _ctl.promise.then(function(hex) {
            _ctl = null;
            if (hex) {
                if (typeof opts.onCommit === 'function') {
                    try { opts.onCommit(hex); } catch (e) { console.warn('取色器 onCommit 回调异常:', e); }
                }
            } else if (typeof opts.onCancel === 'function') {
                try { opts.onCancel(); } catch (e) { console.warn('取色器 onCancel 回调异常:', e); }
            }
        });
        return true;
    }

    function closeColorPicker() {
        if (!_ctl) return;
        var ctl = _ctl;
        _ctl = null;
        dialogApi().closeRecord(ctl.view);
    }

    N.openColorPicker = openColorPicker;
    N.closeColorPicker = closeColorPicker;
    N.isColorPickerOpen = function() { return !!_ctl; };
})();
