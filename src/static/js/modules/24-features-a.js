/* 24-features-a.js — MiauNoteBlock 功能模块
   来源: 原 main.js L11877-L12570; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function $() { return N.$.apply(this, arguments); }
    var COMPRESS_DEDUPE_Q = N.COMPRESS_DEDUPE_Q;
    var COMPRESS_LEVELS = N.COMPRESS_LEVELS;
    var COMPRESS_WARN_BELOW_IDX = N.COMPRESS_WARN_BELOW_IDX;
    var LEGACY_COMPRESS_Q = N.LEGACY_COMPRESS_Q;
    function applySustainFill() { return N.applySustainFill.apply(this, arguments); }
    function buildNoteIndex() { return N.buildNoteIndex.apply(this, arguments); }
    function compressResolveTicksPerBeat() { return N.compressResolveTicksPerBeat.apply(this, arguments); }
    function findTrackByLayer() { return N.findTrackByLayer.apply(this, arguments); }
    function i18nText() { return N.i18nText.apply(this, arguments); }
    function pushUndo() { return N.pushUndo.apply(this, arguments); }
    function segmentRemapLayers() { return N.segmentRemapLayers.apply(this, arguments); }
    function showAppAlert() { return N.showAppAlert.apply(this, arguments); }
    function showAppConfirm() { return N.showAppConfirm.apply(this, arguments); }
    function showSustainFillAlert() { return N.showSustainFillAlert.apply(this, arguments); }
    function updateNoteCount() { return N.updateNoteCount.apply(this, arguments); }
    function updateProgressUI() { return N.updateProgressUI.apply(this, arguments); }

    function showCompressSongDialog() {
        return new Promise(function (resolve) {
            // 跨"选轨往返"保留的配置
            var cfg = {
                // 压缩方式: 'dedupe' 仅删除重复音符 / 'compress' 使用压缩算法
                mode: (function () {
                    var m = localStorage.getItem('nbs_compress_mode');
                    if (m === 'dedupe' || m === 'compress') return m;
                    // 迁移旧存档: 旧档名「近乎无损」或旧百分比 99 等价于「仅删除重复音符」
                    var q = localStorage.getItem('nbs_compress_quality');
                    return (q === '近乎无损' || parseInt(q, 10) === 99) ? 'dedupe' : 'compress';
                })(),
                qualityIdx: (function () {
                    // 迁移旧版存档: 优先按新档名匹配, 否则旧档名/百分比数字 → 最近的 q 档位
                    var saved = localStorage.getItem('nbs_compress_quality');
                    if (saved !== null) {
                        for (var li = 0; li < COMPRESS_LEVELS.length; li++) {
                            if (saved === COMPRESS_LEVELS[li].label) return li;
                        }
                        var oldQ = LEGACY_COMPRESS_Q[saved];
                        if (oldQ === undefined) {
                            var oldPct = parseInt(saved, 10);
                            if (!isNaN(oldPct)) oldQ = oldPct / 100;
                        }
                        if (oldQ !== undefined) {
                            var best = 0, bestDiff = Infinity;
                            for (var lj = 0; lj < COMPRESS_LEVELS.length; lj++) {
                                var d = Math.abs(COMPRESS_LEVELS[lj].q - oldQ);
                                if (d < bestDiff) { bestDiff = d; best = lj; }
                            }
                            return best;
                        }
                    }
                    return 0; // 默认「轻度压缩」(最安全)
                })(),
                model: (function () {
                    // 存在感引擎 (物理) 为默认。旧版默认是 heuristic 且每次点「压缩」都会写入存档,
                    // 故用一次性迁移标记把旧的隐式默认升级为 presence; 迁移后尊重用户显式选择。
                    var m = localStorage.getItem('nbs_compress_model');
                    var carried = localStorage.getItem('nbs_compress_model_default');
                    if (carried !== 'presence') {
                        try { localStorage.setItem('nbs_compress_model_default', 'presence'); } catch (e) {}
                        if (m === null || m === 'heuristic') return 'presence';
                    }
                    return (m === 'heuristic' || m === 'perceptual' || m === 'presence') ? m : 'presence';
                })(),
                reorder: localStorage.getItem('nbs_compress_reorder') !== '0',
                // 伪延音合并/消除开关 (针对每个引擎独立, 默认关闭: 会导致质量下降)
                pseudoSustain: (function () {
                    var def = { heuristic: false, perceptual: false, presence: false };
                    try {
                        var raw = localStorage.getItem('nbs_compress_pseudo');
                        if (raw) {
                            var o = JSON.parse(raw);
                            if (o && typeof o === 'object') {
                                def.heuristic = o.heuristic === true;
                                def.perceptual = o.perceptual === true;
                                def.presence = o.presence === true;
                            }
                        }
                    } catch (e) {}
                    return def;
                })(),
                lighten: [],   // 减轻处理的轨道 (layer 数组)
                exclude: []    // 不被处理的轨道 (layer 数组)
            };
            function savePseudo() {
                try { localStorage.setItem('nbs_compress_pseudo', JSON.stringify(cfg.pseudoSustain)); } catch (e) {}
            }

            // 弹窗生命周期内的歌曲音符快照: 选轨往返时复用同一引用,
            // 保证 CompressEst 后台预计算缓存能跨往返复用而非误判为换歌重算
            var dialogSrc = state.pianoRoll ? state.pianoRoll.getNotes() : [];
            var ctl = null;    // 压缩弹窗的 { view, promise }

            function layerName(layer) {
                var tr = (typeof findTrackByLayer === 'function') ? findTrackByLayer(layer) : null;
                return (tr && tr.name) ? tr.name : ('Layer ' + (layer + 1));
            }
            function namesOf(arr) {
                if (!arr || arr.length === 0) return i18nText('未选择任何轨道');
                var names = [];
                for (var i = 0; i < arr.length; i++) names.push(layerName(arr[i]));
                return names.join('、');
            }
            // 选轨浮窗里的列表文案: 名称 + 数量
            function pickTextOf(layers) {
                return (layers.length ? namesOf(layers) : i18nText('未选择任何轨道')) + '  (' + layers.length + ')';
            }

            // 实时预估参数 (src 复用外层快照, 供后台 Worker 预计算)
            var estCfg = {
                src: dialogSrc,
                ticksPerBeat: compressResolveTicksPerBeat(),
                reorder: cfg.reorder,
                lighten: cfg.lighten,
                exclude: cfg.exclude,
                pseudoSustain: cfg.pseudoSustain[cfg.model] === true,
                // 优先算当前档位; 去重模式下游标不参与, 优先算 q=0.99 档
                priorityQ: cfg.mode === 'dedupe' ? COMPRESS_DEDUPE_Q : COMPRESS_LEVELS[cfg.qualityIdx].q,
                priorityModel: cfg.model
            };

            // 刷新预估行: 后台预计算命中 → 显示数值; 未算出 → 「正在计算…」占位
            function refreshEstimate() {
                if (!ctl) return;
                // 去重模式固定 q=0.99 (核心在该档只做完全去重, 不进入任何有损引擎)
                var q = cfg.mode === 'dedupe' ? COMPRESS_DEDUPE_Q : COMPRESS_LEVELS[cfg.qualityIdx].q;
                var m = cfg.model;
                var deleted, total, kept;
                if (window.CompressEst) {
                    var est = window.CompressEst.getEstimate(estCfg, q, m);
                    if (est.status !== 'ready') { ctl.view.estText = i18nText('正在计算…'); return; }
                    deleted = est.deleted; total = est.total; kept = est.kept;
                } else {
                    // 无 CompressEst（旧构建产物）: 同步估算降级, 保持原行为
                    var src = dialogSrc;
                    var est2 = window.compressSongEstimate
                        ? window.compressSongEstimate(src, q, { lightenLayers: estCfg.lighten, excludeLayers: estCfg.exclude, model: m, pseudoSustain: cfg.pseudoSustain[m] === true })
                        : { total: src.length, deleted: 0, kept: src.length };
                    deleted = est2.deleted; total = est2.total; kept = est2.kept;
                }
                var pct = total > 0 ? Math.round(deleted / total * 100) : 0;
                ctl.view.estText = i18nText('预计删除') + ' ' + deleted + ' (' + pct + '%)  ·  '
                    + i18nText('保留') + ' ' + kept;
            }

            // 刷新两条轨道选择行的摘要
            function refreshTracks() {
                if (!ctl) return;
                ctl.view.trackSummary.lighten = namesOf(cfg.lighten);
                ctl.view.trackSummary.exclude = namesOf(cfg.exclude);
            }

            // 参数变化可能影响缓存键, 统一交给预计算重跑
            function reprefetch() {
                if (window.CompressEst) window.CompressEst.startPrefetch(estCfg);
                refreshEstimate();
            }

            var handlers = {
                onMode: function (mode) {
                    estCfg.priorityQ = mode === 'dedupe' ? COMPRESS_DEDUPE_Q : COMPRESS_LEVELS[cfg.qualityIdx].q;
                    reprefetch();
                },
                onQuality: function () { refreshEstimate(); },
                onModel: function (model) {
                    estCfg.pseudoSustain = cfg.pseudoSustain[model] === true;
                    estCfg.priorityModel = model;
                    reprefetch();
                },
                onPseudo: function (on) {
                    savePseudo();
                    estCfg.pseudoSustain = on;
                    reprefetch();
                },
                onReorder: function (on) {
                    estCfg.reorder = on;
                    reprefetch();
                },
                onPickTrack: openTrackPicker
            };

            // ===== 选轨: 压缩弹窗让位 -> 画布中点击音轨行多选 -> 浮窗确定/取消 -> 弹窗复出 =====
            function openTrackPicker(kind) {
                var pr = state.pianoRoll;
                if (!pr || typeof pr.setCompressionLayers !== 'function') return;
                // 遮罩会挡住画布里的轨道行, 因此先把弹窗隐起来 (保留状态, 不销毁)
                window.WebNBSVue.dialog.setHidden(ctl.view, true);

                var entry = (kind === 'lighten' ? cfg.lighten : cfg.exclude).slice();
                pr._trackSelectMode = 'compression';
                var prevCb = pr.onTrackSelectChanged;
                pr.setCompressionLayers(entry);      // 高亮回显

                var picker = window.WebNBSVue.dialog.custom({
                    type: 'trackPicker',
                    title: kind === 'lighten' ? i18nText('选择减轻处理的轨道') : i18nText('选择不被处理的轨道'),
                    hint: i18nText('在画布中点击音轨行进行选择/取消，可多选。'),
                    listText: pickTextOf(entry),
                    cancelText: i18nText('取消'),
                    okText: i18nText('确定')
                });
                pr.onTrackSelectChanged = function (layers) { picker.view.listText = pickTextOf(layers); };

                picker.promise.then(function (ok) {
                    pr.onTrackSelectChanged = prevCb || null;
                    pr._trackSelectMode = null;
                    pr.setCompressionLayers([]);     // 清除高亮
                    if (ok) {
                        var picked = pr.getCompressionLayers();
                        if (kind === 'lighten') cfg.lighten = picked; else cfg.exclude = picked;
                        estCfg.lighten = cfg.lighten;
                        estCfg.exclude = cfg.exclude;
                    }
                    refreshTracks();
                    reprefetch();
                    window.WebNBSVue.dialog.setHidden(ctl.view, false);   // 压缩弹窗复出
                });
            }

            var modelHint = i18nText('三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。');
            var hDesc = i18nText('务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。');
            var pDesc = i18nText('感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。');
            var prDesc = i18nText('存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。');

            var levels = [];
            for (var lk = 0; lk < COMPRESS_LEVELS.length; lk++) {
                levels.push({ label: i18nText(COMPRESS_LEVELS[lk].label), q: COMPRESS_LEVELS[lk].q });
            }

            ctl = window.WebNBSVue.dialog.custom({
                type: 'compressSong',
                cfg: cfg,
                levels: levels,
                warnBelow: COMPRESS_WARN_BELOW_IDX,
                estText: i18nText('正在计算…'),
                trackSummary: { lighten: namesOf(cfg.lighten), exclude: namesOf(cfg.exclude) },
                handlers: handlers,
                t: {
                    title: i18nText('歌曲压缩'),
                    icon: 'fa-solid fa-compress',
                    maxWidth: 460,
                    modeTitle: i18nText('压缩方式'),
                    modeDedupe: i18nText('仅删除重复音符'),
                    modeCompress: i18nText('使用压缩算法'),
                    modeDedupeTitle: i18nText('只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。'),
                    modeCompressTitle: i18nText('在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。'),
                    modeHintTitle: i18nText('去重只删除完全重复的音符；压缩按等级删除存在感低的音符。'),
                    modeHintDedupe: i18nText('只删除完全重复的音符，几乎不影响质量。'),
                    modeHintCompress: i18nText('按等级删除存在感低的音符；等级越高，删除越多。'),
                    qualityTitle: i18nText('压缩等级'),
                    warn: i18nText('最强压缩：可能过度删除音符，歌曲听感可能明显受损'),
                    modelTitle: i18nText('算法模型'),
                    modelHint: modelHint + '\n' + hDesc + '\n' + pDesc + '\n' + prDesc,
                    modelHintShort: i18nText('按物理可闻性判断；切换模型只影响删除策略。'),
                    options: [
                        { value: 'heuristic', label: i18nText('务实启发式（快速）'), title: hDesc },
                        { value: 'perceptual', label: i18nText('感知引擎（智能）'), title: pDesc },
                        { value: 'presence', label: i18nText('存在感引擎（物理）'), title: prDesc }
                    ],
                    pseudoLabel: i18nText('合并并消除伪延音'),
                    pseudoTitle: i18nText('将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。'),
                    pseudoHint: i18nText('该开关针对每个引擎分别保存，当前仅作用于所选引擎。'),
                    pseudoHintShort: i18nText('每个引擎独立保存。'),
                    trackLighten: i18nText('减轻处理的轨道'),
                    trackExclude: i18nText('不被处理的轨道'),
                    trackPick: i18nText('选择'),
                    reorderLabel: i18nText('重排序音符'),
                    reorderTitle: i18nText('删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞'),
                    cancel: i18nText('取消'),
                    ok: i18nText('压缩')
                }
            });

            // 后台预计算: 打开弹窗即启动「全模型 × 全档位」估算 (Web Worker),
            // 滑块/模型切换只读缓存; 已算好的档位立即显示数值, 否则显示「正在计算…」
            if (window.CompressEst) {
                window.CompressEst.startPrefetch(estCfg);
                window.CompressEst.setNotify(function () { refreshEstimate(); });
            }
            refreshEstimate();

            ctl.promise.then(function (action) {
                if (action !== 'ok') { resolve(null); return; }
                var idx = cfg.qualityIdx;
                var model = cfg.model;
                localStorage.setItem('nbs_compress_mode', cfg.mode);
                localStorage.setItem('nbs_compress_quality', COMPRESS_LEVELS[idx].label);
                localStorage.setItem('nbs_compress_model', model);
                localStorage.setItem('nbs_compress_reorder', cfg.reorder ? '1' : '0');
                resolve({
                    // 去重模式: 固定 q=0.99, 核心在该档只做完全去重 (不进入任何有损引擎)
                    quality: cfg.mode === 'dedupe' ? COMPRESS_DEDUPE_Q : COMPRESS_LEVELS[idx].q,
                    model: model,
                    reorder: cfg.reorder,
                    pseudoSustain: cfg.pseudoSustain[model] === true,
                    lighten: cfg.mode === 'dedupe' ? [] : cfg.lighten.slice(),
                    exclude: cfg.exclude.slice()
                });
            });
        });
    }

    // ===== 压缩进度弹窗 (Worker 后台执行压缩时显示) =====
    function openCompressProgDlg() {
        return window.WebNBSVue.dialog.progress({
            title: i18nText('正在压缩'),
            icon: 'fa-solid fa-compress',
            maxWidth: 460
        });
    }
    function setCompressProgDlg(dlg, pct) {
        if (!dlg) return;
        dlg.view.progress = Math.max(0, Math.min(100, pct));
    }
    function closeCompressProgDlg(dlg) {
        if (!dlg || !dlg.view) return;
        window.WebNBSVue.dialog.closeRecord(dlg.view);
    }

    function doCompressSong(quality, model, reorder, lightenLayers, excludeLayers, pseudoSustain) {
        if (!state.pianoRoll) return;
        var notes = state.pianoRoll.getNotes();
        if (notes.length < 2) {
            showAppAlert(i18nText('歌曲太短，无法压缩'), { title: '歌曲压缩' });
            return;
        }
        var tpb = compressResolveTicksPerBeat();
        var ctx = {
            ticksPerBeat: tpb,
            reorder: !!reorder,
            pseudoSustain: pseudoSustain === true,
            lightenLayers: lightenLayers || [],
            excludeLayers: excludeLayers || []
        };
        // 在副本上压缩: compressSongCore 会就地改写音符的 layer (每步删除后补洞上移)。
        // 若直接传入 state 中的音符对象, 撤销快照会在"已上移"之后采集, 导致撤销无法还原原始层位。
        var working = notes.map(function (n) {
            return {
                id: n.id, tick: n.tick, layer: n.layer, instrument: n.instrument,
                key: n.key, velocity: n.velocity, pan: n.pan, pitch: n.pitch
            };
        });
        function applyResult(res) {
            if (!res.removed || res.removed.length === 0) {
                showAppAlert(i18nText('未删除任何音符'), { title: '歌曲压缩' });
                return;
            }
            pushUndo(); // 压缩全程仅一次快照; 此时 state 仍为压缩前的原始状态
            N.setDocumentNotes(res.kept);
            updateProgressUI();
            updateNoteCount();
            state.pianoRoll.render();
            if (typeof renderTrackPanel === 'function') renderTrackPanel();
            var msg = '删除 ' + res.removed.length + ' 个音符，保留 ' + res.kept.length + ' 个。';
            if (res.moved > 0) msg += '压缩后上移填补了 ' + res.moved + ' 个音符。';
            // v6.0 存在感引擎: 追加审计摘要 (遵循现有硬编码中文风格)
            var pact = res && res.audit && res.audit.mode;
            if (pact && pact.model === 'presence') {
                var rbf = res.audit.rescued_by_fix || {};
                var ps = res.audit.pseudo_sustain || {};
                var parts = [];
                if (rbf.transient_rescued > 0) parts.push('瞬态保护救回 ' + rbf.transient_rescued + ' 个');
                if (rbf.unmask_rescued > 0) parts.push('解掩蔽救回 ' + rbf.unmask_rescued + ' 个');
                if (ps.merged > 0) parts.push('合并伪延音 ' + ps.merged + ' 组');
                if (parts.length) msg += '\n[' + i18nText('存在感引擎（物理）') + '] ' + parts.join('，') + '。';
            }
            showAppAlert(msg, { title: '歌曲压缩' });
        }
        if (window.CompressEst) {
            // Web Worker 后台执行: UI 零卡顿, 弹窗内显示进度条
            var estCfg = {
                src: working, ticksPerBeat: tpb, reorder: !!reorder,
                pseudoSustain: pseudoSustain === true,
                lighten: lightenLayers || [], exclude: excludeLayers || []
            };
            var progDlg = null;
            window.CompressEst.compress(estCfg, quality, model, function (pct) {
                if (pct >= 100 && !progDlg) return;   // 瞬时完成(缓存复用), 不弹空窗
                if (!progDlg) progDlg = openCompressProgDlg();
                setCompressProgDlg(progDlg, pct);
            }).then(function (res) {
                closeCompressProgDlg(progDlg);
                applyResult(res);
            }, function (err) {
                closeCompressProgDlg(progDlg);
                // compress 已同步执行, reject 即 compressSongCore 真正抛错, 直接提示不重跑。
                showAppAlert(i18nText('压缩失败：') + String((err && err.message) || err), { title: '歌曲压缩' });
            });
        } else {
            // 无 CompressEst（旧构建产物）: 同步执行
            applyResult(window.compressSongCore(working, quality, model, ctx));
        }
    }

    function removeEmptyTracks() {
        if (!state.pianoRoll) return;
        var notes = state.pianoRoll.getNotes();
        var layers = state.song && state.song.layers ? state.song.layers : [];
        if (layers.length === 0) return;

        // 统计每个 layer 的音符数
        var layerNoteCount = {};
        for (var i = 0; i < notes.length; i++) {
            var lyr = notes[i].layer;
            layerNoteCount[lyr] = (layerNoteCount[lyr] || 0) + 1;
        }

        // Keep at least one layer: an empty song still needs an editable track.
        var nonEmptyLayers = [];
        for (var l = 0; l < layers.length; l++) {
            if (layerNoteCount[l]) nonEmptyLayers.push(l);
        }
        if (nonEmptyLayers.length === 0) nonEmptyLayers.push(0);

        var removedCount = layers.length - nonEmptyLayers.length;
        if (removedCount === 0) {
            showAppAlert('没有空轨可清除', {title: '清除空轨'});
            return;
        }

        showAppConfirm('将删除 ' + removedCount + ' 个空轨 (从 ' + layers.length + ' 减到 ' + nonEmptyLayers.length + ')，是否继续？', {title: '清除空轨', icon: 'fa-solid fa-broom'}).then(function(ok) {
            if (!ok) return;

            pushUndo(); // 在修改前记录快照, 保证可撤销

            // 重新映射所有音符的 layer 索引 (压缩到新序号)
            var layerMap = {};
            for (var nl = 0; nl < nonEmptyLayers.length; nl++) {
                layerMap[nonEmptyLayers[nl]] = nl;
            }
            for (var n = 0; n < notes.length; n++) {
                notes[n].layer = layerMap[notes[n].layer];
            }

            // 重排 layers 数组
            var newLayers = [];
            for (var k = 0; k < nonEmptyLayers.length; k++) {
                newLayers.push(layers[nonEmptyLayers[k]]);
            }
            if (state.song) state.song.layers = newLayers;

            // 清除空轨会让所有后续层号前移: 片段轨道的层归属必须按同一映射迁移,
            // 否则再次进入片段模式时 lane 仍指向旧层号, 整轨音符会归错片段
            var removedLayers = [];
            for (var rl = 0; rl < layers.length; rl++) {
                if (nonEmptyLayers.indexOf(rl) < 0) removedLayers.push(rl);
            }
            segmentRemapLayers(layerMap, removedLayers);

            // 同步到 piano roll
            state.pianoRoll.setNotes(notes);
            state.pianoRoll.trackCount = newLayers.length;
            N.syncNotesFromRoll();
            updateProgressUI();
            updateNoteCount();
            state.pianoRoll.render();

            // 更新轨道面板
            if (typeof renderTrackPanel === 'function') renderTrackPanel();
        });
    }

    // ============ 延音填充 ============
    // 用户先框选多个音符, 然后点击"延音填充"
    // 弹窗让用户选择"间隔"参数 (在原音符之间插入多少个空位)
    // 同一行内从选中区间的开始 tick 开始, 按顺序用 "上一个音符的音调和音色" 填充
    // 结尾的最后一个音符会延长 4 个 tick 位置
    function showSustainFillDialog(anchor) {
        if (!state.pianoRoll) return;
        var selected = state.pianoRoll.getSelectedNotes();
        if (!selected || selected.length < 2) {
            // 没有选够多音符, 提示
            showSustainFillAlert(i18nText('请先框选至少 2 个音符，再使用延音填充。'));
            return;
        }
        if (selected.length === 1) {
            showSustainFillAlert('请选择多个音符 (至少 2 个)。\n\n当前只选中了 1 个音符。');
            return;
        }

        // 移除已有弹窗
        var existing = $('sustain-fill-popup');
        if (existing) existing.remove();

        var html = '<div class="popup active" id="sustain-fill-popup">'
            + '<div class="popup-content">'
            + '<div class="settings-header">'
            + '<i class="fa-solid fa-wave-square"></i>'
            + '<h4>延音填充</h4>'
            + '<button class="settings-close-btn" id="sustain-fill-close-x" title="关闭">&times;</button>'
            + '</div>'
            + '<div class="settings-body dlg-body">'
            + '<div class="dlg-hint" title="按行处理选中的多个音符，在每行中从选择区间开始点往后填充；填充的音符使用上一个原音符的音调与音色。">'
            + '<i class="fa-solid fa-circle-info"></i><span>按行补齐选中区间，复用前一个音符的音调与音色</span></div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">延音质量</span>'
            + '<div class="dlg-preset-row" id="sustain-fill-quality">'
            + '<button type="button" class="dlg-preset active" data-quality="max">最大质量</button>'
            + '<button type="button" class="dlg-preset" data-quality="medium">中质量</button>'
            + '<button type="button" class="dlg-preset" data-quality="low">低质量</button>'
            + '<button type="button" class="dlg-preset" data-quality="custom">自定义</button>'
            + '</div>'
            + '<span class="dlg-footnote">中/低质量按当前歌曲速度自动留空，可再手动微调</span>'
            + '</div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">音符间隔</span>'
            + '<div class="dlg-slider-row">'
            + '<input type="range" id="sustain-fill-interval" class="dlg-slider" min="0" max="64" step="1" value="0">'
            + '<input type="number" id="sustain-fill-interval-num" class="dlg-input dlg-num" min="0" max="512" step="1" value="0">'
            + '<span class="dlg-unit">空位</span>'
            + '</div>'
            + '<div class="dlg-preset-row" id="sustain-fill-presets"></div>'
            + '<span class="dlg-footnote">0 = 紧贴，数值越大越稀疏</span>'
            + '</div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">延音间隔</span>'
            + '<div class="dlg-slider-row">'
            + '<input type="range" id="sustain-fill-gap" class="dlg-slider" min="0" max="64" step="1" value="0">'
            + '<input type="number" id="sustain-fill-gap-num" class="dlg-input dlg-num" min="0" max="512" step="1" value="0">'
            + '<span class="dlg-unit">空位</span>'
            + '</div>'
            + '<span class="dlg-footnote">上一段延音末尾到下一个音符的空位</span>'
            + '</div>'
            + '<div class="dlg-field">'
            + '<span class="dlg-label">带音量延音</span>'
            + '<div class="dlg-preset-row" id="sustain-fill-volmode">'
            + '<button type="button" class="dlg-preset active" data-volmode="off">无</button>'
            + '<button type="button" class="dlg-preset" data-volmode="custom">自定义淡出</button>'
            + '<button type="button" class="dlg-preset" data-volmode="timbre">使用音色数据</button>'
            + '</div>'
            + '<div id="sustain-fill-custom-wrap" style="display:none;">'
            + '<div class="dlg-slider-row">'
            + '<span class="dlg-sublabel">最小音量</span>'
            + '<input type="range" id="sustain-fill-minvel" class="dlg-slider" min="0" max="100" step="1" value="30">'
            + '<span class="dlg-slider-value" id="sustain-fill-minvel-value">30%</span>'
            + '</div>'
            + '<div class="dlg-preset-row" id="sustain-fill-ease">'
            + '<button type="button" class="dlg-preset active" data-ease="linear">线性</button>'
            + '<button type="button" class="dlg-preset" data-ease="easeIn">缓入</button>'
            + '<button type="button" class="dlg-preset" data-ease="easeOut">缓出</button>'
            + '<button type="button" class="dlg-preset" data-ease="quadIn">二次缓入</button>'
            + '<button type="button" class="dlg-preset" data-ease="quadOut">二次缓出</button>'
            + '</div>'
            + '</div>'
            + '<span class="dlg-footnote">音色数据：按 NBS 音色反推 MIDI 包络</span>'
            + '</div>'
            + '<div class="dlg-meter" id="sustain-fill-meter"></div>'
            + '</div>'
            + '<div class="popup-actions">'
            + '<button class="popup-btn popup-btn-cancel" id="sustain-cancel-btn">取消</button>'
            + '<button class="popup-btn popup-btn-primary" id="sustain-ok-btn">应用</button>'
            + '</div>'
            + '</div>'
            + '</div>';

        var wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        document.body.appendChild(wrapper);
        // 从音符右键「功能」子菜单触发: 改为鼠标处悬浮小窗 (无遮罩, 只能取消/确定)
        if (anchor && N.floatPopupContent) N.floatPopupContent(wrapper, anchor);

        var intervalInput = wrapper.querySelector('#sustain-fill-interval');
        var intervalNum = wrapper.querySelector('#sustain-fill-interval-num');
        var gapInput = wrapper.querySelector('#sustain-fill-gap');
        var gapNum = wrapper.querySelector('#sustain-fill-gap-num');
        var volumeMode = 'off';
        var easeType = 'linear';
        var volModeRow = wrapper.querySelector('#sustain-fill-volmode');
        var customWrap = wrapper.querySelector('#sustain-fill-custom-wrap');
        var easeRow = wrapper.querySelector('#sustain-fill-ease');
        var minVelInput = wrapper.querySelector('#sustain-fill-minvel');
        var minVelValue = wrapper.querySelector('#sustain-fill-minvel-value');
        var meter = wrapper.querySelector('#sustain-fill-meter');
        var presetRow = wrapper.querySelector('#sustain-fill-presets');
        var qualityRow = wrapper.querySelector('#sustain-fill-quality');
        var quality = 'max';

        // 延音质量: 中/低质量按当前速度换算留空 tick, 自定义则沿用用户手填的间隔
        function setQuality(q) {
            quality = (q === 'medium' || q === 'low') ? q : (q === 'custom' ? 'custom' : 'max');
            if (qualityRow) {
                var qbs = qualityRow.querySelectorAll('.dlg-preset');
                for (var qi = 0; qi < qbs.length; qi++) {
                    qbs[qi].classList.toggle('active', qbs[qi].getAttribute('data-quality') === quality);
                }
            }
            if (quality !== 'custom') {
                var gapTicks = (typeof N.sustainGapTicks === 'function')
                    ? N.sustainGapTicks(quality, state.tempo) : 0;
                var maxInterval = parseInt(intervalInput.max, 10) || 64;
                intervalInput.value = String(Math.min(gapTicks, maxInterval));
                intervalNum.value = String(gapTicks);
                renderFillPreview();
            }
        }
        if (qualityRow) {
            var qbsAll = qualityRow.querySelectorAll('.dlg-preset');
            for (var qi2 = 0; qi2 < qbsAll.length; qi2++) {
                qbsAll[qi2].addEventListener('click', function() {
                    setQuality(this.getAttribute('data-quality'));
                });
            }
        }

        // 空位太多时省略成文字, 避免预览撑宽弹窗
        function appendGaps(count, keepClass) {
            if (count >= 4) {
                var more = document.createElement('span');
                more.className = 'm-gap-more';
                more.textContent = '+' + count;
                meter.appendChild(more);
                return;
            }
            for (var i = 0; i < count; i++) {
                var gap = document.createElement('span');
                gap.className = 'm-gap' + (keepClass ? ' m-gap-keep' : '');
                meter.appendChild(gap);
            }
        }

        function renderFillPreview() {
            var v = parseInt(intervalInput.value, 10) || 0;
            var keep = parseInt(gapInput.value, 10) || 0;
            var dim = volumeMode !== 'off';
            meter.innerHTML = '';
            for (var i = 0; i < 3; i++) {
                var note = document.createElement('span');
                note.className = 'm-note' + (i % 2 === 1 ? ' m-alt' : '');
                meter.appendChild(note);
                // 填充部分: 带音量时越靠后越透明
                var shown = Math.min(v, 3);
                for (var g = 0; g < shown; g++) {
                    var fill = document.createElement('span');
                    fill.className = 'm-gap';
                    if (dim) fill.style.opacity = String(1 - (g + 1) / (shown + 1));
                    meter.appendChild(fill);
                }
                if (v >= 4) appendGaps(v);
                appendGaps(keep, true);
            }
            var last = document.createElement('span');
            last.className = 'm-note';
            meter.appendChild(last);
            var presets = presetRow.querySelectorAll('.dlg-preset');
            for (var j = 0; j < presets.length; j++) {
                presets[j].classList.toggle('active', parseInt(presets[j].getAttribute('data-value'), 10) === v);
            }
        }

        function syncPair(rangeEl, numEl) {
            rangeEl.addEventListener('input', function() {
                numEl.value = rangeEl.value;
                // 手动改音符间隔即进入自定义质量, 不再被速度换算覆盖
                if (rangeEl === intervalInput) setQuality('custom');
                renderFillPreview();
            });
            numEl.addEventListener('input', function() {
                var v = parseInt(numEl.value, 10);
                if (isNaN(v) || v < 0) v = 0;
                if (v > 512) v = 512;
                rangeEl.value = String(Math.min(v, parseInt(rangeEl.max, 10)));
                if (numEl === intervalNum) setQuality('custom');
                renderFillPreview();
            });
        }
        syncPair(intervalInput, intervalNum);
        syncPair(gapInput, gapNum);

        // 带音量延音模式: 无 / 自定义淡出 / 使用音色数据
        if (volModeRow) {
            var vmb = volModeRow.querySelectorAll('.dlg-preset');
            for (var vm = 0; vm < vmb.length; vm++) {
                vmb[vm].addEventListener('click', function() {
                    var mode = this.getAttribute('data-volmode') || 'off';
                    volumeMode = (mode === 'custom' || mode === 'timbre') ? mode : 'off';
                    for (var q = 0; q < vmb.length; q++) vmb[q].classList.toggle('active', vmb[q] === this);
                    if (customWrap) customWrap.style.display = volumeMode === 'custom' ? '' : 'none';
                    renderFillPreview();
                });
            }
        }
        if (easeRow) {
            var ebs = easeRow.querySelectorAll('.dlg-preset');
            for (var eb = 0; eb < ebs.length; eb++) {
                ebs[eb].addEventListener('click', function() {
                    easeType = this.getAttribute('data-ease') || 'linear';
                    for (var q2 = 0; q2 < ebs.length; q2++) ebs[q2].classList.toggle('active', ebs[q2] === this);
                });
            }
        }
        minVelInput.addEventListener('input', function() {
            minVelValue.textContent = minVelInput.value + '%';
            renderFillPreview();
        });

        var fillPresets = [0, 1, 2, 3, 4];
        for (var pi = 0; pi < fillPresets.length; pi++) {
            (function(v) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'dlg-preset';
                btn.setAttribute('data-value', String(v));
                btn.textContent = v === 0 ? '紧贴' : ('留空 ' + v);
                btn.addEventListener('click', function() {
                    intervalInput.value = String(v);
                    intervalNum.value = String(v);
                    // 选用具体留空数视为自定义间隔
                    setQuality('custom');
                    renderFillPreview();
                });
                presetRow.appendChild(btn);
            })(fillPresets[pi]);
        }
        renderFillPreview();

        function close() {
            var popup = $('sustain-fill-popup');
            if (popup) popup.remove();
        }

        wrapper.querySelector('#sustain-fill-close-x').addEventListener('click', close);
        wrapper.querySelector('#sustain-cancel-btn').addEventListener('click', close);
        wrapper.querySelector('#sustain-ok-btn').addEventListener('click', function() {
            var interval = parseInt(intervalNum.value, 10);
            var gap = parseInt(gapNum.value, 10);
            if (isNaN(interval) || interval < 0) interval = 0;
            if (interval > 512) interval = 512;
            if (isNaN(gap) || gap < 0) gap = 0;
            if (gap > 512) gap = 512;
            applySustainFill({
                interval: interval,
                gap: gap,
                volumeMode: volumeMode,
                ease: easeType,
                minVelocity: parseInt(minVelInput.value, 10) || 0
            });
            close();
        });

        // 点击遮罩关闭
        wrapper.addEventListener('click', function(e) {
            if (e.target === wrapper.firstElementChild || e.target === wrapper) {
                close();
            }
        });
    }

    // ---- 导出 ----
    N.showCompressSongDialog = showCompressSongDialog;
    N.openCompressProgDlg = openCompressProgDlg;
    N.setCompressProgDlg = setCompressProgDlg;
    N.closeCompressProgDlg = closeCompressProgDlg;
    N.doCompressSong = doCompressSong;
    N.removeEmptyTracks = removeEmptyTracks;
    N.showSustainFillDialog = showSustainFillDialog;
})(window.WebNBS);
