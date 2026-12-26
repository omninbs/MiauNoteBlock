/* 03-segment-model.js — MiauNoteBlock 功能模块
   来源: 原 main.js L1113-L1515; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    var SEG_DEFAULT_LANE_H = N.SEG_DEFAULT_LANE_H;
    function splitSegmentByRanges() { return N.splitSegmentByRanges.apply(this, arguments); }


    // 片段轨道预设色板 (FL Studio 风格: 高饱和、彼此区分度高)
    var SEG_LANE_COLORS = [
        '#e94b5a', '#f0a03c', '#e8d44d', '#7ac74f', '#38c9b0',
        '#4fc3f7', '#5b8def', '#a06be0', '#e06bd2', '#8d9aa5'
    ];

    // 取有效轨道颜色: 非法/缺失时按轨道序号循环分配预设色
    function laneColorAt(ln, idx) {
        var c = ln && ln.color;
        if (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)) return c;
        return SEG_LANE_COLORS[idx % SEG_LANE_COLORS.length];
    }

    // 给每条 NBS 轨道分配唯一标识: 片段轨道据 uid 定位自己的 NBS 轨道,
    // 即使 NBS 轨道被上移/下移/拖拽排序, 层号变化也不会丢失归属。
    function ensureLayerUids() {
        var layers = (state.song && state.song.layers) ? state.song.layers : null;
        if (!Array.isArray(layers)) return;
        if (typeof state._layerUidSeq !== 'number') state._layerUidSeq = 0;
        var used = {};
        for (var i = 0; i < layers.length; i++) {
            if (layers[i] && layers[i].uid) used[layers[i].uid] = true;
        }
        for (var j = 0; j < layers.length; j++) {
            var l = layers[j];
            if (!l) continue;
            if (l.uid && used[l.uid]) continue;
            var uid;
            do {
                uid = 'ly_' + Date.now().toString(36) + '_' + (++state._layerUidSeq);
            } while (used[uid]);
            l.uid = uid;
            used[uid] = true;
        }
    }

    // 按 uid 解析片段轨道当前对应的 NBS 层号 (返回升序数组)
    function segmentResolveLayerUids(lane) {
        if (!lane || !Array.isArray(lane.layerUids) || !lane.layerUids.length) return null;
        var layers = (state.song && state.song.layers) || [];
        var out = [];
        for (var i = 0; i < lane.layerUids.length; i++) {
            for (var j = 0; j < layers.length; j++) {
                if (layers[j] && layers[j].uid === lane.layerUids[i]) {
                    if (out.indexOf(j) < 0) out.push(j);
                    break;
                }
            }
        }
        out.sort(function(a, b) { return a - b; });
        return out.length ? out : null;
    }

    // 取片段轨道当前拥有的 NBS 层号 (升序、去重、过滤越界)。
    // 优先级: uid 解析 → layerKeys/layerKey → 该轨道片段音符用到的层 → MIDI 通道兜底。
    // laneIdx 用于没有显式归属的旧工程: 从该轨道片段音符推断归属层。
    function segmentLaneOwnedLayers(lane, laneIdx) {
        var layers = (state.song && Array.isArray(state.song.layers)) ? state.song.layers : [];
        var total = layers.length;
        if (!lane || lane.special || !total) return [];
        var raw = segmentResolveLayerUids(lane);
        if (!raw) {
            if (Array.isArray(lane.layerKeys) && lane.layerKeys.length) raw = lane.layerKeys.slice();
            else if (isFinite(lane.layerKey)) raw = [lane.layerKey];
        }
        // 归属已被显式清空 (轨道删光/移走) 时不能再用片段旧音符反推归属
        if ((!raw || !raw.length) && lane._ownCleared) return [];
        if (!raw && laneIdx !== undefined) {
            var segs = state.segments || [];
            raw = [];
            for (var s = 0; s < segs.length; s++) {
                if (segs[s].lane !== laneIdx) continue;
                var sn = segs[s].notes || [];
                for (var n = 0; n < sn.length; n++) {
                    if (isFinite(sn[n].layer)) raw.push(sn[n].layer);
                }
            }
            if (!raw.length && lane.channel !== undefined && state.layerChannelMap) {
                for (var cl = 0; cl < total; cl++) {
                    if (state.layerChannelMap[cl] === lane.channel) raw.push(cl);
                }
            }
        }
        if (!raw || !raw.length) return [];
        var out = [];
        for (var i = 0; i < raw.length; i++) {
            var L = Number(raw[i]);
            if (!isFinite(L) || L < 0 || L >= total) continue;
            if (out.indexOf(L) < 0) out.push(L);
        }
        out.sort(function(a, b) { return a - b; });
        return out;
    }

    // 同步写入 lane 的层归属字段 (layerKeys / layerKey / layerUids 保持一致)
    function setLaneOwnershipFields(lane, list, layers) {
        if (!lane) return;
        var uniq = [];
        for (var i = 0; i < list.length; i++) {
            var L = Number(list[i]);
            if (isFinite(L) && L >= 0 && L < layers.length && uniq.indexOf(L) < 0) uniq.push(L);
        }
        uniq.sort(function(a, b) { return a - b; });
        if (!uniq.length) {
            delete lane.layerKey;
            delete lane.layerKeys;
            delete lane.layerUids;
            lane._ownCleared = true;
            return;
        }
        delete lane._ownCleared;
        lane.layerKeys = uniq.slice();
        lane.layerKey = uniq[0];
        var uids = [];
        for (var j = 0; j < uniq.length; j++) {
            var lay = layers[uniq[j]];
            if (lay && lay.uid) uids.push(lay.uid);
        }
        if (uids.length) lane.layerUids = uids;
        else delete lane.layerUids;
    }

    // 层号 -> 所属片段轨道下标 (按轨道顺序, 先声明者优先)
    function segmentLayerOwnerMap() {
        var lanes = state.segmentLanes || [];
        var map = {};
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln || ln.special) continue;
            var idxs = segmentLaneOwnedLayers(ln, i);
            for (var k = 0; k < idxs.length; k++) {
                if (map[idxs[k]] === undefined) map[idxs[k]] = i;
            }
        }
        return map;
    }

    // 某条 NBS 轨道当前属于哪条片段轨道 (-1 = 无归属)
    function segmentLaneOfLayer(layer) {
        var map = segmentLayerOwnerMap();
        return map[layer] === undefined ? -1 : map[layer];
    }

    // 按期望顺序重排 NBS 层 (order = 旧层号数组, 长度与 layers 相同)。
    // 同步迁移音符、片段音符、轨道层归属与独奏/选中层列表。
    function segmentPermuteLayers(order) {
        var layers = (state.song && Array.isArray(state.song.layers)) ? state.song.layers : null;
        if (!layers || !order || order.length !== layers.length) return false;
        var same = true;
        for (var i = 0; i < order.length; i++) { if (order[i] !== i) { same = false; break; } }
        if (same) return false;
        var newLayers = [];
        var map = {};
        var used = {};
        for (var j = 0; j < order.length; j++) {
            var oldIdx = order[j];
            if (oldIdx < 0 || oldIdx >= layers.length || used[oldIdx]) return false;
            used[oldIdx] = true;
            newLayers.push(layers[oldIdx]);
            map[oldIdx] = j;
        }
        state.song.layers = newLayers;
        var notes = state.notes || [];
        for (var n = 0; n < notes.length; n++) {
            var nl = map[notes[n].layer];
            if (nl !== undefined) notes[n].layer = nl;
        }
        segmentRemapLayers(map, []);
        if (N.setDocumentNotes) N.setDocumentNotes(notes);
        if (state.pianoRoll) state.pianoRoll.trackCount = newLayers.length;
        return true;
    }

    // 把某条 NBS 轨道从原片段轨道移交给目标片段轨道 (层号不变时使用)
    function segmentAssignLayerToLane(layer, targetIdx) {
        var layers = (state.song && state.song.layers) || [];
        var lanes = state.segmentLanes || [];
        var target = lanes[targetIdx];
        if (!target || target.special) return false;
        ensureLayerUids();
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln || ln.special) continue;
            var own = segmentLaneOwnedLayers(ln, i).filter(function(v) { return v !== layer; });
            if (i === targetIdx) own.push(layer);
            setLaneOwnershipFields(ln, own, layers);
        }
        return true;
    }

    // 从所有片段轨道中移除某条 NBS 轨道 (删除轨道时用)
    function segmentRemoveLayerFromLanes(layer) {
        var layers = (state.song && state.song.layers) || [];
        var lanes = state.segmentLanes || [];
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln || ln.special) continue;
            var own = segmentLaneOwnedLayers(ln, i).filter(function(v) { return v !== layer; });
            setLaneOwnershipFields(ln, own, layers);
        }
    }

    // 删除没有任何 NBS 轨道的普通片段轨道, 并移除其片段
    function segmentCleanupEmptyLanes() {
        var lanes = state.segmentLanes || [];
        if (!lanes.length) return false;
        var layers = (state.song && state.song.layers) || [];
        var removed = false;
        var keep = [];
        var map = {};
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln.special) {
                var owned = segmentLaneOwnedLayers(ln, i);
                if (!owned.length) { removed = true; continue; }
            }
            map[i] = keep.length;
            keep.push(ln);
        }
        if (!removed) return false;
        state.segmentLanes = keep;
        var segs = state.segments || [];
        var keptSegs = [];
        for (var s = 0; s < segs.length; s++) {
            var nli = map[segs[s].lane];
            if (nli === undefined) continue;
            segs[s].lane = nli;
            keptSegs.push(segs[s]);
        }
        state.segments = keptSegs;
        if (state.pianoRoll && Array.isArray(state.pianoRoll.segmentSelectedIds)) {
            state.pianoRoll.segmentSelectedIds = state.pianoRoll.segmentSelectedIds.filter(function(id) {
                for (var q = 0; q < keptSegs.length; q++) if (keptSegs[q].id === id) return true;
                return false;
            });
            if (!state.pianoRoll.segmentSelectedIds.length) state.pianoRoll.segmentSelectedId = null;
        }
        return true;
    }

    // 新建一条片段轨道归属某条 NBS 轨道; 插在普通片段轨道末尾 (特殊轨道之前)
    function segmentAppendLaneForLayer(layer) {
        if (!Array.isArray(state.segmentLanes)) state.segmentLanes = [];
        var lanes = state.segmentLanes;
        var layers = (state.song && Array.isArray(state.song.layers)) ? state.song.layers : [];
        var insertAt = 0;
        while (insertAt < lanes.length && lanes[insertAt] && !lanes[insertAt].special) insertAt++;
        var nextId = 1;
        for (var i = 0; i < lanes.length; i++) {
            if (lanes[i] && isFinite(lanes[i].id) && lanes[i].id >= nextId) nextId = lanes[i].id + 1;
        }
        var tr = (typeof N.i18nText === 'function') ? N.i18nText : function(s) { return s; };
        var ln = {
            id: nextId,
            name: tr('轨道') + ' ' + (insertAt + 1),
            muted: false, solo: false, volume: 100,
            height: SEG_DEFAULT_LANE_H,
            color: laneColorAt(null, insertAt)
        };
        setLaneOwnershipFields(ln, [layer], layers);
        lanes.splice(insertAt, 0, ln);
        return insertAt;
    }

    // 归一化片段轨道与 NBS 轨道的关系:
    //   1. 每条普通片段轨道至少拥有一条 NBS 轨道;
    //   2. 同一片段轨道的 NBS 轨道连续排列, 不同片段轨道按顺序分组;
    //   3. 没有 NBS 轨道的片段轨道连同其片段一起删除;
    //   4. 没有归属的 NBS 轨道归入新片段轨道 (旧工程默认单轨则并入唯一轨道)。
    function segmentNormalizeLanes() {
        var layers = (state.song && Array.isArray(state.song.layers)) ? state.song.layers : null;
        if (!layers || !layers.length) return false;
        if (!Array.isArray(state.segmentLanes)) state.segmentLanes = [];
        if (!state.segmentLanes.length) {
            state.segmentLanes.push({
                id: 1, muted: false, solo: false, volume: 100, height: SEG_DEFAULT_LANE_H
            });
        }
        ensureLayerUids();
        var lanes = state.segmentLanes;
        var total = layers.length;

        // 快速路径: 所有普通轨道都有显式归属且每层都有唯一归属并已按轨道顺序连续分组
        var explicitAll = true;
        for (var fi = 0; fi < lanes.length; fi++) {
            var fl = lanes[fi];
            if (!fl || fl.special) continue;
            if (!(segmentResolveLayerUids(fl) || (Array.isArray(fl.layerKeys) && fl.layerKeys.length)
                    || isFinite(fl.layerKey))) { explicitAll = false; break; }
        }
        if (explicitAll) {
            var quickOwner = {};
            var ok = true;
            for (var qi = 0; qi < lanes.length && ok; qi++) {
                var qln = lanes[qi];
                if (!qln || qln.special) continue;
                var qlist = segmentLaneOwnedLayers(qln, qi);
                if (!qlist.length) { ok = false; break; }
                for (var qk = 0; qk < qlist.length; qk++) {
                    if (quickOwner[qlist[qk]] !== undefined) { ok = false; break; }
                    quickOwner[qlist[qk]] = qi;
                }
            }
            if (ok) {
                var prev = -1, closed = {};
                for (var L = 0; L < total; L++) {
                    var lo = quickOwner[L];
                    if (lo === undefined) { ok = false; break; }
                    if (lo !== prev) {
                        if (prev >= 0) closed[prev] = true;
                        if (closed[lo] || lo < prev) { ok = false; break; }
                        prev = lo;
                    }
                }
            }
            if (ok) return false;
        }

        // 完整归一化: 以轨道对象为键追踪归属, 避免删除/新增时下标错位
        var infos = [];   // { obj, owned: [旧层号], isNew: bool }
        var claimed = {};
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln || ln.special) continue;
            var list = segmentLaneOwnedLayers(ln, i);
            var uniq = [];
            for (var u = 0; u < list.length; u++) {
                var lu = list[u];
                if (claimed[lu] === undefined) { claimed[lu] = true; uniq.push(lu); }
            }
            infos.push({ obj: ln, owned: uniq, isNew: false });
        }
        // 位于已有归属层之间的空层并回相邻片段轨道 (避免为夹缝空层凭空新建轨道);
        // 位于所有已归属层之后的层视为新增 NBS 轨道, 走新片段轨道流程
        var maxOwnedLayer = -1;
        for (var mo = 0; mo < infos.length; mo++) {
            for (var mi = 0; mi < infos[mo].owned.length; mi++) {
                if (infos[mo].owned[mi] > maxOwnedLayer) maxOwnedLayer = infos[mo].owned[mi];
            }
        }
        if (maxOwnedLayer >= 0) {
            for (var gapL = 0; gapL <= maxOwnedLayer; gapL++) {
                if (claimed[gapL] !== undefined) continue;
                // 找最近的已有归属层所属轨道 (优先上方, 其次下方)
                var bestInfo = null, bestDist = Infinity;
                for (var bi = 0; bi < infos.length; bi++) {
                    for (var bl = 0; bl < infos[bi].owned.length; bl++) {
                        var oL = infos[bi].owned[bl];
                        var dist = Math.abs(oL - gapL);
                        if (dist < bestDist) { bestDist = dist; bestInfo = infos[bi]; }
                    }
                }
                if (bestInfo) {
                    bestInfo.owned.push(gapL);
                    claimed[gapL] = true;
                }
            }
        }
        // 未归属的层
        var unowned = [];
        for (var x = 0; x < total; x++) if (claimed[x] === undefined) unowned.push(x);
        if (unowned.length) {
            if (infos.length === 1 && !infos[0].owned.length) {
                infos[0].owned = unowned.slice();
                for (var uu = 0; uu < unowned.length; uu++) claimed[unowned[uu]] = true;
                unowned = [];
            } else {
                // 连续未归属层合并为一条新片段轨道, 追加在普通轨道末尾
                var runs = [];
                for (var ur = 0; ur < unowned.length; ur++) {
                    var lastRun = runs[runs.length - 1];
                    if (lastRun && unowned[ur] === lastRun[lastRun.length - 1] + 1) lastRun.push(unowned[ur]);
                    else runs.push([unowned[ur]]);
                }
                var nextId = 1;
                for (var ni = 0; ni < lanes.length; ni++) {
                    if (lanes[ni] && isFinite(lanes[ni].id) && lanes[ni].id >= nextId) nextId = lanes[ni].id + 1;
                }
                var normalCount = 0;
                while (normalCount < lanes.length && lanes[normalCount] && !lanes[normalCount].special) normalCount++;
                for (var rr = 0; rr < runs.length; rr++) {
                    var newLn = {
                        id: nextId++,
                        name: '轨道 ' + (normalCount + rr + 1),
                        muted: false, solo: false, volume: 100,
                        height: SEG_DEFAULT_LANE_H,
                        color: laneColorAt(null, normalCount + rr)
                    };
                    infos.push({ obj: newLn, owned: runs[rr].slice(), isNew: true, insertAt: normalCount + rr });
                }
            }
        }
        // 旧工程里没有显式字段的空轨道可保留其音符推断; 显式清空的轨道已被过滤
        // 移除没有层的旧轨道
        var removedLane = false;
        var keptInfos = [];
        for (var ki = 0; ki < infos.length; ki++) {
            if (!infos[ki].isNew && !infos[ki].owned.length) { removedLane = true; continue; }
            keptInfos.push(infos[ki]);
        }
        // 组装最终 lanes (普通轨道按 infos 顺序, 特殊轨道原样保留在尾部)
        var finalLanes = [];
        for (var k3 = 0; k3 < keptInfos.length; k3++) {
            finalLanes.push(keptInfos[k3].obj);
        }
        for (var sp = 0; sp < lanes.length; sp++) {
            if (lanes[sp] && lanes[sp].special) finalLanes.push(lanes[sp]);
        }
        var oldLanes = lanes;
        state.segmentLanes = finalLanes;
        // 片段迁移: 指向被移除轨道的片段一并删除; 其余更新 lane 下标
        var oldSegs = state.segments || [];
        var keptSegs = [];
        for (var sg = 0; sg < oldSegs.length; sg++) {
            var segObj = oldSegs[sg];
            var oldLnObj = oldLanes[segObj.lane];
            var newIdx = finalLanes.indexOf(oldLnObj);
            if (oldLnObj && oldLnObj.special) { segObj.lane = 0; keptSegs.push(segObj); continue; }
            if (newIdx < 0) continue;
            segObj.lane = newIdx;
            keptSegs.push(segObj);
        }
        state.segments = keptSegs;
        // 期望层顺序: 按最终轨道顺序拼接各自拥有的层
        var desired = [];
        for (var ord = 0; ord < finalLanes.length; ord++) {
            var fLaneObj = finalLanes[ord];
            if (fLaneObj.special) continue;
            var info = null;
            for (var ib = 0; ib < keptInfos.length; ib++) {
                if (keptInfos[ib].obj === fLaneObj) { info = keptInfos[ib]; break; }
            }
            if (!info) continue;
            info.owned.sort(function(a, b) { return a - b; });
            for (var oi = 0; oi < info.owned.length; oi++) desired.push(info.owned[oi]);
        }
        var permuted = false;
        var pos = {};
        if (desired.length === total) {
            for (var p = 0; p < desired.length; p++) pos[desired[p]] = p;
            permuted = segmentPermuteLayers(desired);
        }
        // 将归属字段写回每条轨道 (使用新层号)
        for (var wl = 0; wl < finalLanes.length; wl++) {
            var wln = finalLanes[wl];
            if (!wln || wln.special) continue;
            var winfo = null;
            for (var wb = 0; wb < keptInfos.length; wb++) {
                if (keptInfos[wb].obj === wln) { winfo = keptInfos[wb]; break; }
            }
            if (!winfo) continue;
            var newOwned = [];
            for (var wo = 0; wo < winfo.owned.length; wo++) {
                var oldL = winfo.owned[wo];
                newOwned.push(pos[oldL] !== undefined ? pos[oldL] : oldL);
            }
            setLaneOwnershipFields(wln, newOwned, state.song.layers);
        }
        // 特殊轨道的段 (如有) 清理/修正: 上面已被处理
        // 让已删除片段的选中状态失效
        if (state.pianoRoll && Array.isArray(state.pianoRoll.segmentSelectedIds)) {
            state.pianoRoll.segmentSelectedIds = state.pianoRoll.segmentSelectedIds.filter(function(id) {
                for (var ks = 0; ks < keptSegs.length; ks++) if (keptSegs[ks].id === id) return true;
                return false;
            });
            if (!state.pianoRoll.segmentSelectedIds.length) state.pianoRoll.segmentSelectedId = null;
        }
        state._segmentsEdited = state._segmentsEdited || permuted || removedLane;
        return true;
    }

    // 层号 -> 所属片段轨道颜色 (供 NBS 音轨栏小圆点使用)
    function buildNbsLayerColorMap() {
        ensureLayerUids();
        var lanes = state.segmentLanes || [];
        var map = {};
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln || ln.special) continue;
            var color = (typeof ln.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(ln.color))
                ? ln.color : laneColorAt(ln, i);
            if (!color) continue;
            var idxs = segmentLaneOwnedLayers(ln, i);
            for (var k = 0; k < idxs.length; k++) {
                if (map[idxs[k]] === undefined) map[idxs[k]] = color;
            }
        }
        return map;
    }

    function segmentEnsureLanes() {
        if (!Array.isArray(state.segmentLanes)) state.segmentLanes = [];
        if (state.segmentLanes.length === 0) {
            state.segmentLanes.push({
                id: 1, muted: false, solo: false, volume: 100, height: SEG_DEFAULT_LANE_H
            });
        }
        for (var i = 0; i < state.segmentLanes.length; i++) {
            var ln = state.segmentLanes[i];
            if (!ln.id) ln.id = i + 1;
            if (typeof ln.muted !== 'boolean') ln.muted = false;
            if (typeof ln.solo !== 'boolean') ln.solo = false;
            if (!isFinite(ln.volume)) ln.volume = 100;
            if (!isFinite(ln.height) || ln.height < 24) ln.height = SEG_DEFAULT_LANE_H;
            ln.color = laneColorAt(ln, i);
        }
        segmentSyncSpecialLanes();
    }

    // 把歌词/音频特殊轨道同步进片段 lanes (幂等, 可频繁调用):
    //   - state.lyricLanes / state.audioLanes 的每条轨道各对应一条 special lane,
    //     缺失则追加到数组尾部 (普通 lane 之后);
    //   - special 指向的源轨道已删除时, 对应 special lane 同步移除
    //     (并重排 segments 的 lane 索引, 保证普通片段不错位);
    //   - special lane 不承载片段音符: notes 恒为空数组, 合成回工程时被完全跳过。
    function segmentSyncSpecialLanes() {
        var lanes = state.segmentLanes;
        var nextId = 1;
        for (var i = 0; i < lanes.length; i++) {
            if (isFinite(lanes[i].id) && lanes[i].id >= nextId) nextId = lanes[i].id + 1;
        }
        function hasSpecial(kind, laneId) {
            for (var k = 0; k < lanes.length; k++) {
                var sp = lanes[k].special;
                if (sp && sp.kind === kind && sp.laneId === laneId) return true;
            }
            return false;
        }

        // 追加缺失的特殊轨道 (先歌词后音频, 各自排在尾部)
        for (var pass = 0; pass < 2; pass++) {
            var kind = pass === 0 ? 'lyric' : 'audio';
            var srcLanes = pass === 0 ? (state.lyricLanes || []) : (state.audioLanes || []);
            for (var j = 0; j < srcLanes.length; j++) {
                var src = srcLanes[j];
                if (!src || src.id === undefined || src.id === null) continue;
                if (hasSpecial(kind, src.id)) continue;
                lanes.push({
                    id: nextId++,
                    name: src.name || '',
                    muted: false, solo: false, volume: 100,
                    height: 48, notes: [],
                    special: { kind: kind, laneId: src.id }
                });
            }
        }

        // 反向清理: 收集仍存活的 lyricLane/audioLane id, 移除已悬空的 special lane
        var aliveIds = { lyric: {}, audio: {} };
        var srcLists = { lyric: state.lyricLanes || [], audio: state.audioLanes || [] };
        for (var kind2 in srcLists) {
            if (!srcLists.hasOwnProperty(kind2)) continue;
            for (var q = 0; q < srcLists[kind2].length; q++) {
                var sl = srcLists[kind2][q];
                if (sl && sl.id !== undefined && sl.id !== null) aliveIds[kind2][sl.id] = true;
            }
        }
        var keep = [], idxMap = {}, removed = false;
        for (var m = 0; m < lanes.length; m++) {
            var sp2 = lanes[m].special;
            if (sp2 && !aliveIds[sp2.kind][sp2.laneId]) { removed = true; continue; }
            idxMap[m] = keep.length;
            keep.push(lanes[m]);
        }
        if (removed) {
            state.segmentLanes = keep;
            var segs = state.segments || [];
            for (var s = 0; s < segs.length; s++) {
                if (idxMap[segs[s].lane] !== undefined) segs[s].lane = idxMap[segs[s].lane];
            }
        }
    }

    // 确保最下方始终保留一条「空轨道」, 方便用户继续向下拖入新轨道
    // (只检查最后一条 lane 是否被占用; 中间的空轨道保留不动)
    function segmentEnsureEmptyLane() {
        segmentEnsureLanes();
        var lanes = state.segmentLanes;
        var lastIdx = lanes.length - 1;
        var used = {};
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) used[segs[i].lane] = true;
        if (!used[lastIdx]) return false;
        lanes.push({
            id: lanes.length + 1, muted: false, solo: false,
            volume: 100, height: SEG_DEFAULT_LANE_H,
            color: SEG_LANE_COLORS[lanes.length % SEG_LANE_COLORS.length]
        });
        return true;
    }

    // 由「分组定义」生成片段轨道 + 整曲片段
    // defs: [{ name, channel, isDrum, notes }]
    function buildSegmentTracks(defs) {
        if (!defs || !defs.length) return false;

        var endTick = 0;
        for (var i = 0; i < defs.length; i++) {
            var list = defs[i].notes;
            for (var j = 0; j < list.length; j++) {
                if (isFinite(list[j].tick) && list[j].tick > endTick) endTick = list[j].tick;
            }
        }
        endTick = Math.max(64, endTick + 1);

        var seq = 0;
        var lanes = [];
        var segments = [];
        for (var d = 0; d < defs.length; d++) {
            var g = defs[d];
            var lane = {
                id: lanes.length + 1, muted: false, solo: false,
                volume: 100, height: SEG_DEFAULT_LANE_H,
                color: SEG_LANE_COLORS[lanes.length % SEG_LANE_COLORS.length],
                channel: (g.channel === null || g.channel === undefined) ? undefined : g.channel,
                name: g.name || '',
                // isDrum 显式标记: 按 layer 分组时 channel 只是音轨索引, 不能用 === 9 判断打击乐
                isDrum: !!g.isDrum
            };
            // 声部分离: 同通道的两条轨道 channel 相同, 必须靠 voice 区分归属
            if (g.voice !== undefined && g.voice !== null) lane.voice = g.voice;
            // 按音轨 (非 MIDI 通道) 分组时记录归属 layer, 供进入片段模式时精确归位
            if (g.layerKey !== undefined) lane.layerKey = g.layerKey;
            lanes.push(lane);

            var segNotes = [];
            for (var ni = 0; ni < g.notes.length; ni++) {
                var gn = g.notes[ni];
                segNotes.push({
                    rel: gn.tick,
                    layer: isFinite(gn.layer) ? gn.layer : 0,
                    instrument: gn.instrument,
                    key: gn.key,
                    velocity: isFinite(gn.velocity) ? gn.velocity : 100,
                    pan: isFinite(gn.pan) ? gn.pan : 50,
                    pitch: gn.pitch || 0
                });
            }
            segments.push({
                id: ++seq, lane: lanes.length - 1,
                start: 0, end: endTick,
                name: lane.name,
                notes: segNotes
            });
        }
        // 不追加空的占位轨道: 导入/拆分结果应保持干净,
        // 空轨只在用户实际编辑(拖动/新增)时按需补出
        state.segmentLanes = lanes;
        state.segments = segments;
        state._segmentIdSeq = seq;
        // 多片段时不参与「单片段自动跟随全曲长度」逻辑
        state._segmentsEdited = true;
        return true;
    }

    // MIDI 导入: 按通道生成片段轨道
    // - 每个 MIDI 通道一条片段轨 (片段覆盖整曲)
    // - 通道 9 (打击乐) 合并为一条片段轨
    // - 无法映射通道的音符归入「其他」轨, 保证不丢音符
    // 每条 lane 记录 channel, 供再次进入片段模式时按通道还原音符归属
    function segmentBuildChannelSplit(song) {
        var notes = (song && song.notes) || [];
        var channelMap = (song && song.layer_channel_map) || {};
        // 声部分离标记: layer -> 0(低/左手) / 1(高/右手)
        var voiceMap = (song && song.layer_voice_map) || {};
        var groups = {};      // key -> { channel, voice, notes: [] }
        var order = [];
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            var ch = channelMap[n.layer];
            var voice = (ch === undefined || ch === null || ch === 9) ? undefined : voiceMap[n.layer];
            var key;
            if (ch === undefined || ch === null) key = 'x';
            else if (voice === undefined) key = String(ch);
            else key = ch + 'v' + voice;
            if (!groups[key]) {
                groups[key] = {
                    channel: (key === 'x') ? null : ch,
                    voice: (voice === undefined) ? null : voice,
                    firstLayer: n.layer,
                    notes: []
                };
                order.push(key);
            } else if (isFinite(n.layer) && n.layer < groups[key].firstLayer) {
                groups[key].firstLayer = n.layer;
            }
            groups[key].notes.push(n);
        }
        if (!order.length) return false;

        // 排序: 旋律通道按通道号升序, 同通道内 高声部 → 未分离 → 低声部;
        // 打击乐 (9) 放最后, 未映射的更后
        order.sort(function(a, b) {
            if (a === 'x') return 1;
            if (b === 'x') return -1;
            var ga = groups[a], gb = groups[b];
            var ca = ga.channel, cb = gb.channel;
            if (ca === 9 && cb !== 9) return 1;
            if (cb === 9 && ca !== 9) return -1;
            if (ca !== cb) return ca - cb;
            var rank = function(v) { return v === 1 ? 0 : (v === null ? 1 : 2); };
            return rank(ga.voice) - rank(gb.voice);
        });

        var defs = [];
        for (var oi = 0; oi < order.length; oi++) {
            var g = groups[order[oi]];
            var name;
            // 轨道名: 打击乐 / 音轨名(含声部后缀) / 通道号 + 通道名 / 其他
            if (g.channel === 9) {
                name = '打击乐';
            } else if (g.channel === null) {
                name = '其他';
            } else {
                var layerName = (song.layers && song.layers[g.firstLayer]) ? (song.layers[g.firstLayer].name || '') : '';
                var chName = (song.channel_names && song.channel_names[g.channel]) ? song.channel_names[g.channel] : '';
                if (layerName) {
                    name = layerName;
                } else {
                    name = chName
                        ? ('通道 ' + (g.channel + 1) + ' · ' + chName)
                        : ('通道 ' + (g.channel + 1));
                }
            }
            defs.push({
                name: name,
                channel: g.channel,
                isDrum: g.channel === 9,
                voice: (g.voice === null ? undefined : g.voice),
                notes: g.notes
            });
        }
        return buildSegmentTracks(defs);
    }

    // 非 MIDI 导入的 NBS 工程: 按音轨 (layer) 生成片段轨道
    // 没有 channel 映射时无法按乐器通道分组, 只能以 layer 为单位
    function segmentBuildLayerSplit(song) {
        var notes = (song && song.notes) || [];
        var groups = {};
        var order = [];
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            var key = isFinite(n.layer) ? n.layer : 0;
            if (!groups[key]) { groups[key] = []; order.push(key); }
            groups[key].push(n);
        }
        if (!order.length) return false;
        order.sort(function(a, b) { return a - b; });

        var defs = [];
        for (var oi = 0; oi < order.length; oi++) {
            var idx = order[oi];
            var layerInfo = (song.layers && song.layers[idx]) || null;
            var lname = (layerInfo && layerInfo.name) ? layerInfo.name : '';
            defs.push({
                name: lname ? ('音轨 ' + (idx + 1) + ' · ' + lname) : ('音轨 ' + (idx + 1)),
                channel: idx,
                layerKey: idx,
                isDrum: false,
                notes: groups[idx]
            });
        }
        return buildSegmentTracks(defs);
    }

    // 功能菜单 → 片段分割: 自动选择分组方式
    // 有 layer→channel 映射 (MIDI 导入) 时按通道分组, 否则按音轨分组
    function segmentBuildNbsSplit(song) {
        var map = (song && song.layer_channel_map) || {};
        var hasChannel = false;
        for (var k in map) {
            if (map.hasOwnProperty(k)) { hasChannel = true; break; }
        }
        return hasChannel ? segmentBuildChannelSplit(song) : segmentBuildLayerSplit(song);
    }

    // 把 (片段音符所在的层 -> 所属通道) 记录到目标片段轨道上
    // 合并轨道后一条片段轨会覆盖多个 NBS 层, 进入片段模式时按层精确归位
    function addMergedLayer(target, seg, channel) {
        if (!target.layerKeys) target.layerKeys = [];
        if (!target.layerChannels) target.layerChannels = {};
        var notes = (seg && seg.notes) || [];
        for (var i = 0; i < notes.length; i++) {
            var L = isFinite(notes[i].layer) ? notes[i].layer : 0;
            if (target.layerKeys.indexOf(L) < 0) target.layerKeys.push(L);
            if (target.layerChannels[L] === undefined) target.layerChannels[L] = channel;
        }
    }

    // 合并内容完全相同的片段轨道 (功能菜单 → 片段分割的可选项)
    // 判定: 两条轨道的音符「相对时间 + 音高 + 力度 + 声道 + 音高偏移」序列完全一致,
    //       音色 (instrument) 允许不同; 满足时共用一条片段轨道, 音符各自保留音色。
    // 只在「每轨一个整曲片段」的初始布局上执行 (已分割的布局不再合并)。
    // 返回合并掉的轨道数
    function mergeIdenticalSegmentTracks() {
        var segs = state.segments || [];
        var lanes = state.segmentLanes || [];
        if (!segs.length || !lanes.length) return 0;

        var laneSeg = {};
        for (var i = 0; i < segs.length; i++) {
            var si = segs[i].lane;
            if (laneSeg[si] !== undefined) return 0;   // 已分割的布局: 不合并
            laneSeg[si] = segs[i];
        }

        function segSignature(seg) {
            var list = (seg.notes || []).slice();
            list.sort(function(a, b) {
                var ra = a.rel || 0, rb = b.rel || 0;
                if (ra !== rb) return ra - rb;
                return (b.key || 0) - (a.key || 0);   // 同 tick 内音高降序 (与 NBS 和弦顺序一致)
            });
            var parts = [String(seg.end - seg.start)];   // 片段长度也必须一致
            for (var k = 0; k < list.length; k++) {
                var n = list[k];
                parts.push((n.rel || 0) + ':' + (n.key || 0) + ':'
                    + (isFinite(n.velocity) ? n.velocity : 100) + ':'
                    + (isFinite(n.pan) ? n.pan : 50) + ':' + (n.pitch || 0));
            }
            return parts.join(',');
        }

        var removed = {};
        var mergedCount = 0;
        for (var a = 0; a < lanes.length; a++) {
            if (removed[a] || !laneSeg[a]) continue;
            var sigA = segSignature(laneSeg[a]);
            for (var b = a + 1; b < lanes.length; b++) {
                if (removed[b] || !laneSeg[b]) continue;
                if (segSignature(laneSeg[b]) !== sigA) continue;

                // 两条轨道共用一个片段轨: 记录双方覆盖的层与通道
                addMergedLayer(lanes[a], laneSeg[a], lanes[a].channel);
                addMergedLayer(lanes[a], laneSeg[b], lanes[b].channel);
                delete lanes[a].layerKey;

                var srcNotes = laneSeg[b].notes || [];
                for (var n = 0; n < srcNotes.length; n++) {
                    var sn = srcNotes[n];
                    laneSeg[a].notes.push({
                        rel: sn.rel, layer: sn.layer,
                        instrument: sn.instrument, key: sn.key,
                        velocity: sn.velocity, pan: sn.pan, pitch: sn.pitch
                    });
                }
                removed[b] = true;
                mergedCount++;
            }
        }
        if (!mergedCount) return 0;

        // 删除被合并的轨道与片段, 重排索引/ID
        var keepSegs = [];
        for (var s2 = 0; s2 < segs.length; s2++) {
            if (!removed[segs[s2].lane]) keepSegs.push(segs[s2]);
        }
        var newLanes = [];
        var laneMap = {};
        for (var l = 0; l < lanes.length; l++) {
            if (removed[l]) continue;
            laneMap[l] = newLanes.length;
            newLanes.push(lanes[l]);
        }
        for (var s3 = 0; s3 < keepSegs.length; s3++) {
            keepSegs[s3].lane = laneMap[keepSegs[s3].lane];
            keepSegs[s3].id = s3 + 1;
        }
        for (var l2 = 0; l2 < newLanes.length; l2++) newLanes[l2].id = l2 + 1;

        state.segmentLanes = newLanes;
        state.segments = keepSegs;
        state._segmentIdSeq = keepSegs.length;
        return mergedCount;
    }

    // ============ NBS 轨道结构变更后的片段映射迁移 ============
    // 片段轨道与 NBS 层的对应关系全部存在 lane 上 (layerKey / layerKeys / layerChannels 的键),
    // 而 NBS 的层号是「数组下标」, 删除/上移/下移/拖拽排序都会整体重排。
    // 若不跟着迁移, 再次进入片段模式时 segmentCaptureFromSong 会用旧层号归位,
    // 音符被塞进错误的片段轨道, 表现为「片段模式全乱了」。
    // map: { 旧层号: 新层号 } (只列发生变化项, 其余层保持不变)
    // removed: 被删除的旧层号数组
    function segmentRemapLayers(map, removed) {
        map = map || {};
        removed = removed || [];
        var removedSet = {};
        for (var ri = 0; ri < removed.length; ri++) removedSet[removed[ri]] = true;

        // 返回新层号; null 表示该层已不存在
        function mapLayer(v) {
            if (!isFinite(v)) return v;
            var n = Number(v);
            if (removedSet[n]) return null;
            if (Object.prototype.hasOwnProperty.call(map, n)) return map[n];
            return n;
        }
        // 把「以层号为键」的对象整体迁移 (先按旧键读, 避免 3->2 与 2->1 互相覆盖)
        function mapKeyedObject(obj) {
            var out = {};
            for (var k in obj) {
                if (!obj.hasOwnProperty(k)) continue;
                var nk = mapLayer(k);
                if (nk === null) continue;
                out[nk] = obj[k];
            }
            return out;
        }

        var lanes = state.segmentLanes || [];
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln) continue;
            if (ln.layerKey !== undefined && ln.layerKey !== null && isFinite(ln.layerKey)) {
                var nk1 = mapLayer(ln.layerKey);
                if (nk1 === null) delete ln.layerKey;
                else ln.layerKey = nk1;
            }
            if (Array.isArray(ln.layerKeys)) {
                var nks = [];
                for (var k2 = 0; k2 < ln.layerKeys.length; k2++) {
                    var nk2 = mapLayer(ln.layerKeys[k2]);
                    if (nk2 === null) continue;
                    if (nks.indexOf(nk2) < 0) nks.push(nk2);
                }
                ln.layerKeys = nks;
            }
            if (ln.layerChannels && typeof ln.layerChannels === 'object') {
                ln.layerChannels = mapKeyedObject(ln.layerChannels);
            }
        }

        // 片段音符副本里的 layer 也是全局层号: 被删层的音符随之移除
        var segs = state.segments || [];
        for (var s = 0; s < segs.length; s++) {
            var sn = segs[s].notes || [];
            if (!sn.length) continue;
            var keptNotes = [];
            for (var n = 0; n < sn.length; n++) {
                var nl = mapLayer(sn[n].layer);
                if (nl === null) continue;
                sn[n].layer = nl;
                keptNotes.push(sn[n]);
            }
            segs[s].notes = keptNotes;
        }

        if (state.layerChannelMap) state.layerChannelMap = mapKeyedObject(state.layerChannelMap);
        if (state.song && state.song.layer_voice_map) {
            state.song.layer_voice_map = mapKeyedObject(state.song.layer_voice_map);
        }
        // 其他「以层号为索引」的状态: 独奏层列表、选轨列表, 不同步会出现
        // 移动轨道后独奏/选中错误轨道的现象
        function remapLayerList(list) {
            var out2 = [];
            for (var q = 0; q < list.length; q++) {
                var m3 = mapLayer(list[q]);
                if (m3 !== null && out2.indexOf(m3) < 0) out2.push(m3);
            }
            return out2;
        }
        if (state.song && Array.isArray(state.song.solo_layers)) {
            state.song.solo_layers = remapLayerList(state.song.solo_layers);
        }
        var pr = state.pianoRoll;
        if (pr) {
            if (Array.isArray(pr.compressionSelectedLayers)) {
                pr.compressionSelectedLayers = remapLayerList(pr.compressionSelectedLayers);
            }
            if (Array.isArray(pr.performanceSelectedLayers)) {
                pr.performanceSelectedLayers = remapLayerList(pr.performanceSelectedLayers);
            }
        }
        // 侧栏电平缓存按层号索引, 结构已变, 交给下次 compose 重算
        state.segmentLaneLayerRanges = null;
        return true;
    }

    // 进入片段模式前的兜底校验: 清理指向已不存在 NBS 层的归属信息。
    // (结构变更都走 segmentRemapLayers, 这里只防御未覆盖的入口/旧工程数据)
    function segmentValidateLaneMaps() {
        var layerCount = (state.song && Array.isArray(state.song.layers)) ? state.song.layers.length : 0;
        if (!layerCount) return false;
        var changed = false;
        function inRange(n) { return isFinite(n) && n >= 0 && n < layerCount; }

        var lanes = state.segmentLanes || [];
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln) continue;
            if (ln.layerKey !== undefined && ln.layerKey !== null && !inRange(ln.layerKey)) {
                delete ln.layerKey;
                changed = true;
            }
            if (Array.isArray(ln.layerKeys)) {
                var nks = ln.layerKeys.filter(inRange);
                if (nks.length !== ln.layerKeys.length) changed = true;
                ln.layerKeys = nks;
            }
            if (ln.layerChannels && typeof ln.layerChannels === 'object') {
                var nc = {}, cRemoved = false;
                for (var ck in ln.layerChannels) {
                    if (!ln.layerChannels.hasOwnProperty(ck)) continue;
                    if (inRange(Number(ck))) nc[ck] = ln.layerChannels[ck];
                    else cRemoved = true;
                }
                if (cRemoved) { ln.layerChannels = nc; changed = true; }
            }
        }

        function prune(obj) {
            var out = {}, removed = false;
            for (var k in obj) {
                if (!obj.hasOwnProperty(k)) continue;
                if (inRange(Number(k))) out[k] = obj[k];
                else removed = true;
            }
            return removed ? out : obj;
        }
        var prunedCh = prune(state.layerChannelMap || {});
        if (prunedCh !== state.layerChannelMap) { state.layerChannelMap = prunedCh; changed = true; }
        if (state.song && state.song.layer_voice_map) {
            var prunedV = prune(state.song.layer_voice_map);
            if (prunedV !== state.song.layer_voice_map) { state.song.layer_voice_map = prunedV; changed = true; }
        }
        return changed;
    }

    // ============ MIDI 后处理: 查找并分割重复片段 (v2) ============
    // 分析在 MIDI 原始事件层完成 (算法见 repeat_split.js):
    //   - 长音符天然只有一个 note-on, 不会出现 NBS sustain 展开的重复音符;
    //   - 所有切割点强制对齐小节线 (NBS 4/4: 16 tick = 1 小节);
    //   - 切割点不得落在任何音符的持续区间内部 (延音不会被从中间断开);
    //   - 自动模式逐候选周期 (1/2/4/8 小节) 评分, 目标为片段种类最少 + 数量适量.

    // 收集需要分割的片段轨道 (lane -> channel)
    function collectSplitLanes() {
        var lanes = [];
        var seenLane = {};
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) {
            var seg = segs[i];
            var laneIdx = seg.lane;
            if (seenLane[laneIdx]) continue;
            seenLane[laneIdx] = true;
            var laneCfg = (state.segmentLanes || [])[laneIdx];
            if (!laneCfg) continue;
            lanes.push({
                lane: laneIdx,
                channel: (laneCfg.channel === undefined ? null : laneCfg.channel),
                isDrum: !!laneCfg.isDrum,
                start: seg.start,
                end: seg.end
            });
        }
        return lanes;
    }

    // 把算法给出的区间应用到片段轨道; 返回新增的片段数量
    function applyRepeatRanges(rangesByLane) {
        var segs = state.segments || [];
        var replacedLanes = {};
        var nextSegs = [];
        for (var s = 0; s < segs.length; s++) {
            var cur = segs[s];
            var ranges = rangesByLane[cur.lane];
            if (!ranges || ranges.length < 2 || replacedLanes[cur.lane]) {
                nextSegs.push(cur);
                continue;
            }
            replacedLanes[cur.lane] = true;
            var pieces = splitSegmentByRanges(cur, ranges);
            for (var p = 0; p < pieces.length; p++) nextSegs.push(pieces[p]);
        }
        if (!nextSegs.length) return 0;

        var seq = 0;
        for (var k = 0; k < nextSegs.length; k++) nextSegs[k].id = ++seq;
        state.segments = nextSegs;
        state._segmentIdSeq = seq;
        state._segmentsEdited = true;
        return nextSegs.length - segs.length;
    }

    // 把 MIDI 分析结果应用到片段轨道; 返回新增的片段数量
    function applyMidiRepeatSplit(midiEvents, song, trackStates, granularity) {
        if (!midiEvents || !midiEvents.length) return 0;
        if (!window.MidiRepeatSplit || !window.MidiRepeatSplit.splitLanes) return 0;
        var meta = song && song._midi_meta;
        if (!meta) return 0;   // 老数据/异常: 静默跳过

        var lanes = collectSplitLanes();
        if (!lanes.length) return 0;

        // 被排除的 MIDI 轨道
        var excluded = [];
        for (var t in trackStates) {
            if (!trackStates.hasOwnProperty(t)) continue;
            if (trackStates[t] && trackStates[t].excluded) excluded.push(parseInt(t, 10));
        }

        var res = window.MidiRepeatSplit.splitLanes({
            events: midiEvents,
            meta: meta,
            lanes: lanes,
            excludedTracks: excluded,
            granularity: granularity || 'medium'
        });
        if (!res || !res.rangesByLane) return 0;
        return applyRepeatRanges(res.rangesByLane);
    }

    // 把 NBS 音符分析结果应用到片段轨道 (功能菜单 → 片段分割); 返回新增的片段数量
    function applyNbsRepeatSplit(song, granularity) {
        if (!window.MidiRepeatSplit || !window.MidiRepeatSplit.splitLanesFromNbs) return 0;
        var lanes = collectSplitLanes();
        if (!lanes.length) return 0;

        var res = window.MidiRepeatSplit.splitLanesFromNbs({
            notes: (song && song.notes) || [],
            layerChannelMap: (song && song.layer_channel_map) || {},
            lanes: lanes,
            granularity: granularity || 'medium'
        });
        if (!res || !res.rangesByLane) return 0;
        return applyRepeatRanges(res.rangesByLane);
    }

    // ============ 片段分割弹窗 (功能菜单 → 片段分割) ============
    // 该入口基于当前 NBS 工程分析, 会先对整曲执行一次「清除延音」
    // (与清除延音功能同一套逻辑), 让延音展开出的连续音符变短, 重复结构更清晰。
    // 效果不如 MIDI 导入时的后处理分割 (后者直接分析 MIDI 事件, 不受延音展开影响)。

    // ---- 导出 ----
    N.SEG_LANE_COLORS = SEG_LANE_COLORS;
    N.laneColorAt = laneColorAt;
    N.segmentEnsureLanes = segmentEnsureLanes;
    N.ensureLayerUids = ensureLayerUids;
    N.segmentResolveLayerUids = segmentResolveLayerUids;
    N.segmentLaneOwnedLayers = segmentLaneOwnedLayers;
    N.segmentLayerOwnerMap = segmentLayerOwnerMap;
    N.segmentLaneOfLayer = segmentLaneOfLayer;
    N.segmentPermuteLayers = segmentPermuteLayers;
    N.segmentAssignLayerToLane = segmentAssignLayerToLane;
    N.segmentRemoveLayerFromLanes = segmentRemoveLayerFromLanes;
    N.segmentCleanupEmptyLanes = segmentCleanupEmptyLanes;
    N.segmentAppendLaneForLayer = segmentAppendLaneForLayer;
    N.segmentNormalizeLanes = segmentNormalizeLanes;
    N.buildNbsLayerColorMap = buildNbsLayerColorMap;
    N.segmentEnsureEmptyLane = segmentEnsureEmptyLane;
    N.buildSegmentTracks = buildSegmentTracks;
    N.segmentBuildChannelSplit = segmentBuildChannelSplit;
    N.segmentBuildLayerSplit = segmentBuildLayerSplit;
    N.segmentBuildNbsSplit = segmentBuildNbsSplit;
    N.addMergedLayer = addMergedLayer;
    N.mergeIdenticalSegmentTracks = mergeIdenticalSegmentTracks;
    N.segmentRemapLayers = segmentRemapLayers;
    N.segmentValidateLaneMaps = segmentValidateLaneMaps;
    N.collectSplitLanes = collectSplitLanes;
    N.applyRepeatRanges = applyRepeatRanges;
    N.applyMidiRepeatSplit = applyMidiRepeatSplit;
    N.applyNbsRepeatSplit = applyNbsRepeatSplit;
})(window.WebNBS);
