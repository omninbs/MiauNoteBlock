/* 05-segments.js — MiauNoteBlock 功能模块
   来源: 原 main.js L1644-L2535; 依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function $() { return N.$.apply(this, arguments); }
    var SEG_DEFAULT_LANE_H = N.SEG_DEFAULT_LANE_H;
    function dlBlob() { return N.dlBlob.apply(this, arguments); }
    function ensureLayerUids() { return N.ensureLayerUids.apply(this, arguments); }
    function segmentResolveLayerUids(lane) { return N.segmentResolveLayerUids.apply(this, arguments); }
    function escapeHtml() { return N.escapeHtml.apply(this, arguments); }
    function getSongLengthTicks() { return N.getSongLengthTicks.apply(this, arguments); }
    function i18nText() { return N.i18nText.apply(this, arguments); }
    function markDirty() { return N.markDirty.apply(this, arguments); }
    function pushUndo() { return N.pushUndo.apply(this, arguments); }
    function rebuildFromNotes() { return N.rebuildFromNotes.apply(this, arguments); }
    function segmentEnsureLanes() { return N.segmentEnsureLanes.apply(this, arguments); }
    function showAppAlert() { return N.showAppAlert.apply(this, arguments); }
    function showSmallTip() { return N.showSmallTip.apply(this, arguments); }
    function syncTrackPanelToggleButton() { return N.syncTrackPanelToggleButton.apply(this, arguments); }


    function segmentSongEnd() {
        var end = 0;
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) {
            if (segs[i].end > end) end = segs[i].end;
        }
        var notes = state.notes || [];
        var maxTick = 0;
        for (var n = 0; n < notes.length; n++) {
            if (isFinite(notes[n].tick) && notes[n].tick > maxTick) maxTick = notes[n].tick;
        }
        var mt = Math.max(maxTick + 4, getSongLengthTicks());
        if (mt > end) end = mt;
        return Math.max(64, end);
    }

    // 单片段且用户尚未裁剪/分割时, 保持"默认片段覆盖全曲"
    function segmentFollowSongEnd() {
        if (!Array.isArray(state.segments)) return false;
        if (state.segments.length !== 1) return false;
        if (state._segmentsEdited) return false;
        var s = state.segments[0];
        var full = segmentSongEnd();
        var changed = false;
        if (s.start !== 0) { s.start = 0; changed = true; }
        if (s.end < full) { s.end = full; changed = true; }
        if (changed) segmentSync();
        return changed;
    }

    function segmentEnsure() {
        segmentEnsureLanes();
        if (!Array.isArray(state.segments)) state.segments = [];
        if (typeof state._segmentIdSeq !== 'number') state._segmentIdSeq = 0;
        if (state.segments.length === 0) {
            state.segments.push({
                id: ++state._segmentIdSeq, lane: 0, start: 0, end: segmentSongEnd(),
                name: '片段 1', notes: []
            });
            return;
        }
        for (var i = 0; i < state.segments.length; i++) {
            var s = state.segments[i];
            if (!isFinite(s.lane)) s.lane = 0;
            if (!Array.isArray(s.notes)) s.notes = [];
            if (!s.name) s.name = '片段 ' + (i + 1);
            if (!isFinite(s.id)) s.id = ++state._segmentIdSeq;
        }
        segmentFollowSongEnd();
        // 不在这里自动补空轨: 只在用户实际编辑时(segmentAfterEdit)按需补,
        // 避免导入后多出一条没有内容的片段轨道
    }

    function segmentLaneCount() {
        return (state.segmentLanes || []).length;
    }

    function segmentSorted() {
        return (state.segments || []).slice().sort(function(a, b) { return a.start - b.start; });
    }

    function segmentSelectedIds() {
        var pr = state.pianoRoll;
        if (!pr) return [];
        var ids = pr.segmentSelectedIds;
        if (Array.isArray(ids)) return ids.slice();
        if (pr.segmentSelectedId != null) return [pr.segmentSelectedId];
        return [];
    }

    function segmentSelected() {
        var ids = segmentSelectedIds();
        if (!ids.length) return null;
        return segmentById(ids[0]);
    }

    function segmentById(id) {
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) {
            if (segs[i].id === id) return segs[i];
        }
        return null;
    }

    // 某条 lane 内 [start, end) 是否与其他片段重叠
    function segmentLaneOverlaps(lane, start, end, excludeId) {
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) {
            var s = segs[i];
            if (s.id === excludeId) continue;
            if (s.lane !== lane) continue;
            if (start < s.end && end > s.start) return true;
        }
        return false;
    }

    // 特殊轨道 (歌词/音频 special lane) 不承载片段音符: 编辑入口据此禁止
    function specialLaneBlocked(idx) {
        var ln = (state.segmentLanes || [])[idx];
        return !!(ln && ln.special);
    }

    function blockSpecialLaneTip() {
        showSmallTip(i18nText('特殊轨道不能合并或编辑'));
    }

    // 把绝对 tick 的音符放入片段 (rel 相对片段起点)
    function pushSegmentNote(seg, nt) {
        seg.notes.push({
            rel: nt.tick - seg.start,
            layer: isFinite(nt.layer) ? nt.layer : 0,
            instrument: nt.instrument, key: nt.key,
            velocity: isFinite(nt.velocity) ? nt.velocity : 100,
            pan: isFinite(nt.pan) ? nt.pan : 50, pitch: nt.pitch || 0
        });
    }

    // 从当前 state.notes 重新捕获片段内容
    // 归属模型: 每条 NBS 轨道固定属于一条片段轨道; 音符落在所属轨道的片段时间内则归入该片段,
    // 否则在所属轨道上按 32 tick 聚类新建片段 (不会再跑进别的片段轨道)
    function segmentCaptureFromSong() {
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        segmentEnsure();
        var segs = state.segments;
        for (var i = 0; i < segs.length; i++) segs[i].notes = [];
        var notes = state.notes || [];
        var lanes = state.segmentLanes || [];
        var ownerMap = N.segmentLayerOwnerMap ? N.segmentLayerOwnerMap() : {};
        var normalFirst = -1;
        for (var fi = 0; fi < lanes.length; fi++) {
            if (lanes[fi] && !lanes[fi].special) { normalFirst = fi; break; }
        }
        if (normalFirst < 0) normalFirst = 0;
        // 按片段轨道分桶: 十万级音符逐个遍历全部片段会退化成 音符数 × 片段数 的乘法,
        // 分桶后每条音符只看自己轨道上的几条片段, 结果与按全局顺序取第一个命中完全一致
        var segsByLane = {};
        for (var sb = 0; sb < segs.length; sb++) {
            var bl = segs[sb].lane;
            if (!segsByLane[bl]) segsByLane[bl] = [];
            segsByLane[bl].push(segs[sb]);
        }
        var orphanByLane = {};
        for (var n = 0; n < notes.length; n++) {
            var nt = notes[n];
            var L = isFinite(nt.layer) ? Number(nt.layer) : 0;
            var owner = ownerMap[L];
            if (owner === undefined) owner = normalFirst;
            var placed = false;
            var cands = segsByLane[owner];
            if (!cands) cands = segs;
            for (var k = 0; k < cands.length; k++) {
                if (!(nt.tick >= cands[k].start && nt.tick < cands[k].end)) continue;
                pushSegmentNote(cands[k], nt);
                placed = true;
                break;
            }
            if (!placed) {
                if (!orphanByLane[owner]) orphanByLane[owner] = [];
                orphanByLane[owner].push(nt);
            }
        }
        var owners = Object.keys(orphanByLane);
        if (!owners.length) return;
        // 单片段且未编辑: 扩展该片段覆盖尾部新增音符
        if (segs.length === 1 && !state._segmentsEdited && owners.length === 1) {
            var onlyOwner = parseInt(owners[0], 10);
            if (segs[0].lane === onlyOwner) {
                var list0 = orphanByLane[owners[0]];
                var maxT = 0;
                for (var o = 0; o < list0.length; o++) {
                    if (list0[o].tick > maxT) maxT = list0[o].tick;
                }
                segs[0].end = Math.max(segs[0].end, maxT + 1);
                for (var o2 = 0; o2 < list0.length; o2++) pushSegmentNote(segs[0], list0[o2]);
                return;
            }
        }
        for (var oi = 0; oi < owners.length; oi++) {
            var ownerIdx = parseInt(owners[oi], 10);
            var orphans = orphanByLane[owners[oi]].slice().sort(function(a, b) { return a.tick - b.tick; });
            var clusters = [];
            for (var q = 0; q < orphans.length; q++) {
                var tk = orphans[q].tick;
                var last = clusters[clusters.length - 1];
                if (last && tk - last.end <= 32) last.items.push(orphans[q]);
                else clusters.push({ start: tk, end: tk + 1, items: [orphans[q]] });
                last = clusters[clusters.length - 1];
                if (tk + 1 > last.end) last.end = tk + 1;
            }
            for (var c = 0; c < clusters.length; c++) {
                var cl = clusters[c];
                var ns = {
                    id: ++state._segmentIdSeq, lane: ownerIdx,
                    start: cl.start, end: Math.max(cl.end, cl.start + 1),
                    name: '片段 ' + (state.segments.length + 1), notes: []
                };
                for (var it = 0; it < cl.items.length; it++) pushSegmentNote(ns, cl.items[it]);
                state.segments.push(ns);
            }
        }
    }

    // 缝合: 片段 -> state.notes (绝对 tick + 全局 layer)
    // 静音 / 非独奏 lane: 不修改音符力度, 而是静音该 lane 覆盖的 N 个 NBS 轨道
    function segmentCompose() {
        segmentEnsureLanes();
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        ensureLayerUids();
        var ownedLayersForLane = function(laneObj, li) {
            return N.segmentLaneOwnedLayers ? N.segmentLaneOwnedLayers(laneObj, li) : [];
        };
        var lanes = state.segmentLanes;
        var anySolo = false;
        for (var a = 0; a < lanes.length; a++) if (lanes[a].solo) anySolo = true;
        var base = 0;
        // 同 tick + 同最终 layer 的音符: 后写覆盖先写。
        // 片段按 start 升序写入, 因此重叠区间由 start 更晚的片段盖住更早的片段。
        // 用 Map + 数字键代替对象 + 字符串拼接: 十万级音符下键拼接本身就要几十毫秒,
        // 且 Map 的插入顺序即输出顺序, 与原先 outOrder 保持的位置语义一致
        var outMap = new Map();
        var seq = 0;
        var layerChannelOut = null;   // 片段合成后的 layer -> MIDI 通道 (自动分轨工程用)
        var composeLayerMap = {};     // 原始 layer -> 合成后的 layer (声部映射同步用)
        var layerOwner = {};          // 合成后的 layer -> 片段轨道下标 (新增层沿用轨道配置)
        var occupiedLayers = {};      // 已分配的全局层号, 避免不同轨道抢占同一层
        var laneLayerRanges = [];     // 片段轨道下标 -> 该轨道对应的 NBS 轨道号列表
        var laneRelMaps = [];         // 片段轨道下标 -> { 相对层: 合成后的全局层 }
        for (var li = 0; li < lanes.length; li++) {
            var lane = lanes[li];
            // 特殊轨道 (歌词/音频): 完全跳过 — 不写回 notes、不创建 NBS 轨道
            if (lane && lane.special) continue;
            var segs = [];
            for (var si = 0; si < (state.segments || []).length; si++) {
                if (state.segments[si].lane === li) segs.push(state.segments[si]);
            }
            segs.sort(function(x, y) { return x.start - y.start; });
            var used = {};
            for (var s1 = 0; s1 < segs.length; s1++) {
                var sn = segs[s1].notes || [];
                for (var n1 = 0; n1 < sn.length; n1++) {
                    used[isFinite(sn[n1].layer) ? sn[n1].layer : 0] = true;
                }
            }
            var rels = Object.keys(used).map(Number).sort(function(x, y) { return x - y; });
            // 新归属模型: 轨道拥有的一整组连续 NBS 层就是合成目标, 不再压缩或重新编号
            var owned = ownedLayersForLane(lane, li);
            var map = {};
            var assigned = [];
            var maxAssigned = base - 1;
            if (owned.length) {
                assigned = owned.slice().sort(function(x, y) { return x - y; });
                var ownedSet = {};
                for (var oi2 = 0; oi2 < assigned.length; oi2++) {
                    ownedSet[assigned[oi2]] = true;
                    occupiedLayers[assigned[oi2]] = true;
                    layerOwner[assigned[oi2]] = li;
                    if (assigned[oi2] > maxAssigned) maxAssigned = assigned[oi2];
                }
                // 片段音符层若在拥有层内直接保留; 余下 (如新轨道钢琴窗默认层) 按顺序映射到拥有层
                var remRels = [];
                var usedOwned = {};
                for (var r0 = 0; r0 < rels.length; r0++) {
                    if (ownedSet[rels[r0]]) {
                        map[rels[r0]] = rels[r0];
                        usedOwned[rels[r0]] = true;
                    } else {
                        remRels.push(rels[r0]);
                    }
                }
                var remOwned = [];
                for (var oi3 = 0; oi3 < assigned.length; oi3++) {
                    if (!usedOwned[assigned[oi3]]) remOwned.push(assigned[oi3]);
                }
                if (!remOwned.length) remOwned = assigned.slice();
                for (var rr = 0; rr < remRels.length; rr++) {
                    map[remRels[rr]] = remOwned[Math.min(rr, remOwned.length - 1)];
                }
                for (var mr = 0; mr < rels.length; mr++) composeLayerMap[rels[mr]] = map[rels[mr]];
            } else {
                // 兼容旧数据: 没有归属层的轨道按原逻辑分配
                for (var r = 0; r < rels.length; r++) {
                    var target = rels[r];
                    if (target < base || occupiedLayers[target]) {
                        target = base;
                        while (occupiedLayers[target]) target++;
                    }
                    occupiedLayers[target] = true;
                    map[rels[r]] = target;
                    composeLayerMap[rels[r]] = target;
                    layerOwner[target] = li;
                    assigned.push(target);
                    if (target > maxAssigned) maxAssigned = target;
                }
            }
            // 记录本轨合成后的新 layer 归属, 再次进入片段模式时按通道归位
            if (lane.layerChannels) {
                // 合并轨道: 每个原始层保留自己的通道
                if (!layerChannelOut) layerChannelOut = {};
                for (var lc in lane.layerChannels) {
                    if (lane.layerChannels.hasOwnProperty(lc) && map[lc] !== undefined) {
                        layerChannelOut[map[lc]] = lane.layerChannels[lc];
                    }
                }
            } else if (lane.channel !== undefined) {
                if (!layerChannelOut) layerChannelOut = {};
                for (var rk in map) {
                    if (map.hasOwnProperty(rk)) layerChannelOut[map[rk]] = lane.channel;
                }
            }
            // 旧数据兼容: 没有显式归属层的轨道, 缝合后补记层归属
            if (!owned.length) {
            var laneHasKeys = false;
            if (lane.layerKey !== undefined && lane.layerKey !== null) {
                if (map[lane.layerKey] !== undefined) {
                    lane.layerKey = map[lane.layerKey];
                    laneHasKeys = true;
                } else {
                    delete lane.layerKey;
                }
            }
            // 合并轨道: 层集合与层->通道映射同步重排
            if (Array.isArray(lane.layerKeys)) {
                var newKeys = [];
                for (var qk = 0; qk < lane.layerKeys.length; qk++) {
                    if (map[lane.layerKeys[qk]] !== undefined) newKeys.push(map[lane.layerKeys[qk]]);
                }
                if (newKeys.length) {
                    lane.layerKeys = newKeys;
                    laneHasKeys = true;
                } else {
                    delete lane.layerKeys;
                }
            }
            // 手动新增/粘贴生成的轨道没有任何层归属标记: 缝合后记录实际分到的层,
            // 下次进入片段模式时音符才能按层回到自己的片段, 而不是落进第一个时间窗重叠的片段
            if (!laneHasKeys && assigned.length) {
                var ownKeys = assigned.slice().sort(function(x, y) { return x - y; });
                lane.layerKey = ownKeys[0];
                if (ownKeys.length > 1) lane.layerKeys = ownKeys;
            } else if (laneHasKeys && assigned.length) {
                // 同一轨道上新增了层归属之外的层 (如 NBS 端新增层后落入兜底归位): 并入本轨道的层集合
                var keySet = {};
                if (Array.isArray(lane.layerKeys)) {
                    for (var ki = 0; ki < lane.layerKeys.length; ki++) keySet[lane.layerKeys[ki]] = true;
                } else if (lane.layerKey !== undefined && lane.layerKey !== null) {
                    keySet[lane.layerKey] = true;
                }
                var addedKey = false;
                for (var ai = 0; ai < assigned.length; ai++) {
                    if (!keySet[assigned[ai]]) {
                        keySet[assigned[ai]] = true;
                        addedKey = true;
                    }
                }
                if (addedKey) {
                    var mergedKeys = Object.keys(keySet).map(Number).sort(function(x, y) { return x - y; });
                    lane.layerKeys = mergedKeys;
                    lane.layerKey = mergedKeys[0];
                }
            }
            }
            if (lane.layerChannels) {
                var newChannels = {};
                for (var ck in lane.layerChannels) {
                    if (lane.layerChannels.hasOwnProperty(ck) && map[ck] !== undefined) {
                        newChannels[map[ck]] = lane.layerChannels[ck];
                    }
                }
                lane.layerChannels = newChannels;
            }
            for (var s2 = 0; s2 < segs.length; s2++) {
                var seg = segs[s2];
                var sn2 = seg.notes || [];
                for (var n2 = 0; n2 < sn2.length; n2++) {
                    var nn = sn2[n2];
                    var relLayer = isFinite(nn.layer) ? nn.layer : 0;
                    var vel = isFinite(nn.velocity) ? nn.velocity : 100;
                    // 轨道音量不烘焙进力度: 统一写 NBS 轨道 volume, 保证可逆且与轨道栏同步
                    var lid = map[relLayer];
                    if (lid === undefined) lid = owned.length ? owned[0] : base;
                    var ntick = Math.max(0, Math.floor(seg.start + (nn.rel || 0)));
                    // 键 = tick * 131072 + layer: layer 远小于该基数 (NBS 工程实际只有数百轨),
                    // 数字键在安全整数范围内且不会与不同 tick 撞键
                    outMap.set(ntick * 131072 + lid, {
                        id: 'sg' + seg.id + '_' + n2 + '_' + (seq++),
                        tick: ntick,
                        layer: lid, instrument: nn.instrument, key: nn.key,
                        velocity: vel,
                        pan: isFinite(nn.pan) ? nn.pan : 50,
                        pitch: nn.pitch || 0
                    });
                }
            }
            laneLayerRanges[li] = assigned.slice().sort(function(x, y) { return x - y; });
            laneRelMaps[li] = map;
            base = Math.max(base, maxAssigned + 1);
        }
        var out = [];
        outMap.forEach(function(v) { out.push(v); });
        state.notes = out;
        if (state.song) state.song.notes = out;
        // 供侧栏电平表按「轨道 -> 全局 layer」精确取电平 (与音符 layer 完全同步)
        state.segmentLaneLayerRanges = laneLayerRanges;
        if (layerChannelOut) state.layerChannelMap = layerChannelOut;
        // 声部分离: layer 重排后同步 voice 映射, 否则再次进入片段模式无法按声部归位
        if (state.song && state.song.layer_voice_map) {
            var voiceOld = state.song.layer_voice_map;
            var voiceOut = {};
            for (var vk in composeLayerMap) {
                if (!composeLayerMap.hasOwnProperty(vk)) continue;
                if (voiceOld[vk] !== undefined) voiceOut[composeLayerMap[vk]] = voiceOld[vk];
            }
            state.song.layer_voice_map = voiceOut;
        }
        var layerCount = Math.max(1, base);
        if (state.song && Array.isArray(state.song.layers)) {
            while (state.song.layers.length < layerCount) {
                // 新增层沿用所属片段 lane 的名称/音量; 无归属时用默认值
                var ownIdx = state.song.layers.length;
                var ownLane = (layerOwner[ownIdx] !== undefined) ? lanes[layerOwner[ownIdx]] : null;
                state.song.layers.push({
                    name: (ownLane && ownLane.name) ? ownLane.name : ('Layer ' + (state.song.layers.length + 1)),
                    volume: (ownLane && isFinite(ownLane.volume)) ? Math.max(0, Math.min(100, ownLane.volume)) : 100,
                    stereo: 100, lock: 0
                });
            }
            // 新增层补 uid, 并记录每条片段轨道对应的 NBS 轨道唯一标识
            ensureLayerUids();
            for (var ui = 0; ui < lanes.length; ui++) {
                var rUi = laneLayerRanges[ui];
                var laneUi = lanes[ui];
                if (!laneUi || laneUi.special) continue;
                if (!rUi || !rUi.length) { delete laneUi.layerUids; continue; }
                var uidsUi = [];
                for (var ri = 0; ri < rUi.length; ri++) {
                    var lUi = state.song.layers[rUi[ri]];
                    if (lUi && lUi.uid) uidsUi.push(lUi.uid);
                }
                if (uidsUi.length) laneUi.layerUids = uidsUi;
                else delete laneUi.layerUids;
            }
        }
        // 片段轨道静音/独奏: 静音该轨道覆盖的 N 个 NBS 轨道 (lock), 而不是改写音符力度
        var segMuteRel = {};
        if (state.song && Array.isArray(state.song.layers)) {
            var soloOut = [];
            for (var lm = 0; lm < lanes.length; lm++) {
                var laneM = lanes[lm];
                // 部分静音/部分音量: 保留 NBS 端每条轨道的既有状态, 不整轨覆盖
                var keepLocks = !!laneM.partialMute && !laneM.muted;
                var keepVol = !!laneM.partialVolume;
                var lockVal = (laneM.muted || (anySolo && !laneM.solo)) ? 1 : 0;
                var laneVol = Math.max(0, Math.min(100, isFinite(laneM.volume) ? Math.round(laneM.volume) : 100));
                var rangeM = laneLayerRanges[lm] || [];
                for (var rm = 0; rm < rangeM.length; rm++) {
                    var lidM = rangeM[rm];
                    if (!state.song.layers[lidM]) continue;
                    if (!keepLocks) state.song.layers[lidM].lock = lockVal;
                    // 片段轨道音量 = 它覆盖的每条 NBS 轨道音量 (播放时按 track.volume 生效)
                    if (!keepVol) state.song.layers[lidM].volume = laneVol;
                    if (laneM.solo) soloOut.push(lidM);
                }
                // 部分静音: 记录哪些相对层的音符实际不发声 (片段缩略图据此降低透明度)
                if (laneM.partialMute && !laneM.muted) {
                    var relMap = laneRelMaps[lm] || {};
                    for (var rk in relMap) {
                        if (!relMap.hasOwnProperty(rk)) continue;
                        var lay = state.song.layers[relMap[rk]];
                        if (lay && (parseInt(lay.lock) || 0) === 1) segMuteRel[lm + ':' + rk] = true;
                    }
                }
            }
            // 合成后不再归属任何片段轨道的旧层: 解除静音, 避免残留静音轨道
            for (var lx = base; lx < state.song.layers.length; lx++) {
                if (state.song.layers[lx]) state.song.layers[lx].lock = 0;
            }
            // 独奏信息写入歌曲扩展字段, 实时播放据此判定可听性
            state.song.solo_layers = soloOut;
            state.soloActive = soloOut.length > 0;
            // 同步已有轨道缓存: rebuildTracks 会保留旧轨道的静音/独奏状态, 这里直接覆盖
            for (var tm = 0; tm < (state.tracks || []).length; tm++) {
                var trk = state.tracks[tm];
                var liOwner = layerOwner[trk.layer];
                if (liOwner === undefined) {
                    // 已不再归属任何片段轨道的旧层: 解除静音/独奏, 避免残留状态影响播放
                    trk.muted = false;
                    trk.solo = false;
                    continue;
                }
                // 静音按每条 NBS 轨道真实 lock 判定: 部分静音时只有被静音的那几条不发声
                var trkLayer = state.song.layers[trk.layer];
                trk.muted = !!(trkLayer && (parseInt(trkLayer.lock) || 0) === 1);
                trk.solo = !!lanes[liOwner].solo;
                // 轨道音量同样跟随片段轨道音量, 播放循环直接读 track.volume
                trk.volume = (trkLayer && isFinite(trkLayer.volume))
                    ? Math.max(0, Math.min(100, Math.round(trkLayer.volume)))
                    : Math.max(0, Math.min(100, isFinite(lanes[liOwner].volume) ? Math.round(lanes[liOwner].volume) : 100));
            }
        }
        // 部分静音的音符在片段缩略图中显示为静音透明度
        state.segmentMuteRelMap = segMuteRel;
        if (state.pianoRoll && state.pianoRoll.setSegmentMuteInfo) {
            state.pianoRoll.setSegmentMuteInfo(segMuteRel);
            state.pianoRoll.segmentSoloActive = anySolo;
        }
        // 片段内容/层映射发生变化: 让 NBS 轨道栏的片段标注颜色缓存失效
        state._segRevision = (state._segRevision || 0) + 1;
        return out;
    }

    // 片段内实际使用的音高层数量 (按 lane 汇总)
    function segmentLaneLayerUsage(laneIdx) {
        var used = {};
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) {
            if (segs[i].lane !== laneIdx) continue;
            var sn = segs[i].notes || [];
            for (var j = 0; j < sn.length; j++) {
                used[isFinite(sn[j].layer) ? sn[j].layer : 0] = true;
            }
        }
        return Object.keys(used).map(Number);
    }

    // 片段编辑新增音高层时, 按 lane 配置补齐 NBS 轨道层, 并把新层 key 记入 lane
    // neededHint: 预计使用的高层数 (放置/粘贴预检可传入); 超限返回 ok:false
    function segmentEnsureLaneLayers(laneIdx, neededHint) {
        segmentEnsureLanes();
        var lane = state.segmentLanes && state.segmentLanes[laneIdx];
        var layers = (state.song && Array.isArray(state.song.layers)) ? state.song.layers : null;
        var NBS_MAX_LAYERS = 65535;
        if (!lane || !layers) return { ok: true, added: 0, keys: [] };
        // 新归属模型: 轨道已有的层集合固定, 音符层差异交给 compose 映射, 不再偷偷追加新层
        var ownedNow = N.segmentLaneOwnedLayers ? N.segmentLaneOwnedLayers(lane, laneIdx) : null;
        if (ownedNow && ownedNow.length) return { ok: true, added: 0, keys: ownedNow };
        var used = segmentLaneLayerUsage(laneIdx);
        var need = used.length;
        if (isFinite(neededHint) && neededHint > need) need = neededHint;
        if (!need) return { ok: true, added: 0, keys: [] };

        // 该 lane 池内已登记的层号; 未登记的层号需要新增 NBS 轨道层
        var missing = [];
        var hasKeySet = false;
        if (Array.isArray(lane.layerKeys)) {
            hasKeySet = true;
            for (var u = 0; u < used.length; u++) {
                if (lane.layerKeys.indexOf(used[u]) < 0) missing.push(used[u]);
            }
        } else if (lane.layerKey !== undefined && lane.layerKey !== null) {
            hasKeySet = true;
            for (var u2 = 0; u2 < used.length; u2++) {
                if (used[u2] !== lane.layerKey) missing.push(used[u2]);
            }
        }

        var base = 0;
        for (var pi = 0; pi < laneIdx; pi++) base += segmentLaneLayerUsage(pi).length;
        // 保留层号间隔后, 新音符可能落在较高的层号上: 层数组至少要覆盖到最大层号
        var maxUsedLayer = 0;
        for (var mu = 0; mu < used.length; mu++) {
            if (used[mu] > maxUsedLayer) maxUsedLayer = used[mu];
        }
        var addCount;
        if (hasKeySet) {
            // 层集合用尽: 缺几个就追加几层
            addCount = missing.length;
        } else {
            // 通道/声部归位的轨道: 保证总层数能承载 base + 本轨所需层数, 或覆盖到最大层号
            addCount = Math.max(0, base + need - layers.length, maxUsedLayer + 1 - layers.length);
        }
        var totalNeeded = Math.max(base + need, maxUsedLayer + 1, layers.length + addCount);
        addCount = Math.max(addCount, totalNeeded - layers.length);
        if (!addCount) {
            // 已有足够 NBS 层, 仅补记缺失的层 key
            if (hasKeySet && missing.length) {
                if (Array.isArray(lane.layerKeys)) {
                    for (var m0 = 0; m0 < missing.length; m0++) lane.layerKeys.push(missing[m0]);
                } else {
                    lane.layerKeys = [lane.layerKey].concat(missing);
                    delete lane.layerKey;
                }
            }
            return { ok: true, added: 0, keys: missing };
        }
        if (layers.length + addCount > NBS_MAX_LAYERS) {
            return { ok: false, added: 0, keys: [], reason: 'layer-limit' };
        }

        var newKeys = [];
        for (var a2 = 0; a2 < addCount; a2++) {
            var key = layers.length;
            layers.push({
                name: lane.name ? lane.name : ('Layer ' + (key + 1)),
                volume: isFinite(lane.volume) ? Math.max(0, Math.min(100, lane.volume)) : 100,
                stereo: 100, lock: 0
            });
            newKeys.push(key);
        }

        // 把新层 key 记入 lane.layerKeys (单层轨道自动升级为层集合)
        if (Array.isArray(lane.layerKeys)) {
            for (var k2 = 0; k2 < missing.length; k2++) {
                if (lane.layerKeys.indexOf(missing[k2]) < 0) lane.layerKeys.push(missing[k2]);
            }
        } else if (lane.layerKey !== undefined && lane.layerKey !== null) {
            var merged = [lane.layerKey];
            for (var k3 = 0; k3 < missing.length; k3++) {
                if (merged.indexOf(missing[k3]) < 0) merged.push(missing[k3]);
            }
            lane.layerKeys = merged;
            delete lane.layerKey;
        }
        // 若 lane 维护层->通道映射, 新层沿用 lane.channel (channel 已定义则保持)
        if (lane.layerChannels) {
            for (var k4 = 0; k4 < missing.length; k4++) {
                if (lane.layerChannels[missing[k4]] === undefined) {
                    lane.layerChannels[missing[k4]] = (lane.channel === undefined ? null : lane.channel);
                }
            }
        }
        // 声部归位: 新增层补记 voice, 保证保存/导出时声部信息完整
        if (state.song && state.song.layer_voice_map && lane.voice !== undefined && lane.voice !== null) {
            var vmap = state.song.layer_voice_map;
            for (var k5 = 0; k5 < used.length; k5++) {
                if (vmap[used[k5]] === undefined) vmap[used[k5]] = lane.voice;
            }
        }
        return { ok: true, added: addCount, keys: missing, layerIndexes: newKeys };
    }

    function segmentAt(tick) {
        var segs = state.segments || [];
        for (var i = 0; i < segs.length; i++) {
            if (tick >= segs[i].start && tick < segs[i].end) return segs[i];
        }
        return null;
    }

    // 删除 [start, end) 内的音符 (就地修改, 保持 state.notes 引用不变)
    function segmentDropNotes(start, end) {
        if (end <= start) return 0;
        var kept = [];
        var removed = 0;
        for (var i = 0; i < state.notes.length; i++) {
            var n = state.notes[i];
            if (n.tick >= start && n.tick < end) { removed++; continue; }
            kept.push(n);
        }
        if (!removed) return 0;
        state.notes.length = 0;
        for (var j = 0; j < kept.length; j++) state.notes.push(kept[j]);
        return removed;
    }

    function segmentSync() {
        if (state.pianoRoll) {
            state.pianoRoll.setSegments(state.segments || []);
            state.pianoRoll.setSegmentLanes(state.segmentLanes || []);
        }
        var n = (state.segments || []).length;
        var cnt = $('segment-count');
        if (cnt) cnt.textContent = String(n);
        var cnt2 = $('seg-tool-count');
        if (cnt2) cnt2.textContent = String(n);
        if (state.segmentsEditMode) renderSegmentSidePanel();
        syncNbsLayerGroups();
    }

    // NBS 模式: 依据片段轨道把 NBS 层分组 (同一轨道的层连续, 不同轨道之间画分割线)
    function syncNbsLayerGroups() {
        if (!state.pianoRoll) return;
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        var groups = [];
        var layers = (state.song && Array.isArray(state.song.layers)) ? state.song.layers : [];
        var total = layers.length || state.pianoRoll.trackCount || 0;
        if (total > 0) {
            var laneOfLayer = N.segmentLayerOwnerMap ? N.segmentLayerOwnerMap() : {};
            var cur = null;
            for (var L2 = 0; L2 < total; L2++) {
                var lane = laneOfLayer[L2];
                if (lane === undefined) { cur = null; continue; }
                if (cur && cur.lane === lane && cur.to === L2 - 1) {
                    cur.to = L2;
                } else {
                    cur = { lane: lane, from: L2, to: L2 };
                    groups.push(cur);
                }
            }
        }
        state.pianoRoll.setLayerGroups(groups);
    }

    // 兼容旧调用: 新模型下片段内容在进入片段模式时统一捕获,
    // 这里只负责让默认片段跟随歌曲长度变化
    function segmentAdoptTick(tick) {
        return segmentFollowSongEnd();
    }

    // 新建一条 NBS 轨道 + 属于它的片段轨道 (放在最后一个普通片段轨道位置)
    // 调用方负责 pushUndo / 界面刷新
    function segmentAppendLaneWithNewTrack() {
        segmentEnsureLanes();
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        if (!state.song) state.song = {};
        if (!Array.isArray(state.song.layers)) state.song.layers = [];
        var layers = state.song.layers;
        layers.push({ name: 'Layer ' + (layers.length + 1), volume: 100, stereo: 100, lock: 0 });
        ensureLayerUids();
        var newLayer = layers.length - 1;
        var laneIdx = N.segmentAppendLaneForLayer(newLayer);
        state._segmentsEdited = true;
        if (state.pianoRoll) state.pianoRoll.trackCount = layers.length;
        if (state.song) state.song.notes = state.notes;
        if (N.setDocumentNotes) N.setDocumentNotes(state.notes);
        syncNbsLayerGroups();
        return laneIdx;
    }

    // 手动添加一条片段轨道 (工具栏「添加轨道」按钮):
    // 新片段轨道默认自带一条属于它的新建 NBS 轨道
    function segmentAddLane() {
        pushUndo();
        var laneIdx = segmentAppendLaneWithNewTrack();
        if (state.pianoRoll) {
            state.pianoRoll.setSegmentLanes(state.segmentLanes);
            state.pianoRoll.render();
        }
        if (N.updateTrackPanelUI) N.updateTrackPanelUI();
        renderSegmentSidePanel();
        markDirty();
        return laneIdx;
    }

    function segmentAfterEdit() {
        // 片段是权威数据: 先缝合回 NBS 音符, 再刷新索引与界面
        segmentCompose();
        if (state.pianoRoll) state.pianoRoll.clearSelection();
        rebuildFromNotes();
        segmentSync();
        // 片段轨道静音/独奏已写入 NBS 轨道 lock: 重建轨道缓存, 让播放立即生效
        if (N.updateTrackPanelUI) N.updateTrackPanelUI();
        if (N.stopUnaudibleTrackAudio) N.stopUnaudibleTrackAudio();
        markDirty();
    }

    // NBS 轨道跨片段轨道移动时, 把源片段轨道上的片段原样搬到目标片段轨道:
    //   keepInSource=false: 源轨道只有这一条 NBS 轨道, 整个片段 (起止/名称/音符) 原样迁移;
    //   keepInSource=true : 源轨道仍有其他 NBS 轨道, 源片段剥出该层音符保留其余,
    //                       目标轨道得到起止与名称相同的片段副本, 只含被移动层的音符。
    // 目标轨道已有完全相同起止的片段时合并音符, 避免重叠; movedLayer 为迁移后的新层号。
    function segmentRelocateLayerSegments(fromLane, toLane, movedLayer, keepInSource) {
        if (fromLane === toLane || toLane < 0) return false;
        var segs = state.segments || [];
        var kept = [];
        var pending = [];
        var nextId = state._segmentIdSeq || 0;
        for (var i = 0; i < segs.length; i++) {
            var seg = segs[i];
            if (seg.lane !== fromLane) { kept.push(seg); continue; }
            if (!keepInSource) {
                // 整段原样迁移
                pending.push(seg);
                continue;
            }
            var mine = [], rest = [];
            var sn = seg.notes || [];
            for (var j = 0; j < sn.length; j++) {
                if (sn[j].layer === movedLayer) mine.push(sn[j]);
                else rest.push(sn[j]);
            }
            seg.notes = rest;
            kept.push(seg);
            if (mine.length) {
                pending.push({
                    id: 0, lane: toLane, start: seg.start, end: seg.end,
                    name: seg.name, notes: mine
                });
            }
        }
        for (var p = 0; p < pending.length; p++) {
            var add = pending[p];
            var target = null;
            for (var k = 0; k < kept.length; k++) {
                var t = kept[k];
                if (t.lane === toLane && t.start === add.start && t.end === add.end) { target = t; break; }
            }
            if (target) {
                // 合并到已有同区间片段: 按 (rel, layer) 去重
                var exist = {};
                for (var e = 0; e < target.notes.length; e++) {
                    exist[target.notes[e].rel + ':' + target.notes[e].layer] = true;
                }
                for (var n = 0; n < add.notes.length; n++) {
                    var key = add.notes[n].rel + ':' + add.notes[n].layer;
                    if (!exist[key]) { target.notes.push(add.notes[n]); exist[key] = true; }
                }
            } else {
                add.lane = toLane;
                if (!add.id) add.id = ++nextId;
                kept.push(add);
            }
        }
        state._segmentIdSeq = nextId;
        state.segments = kept;
        state._segmentsEdited = true;
        return true;
    }

    // 片段跨轨道移动: 把片段音符重定向到目标轨道已有的 NBS 层 key,
    // 这样缝合成 NBS 时音符会真正落到目标轨道的音轨上 (tick 保持不变)。
    function segmentRetargetNotesToLane(seg, targetLane) {
        if (!seg || targetLane === seg.lane) return;
        var lanes = state.segmentLanes || [];
        var target = lanes[targetLane];
        if (!target) return;
        // 新归属模型: 目标轨道拥有的 NBS 层固定, 片段音符重定向到这些层
        var tlist = N.segmentLaneOwnedLayers ? N.segmentLaneOwnedLayers(target, targetLane) : [];
        if (!tlist.length) {
            var tkeys = {};
            var segs = state.segments || [];
            for (var i = 0; i < segs.length; i++) {
                if (segs[i].lane !== targetLane || segs[i] === seg) continue;
                var sn = segs[i].notes || [];
                for (var j = 0; j < sn.length; j++) {
                    if (isFinite(sn[j].layer)) tkeys[sn[j].layer] = true;
                }
            }
            tlist = Object.keys(tkeys).map(Number).sort(function(a, b) { return a - b; });
        }
        if (!tlist.length) return;
        var skeys = {};
        for (var n = 0; n < seg.notes.length; n++) {
            if (isFinite(seg.notes[n].layer)) skeys[seg.notes[n].layer] = true;
        }
        var slist = Object.keys(skeys).map(Number).sort(function(a, b) { return a - b; });
        var map = {};
        for (var k = 0; k < slist.length; k++) {
            map[slist[k]] = tlist[Math.min(k, tlist.length - 1)];
        }
        for (var m = 0; m < seg.notes.length; m++) {
            var nk = seg.notes[m].layer;
            if (map[nk] !== undefined) seg.notes[m].layer = map[nk];
        }
    }

    // 拖动片段提交: mode = 'body'(移动, 可换 lane) / 'left' / 'right'
    // 允许同轨时间重叠 (后绘制的片段覆盖先绘制的): 这里只做 clamp, 不再因重叠回退/放弃
    function segmentCommitDrag(id, newStart, newEnd, newLane, mode) {
        var seg = segmentById(id);
        if (!seg) return;
        newStart = Math.max(0, Math.floor(newStart));
        newEnd = Math.max(newStart + 1, Math.floor(newEnd));
        if (typeof newLane !== 'number' || !isFinite(newLane)) newLane = seg.lane;
        newLane = Math.max(0, Math.min(segmentLaneCount() - 1, newLane));
        // 禁止把片段拖进/裁剪到特殊轨道 (compose 会跳过 special lane, 落进去等于丢数据)
        if (specialLaneBlocked(newLane)) { blockSpecialLaneTip(); return; }
        if (newStart === seg.start && newEnd === seg.end && newLane === seg.lane) return;
        pushUndo();
        state._segmentsEdited = true;
        var oStart = seg.start, oEnd = seg.end;
        var oldLane = seg.lane;
        if (mode === 'left') {
            var cutL = newStart - oStart;
            if (cutL > 0) {
                seg.notes = seg.notes.filter(function(n) { return (n.rel || 0) >= cutL; });
                for (var i = 0; i < seg.notes.length; i++) seg.notes[i].rel = (seg.notes[i].rel || 0) - cutL;
            }
            seg.start = newStart;
            seg.end = Math.max(newStart + 1, oEnd);
        } else if (mode === 'right') {
            var maxRel = newEnd - oStart;
            seg.notes = seg.notes.filter(function(n) { return (n.rel || 0) < maxRel; });
            seg.end = newEnd;
        } else {
            seg.start = newStart;
            seg.end = newEnd;
        }
        // 跨轨道移动: 先把音符重定向到目标轨道的 NBS 层, 再改归属并缝合
        if (oldLane !== newLane) segmentRetargetNotesToLane(seg, newLane);
        seg.lane = newLane;
        segmentAfterEdit();
    }

    // 在播放头处分割选中片段
    function segmentSplit() {
        var at = Math.max(0, Math.floor(state.currentTick || 0));
        var seg = segmentAt(at) || segmentSelected();
        if (!seg || at <= seg.start || at >= seg.end) return false;
        if (specialLaneBlocked(seg.lane)) { blockSpecialLaneTip(); return false; }
        pushUndo();
        state._segmentsEdited = true;
        var cut = at - seg.start;
        var leftNotes = [], rightNotes = [];
        for (var i = 0; i < seg.notes.length; i++) {
            var nn = seg.notes[i];
            if ((nn.rel || 0) < cut) leftNotes.push(nn);
            else {
                var c = {};
                for (var k in nn) if (Object.prototype.hasOwnProperty.call(nn, k)) c[k] = nn[k];
                c.rel = (nn.rel || 0) - cut;
                rightNotes.push(c);
            }
        }
        var right = {
            id: ++state._segmentIdSeq, lane: seg.lane, start: at, end: seg.end,
            name: seg.name + '·2', notes: rightNotes
        };
        seg.notes = leftNotes;
        seg.end = at;
        state.segments.push(right);
        if (state.pianoRoll) {
            state.pianoRoll.segmentSelectedIds = [right.id];
            state.pianoRoll.segmentSelectedId = right.id;
        }
        segmentAfterEdit();
        return true;
    }

    // 左剪裁: 把选中片段的起点裁到播放头 (丢弃左侧音符)
    function segmentTrimLeft() {
        var seg = segmentSelected();
        var at = Math.floor(state.currentTick || 0);
        if (!seg || at <= seg.start || at >= seg.end) return false;
        if (specialLaneBlocked(seg.lane)) { blockSpecialLaneTip(); return false; }
        segmentCommitDrag(seg.id, at, seg.end, seg.lane, 'left');
        return true;
    }

    // 右剪裁: 把选中片段的终点裁到播放头 (丢弃右侧音符)
    function segmentTrimRight() {
        var seg = segmentSelected();
        var at = Math.floor(state.currentTick || 0);
        if (!seg || at <= seg.start || at >= seg.end) return false;
        if (specialLaneBlocked(seg.lane)) { blockSpecialLaneTip(); return false; }
        segmentCommitDrag(seg.id, seg.start, at, seg.lane, 'right');
        return true;
    }

    function segmentCopy() {
        var seg = segmentSelected();
        if (!seg) return false;
        // 源片段在特殊轨道上时禁止复制 (special lane 恒无片段, 仅脏数据兜底)
        if (specialLaneBlocked(seg.lane)) { blockSpecialLaneTip(); return false; }
        var arr = [];
        for (var i = 0; i < seg.notes.length; i++) {
            var n = seg.notes[i];
            arr.push({
                rel: n.rel || 0, layer: n.layer || 0, instrument: n.instrument,
                key: n.key, velocity: n.velocity, pan: n.pan, pitch: n.pitch || 0
            });
        }
        state.segmentClipboard = {
            duration: seg.end - seg.start, notes: arr,
            lane: seg.lane, start: seg.start, name: seg.name
        };
        return true;
    }

    // 粘贴: 放到被复制片段的正下方一行 + 相同起点 (用户确认的规则)
    function segmentPaste() {
        var clip = state.segmentClipboard;
        if (!clip || !clip.notes) return false;
        pushUndo();
        segmentEnsureLanes();
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        var at = Math.max(0, Math.floor(clip.start || 0));
        var dur = Math.max(1, clip.duration || 1);
        var lane = Math.min(segmentLaneCount() - 1, (clip.lane || 0) + 1);
        // 粘贴落点跳过 special lane: 特殊轨道不能作为粘贴目标
        while (lane < segmentLaneCount() && (segmentLaneOverlaps(lane, at, at + dur, null) || specialLaneBlocked(lane))) lane++;
        if (lane >= segmentLaneCount()) {
            // 新片段轨道默认自带一条属于它的新建 NBS 轨道
            lane = segmentAppendLaneWithNewTrack();
        }
        var nid = ++state._segmentIdSeq;
        // 目标轨道的 NBS 层归属固定: 把复制的音符层重定向到目标轨道的层
        var targetLaneObj = state.segmentLanes[lane];
        var targetOwned = (targetLaneObj && N.segmentLaneOwnedLayers) ? N.segmentLaneOwnedLayers(targetLaneObj, lane) : [];
        var clipLayerSet = {};
        for (var ci = 0; ci < clip.notes.length; ci++) {
            var cL = isFinite(clip.notes[ci].layer) ? clip.notes[ci].layer : 0;
            clipLayerSet[cL] = true;
        }
        var clipLayers = Object.keys(clipLayerSet).map(Number).sort(function(a, b) { return a - b; });
        var pasteLayerMap = {};
        if (targetOwned.length) {
            for (var cli = 0; cli < clipLayers.length; cli++) {
                pasteLayerMap[clipLayers[cli]] = targetOwned[Math.min(cli, targetOwned.length - 1)];
            }
        }
        var notes = [];
        for (var i = 0; i < clip.notes.length; i++) {
            var c = clip.notes[i];
            var origLayer = isFinite(c.layer) ? c.layer : 0;
            notes.push({
                rel: c.rel || 0,
                layer: pasteLayerMap[origLayer] !== undefined ? pasteLayerMap[origLayer] : origLayer,
                instrument: c.instrument,
                key: c.key, velocity: c.velocity,
                pan: (c.pan === undefined ? 50 : c.pan), pitch: c.pitch || 0
            });
        }
        state.segments.push({
            id: nid, lane: lane, start: at, end: at + dur,
            name: (clip.name || '片段') + ' 副本', notes: notes
        });
        if (state.pianoRoll) {
            state.pianoRoll.segmentSelectedIds = [nid];
            state.pianoRoll.segmentSelectedId = nid;
        }
        segmentAfterEdit();
        return true;
    }

    // 删除选中片段 (支持多选)
    function segmentDelete() {
        var ids = segmentSelectedIds();
        if (!ids.length) return false;
        // 选中片段落在特殊轨道上时禁止删除 (脏数据兜底)
        for (var di = 0; di < ids.length; di++) {
            var dseg = segmentById(ids[di]);
            if (dseg && specialLaneBlocked(dseg.lane)) { blockSpecialLaneTip(); return false; }
        }
        pushUndo();
        state._segmentsEdited = true;
        var keep = [];
        for (var i = 0; i < state.segments.length; i++) {
            if (ids.indexOf(state.segments[i].id) < 0) keep.push(state.segments[i]);
        }
        state.segments = keep;
        if (state.pianoRoll) {
            state.pianoRoll.segmentSelectedIds = [];
            state.pianoRoll.segmentSelectedId = null;
        }
        segmentAfterEdit();
        return true;
    }

    // 右键「合并片段」: 仅同 lane 且首尾相接的两个选中片段
    function segmentMergeSelected() {
        var ids = segmentSelectedIds();
        if (ids.length !== 2) return false;
        var a = segmentById(ids[0]), b = segmentById(ids[1]);
        if (!a || !b) return false;
        if (a.lane !== b.lane) return false;
        // 特殊轨道上的片段禁止合并
        if (specialLaneBlocked(a.lane)) { blockSpecialLaneTip(); return false; }
        var left = a.start <= b.start ? a : b;
        var right = left === a ? b : a;
        if (left.end !== right.start) return false;
        pushUndo();
        state._segmentsEdited = true;
        var notes = left.notes.slice();
        var off = right.start - left.start;
        for (var i = 0; i < right.notes.length; i++) {
            var nn = right.notes[i];
            notes.push({
                rel: (nn.rel || 0) + off, layer: nn.layer || 0, instrument: nn.instrument,
                key: nn.key, velocity: nn.velocity, pan: nn.pan, pitch: nn.pitch || 0
            });
        }
        left.end = right.end;
        left.notes = notes;
        state.segments = state.segments.filter(function(s) { return s.id !== right.id; });
        if (state.pianoRoll) {
            state.pianoRoll.segmentSelectedIds = [left.id];
            state.pianoRoll.segmentSelectedId = left.id;
        }
        segmentAfterEdit();
        return true;
    }

    // 合并全部片段: 按 lane 从上到下、时间从左到右首尾相接, 合成 lane0 的单片段
    function segmentMergeAll() {
        segmentEnsure();
        var sorted = segmentSorted();
        if (sorted.length <= 1) return false;
        pushUndo();
        var pos = 0;
        var merged = [];
        for (var i = 0; i < sorted.length; i++) {
            var s = sorted[i];
            var span = Math.max(1, s.end - s.start);
            for (var j = 0; j < s.notes.length; j++) {
                var nn = s.notes[j];
                merged.push({
                    rel: pos + (nn.rel || 0), layer: nn.layer || 0,
                    instrument: nn.instrument, key: nn.key, velocity: nn.velocity,
                    pan: nn.pan, pitch: nn.pitch || 0
                });
            }
            pos += span;
        }
        state.segments = [{
            id: ++state._segmentIdSeq, lane: 0, start: 0,
            end: Math.max(pos, 1), name: '片段 1', notes: merged
        }];
        state.segmentLanes = [{
            id: 1, muted: false, solo: false, volume: 100, height: SEG_DEFAULT_LANE_H
        }];
        state._segmentsEdited = false;
        if (state.pianoRoll) {
            state.pianoRoll.segmentSelectedIds = [state.segments[0].id];
            state.pianoRoll.segmentSelectedId = state.segments[0].id;
        }
        segmentAfterEdit();
        return true;
    }

    // 右键「导出片段」: 以该片段为完整歌曲导出 NBS (tick 从 0 开始)
    function segmentExportOne(id) {
        var seg = segmentById(id);
        if (!seg) return;
        if (N.autoSaveBeforeExport) N.autoSaveBeforeExport();
        var used = {};
        for (var i = 0; i < seg.notes.length; i++) used[seg.notes[i].layer || 0] = true;
        var rels = Object.keys(used).map(Number).sort(function(a, b) { return a - b; });
        var map = {};
        for (var r = 0; r < rels.length; r++) map[rels[r]] = r;
        var notes = [];
        for (var j = 0; j < seg.notes.length; j++) {
            var n = seg.notes[j];
            notes.push({
                id: 'part_' + j, tick: n.rel || 0, layer: map[n.layer || 0] || 0,
                instrument: n.instrument, key: n.key, velocity: n.velocity,
                pan: isFinite(n.pan) ? n.pan : 50, pitch: n.pitch || 0
            });
        }
        var song = {
            name: seg.name || '片段',
            song_name: seg.name || '片段',
            author: (state.song && state.song.author) || '',
            original_author: (state.song && state.song.original_author) || '',
            description: (state.song && state.song.description) || '',
            tempo: (state.song && state.song.tempo) || state.tempo || 20,
            solo_layers: [],
            notes: notes,
            layers: rels.map(function(_, idx) {
                return { name: 'Layer ' + (idx + 1), volume: 100, stereo: 100, lock: 0 };
            })
        };
        NBSClient.saveNBS(song).then(function(blob) {
            dlBlob(blob, (seg.name || 'segment') + '.nbs');
        }).catch(function(err) {
            showAppAlert('片段导出失败: ' + (err && err.message ? err.message : '未知错误'),
                { title: '导出失败', icon: 'fa-solid fa-triangle-exclamation' });
        });
    }

    // 侧边板 (轨道头): 每行 = 一条片段轨道 lane
    // 布局: [色点 + 名称 ..... M S] / [音量旋钮 + 数值]
    var _sidePanelRetry = 0;
    // 旋钮角度范围: -135° ~ +135° (共 270°) 映射音量 0~100
    function knobAngle(v) { return -135 + 270 * Math.max(0, Math.min(100, v)) / 100; }

    // ---- 轨道实时电平表: 单个全局定时器, 播放时用 rAF, 停止后短暂淡出再休眠 ----
    var _meterRAF = null;
    var _meterTimer = null;
    var _meterValues = [];
    var _meterPeaks = [];
    var _meterIdleDelay = 90;      // 空闲轮询间隔 (ms): 越短起播/停播越及时

    function stopLaneMeterLoop() {
        if (_meterRAF) {
            cancelAnimationFrame(_meterRAF);
            _meterRAF = null;
        }
        if (_meterTimer) {
            clearTimeout(_meterTimer);
            _meterTimer = null;
        }
    }

    function ensureLaneMeterLoop() {
        if (_meterRAF || _meterTimer) return;
        if (typeof requestAnimationFrame === 'function') {
            _meterRAF = requestAnimationFrame(laneMeterTick);
        }
    }

    // 播放/停止瞬间立即唤醒: 否则要等空闲轮询到点才切到 rAF, 起播时电平会慢半拍
    function wakeLaneMeter() {
        if (!state.segmentsEditMode) return;
        if (_meterTimer) {
            clearTimeout(_meterTimer);
            _meterTimer = null;
        }
        if (!_meterRAF && typeof requestAnimationFrame === 'function') {
            _meterRAF = requestAnimationFrame(laneMeterTick);
        }
    }

    // 把当前电平值写到 DOM (重建侧栏后立即调用一次, 避免电平条闪回 0)
    function paintLaneMeters(rows) {
        if (!rows) return 0;
        var lit = 0;
        for (var i = 0; i < rows.length; i++) {
            var idx = parseInt(rows[i].getAttribute('data-lane'), 10);
            if (!isFinite(idx)) continue;
            var cur = _meterValues[idx] || 0;
            var peak = _meterPeaks[idx] || 0;
            var fill = rows[i].querySelector('.seg-lane-meter-fill');
            var peakEl = rows[i].querySelector('.seg-lane-meter-peak');
            if (fill) fill.style.width = (cur * 100).toFixed(1) + '%';
            if (peakEl) peakEl.style.left = Math.min(99.5, peak * 100).toFixed(1) + '%';
            var lane = state.segmentLanes[idx];
            rows[i].classList.toggle('muted', !!(lane && lane.muted));
            if (cur > 0 || peak > 0) lit++;
        }
        return lit;
    }

    function laneMeterTick() {
        _meterRAF = null;
        _meterTimer = null;
        var panel = $('segment-side-panel');
        if (!state.segmentsEditMode || !panel || panel.style.display === 'none') {
            _meterValues = [];
            _meterPeaks = [];
            return;
        }
        var playing = !!state.isPlaying;
        var levels = [];
        if (window.AudioEngine && AudioEngine.getTrackLevels) {
            // 传入缝合时建立的「轨道 -> 全局 layer」映射: 比 lane 自带的 layerKeys 更准
            try {
                levels = AudioEngine.getTrackLevels(state.segmentLanes, state.segmentLaneLayerRanges) || [];
            } catch (e) { levels = []; }
        }
        var rows = panel.querySelectorAll('.seg-lane-meter');
        for (var i = 0; i < rows.length; i++) {
            var idx = parseInt(rows[i].getAttribute('data-lane'), 10);
            if (!isFinite(idx)) continue;
            var target = playing ? (isFinite(levels[idx]) ? levels[idx] : 0) : 0;
            var cur = _meterValues[idx] || 0;
            // 起音快 (0.62), 回落慢 (0.22): 电平条跟手又不会闪
            if (target > cur) cur += (target - cur) * 0.62;
            else cur += (target - cur) * (playing ? 0.22 : 0.34);
            if (cur < 0.004) cur = 0;
            _meterValues[idx] = cur;

            // 峰值保持: 播放时缓慢回落, 停止时快速跟随归零
            var peak = _meterPeaks[idx] || 0;
            if (cur > peak) peak = cur;
            else peak = Math.max(cur, peak - (playing ? 0.02 : 0.05));
            if (peak < 0.004) peak = 0;
            _meterPeaks[idx] = peak;
        }
        var lit = paintLaneMeters(rows);
        if (playing || lit > 0) {
            // 播放中与淡出阶段都用 rAF 平滑跟进
            _meterRAF = requestAnimationFrame(laneMeterTick);
        } else {
            // 空闲时低频轮询, 播放开始后由 wakeLaneMeter() 立刻切回 rAF
            _meterTimer = setTimeout(laneMeterTick, _meterIdleDelay);
        }
    }

    // 旋钮视觉同步 (拖动 / 滚轮 / 双击共用)
    function syncLaneKnobUI(panel, idx, v) {
        if (!panel) return;
        var knob = panel.querySelector('.seg-lane-knob[data-lane="' + idx + '"]');
        if (knob) {
            knob.style.setProperty('--seg-v', v);
            knob.classList.toggle('zero', v <= 0);
            var dial = knob.querySelector('.seg-lane-knob-dial');
            if (dial) dial.style.transform = 'rotate(' + knobAngle(v) + 'deg)';
        }
        var valEl = panel.querySelector('.seg-lane-knob-val[data-lane="' + idx + '"]');
        if (valEl) valEl.textContent = v;
    }

    function renderSegmentSidePanel() {
        var panel = $('segment-side-panel');
        var pr = state.pianoRoll;
        if (!panel || !pr) return;
        if (!state.segmentsEditMode) { panel.style.display = 'none'; stopLaneMeterLoop(); return; }
        if (window.innerWidth <= 768) { panel.style.display = 'none'; stopLaneMeterLoop(); return; }
        panel.style.display = 'block';
        // 侧栏底色由画布底衬绘制 (与 NBS 音轨栏同一透明度), DOM 层保持透明避免叠加变实
        panel.style.background = 'transparent';
        var top = pr.getSegmentAreaTop ? pr.getSegmentAreaTop() : 0;
        // 侧边板底部让位于片段模式的时间栏 (默认在底部), 否则「添加音轨」按钮会压在时间栏上
        var areaBottom = pr._editAreaBottom ? pr._editAreaBottom() : pr.displayHeight;
        var availH = Math.max(0, areaBottom - top);
        panel.style.top = top + 'px';
        panel.style.height = availH + 'px';
        panel.style.width = (pr.getSegmentPanelWidth ? pr.getSegmentPanelWidth() : 120) + 'px';
        // 底部固定「添加音轨」按钮占用 26px, 轨道行不与它重叠
        var laneVisibleH = Math.max(0, availH - 26);
        var colors = (N.SEG_LANE_COLORS) || ['#4fc3f7'];
        var html = '';
        var renderedRows = 0;
        for (var i = 0; i < state.segmentLanes.length; i++) {
            var ln = state.segmentLanes[i];
            var relY = pr.getSegmentLaneRelTop ? pr.getSegmentLaneRelTop(i) : 0;
            var rh = ln.height;
            if (relY + rh < 0 || relY > laneVisibleH) continue;
            renderedRows++;
            var lc = (typeof ln.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(ln.color))
                ? ln.color : colors[i % colors.length];
            var vol = Math.round(isFinite(ln.volume) ? ln.volume : 100);
            // 特殊轨道 (歌词/音频): 锁定样式, 名称前缀 🔒 + 类型名, 不可编辑
            var isSpecial = !!(ln && ln.special);
            var laneLabel = '';
            if (isSpecial) {
                laneLabel = '🔒 ' + (ln.special.kind === 'lyric' ? i18nText('歌词轨道') : i18nText('音频轨道'));
                if (ln.name) laneLabel += ' · ' + ln.name;
            }
            html += '<div class="seg-lane-row' + (isSpecial ? ' seg-lane-locked' : '') + '" data-lane="' + i + '"'
                + ' style="top:' + relY + 'px;height:' + rh + 'px;' + (isSpecial ? 'background:rgba(0,0,0,.22);' : '') + '">'
                + '<div class="seg-lane-title">'
                + '<span class="seg-lane-head"><span class="seg-lane-color" data-act="color" title="' + i18nText('轨道颜色') + '" style="background:' + lc + '"></span>'
                + '<span class="seg-lane-name" title="' + escapeHtml(isSpecial ? laneLabel : (ln.name || '')) + '">'
                + escapeHtml(isSpecial ? laneLabel : (ln.name || (i18nText('轨道') + ' ' + (i + 1)))) + '</span></span>'
                + '<span>'
                // 静音/独奏合并为单个圆形开关: 左键静音, 右键独奏
                + '<button class="seg-lane-mute' + (ln.muted ? ' is-muted' : '') + (ln.partialMute ? ' is-partial' : '') + (ln.solo ? ' is-solo' : '') + '" data-act="mute" title="'
                + (ln.partialMute ? i18nText('该轨道的部分NBS轨道被静音') : i18nText('左键静音，右键独奏')) + '"></button>'
                + '</span></div>'
                + '<div class="seg-lane-volrow">'
                + '<div class="seg-lane-knob' + (vol <= 0 ? ' zero' : '') + '" data-lane="' + i + '" style="--seg-v:' + vol + '" title="' + i18nText('音量') + '">'
                + '<div class="seg-lane-knob-dial" style="transform:rotate(' + knobAngle(vol) + 'deg)"></div></div>'
                + '<div class="seg-lane-meter" data-lane="' + i + '">'
                + '<div class="seg-lane-meter-fill"></div><div class="seg-lane-meter-peak"></div>'
                + '</div>'
                + '<span class="seg-lane-knob-val" data-lane="' + i + '">' + vol + '</span>'
                + '</div>'
                + '<div class="seg-lane-resize" data-lane="' + i + '"></div>'
                + '</div>';
        }
        // 侧栏底部固定「添加音轨」入口: 始终贴住面板底边, 不随轨道滚动移动
        html += '<button class="seg-lane-add" data-act="add-lane" title="' + i18nText('添加音轨') + '">'
            + '<i class="fa-solid fa-plus"></i><span>' + i18nText('添加音轨') + '</span></button>';
        panel.innerHTML = html;
        // 重建 DOM 后立刻把当前电平画回去: 否则新的 fill 从 0 宽度开始, 要等下一帧才显示
        // (拖动音量 / 改颜色 / 改行高都会重建侧栏, 不重画就会看到电平条闪一下)
        paintLaneMeters(panel.querySelectorAll('.seg-lane-meter'));
        ensureLaneMeterLoop();

        // 有轨道但一条都没渲染出来 → 说明画布尺寸尚未就绪, 下一帧重试 (最多 3 次)
        if (renderedRows === 0 && state.segmentLanes.length > 0 && _sidePanelRetry < 3) {
            _sidePanelRetry++;
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(renderSegmentSidePanel);
            }
        } else {
            _sidePanelRetry = 0;
        }
    }

    // 轨道颜色: 使用统一取色器浮层 (36-color-picker.js)
    // 拖动色轮时实时应用到 lane.color 并重绘;
    // 点「确定」才持久化 (支持 Ctrl+Z 撤回), 取消/遮罩关闭则自动还原原色。
    function openLaneColorPop(idx, anchorEl) {
        var ln = state.segmentLanes[idx];
        if (!ln || !N.openColorPicker) return;
        var prevColor = (/^#[0-9a-fA-F]{6}$/.test(ln.color || '') ? ln.color : '');
        var cur = prevColor || (N.SEG_LANE_COLORS && N.SEG_LANE_COLORS[idx % N.SEG_LANE_COLORS.length]) || '#4fc3f7';
        N.openColorPicker({
            color: cur,
            anchorEl: anchorEl,
            title: i18nText('轨道颜色'),
            // 预设色板: 轨道原始配色 (FL Studio 风格)
            swatches: (N.SEG_LANE_COLORS || []).slice(),
            onInput: function(hex) {
                ln.color = hex;
                if (state.pianoRoll) state.pianoRoll.render();
                renderSegmentSidePanel();
            },
            onCommit: function(hex) {
                if (prevColor && hex === prevColor) return;
                // 撤回支持: 先还原旧值再快照, 保证 undo 回到改动前状态
                if (prevColor) ln.color = prevColor;
                else delete ln.color;
                pushUndo();
                ln.color = hex;
                if (state.pianoRoll) state.pianoRoll.render();
                renderSegmentSidePanel();
                markDirty();
            },
            onCancel: function() {
                if (!prevColor) {
                    delete ln.color;
                } else {
                    ln.color = prevColor;
                }
                if (state.pianoRoll) state.pianoRoll.render();
                renderSegmentSidePanel();
            }
        });
    }

    // 轨道重命名: 双击名称进入行内编辑, Enter/失焦提交, Esc 取消
    function startLaneRename(idx, nameEl) {
        var ln = state.segmentLanes[idx];
        if (!ln || !nameEl || nameEl.querySelector('input')) return;
        // 特殊轨道名称跟随源轨道 (歌词/音频), 不允许在片段侧栏重命名
        if (ln.special) {
            showSmallTip(i18nText('特殊轨道不能合并或编辑'));
            return;
        }
        var old = typeof ln.name === 'string' ? ln.name : '';
        var input = document.createElement('input');
        input.className = 'seg-lane-name-input';
        input.type = 'text';
        input.maxLength = 32;
        input.value = old;
        input.spellcheck = false;
        nameEl.textContent = '';
        nameEl.appendChild(input);
        input.focus();
        input.select();
        var done = false;
        function finish(commit) {
            if (done) return;
            done = true;
            var v = input.value.trim();
            if (commit && v !== old) {
                // 撤回支持: 先还原旧名再快照, 保证 undo 回到改名前
                ln.name = old;
                pushUndo();
                ln.name = v;
                markDirty();
            }
            renderSegmentSidePanel();
        }
        input.addEventListener('keydown', function(e) {
            // 防止全局快捷键/按键控制干扰行内编辑
            e.stopPropagation();
            if (e.key === 'Enter') { e.preventDefault(); finish(true); }
            else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        });
        input.addEventListener('blur', function() { finish(true); });
        input.addEventListener('pointerdown', function(e) { e.stopPropagation(); });
    }

    var _segLaneResize = null;
    // 应用轨道音量: 缝合 + 刷新 (音量写入该轨道覆盖的 N 个 NBS 轨道, 不改写音符力度)
    function applyLaneVolume(idx, v) {
        var ln = state.segmentLanes[idx];
        if (!ln) return;
        ln.volume = Math.max(0, Math.min(100, Math.round(v)));
        // 用户显式调整音量: 覆盖全部对应 NBS 轨道, 清除部分音量状态
        ln.partialVolume = false;
        segmentCompose();
        if (state.pianoRoll) state.pianoRoll.setNotes(state.notes);
        rebuildFromNotes();
        // 同步音轨栏显示的音量 (rebuildTracks 会保留已写入的 track.volume)
        if (N.updateTrackPanelUI) N.updateTrackPanelUI();
        markDirty();
    }

    // 从 NBS 轨道真实状态回推片段轨道状态 (进入片段模式 / NBS 端改动静音时调用):
    //   - 全部静音 → 轨道静音; 部分静音 → 部分静音 (M 按钮显示绿色)
    //   - 音量全部一致则同步, 不一致标记为部分音量, 避免缝合成整轨覆盖
    // 这样在 NBS 模式解除/部分解除静音、移动轨道后都能正确回显。
    function segmentSyncLaneStateFromLayers() {
        if (!Array.isArray(state.segmentLanes) || !state.segmentLanes.length) return;
        ensureLayerUids();
        var layers = (state.song && state.song.layers) || [];
        var segs = state.segments || [];
        var soloMap = {};
        if (state.song && Array.isArray(state.song.solo_layers)) {
            for (var si = 0; si < state.song.solo_layers.length; si++) {
                soloMap[parseInt(state.song.solo_layers[si], 10)] = true;
            }
        }
        for (var i = 0; i < state.segmentLanes.length; i++) {
            var ln = state.segmentLanes[i];
            if (!ln || ln.special) continue;
            // 统一按归属辅助函数解析当前层号 (uid → layerKeys → 片段音符)
            var idxs = N.segmentLaneOwnedLayers ? N.segmentLaneOwnedLayers(ln, i) : [];
            if (!idxs.length) continue;
            var mutedCount = 0, soloCount = 0;
            var vols = [];
            var uids = [];
            for (var j = 0; j < idxs.length; j++) {
                var lay = layers[idxs[j]];
                if (!lay) continue;
                if ((parseInt(lay.lock) || 0) === 1) mutedCount++;
                if (soloMap[idxs[j]]) soloCount++;
                if (isFinite(lay.volume)) vols.push(Math.round(lay.volume));
                if (lay.uid) uids.push(lay.uid);
            }
            ln.muted = mutedCount > 0 && mutedCount === idxs.length;
            ln.partialMute = mutedCount > 0 && mutedCount < idxs.length;
            ln.solo = soloCount > 0;
            ln.partialSolo = soloCount > 0 && soloCount < idxs.length;
            if (vols.length) {
                var same = true;
                for (var v = 1; v < vols.length; v++) {
                    if (vols[v] !== vols[0]) { same = false; break; }
                }
                ln.volume = vols[0];
                ln.partialVolume = !same;
            }
            if (uids.length) ln.layerUids = uids;
            ln.layerKeys = idxs.slice();
            ln.layerKey = idxs[0];
        }
        if (state.segmentsEditMode) renderSegmentSidePanel();
        else if (state.pianoRoll && state.pianoRoll.render) state.pianoRoll.render();
    }

    // 片段模式右键独奏:
    //   目标关闭 → 关闭其他全部, 目标亮起
    //   目标亮起且有其他亮起 → 只保留目标亮起
    //   目标亮起且只有它亮 → 全部亮起
    function segmentToggleLaneSolo(idx) {
        var lanes = state.segmentLanes || [];
        var targetOn = false, onCount = 0;
        for (var i = 0; i < lanes.length; i++) {
            var ln = lanes[i];
            if (!ln || ln.special) continue;
            if (!ln.muted) onCount++;
            if (i === idx) targetOn = !ln.muted;
        }
        var isolate = !targetOn || onCount >= 2;
        for (var k = 0; k < lanes.length; k++) {
            var lane = lanes[k];
            if (!lane || lane.special) continue;
            if (isolate && k !== idx) {
                lane.muted = true;
                lane.partialMute = false;
            } else if (!isolate) {
                // 只有当前轨道亮 → 全部开启
                lane.muted = false;
                lane.partialMute = false;
            } else if (k === idx) {
                // 目标轨道保持亮起 (部分静音也保留)
                lane.muted = false;
            }
            lane.solo = false;
        }
        segmentAfterEdit();
    }

    function bindSegmentSidePanel() {
        var panel = $('segment-side-panel');
        if (!panel || panel._bound) return;
        panel._bound = true;
        panel.addEventListener('click', function(e) {
            // 底部「添加音轨」按钮: 弹出轨道类型菜单 (NBS 音轨 / 歌词轨道 / 音频轨道)
            var addBtn = e.target.closest ? e.target.closest('.seg-lane-add') : null;
            if (addBtn) {
                if (typeof N.showAddTrackMenu === 'function') {
                    var addRect = addBtn.getBoundingClientRect();
                    N.showAddTrackMenu(addRect.left, addRect.top, 'segment', addRect);
                } else {
                    segmentAddLane();
                }
                return;
            }
            // 颜色点: 打开色板弹层
            var cd = e.target.closest ? e.target.closest('.seg-lane-color') : null;
            if (cd) {
                var cRow = cd.closest('.seg-lane-row');
                if (cRow) openLaneColorPop(parseInt(cRow.getAttribute('data-lane'), 10), cd);
                return;
            }
            var btn = e.target.closest ? e.target.closest('.seg-lane-mute') : null;
            if (!btn) return;
            var row = btn.closest('.seg-lane-row');
            if (!row) return;
            var idx = parseInt(row.getAttribute('data-lane'), 10);
            var ln = state.segmentLanes[idx];
            if (!ln) return;
            var act = btn.getAttribute('data-act');
            if (act === 'mute') {
                if (ln.partialMute) {
                    // 部分静音: 再次点击 = 全部解除静音
                    ln.partialMute = false;
                    ln.muted = false;
                } else {
                    ln.muted = !ln.muted;
                    ln.partialMute = false;
                }
            }
            segmentAfterEdit();
        });
        // 右键圆形开关 = 独奏: 静音其他片段轨道 (再次右键恢复)
        panel.addEventListener('contextmenu', function(e) {
            var btn = e.target.closest ? e.target.closest('.seg-lane-mute') : null;
            if (!btn) return;
            e.preventDefault();
            var row = btn.closest('.seg-lane-row');
            if (!row) return;
            var idx = parseInt(row.getAttribute('data-lane'), 10);
            if (!state.segmentLanes[idx]) return;
            segmentToggleLaneSolo(idx);
        });
        // 轨道名称: 双击进入行内重命名
        panel.addEventListener('dblclick', function(e) {
            var nameEl = e.target.closest ? e.target.closest('.seg-lane-name') : null;
            if (!nameEl) return;
            var row = nameEl.closest('.seg-lane-row');
            if (!row) return;
            startLaneRename(parseInt(row.getAttribute('data-lane'), 10), nameEl);
        });
        // 音量旋钮: Pointer Events 统一鼠标与触屏, 按住上下拖动 (向上增大),
        // 灵敏度约 40 音量 / 100px; 滚轮微调; 双击恢复 100
        // 鼠标拖动时锁定指针 (Pointer Lock): 光标隐藏且不再移动, 但持续上报相对位移,
        // 因此可以一直往上/往下拖而不会撞到屏幕边缘停住。
        // 拖动中只改数值与旋钮外观, 松手时才烘焙进音符 (compose 很重, 每帧调用会卡顿)。
        var _knobDrag = null;

        function endKnobDrag(commit) {
            var d = _knobDrag;
            if (!d) return;
            _knobDrag = null;
            document.removeEventListener('mousemove', d.onLockMove, true);
            document.removeEventListener('mouseup', d.onUp, true);
            document.removeEventListener('pointermove', d.onPointerMove, true);
            document.removeEventListener('pointerup', d.onUp, true);
            document.removeEventListener('pointercancel', d.onUp, true);
            document.removeEventListener('pointerlockchange', d.onLockChange);
            if (document.pointerLockElement === d.knob) {
                try { document.exitPointerLock(); } catch (er) {}
            }
            document.body.style.cursor = '';
            document.body.classList.remove('knob-pointer-locked');
            if (commit && d.ln.volume !== d.startV) {
                applyLaneVolume(d.idx, d.ln.volume);
            }
        }

        panel.addEventListener('pointerdown', function(e) {
            var knob = e.target.closest ? e.target.closest('.seg-lane-knob') : null;
            if (!knob) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            // 阻止页面滚动与轨道行选择 / 重命名等其它点击行为
            e.preventDefault();
            e.stopPropagation();
            if (_knobDrag) endKnobDrag(true);
            var idx = parseInt(knob.getAttribute('data-lane'), 10);
            var ln = state.segmentLanes[idx];
            if (!ln) return;

            var startV = isFinite(ln.volume) ? ln.volume : 100;
            var acc = startV;
            var d = {
                knob: knob,
                idx: idx,
                ln: ln,
                startY: e.clientY,
                startV: startV,
                locked: false,
                finished: false
            };

            var lastCommitAt = 0;
            function setVolume(v) {
                v = Math.max(0, Math.min(100, Math.round(v)));
                acc = v;
                if (v === ln.volume) return;
                ln.volume = v;
                syncLaneKnobUI(panel, idx, v);
                // 播放中低频烘焙一次 (220ms), 让音量变化能即时听到;
                // 松手时再提交最终值, 避免每帧 compose 造成卡顿
                var nowMs = Date.now();
                if (state.isPlaying && nowMs - lastCommitAt >= 220) {
                    lastCommitAt = nowMs;
                    applyLaneVolume(idx, v);
                }
            }

            // 无锁定 (触屏 / 不支持 Pointer Lock): 按指针在视口内的绝对位移调整
            d.onPointerMove = function(ev) {
                if (d.locked) return;
                if (ev.pointerId !== e.pointerId) return;
                if (ev.cancelable) ev.preventDefault();
                setVolume(d.startV + (d.startY - ev.clientY) * 0.4);
            };
            // 锁定后: clientX/clientY 冻结, 改用 movementY 累积相对位移
            d.onLockMove = function(ev) {
                if (!d.locked) return;
                var my = ev.movementY || 0;
                if (!my) return;
                if (ev.cancelable) ev.preventDefault();
                setVolume(acc - my * 0.4);
            };
            d.onUp = function(ev) {
                if (ev && ev.pointerId !== undefined && ev.type.indexOf('pointer') === 0
                        && ev.pointerId !== e.pointerId) return;
                endKnobDrag(true);
            };
            d.onLockChange = function() {
                if (d.finished) return;
                if (document.pointerLockElement === d.knob) {
                    d.locked = true;
                    // 光标由 Pointer Lock 隐藏; 再用 class 兜底 (部分 WebView 仍会画光标)
                    document.body.classList.add('knob-pointer-locked');
                    document.body.style.cursor = 'none';
                } else if (d.locked) {
                    // 用户按 Esc 退出锁定 → 直接结束拖动, 避免卡在无光标状态
                    endKnobDrag(true);
                }
            };

            _knobDrag = d;
            // pointermove 挂到 document: 鼠标/手指移出旋钮范围后仍要继续拖动
            document.addEventListener('pointermove', d.onPointerMove, true);
            document.addEventListener('mousemove', d.onLockMove, true);
            document.addEventListener('pointerup', d.onUp, true);
            document.addEventListener('pointercancel', d.onUp, true);
            document.addEventListener('mouseup', d.onUp, true);

            // 仅鼠标尝试锁定指针 (触屏没有可隐藏的光标)
            if (e.pointerType === 'mouse' && typeof knob.requestPointerLock === 'function') {
                document.addEventListener('pointerlockchange', d.onLockChange);
                try {
                    // 新版 Chromium 返回 Promise: 锁定失败 (文档未聚焦等) 只是回落成普通拖动,
                    // 必须吃掉 rejection, 否则控制台会抛出未处理的 WrongDocumentError
                    var lockRequest = knob.requestPointerLock();
                    if (lockRequest && typeof lockRequest.catch === 'function') {
                        lockRequest.catch(function() {});
                    }
                } catch (er) {}
            }
        });
        // 鼠标滚轮微调音量 (触屏不适用)
        panel.addEventListener('wheel', function(e) {
            var knob = e.target.closest ? e.target.closest('.seg-lane-knob') : null;
            if (!knob) return;
            e.preventDefault();
            var idx = parseInt(knob.getAttribute('data-lane'), 10);
            var ln = state.segmentLanes[idx];
            if (!ln) return;
            var v = (isFinite(ln.volume) ? ln.volume : 100) + (e.deltaY < 0 ? 2 : -2);
            v = Math.max(0, Math.min(100, Math.round(v)));
            if (v === ln.volume) return;
            applyLaneVolume(idx, v);
            syncLaneKnobUI(panel, idx, v);
        }, { passive: false });
        panel.addEventListener('dblclick', function(e) {
            var knob = e.target.closest ? e.target.closest('.seg-lane-knob') : null;
            if (!knob) return;
            var idx = parseInt(knob.getAttribute('data-lane'), 10);
            var ln = state.segmentLanes[idx];
            if (!ln) return;
            applyLaneVolume(idx, 100);
            syncLaneKnobUI(panel, idx, 100);
        });
        // 轨道行高拖拽: 用 Pointer Events, 鼠标 / 触屏 / 触控笔统一处理
        panel.addEventListener('pointerdown', function(e) {
            var rz = e.target.closest ? e.target.closest('.seg-lane-resize') : null;
            if (!rz) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            var pointerId = e.pointerId;
            var idx = parseInt(rz.getAttribute('data-lane'), 10);
            _segLaneResize = { idx: idx, startY: e.clientY, startH: state.segmentLanes[idx].height };
            var move = function(ev) {
                if (ev.pointerId !== pointerId || !_segLaneResize) return;
                ev.preventDefault();
                var h = Math.max(28, Math.min(180, _segLaneResize.startH + (ev.clientY - _segLaneResize.startY)));
                state.segmentLanes[_segLaneResize.idx].height = h;
                if (state.pianoRoll) state.pianoRoll.render();
                renderSegmentSidePanel();
            };
            var up = function(ev) {
                if (ev.pointerId !== pointerId) return;
                _segLaneResize = null;
                document.removeEventListener('pointermove', move);
                document.removeEventListener('pointerup', up);
                document.removeEventListener('pointercancel', up);
                try {
                    localStorage.setItem('segment_lane_heights', JSON.stringify(
                        state.segmentLanes.map(function(l) { return l.height; })));
                } catch (er) {}
                markDirty();
            };
            document.addEventListener('pointermove', move);
            document.addEventListener('pointerup', up);
            document.addEventListener('pointercancel', up);
        });
    }

    // 片段工具栏定位: 与画布内几何共用同一算法 (时间栏在顶部时贴其下方, 否则固定在顶部工具栏下方)
    function syncSegmentToolbarTop() {
        var tb = $('segment-toolbar');
        if (!tb) return;
        var pr = state.pianoRoll;
        var top = (pr && pr.getSegmentToolbarTop) ? pr.getSegmentToolbarTop() : 64;
        tb.style.top = top + 'px';
    }

    // skipCapture=true: 片段已由调用方 (如「片段分割」) 构建好, 不要再从 state.notes 重新捕获
    function enterSegmentsEditMode(skipCapture) {
        segmentEnsure();
        // 进入片段模式前先归一化片段轨道与 NBS 轨道的归属关系 (连续、至少一条)
        if (N.segmentNormalizeLanes) N.segmentNormalizeLanes();
        // 进入片段模式前, 把 NBS 当前音符重新捕获进片段 (NBS 是唯一编辑音符的地方)
        if (!skipCapture) segmentCaptureFromSong();
        // 片段轨道的静音/部分静音/音量与 NBS 轨道真实状态对齐,
        // 避免 compose 用旧的 lane 状态覆盖 NBS 端刚做过的修改
        segmentSyncLaneStateFromLayers();
        state._segmentsTouched = true;
        // 立即缝合一次: 建立「轨道 -> 全局 layer」映射 (轨道电平表据此精确取电平),
        // 并让 lane 的层信息 layerKey(s) 与音符 layer 重新对齐。compose 是幂等的。
        segmentCompose();
        // rebuildFromNotes 会经 setDocumentNotes 写回卷帘并刷新索引, 这里不再单独 setNotes 一次
        rebuildFromNotes();
        if (state.pianoRoll && state.pianoRoll.playheadTick == null) {
            var pt = Math.max(0, Math.floor(state.currentTick || 0));
            state.pianoRoll.playheadTick = pt;
            state.pianoRoll._smoothedPlayheadTick = pt;
            state.pianoRoll.redrawPlaybackOverlay();
        }
        state.segmentsEditMode = true;
        if (state.pianoRoll) {
            state.pianoRoll.setSegments(state.segments);
            state.pianoRoll.setSegmentLanes(state.segmentLanes);
            state.pianoRoll.setSegmentsEditMode(true);
        }
        var bar = $('segment-edit-bar');
        if (bar) bar.style.display = '';
        var tb = $('segment-toolbar');
        if (tb) {
            tb.style.display = 'flex';
            syncSegmentToolbarTop();
        }
        // 片段模式: 用 body class 统一隐藏 NBS 专属控件 (折叠音轨按钮 / 绘图工具条)
        document.body.classList.add('segment-edit-mode');
        syncTrackPanelToggleButton();
        var btn = $('btn-segments');
        if (btn) btn.classList.add('active');
        var sw = $('edit-mode-switch');
        if (sw) {
            sw.setAttribute('data-mode', 'segment');
            var on = sw.querySelector('.ems-opt-nbs'), off = sw.querySelector('.ems-opt-seg');
            if (on) { on.classList.remove('active'); on.setAttribute('aria-selected', 'false'); }
            if (off) { off.classList.add('active'); off.setAttribute('aria-selected', 'true'); }
        }
        bindSegmentSidePanel();
        segmentSync();
        renderSegmentSidePanel();
        // 画布尺寸/布局在下一帧才完全稳定, 再刷新一次侧边板,
        // 避免刚切到片段模式时轨道信息空白 (需要拖动音轨才出现)
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(function() {
                if (!state.segmentsEditMode) return;
                renderSegmentSidePanel();
                if (state.pianoRoll) state.pianoRoll.render();
            });
        }
        if (window.WebNBSViews && window.WebNBSViews.notifySegmentMode) {
            window.WebNBSViews.notifySegmentMode(true);
        }
    }

    function exitSegmentsEditMode() {
        if (!state.segmentsEditMode) return;
        state.segmentsEditMode = false;
        // 退出片段模式时关闭所有浮动钢琴卷帘窗口 (片段时间轴已不在编辑态)
        if (window.SegmentPianoWindow) window.SegmentPianoWindow.closeAll();
        // 退出时把片段结果缝合回 NBS
        segmentCompose();
        if (state.pianoRoll) state.pianoRoll.setSegmentsEditMode(false);
        // rebuildFromNotes 会写回卷帘音符并刷新索引, 无需再 setNotes 一遍
        rebuildFromNotes();
        // 片段合成后层号会重排, 重新计算 NBS 视图的轨道分组
        syncNbsLayerGroups();
        var bar = $('segment-edit-bar');
        if (bar) bar.style.display = 'none';
        var tb = $('segment-toolbar');
        if (tb) tb.style.display = 'none';
        // 恢复 NBS 专属控件 (由 body class 控制)
        document.body.classList.remove('segment-edit-mode');
        syncTrackPanelToggleButton();
        var btn = $('btn-segments');
        if (btn) btn.classList.remove('active');
        var panel = $('segment-side-panel');
        if (panel) panel.style.display = 'none';
        // 退出片段模式: 停止电平表刷新, 避免定时器泄漏
        stopLaneMeterLoop();
        _meterValues = [];
        _meterPeaks = [];
        var sw = $('edit-mode-switch');
        if (sw) {
            sw.setAttribute('data-mode', 'nbs');
            var on = sw.querySelector('.ems-opt-nbs'), off = sw.querySelector('.ems-opt-seg');
            if (on) { on.classList.add('active'); on.setAttribute('aria-selected', 'true'); }
            if (off) { off.classList.remove('active'); off.setAttribute('aria-selected', 'false'); }
        }
        if (window.WebNBSViews && window.WebNBSViews.notifySegmentMode) {
            window.WebNBSViews.notifySegmentMode(false);
        }
    }

    function toggleSegmentsEditMode() {
        if (state.segmentsEditMode) exitSegmentsEditMode();
        else enterSegmentsEditMode();
    }

    // 导出前把片段状态缝合回工程音符 (幂等)。
    // 片段编辑模式内直接导出时, state.notes 仍是进入片段模式前的旧内容,
    // 而 segments.json 记录的是当前片段坐标 —— 两者不一致, 导入后会按新片段窗口
    // 去切旧音符, 表现为「大部分片段是空的」。导出前必须先把片段 compose 回来。
    // 注意: 只有仍在片段编辑模式内才需要缝合 —— 退出片段模式时 exitSegmentsEditMode
    // 已经缝合过了; 若在 NBS 模式下也按 _segmentsEdited 缝合, 会用片段里的旧音符副本
    // 覆盖用户退出后在 NBS 模式中的后续编辑, 导出反而变成「未更改前的旧状态」。
    function segmentEnsureComposedForExport() {
        if (!Array.isArray(state.segments) || !state.segments.length) return false;
        // 钢琴窗的片段作用域同样直接编辑 seg.notes, 导出前需要先缝合
        var inPianoSegment = false;
        if (window.WebNBSViews && WebNBSViews.current() === 'piano') {
            var pv = WebNBSViews.get('piano');
            inPianoSegment = !!(pv && pv.scope && pv.scope() === 'segment');
        }
        if (!state.segmentsEditMode && !inPianoSegment) return false;
        segmentCompose();
        rebuildFromNotes();
        syncNbsLayerGroups();
        return true;
    }

    // ---- 导出 ----
    N.segmentSongEnd = segmentSongEnd;
    N.segmentFollowSongEnd = segmentFollowSongEnd;
    N.segmentEnsure = segmentEnsure;
    N.segmentLaneCount = segmentLaneCount;
    N.segmentSorted = segmentSorted;
    N.segmentSelectedIds = segmentSelectedIds;
    N.segmentSelected = segmentSelected;
    N.segmentById = segmentById;
    N.segmentLaneOverlaps = segmentLaneOverlaps;
    N.pushSegmentNote = pushSegmentNote;
    N.segmentCaptureFromSong = segmentCaptureFromSong;
    N.segmentEnsureComposedForExport = segmentEnsureComposedForExport;
    N.segmentCompose = segmentCompose;
    N.segmentSyncLaneStateFromLayers = segmentSyncLaneStateFromLayers;
    N.segmentEnsureLaneLayers = segmentEnsureLaneLayers;
    N.segmentLaneLayerUsage = segmentLaneLayerUsage;
    N.segmentAt = segmentAt;
    N.segmentDropNotes = segmentDropNotes;
    N.segmentSync = segmentSync;
    N.syncNbsLayerGroups = syncNbsLayerGroups;
    N.segmentAdoptTick = segmentAdoptTick;
    N.segmentAfterEdit = segmentAfterEdit;
    N.segmentAddLane = segmentAddLane;
    N.segmentAppendLaneWithNewTrack = segmentAppendLaneWithNewTrack;
    N.segmentRelocateLayerSegments = segmentRelocateLayerSegments;
    N.segmentCommitDrag = segmentCommitDrag;
    N.segmentSplit = segmentSplit;
    N.segmentTrimLeft = segmentTrimLeft;
    N.segmentTrimRight = segmentTrimRight;
    N.segmentCopy = segmentCopy;
    N.segmentPaste = segmentPaste;
    N.segmentDelete = segmentDelete;
    N.segmentMergeSelected = segmentMergeSelected;
    N.segmentMergeAll = segmentMergeAll;
    N.segmentExportOne = segmentExportOne;
    N.renderSegmentSidePanel = renderSegmentSidePanel;
    N.bindSegmentSidePanel = bindSegmentSidePanel;
    // 播放/停止瞬间立即唤醒轨道电平循环 (否则要等空闲轮询到点)
    N.wakeLaneMeter = wakeLaneMeter;
    N.syncSegmentToolbarTop = syncSegmentToolbarTop;
    N.enterSegmentsEditMode = enterSegmentsEditMode;
    N.exitSegmentsEditMode = exitSegmentsEditMode;
    N.toggleSegmentsEditMode = toggleSegmentsEditMode;
    N._sidePanelRetry = _sidePanelRetry;
    N._segLaneResize = _segLaneResize;
})(window.WebNBS);
