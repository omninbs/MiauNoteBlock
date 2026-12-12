/* 35-lyrics-quick.js — MiauNoteBlock 功能模块
   歌词「快速添加」: LRC 导入 (秒 → tick) / 人声轨道逐字对齐
   依赖 window.WebNBS 命名空间, 加载顺序见 index.html */
(function (N) {
    'use strict';

    N.shared = N.shared || {};

    // ---- 跨模块依赖 ----
    var state = N.state;
    function findTrackByLayer() { return N.findTrackByLayer.apply(this, arguments); }
    function genLyricId() { return N.genLyricId.apply(this, arguments); }
    function getNbsKeyDisplayLabel() { return N.getNbsKeyDisplayLabel.apply(this, arguments); }
    function i18nText() { return N.i18nText.apply(this, arguments); }
    function lyricRebuildIndex() { return N.lyricRebuildIndex.apply(this, arguments); }
    function markDirty() { return N.markDirty.apply(this, arguments); }
    function pushUndo() { return N.pushUndo.apply(this, arguments); }
    function showAppAlert() { return N.showAppAlert.apply(this, arguments); }
    function showSmallTip() { return N.showSmallTip.apply(this, arguments); }
    function syncLyricsToRoll() { return N.syncLyricsToRoll.apply(this, arguments); }

    // 末句 / 尾部片段使用的兜底时长 (tick)
    var DEFAULT_TAIL_DURATION = 4;

    function lyricLaneCount() {
        if (typeof N.lyricLaneCount === 'function') return N.lyricLaneCount();
        return (state.lyricLanes && state.lyricLanes.length) ? state.lyricLanes.length : 0;
    }

    function defaultLyricDuration() {
        var d = parseInt(N.LYRIC_DEFAULT_DURATION, 10);
        return (isFinite(d) && d > 0) ? d : DEFAULT_TAIL_DURATION;
    }

    function clampLane(lane) {
        var v = parseInt(lane, 10);
        if (!isFinite(v) || v < 0) v = 0;
        var max = lyricLaneCount() - 1;
        if (max < 0) return 0;
        return v > max ? max : v;
    }

    function currentTempo() {
        var t = Number(state.tempo);
        return (isFinite(t) && t > 0) ? t : 20;
    }

    // ============ 文本拆分 ============
    // 逐码点拆分, 避免 emoji / 生僻字 (代理对) 被截断
    function splitCodePoints(str) {
        var s = String(str == null ? '' : str);
        var out = [];
        for (var i = 0; i < s.length; i++) {
            var code = s.charCodeAt(i);
            if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) {
                out.push(s.substr(i, 2));
                i++;
            } else {
                out.push(s.charAt(i));
            }
        }
        return out;
    }

    // 东亚文字 (中日韩) 判定: 「按词」模式下这些语言仍需逐字拆分
    function isCjkChar(ch) {
        if (!ch) return false;
        var code = ch.charCodeAt(0);
        return (code >= 0x3040 && code <= 0x30FF)
            || (code >= 0x3400 && code <= 0x4DBF)
            || (code >= 0x4E00 && code <= 0x9FFF)
            || (code >= 0xA960 && code <= 0xA97F)
            || (code >= 0xAC00 && code <= 0xD7AF)
            || (code >= 0xF900 && code <= 0xFAFF)
            || (code >= 0x20000 && code <= 0x2FA1F);
    }

    // 把歌词文本拆成对齐单元: mode='char' 逐字 / mode='word' 按词 (中文等仍逐字)
    // 返回 [{ ch, line }]: line 为原始行号, 用于判断句首 (流式歌词换行)
    function splitLyricChars(text, mode) {
        var src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
        var lines = src.split('\n');
        var out = [];
        for (var li = 0; li < lines.length; li++) {
            var line = lines[li];
            if (mode === 'word') {
                var words = line.split(/\s+/);
                for (var wi = 0; wi < words.length; wi++) {
                    var word = words[wi];
                    if (!word) continue;
                    var hasCjk = false;
                    for (var ci = 0; ci < word.length; ci++) {
                        if (isCjkChar(word.charAt(ci))) { hasCjk = true; break; }
                    }
                    if (hasCjk) {
                        var cps = splitCodePoints(word);
                        for (var pi = 0; pi < cps.length; pi++) {
                            out.push({ ch: cps[pi], line: li });
                        }
                    } else {
                        out.push({ ch: word, line: li });
                    }
                }
            } else {
                var units = splitCodePoints(line);
                for (var ui = 0; ui < units.length; ui++) {
                    if (/^\s$/.test(units[ui])) continue;
                    out.push({ ch: units[ui], line: li });
                }
            }
        }
        return out;
    }

    // ============ LRC 解析 ============
    // 标准 LRC: [mm:ss.xx]歌词; 同时兼容 [mm:ss.xxx]、[mm:ss] 与一行多个时间标签
    var LRC_TIME_RE = /^\s*\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
    var LRC_META_RE = /^\s*\[([a-zA-Z#]+):([^\]]*)\]/;
    // 增强 LRC 的行内逐字时间戳 <mm:ss.xx>, 解析时剥离 (逐字对齐由独立功能处理)
    var LRC_ENHANCED_RE = /<\s*\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\s*>/g;

    function lrcTagToSeconds(minStr, secStr, fracStr) {
        var min = parseInt(minStr, 10) || 0;
        var sec = parseInt(secStr, 10) || 0;
        var frac = 0;
        if (fracStr) frac = (parseInt(fracStr, 10) || 0) / Math.pow(10, fracStr.length);
        return min * 60 + sec + frac;
    }

    // 解析 LRC 文本 -> { entries: [{sec, text}], offsetMs }
    //   - 无时间标签的行 (含元数据行) 直接忽略
    //   - [offset:] 为正数表示歌词整体提前, 解析时从时间中扣除
    function parseLrc(raw) {
        var src = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n');
        var lines = src.split('\n');
        var entries = [];
        var offsetMs = 0;
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            var times = [];
            // 行首允许多个 [..] 标签, 交替出现时间标签与元数据标签
            for (var guard = 0; guard < 32; guard++) {
                var tm = LRC_TIME_RE.exec(line);
                if (tm) {
                    times.push(lrcTagToSeconds(tm[1], tm[2], tm[3]));
                    line = line.slice(tm[0].length);
                    continue;
                }
                var mm = LRC_META_RE.exec(line);
                if (mm) {
                    if (String(mm[1]).toLowerCase() === 'offset') {
                        var off = parseInt(String(mm[2]).trim(), 10);
                        if (isFinite(off)) offsetMs = off;
                    }
                    line = line.slice(mm[0].length);
                    continue;
                }
                break;
            }
            if (!times.length) continue;
            var text = line.replace(LRC_ENHANCED_RE, '').trim();
            for (var t = 0; t < times.length; t++) entries.push({ sec: times[t], text: text });
        }
        if (offsetMs) {
            for (var e = 0; e < entries.length; e++) entries[e].sec -= offsetMs / 1000;
        }
        entries.sort(function(a, b) { return a.sec - b.sec; });
        return { entries: entries, offsetMs: offsetMs };
    }

    // LRC -> 歌词片段
    //   opts: { tempo, lane, offsetSec, tailDuration }
    //   秒 → tick: tick = round((sec + offsetSec) * tempo)
    //   同一 tick 已被占用时向后顺移; duration 取到下一句的时间差 (末句用 tailDuration)
    function convertLrcToClips(raw, opts) {
        opts = opts || {};
        var parsed = parseLrc(raw);
        var tempo = Number(opts.tempo);
        if (!isFinite(tempo) || tempo <= 0) tempo = currentTempo();
        var offsetSec = Number(opts.offsetSec);
        if (!isFinite(offsetSec)) offsetSec = 0;
        var lane = clampLane(opts.lane);
        var tailDur = parseInt(opts.tailDuration, 10);
        if (!isFinite(tailDur) || tailDur < 1) tailDur = defaultLyricDuration();

        var used = {};
        var taken = [];
        var conflicts = 0;
        var empty = 0;
        for (var i = 0; i < parsed.entries.length; i++) {
            var ent = parsed.entries[i];
            var text = String(ent.text || '').trim();
            if (!text) { empty++; continue; }
            var tick = Math.round((ent.sec + offsetSec) * tempo);
            if (!isFinite(tick) || tick < 0) tick = 0;
            var shifted = 0;
            while (used[tick] && shifted < 8192) { tick++; shifted++; }
            if (used[tick]) continue;
            if (shifted > 0) conflicts++;
            used[tick] = true;
            taken.push({ tick: tick, text: text });
        }

        var clips = [];
        for (var j = 0; j < taken.length; j++) {
            var dur = (j + 1 < taken.length)
                ? Math.max(1, taken[j + 1].tick - taken[j].tick)
                : Math.max(1, tailDur);
            clips.push({
                tick: taken[j].tick,
                lane: lane,
                text: taken[j].text,
                duration: dur,
                lineStart: true
            });
        }
        return {
            clips: clips,
            count: clips.length,
            conflicts: conflicts,
            empty: empty,
            minTick: clips.length ? clips[0].tick : 0,
            maxTick: clips.length ? clips[clips.length - 1].tick : 0
        };
    }

    // ============ 人声轨道逐字对齐 ============
    // 收集指定轨道 (layer) 的音符, 以 tick 去重后按时间升序; 同 tick 多音符取最高音
    function collectLayerNotes(layer) {
        var list = [];
        var byTick = {};
        var notes = state.notes || [];
        var want = Number(layer);
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!n || Number(n.layer) !== want) continue;
            var tick = Math.floor(Number(n.tick));
            if (!isFinite(tick) || tick < 0) continue;
            var key = Number(n.key) || 0;
            var prev = byTick[tick];
            if (!prev) {
                prev = byTick[tick] = { tick: tick, key: key, layer: want };
                list.push(prev);
            } else if (key > prev.key) {
                prev.key = key;
            }
        }
        list.sort(function(a, b) { return a.tick - b.tick; });
        return list;
    }

    // 该 tick 对应的音符下标; 无精确匹配时取最近的音符, 空列表返回 -1
    function findNearestNoteIndex(notes, tick) {
        if (!notes || !notes.length) return -1;
        var target = Number(tick);
        if (!isFinite(target)) return -1;
        var best = 0;
        var bestDist = Infinity;
        for (var i = 0; i < notes.length; i++) {
            var d = Math.abs(notes[i].tick - target);
            if (d < bestDist) { bestDist = d; best = i; }
        }
        return best;
    }

    // 默认对齐: 第 i 字 → 第 i 个音符; 字数超出音符数时全部压到最后一个音符
    function defaultAlign(charCount, noteCount) {
        var align = [];
        var last = Math.max(0, noteCount - 1);
        for (var i = 0; i < charCount; i++) align.push(Math.min(i, last));
        return align;
    }

    // 把第 fromIdx 个字锚定到第 noteIdx 个音符, 其后各字按顺序顺移;
    // 前面的字不得越过后面 (保证 tick 单调, 多出的字合并到同一音符)
    function realignFrom(align, fromIdx, noteIdx, noteCount) {
        if (!align || !align.length || noteCount <= 0) return align || [];
        var last = noteCount - 1;
        var start = Math.max(0, Math.min(last, parseInt(noteIdx, 10) || 0));
        var from = Math.max(0, Math.min(align.length - 1, parseInt(fromIdx, 10) || 0));
        for (var i = from; i < align.length; i++) {
            var v = start + (i - from);
            align[i] = v > last ? last : v;
        }
        for (var j = from - 1; j >= 0; j--) {
            if (align[j] > align[j + 1]) align[j] = align[j + 1];
        }
        return align;
    }

    // 按「字 → 音符」映射生成歌词片段: 同一音符上的多个字合并为一条, 行与行之间断句
    //   opts: { lane, layer, tailDuration }
    function buildCharClips(chars, notes, align, opts) {
        opts = opts || {};
        if (!chars || !chars.length || !notes || !notes.length) return [];
        var lane = clampLane(opts.lane);
        var layer = Number(opts.layer);
        var tailDur = parseInt(opts.tailDuration, 10);
        if (!isFinite(tailDur) || tailDur < 1) tailDur = defaultLyricDuration();

        var groups = [];
        for (var i = 0; i < chars.length; i++) {
            var ni = align[i];
            if (!(ni >= 0 && ni < notes.length)) continue;
            var last = groups.length ? groups[groups.length - 1] : null;
            if (last && last.noteIndex === ni) {
                last.text += chars[i].ch;
            } else {
                groups.push({
                    noteIndex: ni,
                    text: chars[i].ch,
                    charIndex: i,
                    line: chars[i].line
                });
            }
        }

        var clips = [];
        for (var g = 0; g < groups.length; g++) {
            var grp = groups[g];
            var tick = notes[grp.noteIndex].tick;
            var nextTick = (g + 1 < groups.length) ? notes[groups[g + 1].noteIndex].tick : null;
            var lineStart = (g === 0) || (groups[g - 1].line !== grp.line);
            clips.push({
                tick: tick,
                lane: lane,
                text: grp.text,
                duration: nextTick != null ? Math.max(1, nextTick - tick) : Math.max(1, tailDur),
                lineStart: lineStart,
                noteLayer: layer,
                noteTick: tick,
                charIndex: grp.charIndex
            });
        }
        return clips;
    }

    // 从已写入的逐字歌词片段还原「文本 + 对齐」, 没有逐字数据时返回 null
    function readExistingAlign(layer, lane, notes) {
        var list = [];
        var lyrics = state.lyrics || [];
        var wantLayer = Number(layer);
        var wantLane = clampLane(lane);
        for (var i = 0; i < lyrics.length; i++) {
            var c = lyrics[i];
            if (!c || (c.lane || 0) !== wantLane) continue;
            if (Number(c.noteLayer) !== wantLayer) continue;
            if (!isFinite(Number(c.noteTick))) continue;
            list.push(c);
        }
        if (!list.length) return null;
        list.sort(function(a, b) {
            var ca = Number(a.charIndex), cb = Number(b.charIndex);
            var va = isFinite(ca) ? ca : 0, vb = isFinite(cb) ? cb : 0;
            if (va !== vb) return va - vb;
            return a.tick - b.tick;
        });
        var chars = [];
        var align = [];
        var lineNo = 0;
        for (var j = 0; j < list.length; j++) {
            var clip = list[j];
            if (clip.lineStart) lineNo++;
            var idx = findNearestNoteIndex(notes, Number(clip.noteTick));
            if (idx < 0) continue;
            var units = splitCodePoints(String(clip.text || ''));
            for (var k = 0; k < units.length; k++) {
                if (/^\s$/.test(units[k])) continue;
                chars.push({ ch: units[k], line: lineNo });
                align.push(idx);
            }
        }
        if (!chars.length) return null;
        return { chars: chars, align: align, lineCount: lineNo || 1 };
    }

    // 逐字对齐片段判定: 记录了绑定音符 (轨道 + tick) 与字序号
    function isCharAlignedClip(clip) {
        return !!(clip
            && isFinite(Number(clip.noteLayer))
            && isFinite(Number(clip.noteTick))
            && isFinite(Number(clip.charIndex)));
    }

    // 选中一个字后重新锚定音符: 该字及其后的字按音符顺序顺移, 并重新衔接 duration
    function realignLyricClipsByNote(clipId, targetTick) {
        var target = null;
        var lyrics = state.lyrics || [];
        for (var i = 0; i < lyrics.length; i++) {
            if (lyrics[i] && lyrics[i].id === clipId) { target = lyrics[i]; break; }
        }
        if (!target || !isCharAlignedClip(target)) return false;
        var layer = Number(target.noteLayer);
        var lane = target.lane || 0;
        var notes = collectLayerNotes(layer);
        if (!notes.length) return false;

        // 同一段逐字歌词: 同歌词轨道 + 同人声轨道 + 带 charIndex
        var seq = [];
        for (var j = 0; j < lyrics.length; j++) {
            var c = lyrics[j];
            if (!c || (c.lane || 0) !== lane) continue;
            if (Number(c.noteLayer) !== layer) continue;
            if (!isFinite(Number(c.charIndex))) continue;
            seq.push(c);
        }
        seq.sort(function(a, b) {
            var va = Number(a.charIndex), vb = Number(b.charIndex);
            if (va !== vb) return va - vb;
            return a.tick - b.tick;
        });
        var ti = -1;
        for (var s = 0; s < seq.length; s++) { if (seq[s] === target) { ti = s; break; } }
        if (ti < 0) return false;

        var noteIdx = findNearestNoteIndex(notes, targetTick);
        if (noteIdx < 0) return false;
        var lastNote = notes.length - 1;
        var assign = [];
        for (var k = 0; k < seq.length; k++) {
            var ni = findNearestNoteIndex(notes, Number(seq[k].noteTick));
            assign.push(ni < 0 ? 0 : ni);
        }
        for (var a = ti; a < seq.length; a++) {
            var v = noteIdx + (a - ti);
            assign[a] = v > lastNote ? lastNote : v;
        }
        for (var b = ti - 1; b >= 0; b--) {
            if (assign[b] > assign[b + 1]) assign[b] = assign[b + 1];
        }

        pushUndo();
        // 落到同一音符的相邻片段需要合并文本
        var removed = {};
        var lastKept = null;
        for (var m = 0; m < seq.length; m++) {
            var clip = seq[m];
            var note = notes[assign[m]];
            clip.tick = note.tick;
            clip.noteTick = note.tick;
            if (lastKept && lastKept.tick === clip.tick) {
                lastKept.text = String(lastKept.text || '') + String(clip.text || '');
                removed[clip.id] = true;
                if (state.pianoRoll && state.pianoRoll.lyricSelectedId === clip.id
                    && state.pianoRoll._setLyricSelected) {
                    state.pianoRoll._setLyricSelected(lastKept.id);
                }
                continue;
            }
            lastKept = clip;
        }
        var removedIds = Object.keys(removed);
        if (removedIds.length) {
            var kept = [];
            for (var r = 0; r < state.lyrics.length; r++) {
                if (!removed[state.lyrics[r].id]) kept.push(state.lyrics[r]);
            }
            state.lyrics = kept;
        }
        // 重新衔接 duration: 到下一片段 tick, 最后一个保留原时长
        var tail = [];
        for (var q = 0; q < state.lyrics.length; q++) {
            var cc = state.lyrics[q];
            if (!cc || (cc.lane || 0) !== lane) continue;
            if (Number(cc.noteLayer) !== layer) continue;
            if (!isFinite(Number(cc.charIndex))) continue;
            tail.push(cc);
        }
        tail.sort(function(x, y) {
            if (x.tick !== y.tick) return x.tick - y.tick;
            return Number(x.charIndex) - Number(y.charIndex);
        });
        for (var t = 0; t + 1 < tail.length; t++) {
            var gap = tail[t + 1].tick - tail[t].tick;
            if (gap >= 1) tail[t].duration = gap;
        }

        lyricRebuildIndex();
        syncLyricsToRoll();
        markDirty();
        return true;
    }

    // ============ 音符拾取 ============
    // 隐藏弹窗 (保留状态), 下一次在钢琴卷帘上按下即取该 tick; Esc / 点别处取消
    function beginNotePick(onPick, onCancel) {
        var pr = state.pianoRoll;
        if (!pr || !pr.canvas) { if (onCancel) onCancel(); return; }
        var canvas = pr.canvas;
        var finished = false;
        var cleanup = function() {
            document.removeEventListener('mousedown', onDown, true);
            document.removeEventListener('touchstart', onDown, true);
            document.removeEventListener('keydown', onKey, true);
            canvas.style.cursor = '';
        };
        var finish = function(tick) {
            if (finished) return;
            finished = true;
            cleanup();
            if (tick == null) { if (onCancel) onCancel(); }
            else if (onPick) onPick(tick);
        };
        var onDown = function(e) {
            var touch = e.touches && e.touches[0];
            var point = touch || e;
            if (e.type === 'mousedown' && e.button !== undefined && e.button !== 0) return;
            if (point.target !== canvas && e.target !== canvas) { finish(null); return; }
            e.preventDefault();
            e.stopPropagation();
            var rect = canvas.getBoundingClientRect();
            var x = (point.clientX || 0) - rect.left;
            var tick = pr._screenToTickNearest(x);
            finish(Math.max(0, Math.floor(tick)));
        };
        var onKey = function(e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                finish(null);
            }
        };
        canvas.style.cursor = 'crosshair';
        document.addEventListener('mousedown', onDown, true);
        document.addEventListener('touchstart', onDown, { capture: true, passive: false });
        document.addEventListener('keydown', onKey, true);
    }

    // 歌词编辑条: 给选中的逐字片段重新指定对齐音符 (后续字自动顺移)
    function beginLyricAnchorPick(clip) {
        if (!clip) clip = N.getSelectedLyricClip ? N.getSelectedLyricClip() : null;
        if (!clip) { showSmallTip(i18nText('请先选中一个歌词片段')); return; }
        if (!isCharAlignedClip(clip)) {
            showSmallTip(i18nText('该片段不是逐字对齐生成的，无法按音符重排'));
            return;
        }
        showSmallTip(i18nText('点击钢琴卷帘中的音符，为该字重新指定对齐位置'));
        beginNotePick(function(tick) {
            if (realignLyricClipsByNote(clip.id, tick)) showSmallTip(i18nText('已重新对齐后续歌词'));
            else showSmallTip(i18nText('该位置没有可用音符'));
        }, function() {});
    }

    // ============ 写入歌词 ============
    function clampText(text) {
        return String(text == null ? '' : text);
    }

    function normalizeIncomingClip(c) {
        var tick = Math.floor(Number(c && c.tick));
        if (!isFinite(tick) || tick < 0) return null;
        var text = clampText(c.text);
        if (!text) return null;
        var dur = Math.floor(Number(c.duration));
        if (!isFinite(dur) || dur < 1) dur = defaultLyricDuration();
        var item = {
            id: genLyricId(),
            tick: tick,
            lane: clampLane(c.lane),
            text: text,
            duration: dur
        };
        if (c.lineStart) item.lineStart = true;
        if (isFinite(Number(c.noteLayer)) && c.noteLayer !== null && c.noteLayer !== undefined) {
            item.noteLayer = Number(c.noteLayer);
        }
        if (isFinite(Number(c.noteTick)) && c.noteTick !== null && c.noteTick !== undefined) {
            item.noteTick = Math.max(0, Math.floor(Number(c.noteTick)));
        }
        if (isFinite(Number(c.charIndex)) && c.charIndex !== null && c.charIndex !== undefined) {
            item.charIndex = Math.max(0, Math.floor(Number(c.charIndex)));
        }
        return item;
    }

    // 追加模式: 丢弃与待写入片段在同轨重叠的旧歌词
    function dropOverlappingLyrics(existing, incoming) {
        var keep = [];
        for (var i = 0; i < existing.length; i++) {
            var o = existing[i];
            if (!o) continue;
            var oLane = o.lane || 0;
            var oDur = parseInt(o.duration, 10);
            if (!isFinite(oDur) || oDur < 1) oDur = defaultLyricDuration();
            var oStart = o.tick, oEnd = o.tick + oDur;
            var drop = false;
            for (var j = 0; j < incoming.length; j++) {
                var n = incoming[j];
                if ((n.lane || 0) !== oLane) continue;
                var nEnd = n.tick + n.duration;
                if (Math.min(nEnd, oEnd) > Math.max(n.tick, oStart)) { drop = true; break; }
            }
            if (!drop) keep.push(o);
        }
        return keep;
    }

    // 已有歌词时让用户选择 覆盖 / 追加; 返回 Promise<'replace'|'append'|null>
    function askWriteMode() {
        return window.WebNBSVue.dialog.custom({
            type: 'choice',
            title: i18nText('写入歌词'),
            icon: 'fa-solid fa-circle-question',
            maxWidth: 430,
            message: i18nText('当前已有歌词标注') + ': ' + ((state.lyrics || []).length) + '\n'
                + i18nText('覆盖会清空已有歌词；追加只会替换同轨重叠的部分。'),
            options: [
                { value: 'cancel', label: i18nText('取消'), primary: false },
                { value: 'append', label: i18nText('追加'), primary: false },
                { value: 'replace', label: i18nText('覆盖'), primary: true }
            ]
        }).promise.then(function(v) { return (v === 'append' || v === 'replace') ? v : null; });
    }

    // 把生成的片段写入 state.lyrics (已有歌词时先询问覆盖 / 追加)
    function writeQuickLyrics(clips, onDone) {
        var incoming = [];
        for (var i = 0; i < (clips || []).length; i++) {
            var item = normalizeIncomingClip(clips[i]);
            if (item) incoming.push(item);
        }
        if (!incoming.length) {
            showAppAlert(i18nText('没有可写入的歌词'), { title: i18nText('快速添加歌词'), icon: 'fa-solid fa-circle-info' });
            return;
        }
        var doWrite = function(mode) {
            // 还没有歌词轨道时自动建一条, 让「快速添加」一步到位
            if (lyricLaneCount() <= 0 && typeof N.addLyricLane === 'function') N.addLyricLane();
            pushUndo();
            if (mode === 'append') state.lyrics = dropOverlappingLyrics(state.lyrics || [], incoming);
            else state.lyrics = [];
            Array.prototype.push.apply(state.lyrics, incoming);
            lyricRebuildIndex();
            syncLyricsToRoll();
            markDirty();
            if (state.pianoRoll && state.pianoRoll._setLyricSelected) {
                state.pianoRoll._setLyricSelected(incoming[0].id);
            }
            showSmallTip(i18nText('已写入歌词') + ': ' + incoming.length);
            if (onDone) onDone(incoming);
        };
        if (state.lyrics && state.lyrics.length) {
            askWriteMode().then(function(mode) { if (mode) doWrite(mode); });
        } else {
            doWrite('replace');
        }
    }

    // ============ 快速添加对话框 ============
    function collectLayerOptions() {
        var notes = state.notes || [];
        var counts = {};
        for (var i = 0; i < notes.length; i++) {
            var n = notes[i];
            if (!n) continue;
            var l = Number(n.layer);
            if (!isFinite(l)) continue;
            counts[l] = (counts[l] || 0) + 1;
        }
        var layers = Object.keys(counts).map(Number).sort(function(a, b) { return a - b; });
        var opts = [];
        for (var j = 0; j < layers.length; j++) {
            var layer = layers[j];
            var tr = findTrackByLayer(layer);
            var name = (tr && tr.name) ? tr.name : ('Layer ' + (layer + 1));
            opts.push({ layer: layer, name: name, count: counts[layer] });
        }
        return opts;
    }

    // 歌词轨道下拉的可选项 (value 用数字, 由 Vue 侧统一转字符串比较)
    function laneOptionList() {
        var lanes = (state.lyricLanes || []);
        var out = [];
        if (!lanes.length) {
            out.push({ value: '', label: i18nText('请先添加歌词轨道') });
            return out;
        }
        for (var i = 0; i < lanes.length; i++) {
            var name = (lanes[i] && lanes[i].name) ? lanes[i].name : (i18nText('歌词') + ' ' + (i + 1));
            out.push({ value: i, label: name });
        }
        return out;
    }

    function readTextFile(onLoad) {
        var input = document.createElement('input');
        input.type = 'file';
        input.accept = '.lrc,.txt,text/plain';
        input.style.display = 'none';
        document.body.appendChild(input);
        var cleanup = function() { if (input.parentNode) input.parentNode.removeChild(input); };
        input.addEventListener('change', function() {
            var f = input.files && input.files[0];
            if (!f) { cleanup(); return; }
            var reader = new FileReader();
            reader.onload = function() { cleanup(); onLoad(String(reader.result || '')); };
            reader.onerror = function() {
                cleanup();
                showAppAlert(i18nText('无法读取文件'), { title: i18nText('快速添加歌词'), icon: 'fa-solid fa-triangle-exclamation' });
            };
            reader.readAsText(f);
        });
        input.click();
    }

    // 打开「快速添加歌词」弹窗; initialTab: 'lrc' (默认) | 'char'
    function showLyricsQuickDialog(initialTab) {
        // 解析、对齐与写回都依赖本模块的辅助函数, 因此弹窗状态留在原生侧:
        // Vue 组件只负责呈现与转发, 通过记录字段读状态、通过 handlers 回传操作。
        var dlg = {
            lrc: { text: '', lane: 0, offsetSec: 0, tailDuration: defaultLyricDuration() },
            align: { layer: null, lane: 0, mode: 'char', text: '', chars: [], align: [], notes: [], selected: 0 }
        };
        var ctl = null;

        function view() { return ctl.view; }

        // ---- LRC 预览 ----
        function updateLrcPreview() {
            if (!dlg.lrc.text.trim()) { view().lrcPreview = ''; return; }
            var result = convertLrcToClips(dlg.lrc.text, {
                tempo: currentTempo(),
                lane: dlg.lrc.lane,
                offsetSec: dlg.lrc.offsetSec,
                tailDuration: dlg.lrc.tailDuration
            });
            if (!result.count) { view().lrcPreview = i18nText('没有解析到带时间标签的歌词行'); return; }
            var txt = i18nText('解析到') + ' ' + result.count + ' ' + i18nText('句')
                + ' · tick ' + result.minTick + ' – ' + result.maxTick;
            if (result.conflicts) {
                txt += ' · ' + result.conflicts + ' ' + i18nText('句因 tick 冲突已顺移');
            }
            if (result.empty) {
                txt += ' · ' + result.empty + ' ' + i18nText('行没有文字已跳过');
            }
            view().lrcPreview = txt;
        }

        // ---- 逐字对齐: 人声轨道下拉 ----
        function rebuildLayerSelect() {
            var opts = collectLayerOptions();
            if (!opts.length) {
                dlg.align.layer = null;
                view().charLayerOptions = [{ value: '', label: i18nText('没有可用轨道') }];
                view().charLayerDisabled = true;
                view().charLayer = '';
                return;
            }
            var options = [];
            for (var i = 0; i < opts.length; i++) {
                options.push({
                    value: opts[i].layer,
                    label: opts[i].name + ' (' + opts[i].count + ' ' + i18nText('音符') + ')'
                });
            }
            view().charLayerOptions = options;
            view().charLayerDisabled = false;

            var chosen = null;
            if (dlg.align.layer != null) {
                for (var j = 0; j < opts.length; j++) {
                    if (opts[j].layer === dlg.align.layer) { chosen = opts[j].layer; break; }
                }
            }
            if (chosen == null) {
                // 默认选择音符最多的轨道 (旋律 / 人声轨通常音符最多)
                var bestIdx = 0;
                for (var k = 0; k < opts.length; k++) {
                    if (opts[k].count > opts[bestIdx].count) bestIdx = k;
                }
                chosen = opts[bestIdx].layer;
            }
            dlg.align.layer = chosen;
            view().charLayer = String(chosen);
            dlg.align.notes = collectLayerNotes(chosen);
        }

        // ---- 逐字对齐: 列表渲染 ----
        function renderAlignList() {
            var chars = dlg.align.chars;
            var align = dlg.align.align;
            var notes = dlg.align.notes;
            var rows = [];
            for (var i = 0; i < chars.length; i++) {
                var ni = align[i];
                var note = notes[ni];
                rows.push({
                    idx: i,
                    ch: chars[i].ch,
                    noteLabel: note
                        ? ('#' + (ni + 1) + ' · tick ' + note.tick + ' · ' + getNbsKeyDisplayLabel(note.key))
                        : i18nText('无对应音符'),
                    active: i === dlg.align.selected
                });
            }
            view().charRows = rows;
        }

        function updateCharStat() {
            var noteCount = dlg.align.notes.length;
            var charCount = dlg.align.chars.length;
            if (!charCount) { view().charStat = ''; return; }
            var used = 0;
            if (noteCount) {
                for (var i = 0; i < charCount; i++) {
                    if (i === 0 || dlg.align.align[i] !== dlg.align.align[i - 1]) used++;
                }
            }
            view().charStat = i18nText('字数') + ' ' + charCount + ' · ' + i18nText('音符') + ' ' + noteCount
                + ' · ' + i18nText('生成') + ' ' + used + ' ' + i18nText('条');
        }

        function renderCharTab() {
            renderAlignList();
            updateCharStat();
        }

        // 文本变化后重建字序列; keepAlign=true 时尽量保留已有锚点
        function rebuildChars(keepAlign) {
            var prevAlign = dlg.align.align;
            var prevChars = dlg.align.chars;
            dlg.align.chars = splitLyricChars(dlg.align.text, dlg.align.mode);
            var noteCount = dlg.align.notes.length;
            if (keepAlign && prevChars.length === dlg.align.chars.length && prevAlign.length === dlg.align.chars.length) {
                dlg.align.align = prevAlign.slice();
            } else {
                dlg.align.align = defaultAlign(dlg.align.chars.length, noteCount);
            }
            if (dlg.align.selected >= dlg.align.chars.length) {
                dlg.align.selected = Math.max(0, dlg.align.chars.length - 1);
            }
            renderCharTab();
        }

        function refreshCharTab() {
            rebuildLayerSelect();
            rebuildChars(true);
        }

        var handlers = {
            onTab: function(tab) {
                if (tab === 'char') refreshCharTab();
            },
            onLrcInput: function(text) {
                dlg.lrc.text = String(text || '');
                updateLrcPreview();
            },
            onLrcLane: function(value) {
                dlg.lrc.lane = clampLane(value);
                updateLrcPreview();
            },
            onLrcOffset: function(value) {
                var n = parseFloat(value);
                dlg.lrc.offsetSec = isFinite(n) ? n : 0;
                updateLrcPreview();
            },
            onLrcTail: function(value) {
                var n = parseInt(value, 10);
                if (!isFinite(n) || n < 1) n = defaultLyricDuration();
                dlg.lrc.tailDuration = n;
                updateLrcPreview();
            },
            onPickLrcFile: function() {
                readTextFile(function(txt) {
                    dlg.lrc.text = txt;
                    view().lrcText = txt;
                    updateLrcPreview();
                });
            },
            onClearLrc: function() {
                dlg.lrc.text = '';
                view().lrcText = '';
                updateLrcPreview();
            },
            onLayerChange: function(value) {
                dlg.align.layer = Number(value);
                dlg.align.notes = collectLayerNotes(dlg.align.layer);
                rebuildChars(false);
            },
            onCharLane: function(value) {
                dlg.align.lane = clampLane(value);
            },
            onCharMode: function(value) {
                dlg.align.mode = value === 'word' ? 'word' : 'char';
                rebuildChars(false);
            },
            onCharInput: function(text) {
                dlg.align.text = String(text || '');
                rebuildChars(true);
            },
            onSelect: function(idx) {
                dlg.align.selected = idx;
                renderCharTab();
            },
            onStep: function(idx, dir) {
                var cur = dlg.align.align[idx];
                var next = cur + dir;
                var lastNote = dlg.align.notes.length - 1;
                if (next < 0) next = 0;
                if (next > lastNote) next = lastNote;
                realignFrom(dlg.align.align, idx, next, dlg.align.notes.length);
                dlg.align.selected = idx;
                renderCharTab();
            },
            onRealign: function() {
                dlg.align.align = defaultAlign(dlg.align.chars.length, dlg.align.notes.length);
                dlg.align.selected = 0;
                renderCharTab();
            },
            onRestore: function() {
                if (dlg.align.layer == null) return;
                var notes = dlg.align.notes.length ? dlg.align.notes : collectLayerNotes(dlg.align.layer);
                var restored = readExistingAlign(dlg.align.layer, dlg.align.lane, notes);
                if (!restored) {
                    showAppAlert(i18nText('该轨道上还没有逐字对齐的歌词'), {
                        title: i18nText('快速添加歌词'), icon: 'fa-solid fa-circle-info'
                    });
                    return;
                }
                dlg.align.notes = notes;
                dlg.align.chars = restored.chars;
                dlg.align.align = restored.align;
                dlg.align.selected = 0;
                var txt = '';
                for (var i = 0; i < restored.chars.length; i++) txt += restored.chars[i].ch;
                dlg.align.text = txt;
                view().charText = txt;
                renderCharTab();
                showSmallTip(i18nText('已载入上一次的逐字对齐'));
            },
            onPickNote: function() {
                if (!dlg.align.chars.length) { showSmallTip(i18nText('请先粘贴歌词文本')); return; }
                if (dlg.align.layer == null || !dlg.align.notes.length) {
                    showSmallTip(i18nText('所选轨道没有音符'));
                    return;
                }
                var idx = dlg.align.selected;
                // 拾取音符需要让出画布, 因此先隐藏弹窗 (状态留在原生侧, 不会丢)
                window.WebNBSVue.dialog.setHidden(ctl.view, true);
                showSmallTip(i18nText('点击钢琴卷帘中的音符，为该字指定对齐位置'));
                beginNotePick(function(tick) {
                    window.WebNBSVue.dialog.setHidden(ctl.view, false);
                    var noteIdx = findNearestNoteIndex(dlg.align.notes, tick);
                    if (noteIdx < 0) return;
                    realignFrom(dlg.align.align, idx, noteIdx, dlg.align.notes.length);
                    dlg.align.selected = Math.min(idx + 1, dlg.align.chars.length - 1);
                    renderCharTab();
                }, function() {
                    window.WebNBSVue.dialog.setHidden(ctl.view, false);
                });
            },
            onCancel: function() {
                window.WebNBSVue.dialog.closeRecord(ctl.view);
            },
            onWrite: function() {
                var clips;
                if (view().tab !== 'char') {
                    clips = convertLrcToClips(dlg.lrc.text, {
                        tempo: currentTempo(),
                        lane: dlg.lrc.lane,
                        offsetSec: dlg.lrc.offsetSec,
                        tailDuration: dlg.lrc.tailDuration
                    }).clips;
                } else {
                    if (!dlg.align.notes.length || !dlg.align.chars.length) {
                        showSmallTip(i18nText('请先选择有音符的轨道并粘贴歌词文本'));
                        return;
                    }
                    clips = buildCharClips(dlg.align.chars, dlg.align.notes, dlg.align.align, {
                        lane: dlg.align.lane,
                        layer: dlg.align.layer,
                        tailDuration: defaultLyricDuration()
                    });
                }
                if (!clips || !clips.length) {
                    showAppAlert(i18nText('没有可写入的歌词'), {
                        title: i18nText('快速添加歌词'), icon: 'fa-solid fa-circle-info'
                    });
                    return;
                }
                writeQuickLyrics(clips, function() { window.WebNBSVue.dialog.closeRecord(ctl.view); });
            }
        };

        var tempo = currentTempo();
        ctl = window.WebNBSVue.dialog.custom({
            type: 'lyricsQuick',
            tab: initialTab === 'char' ? 'char' : 'lrc',
            tempo: tempo,
            tickMs: Math.round(1000 / tempo),
            lrcText: '',
            lrcLane: 0,
            lrcLaneOptions: laneOptionList(),
            lrcOffset: 0,
            lrcTail: dlg.lrc.tailDuration,
            lrcPreview: '',
            lrcPlaceholder: '[00:12.34]' + i18nText('第一句') + '\n' + '[00:15.60]' + i18nText('第二句'),
            charLayer: '',
            charLayerOptions: [],
            charLayerDisabled: false,
            charLane: 0,
            charLaneOptions: laneOptionList(),
            charMode: 'char',
            charText: '',
            charStat: '',
            charRows: [],
            handlers: handlers,
            t: {
                title: i18nText('快速添加歌词'),
                icon: 'fa-solid fa-wand-magic-sparkles',
                maxWidth: 780,
                maxHeight: '90vh',
                lrcTab: i18nText('LRC 导入'),
                charTab: i18nText('逐字对齐'),
                tempoHint: i18nText('按当前速度把 LRC 时间换算为 tick'),
                chooseFile: i18nText('选择 LRC 文件'),
                clear: i18nText('清空'),
                laneLabel: i18nText('歌词轨道'),
                offsetLabel: i18nText('时间偏移 (秒)'),
                tailLabel: i18nText('末句时长 (tick)'),
                voiceLayer: i18nText('人声轨道'),
                splitMode: i18nText('拆分方式'),
                byChar: i18nText('按字'),
                byWord: i18nText('按词'),
                charPlaceholder: i18nText('粘贴歌词文本，每个字会对齐到所选轨道的一个音符'),
                realign: i18nText('重新对齐'),
                restore: i18nText('载入已有对齐'),
                pickNote: i18nText('为选中字点选音符'),
                listEmptyTip: i18nText('粘贴歌词文本后会自动生成对齐列表'),
                alignHint: i18nText('修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。'),
                stepPrev: i18nText('对齐到前一个音符'),
                stepNext: i18nText('对齐到后一个音符'),
                cancel: i18nText('取消'),
                write: i18nText('写入歌词')
            }
        });

        if (ctl.view.tab === 'char') refreshCharTab();
        updateLrcPreview();
    }

    // ---- 导出 ----
    N.showLyricsQuickDialog = showLyricsQuickDialog;
    N.beginLyricAnchorPick = beginLyricAnchorPick;
    N.isCharAlignedClip = isCharAlignedClip;
    N.realignLyricClipsByNote = realignLyricClipsByNote;
    N.writeQuickLyrics = writeQuickLyrics;
    N.LyricQuick = {
        parseLrc: parseLrc,
        convertLrcToClips: convertLrcToClips,
        splitLyricChars: splitLyricChars,
        splitCodePoints: splitCodePoints,
        collectLayerNotes: collectLayerNotes,
        findNearestNoteIndex: findNearestNoteIndex,
        defaultAlign: defaultAlign,
        realignFrom: realignFrom,
        buildCharClips: buildCharClips,
        readExistingAlign: readExistingAlign,
        isCharAlignedClip: isCharAlignedClip,
        realignLyricClipsByNote: realignLyricClipsByNote,
        dropOverlappingLyrics: dropOverlappingLyrics,
        DEFAULT_TAIL_DURATION: DEFAULT_TAIL_DURATION
    };
})(window.WebNBS);
