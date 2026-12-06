/* 41-embed.js — 嵌入桥接
   用途: 允许其他站点用 iframe 嵌入编辑器, 通过 postMessage 传入/更新 NBS,
         并在编辑模式下把结果发回宿主页面 (宿主负责用 File System Access 等落盘)。
   加载顺序: 位于 main.js 之前, 但真正工作要等 WebNBS.init 派发 webnbs:ready。 */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    function getParam(name, fallback) {
        try {
            var value = new URLSearchParams(location.search).get(name);
            return value === null ? fallback : value;
        } catch (e) {
            return fallback;
        }
    }

    var embedFlag = getParam('embed', '');
    if (!embedFlag || embedFlag === '0' || embedFlag === 'false') return;

    var MAX_BYTES = 8 * 1024 * 1024;

    var cfg = {
        enabled: true,
        mode: getParam('mode', 'preview') === 'edit' ? 'edit' : 'preview',
        fallback: getParam('fallback', 'readonly') === 'download' ? 'download' : 'readonly',
        src: getParam('src', ''),
        autosave: getParam('autosave', '') === 'host',
        parentOrigin: getParam('parentOrigin', '')
    };
    if (cfg.mode === 'preview') cfg.fallback = 'readonly';

    // 供 initWelcomeScreen / initPrivacyPopup / 自动保存读取
    N.shared.embed = cfg;

    var hostOrigin = cfg.parentOrigin || '';
    var hostLocked = !!hostOrigin;
    var canSaveInPlace = false;
    var currentRevision = 0;
    var dirty = false;
    var saving = false;
    var pendingSave = false;
    var autoSaveTimer = null;
    var srcTimer = null;
    var appReady = false;
    var loading = false;
    var pendingLoad = null;

    // 编辑模式先按只读待命, 宿主确认能原位保存后才解锁。
    // fallback=download 时允许直接编辑 (保存走下载)。
    N.state.readonly = !(cfg.mode === 'edit' && cfg.fallback === 'download');

    function sendToHost(msg, transfer) {
        try {
            window.parent.postMessage(msg, hostLocked ? hostOrigin : '*', transfer || []);
        } catch (err) {
            console.warn('[Embed] postMessage 失败:', err);
        }
    }

    function injectStyle() {
        if (document.getElementById('webnbs-embed-style')) return;
        var style = document.createElement('style');
        style.id = 'webnbs-embed-style';
        style.textContent = [
            'html[data-webnbs-embed] #toolbar,',
            'html[data-webnbs-embed] #editor-tabs,',
            'html[data-webnbs-embed] #tool-bar,',
            'html[data-webnbs-embed] #edit-mode-switch,',
            'html[data-webnbs-embed] #btn-instrument-selector,',
            'html[data-webnbs-embed] .mobile-fab-single,',
            'html[data-webnbs-embed] .mobile-fab-deselect,',
            'html[data-webnbs-embed] #segment-edit-bar,',
            'html[data-webnbs-embed] .lyrics-edit-bar { display:none !important; }',
            'html[data-webnbs-embed] #welcome-screen,',
            'html[data-webnbs-embed] #privacy-popup-mask { display:none !important; }',
            '#webnbs-embed-banner {',
            '  position:fixed; top:8px; left:50%; transform:translateX(-50%);',
            '  z-index:100000; display:none; align-items:center; gap:8px;',
            '  max-width:calc(100% - 24px); padding:6px 12px; border-radius:8px;',
            '  background:rgba(24,24,34,0.92); color:#eaeaea; border:1px solid rgba(255,255,255,0.14);',
            '  box-shadow:0 6px 20px rgba(0,0,0,0.35); font-size:12px; line-height:1.5;',
            '  pointer-events:none;',
            '}',
            '#webnbs-embed-banner.show { display:flex; }',
            'html[data-webnbs-embed] #piano-roll-container { min-height:0; }'
        ].join('\n');
        (document.head || document.documentElement).appendChild(style);
    }

    function ensureBanner() {
        var banner = document.getElementById('webnbs-embed-banner');
        if (banner) return banner;
        banner = document.createElement('div');
        banner.id = 'webnbs-embed-banner';
        banner.setAttribute('role', 'status');
        document.body.appendChild(banner);
        return banner;
    }

    function showBanner(text) {
        var banner = ensureBanner();
        banner.textContent = text || '';
        banner.classList.toggle('show', !!text);
    }

    function hideWelcome() {
        var welcome = document.getElementById('welcome-screen');
        if (welcome) welcome.style.display = 'none';
        var privacy = document.getElementById('privacy-popup-mask');
        if (privacy) privacy.style.display = 'none';
    }

    function applyReadonlyFlag() {
        if (N.state.pianoRoll) N.state.pianoRoll.readOnly = !!N.state.readonly;
        document.documentElement.classList.toggle('webnbs-embed-readonly', !!N.state.readonly);
    }

    function setReadonly(on, message) {
        N.state.readonly = !!on;
        applyReadonlyFlag();
        if (on) {
            showBanner(message || '只读模式');
        } else {
            showBanner('');
        }
    }

    function toArrayBuffer(data) {
        if (data instanceof ArrayBuffer) return data;
        if (data && data.buffer instanceof ArrayBuffer) {
            return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
        }
        return null;
    }

    function songMeta() {
        var song = N.state.song || {};
        var notes = N.state.notes || [];
        var layers = song.layers || [];
        var maxTick = 0;
        for (var i = 0; i < notes.length; i++) {
            if (isFinite(notes[i].tick) && notes[i].tick > maxTick) maxTick = notes[i].tick;
        }
        return {
            name: song.name || song.song_name || '',
            author: song.author || song.original_author || '',
            description: song.description || '',
            tempo: N.state.tempo,
            notes: notes.length,
            layers: layers.length,
            maxTick: maxTick
        };
    }

    function loadBytes(bytes, filename, msg) {
        var buffer = toArrayBuffer(bytes);
        if (!buffer) {
            sendToHost({ type: 'nbs:error', id: msg && msg.id, message: '传入的数据不是 ArrayBuffer' });
            return;
        }
        if (buffer.byteLength > MAX_BYTES) {
            sendToHost({ type: 'nbs:error', id: msg && msg.id, message: '文件超过 8MB 上限' });
            return;
        }
        try {
            var parsed = window.NBSClient._parseNBS(buffer);
            var file = new File([buffer], filename || 'embed.nbs', { type: 'application/octet-stream' });
            N.state.currentFileId = null;
            // replaceTab: 嵌入态更新时替换当前标签页, 不新开 tab
            loading = true;
            try {
                N.applyLoadedSongData({ song: parsed }, file, null, { replaceTab: true });
            } finally {
                loading = false;
            }
            hideWelcome();
            applyReadonlyFlag();
            currentRevision = (msg && isFinite(msg.revision)) ? msg.revision : currentRevision + 1;
            dirty = false;
            sendToHost({
                type: 'nbs:loaded',
                id: msg && msg.id,
                revision: currentRevision,
                ok: true,
                meta: songMeta()
            });
        } catch (err) {
            console.error('[Embed] 解析 NBS 失败:', err);
            sendToHost({
                type: 'nbs:error',
                id: msg && msg.id,
                message: '解析 NBS 失败: ' + (err && err.message ? err.message : err)
            });
        }
    }

    function buildSaveInput() {
        var song = N.state.song || {};
        var name = N.state.importedFileName || song.name || song.song_name || 'Untitled';
        return {
            name: String(name).replace(/\.(nbs|mnb|mid|midi)$/i, '') || 'Untitled',
            author: song.author || song.original_author || '',
            description: song.description || ''
        };
    }

    function exportBytes() {
        return new Promise(function (resolve, reject) {
            try {
                if (N.segmentEnsureComposedForExport) N.segmentEnsureComposedForExport();
                var songData = N.buildExportSongData(buildSaveInput());
                Promise.resolve(window.NBSClient.saveNBS(songData)).then(function (blob) {
                    resolve(blob.arrayBuffer());
                }).catch(reject);
            } catch (err) {
                reject(err);
            }
        });
    }

    function requestSave(reason) {
        if (cfg.mode !== 'edit' || N.state.readonly || !canSaveInPlace) return;
        if (!hostLocked) {
            showBanner('尚未连接宿主页面，无法保存');
            return;
        }
        if (saving) {
            pendingSave = true;
            return;
        }
        saving = true;
        exportBytes().then(function (buffer) {
            var filename = (buildSaveInput().name || 'Untitled') + '.nbs';
            sendToHost({
                type: 'nbs:save',
                data: buffer,
                filename: filename,
                revision: currentRevision,
                reason: reason || 'manual'
            }, [buffer]);
        }).catch(function (err) {
            showBanner('导出失败：' + (err && err.message ? err.message : err));
        }).then(function () {
            saving = false;
            if (pendingSave) {
                var again = pendingSave;
                pendingSave = false;
                if (again) requestSave(reason);
            }
        });
    }

    function handleHello(msg) {
        if (msg.mode === 'edit' || msg.mode === 'preview') cfg.mode = msg.mode;
        if (msg.fallback === 'download' || msg.fallback === 'readonly') cfg.fallback = msg.fallback;
        if (msg.autosave === true) cfg.autosave = true;

        canSaveInPlace = msg.canSaveInPlace === true;

        if (cfg.mode === 'preview') {
            setReadonly(true, '只读预览模式');
            return;
        }
        if (canSaveInPlace) {
            setReadonly(false);
        } else if (cfg.fallback === 'download') {
            setReadonly(false);
            showBanner('当前宿主不支持原位保存，保存将下载 .nbs 文件');
        } else {
            var reason = msg.reason === 'unsupported'
                ? '当前宿主浏览器不支持原位保存，已切换为只读预览'
                : '当前宿主未打开本地文件，已切换为只读预览';
            setReadonly(true, reason);
        }
    }

    function handleMessage(event) {
        if (!event || !event.data || typeof event.data !== 'object') return;
        if (cfg.parentOrigin) {
            if (event.origin !== cfg.parentOrigin) return;
        } else if (hostLocked) {
            if (event.origin !== hostOrigin) return;
        } else {
            hostOrigin = event.origin;
            hostLocked = true;
        }

        var msg = event.data;
        switch (msg.type) {
            case 'nbs:hello':
                handleHello(msg);
                break;
            case 'nbs:load':
            case 'nbs:update':
                if (srcTimer) { clearTimeout(srcTimer); srcTimer = null; }
                if (!appReady) { pendingLoad = msg; break; }
                loadBytes(msg.data, msg.filename, msg);
                break;
            case 'nbs:set-mode':
                if (msg.mode === 'edit' || msg.mode === 'preview') {
                    cfg.mode = msg.mode;
                    if (cfg.mode === 'preview') setReadonly(true, '只读预览模式');
                    else if (canSaveInPlace) setReadonly(false);
                }
                break;
            case 'nbs:saved':
                dirty = false;
                if (N.tabMarkSaved) N.tabMarkSaved();
                if (N.showToast) N.showToast('已保存到原文件');
                showBanner('');
                break;
            case 'nbs:save-error':
                if (msg.code === 'permission-prompt') {
                    showBanner('请在宿主页面点击“重新授权保存”后重试');
                } else {
                    showBanner('保存失败：' + (msg.message || '未知错误'));
                }
                break;
            case 'nbs:command':
                if (msg.action === 'play' || msg.action === 'pause') {
                    if (N.handlePlayToggle) N.handlePlayToggle();
                } else if (msg.action === 'stop') {
                    if (N.handleStop) N.handleStop();
                } else if (msg.action === 'save') {
                    requestSave('manual');
                }
                break;
            default:
                break;
        }
    }

    function loadFromSrc() {
        if (!cfg.src) return;
        var name = String(cfg.src).split('/').pop().split('?')[0] || 'embed.nbs';
        fetch(cfg.src, { mode: 'cors', credentials: 'omit' }).then(function (resp) {
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            return resp.arrayBuffer();
        }).then(function (buffer) {
            loadBytes(buffer, name, null);
        }).catch(function (err) {
            sendToHost({ type: 'nbs:error', message: '加载 src 失败: ' + (err && err.message ? err.message : err) });
        });
    }

    function onAppReady() {
        if (appReady) return;
        appReady = true;
        hideWelcome();
        applyReadonlyFlag();
        sendToHost({
            type: 'nbs:ready',
            version: '',
            embed: { mode: cfg.mode, fallback: cfg.fallback }
        });
        if (pendingLoad) {
            var first = pendingLoad;
            pendingLoad = null;
            loadBytes(first.data, first.filename, first);
        } else if (cfg.src) {
            srcTimer = setTimeout(function () {
                srcTimer = null;
                loadFromSrc();
            }, 800);
        }
    }

    // 包裹保存与脏标记: 嵌入编辑模式下把结果交给宿主
    function installHooks() {
        if (typeof N.handleSave === 'function' && !N.handleSave._embedWrapped) {
            var origHandleSave = N.handleSave;
            var wrappedSave = function () {
                if (cfg.mode === 'edit' && !N.state.readonly) {
                    if (canSaveInPlace) {
                        requestSave('manual');
                    } else if (cfg.fallback === 'download' && N.exportNBS) {
                        N.exportNBS('nbs');
                    } else {
                        return origHandleSave.apply(this, arguments);
                    }
                    return true;
                }
                return origHandleSave.apply(this, arguments);
            };
            wrappedSave._embedWrapped = true;
            N.handleSave = wrappedSave;
        }

        if (typeof N.markDirty === 'function' && !N.markDirty._embedWrapped) {
            var origMarkDirty = N.markDirty;
            var wrappedDirty = function () {
                var ret = origMarkDirty.apply(this, arguments);
                if (!loading && cfg.mode === 'edit' && canSaveInPlace && !N.state.readonly) {
                    dirty = true;
                    sendToHost({ type: 'nbs:dirty', dirty: true, revision: currentRevision });
                    if (cfg.autosave) {
                        if (autoSaveTimer) clearTimeout(autoSaveTimer);
                        autoSaveTimer = setTimeout(function () {
                            autoSaveTimer = null;
                            requestSave('auto');
                        }, 2500);
                    }
                }
                return ret;
            };
            wrappedDirty._embedWrapped = true;
            N.markDirty = wrappedDirty;
        }
    }

    function boot() {
        document.documentElement.setAttribute('data-webnbs-embed', cfg.mode);
        injectStyle();
        ensureBanner();
        hideWelcome();
        applyReadonlyFlag();
        if (cfg.mode === 'preview') {
            showBanner('只读预览模式');
        } else if (N.state.readonly) {
            showBanner('等待宿主确认保存能力…');
        }
        window.addEventListener('message', handleMessage);
        window.addEventListener('webnbs:ready', function () {
            installHooks();
            onAppReady();
        });
        // init 已经完成 (例如脚本被延迟加载) 的兜底
        if (window.WebNBS && window.WebNBS.__inited) {
            installHooks();
            onAppReady();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})(window.WebNBS = window.WebNBS || {});
