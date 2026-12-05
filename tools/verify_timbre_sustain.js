/**
 * tools/verify_timbre_sustain.js
 *
 * 校验两条数据链路，可在 Node 下直接运行（无需浏览器）:
 *   1. 音色拟合: GM program -> NBS 主音色/组合/音量权重
 *      - Acoustic Grand Piano 必须是 Harp (0)，不能默认被 Pling 盖过
 *      - 组合槽的默认音量必须来自分析权重，而不是全部 100
 *   2. 带音量延音: SF2 包络 -> 每个 tick 的 velocity
 *      - 衰减型音色 (钢琴) 的音量必须单调下降并最终停止
 *      - 持续型音色 (弦乐) 不应在音符开头就被压到 0.2
 *
 * 用法: node tools/verify_timbre_sustain.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const DATA_SF2 = path.join(ROOT, 'src/static/data/gm_sf2_profile.js');
const DATA_MATCH = path.join(ROOT, 'src/static/data/gm_timbre_match.js');
const NBS_CLIENT = path.join(ROOT, 'src/static/js/nbs_client.js');

let pass = 0;
let fail = 0;
function ok(cond, msg) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  [FAIL] ' + msg);
}

const sandbox = {
    console,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    // Node 下没有 fetch；内嵌数据会走同步加载分支
    fetch: undefined,
    window: {}
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

// 先执行内嵌数据，模拟浏览器 <script> 顺序
if (fs.existsSync(DATA_SF2)) {
    vm.runInContext(fs.readFileSync(DATA_SF2, 'utf8'), sandbox, { filename: 'gm_sf2_profile.js' });
}
if (fs.existsSync(DATA_MATCH)) {
    vm.runInContext(fs.readFileSync(DATA_MATCH, 'utf8'), sandbox, { filename: 'gm_timbre_match.js' });
}
vm.runInContext(fs.readFileSync(NBS_CLIENT, 'utf8'), sandbox, { filename: 'nbs_client.js' });
const C = sandbox.NBSClient;

// ---------------------------------------------------------------- 音色拟合
console.log('== 音色拟合 ==');
ok(Array.isArray(C.GM_PROGRAM_TABLE) && C.GM_PROGRAM_TABLE.length === 128, 'GM_PROGRAM_TABLE 长度 128');
// 不启用拟合时仍回退到语义主音色
ok(C.GM_PROGRAM_TABLE[0] && C.GM_PROGRAM_TABLE[0][1] === 0,
    '未启用拟合时 Acoustic Grand Piano 回退主音色应为 Harp(0)，实际 ' + (C.GM_PROGRAM_TABLE[0] || [])[1]);

if (C.GM_FITTING_COMBOS) {
    const combo = C.GM_FITTING_COMBOS[0];
    ok(!!combo, 'program 0 存在组合数据');
    if (combo) {
        // 全量搜索: few 是单音色最优，可能不是 Harp；核心要求是单槽、无默认副音色叠加
        ok(combo.few && combo.few.layers && combo.few.layers.length === 1,
            '钢琴 few 档必须只有一个音色 (实际 ' + JSON.stringify(combo.few && combo.few.layers) + ')');
        ok(combo.smart && combo.smart.layers && combo.smart.layers.length >= 1,
            '钢琴存在智能（全局最优）推荐');
        const mod = combo.moderate;
        ok(mod && mod.layers && mod.layers.length >= 1, '钢琴 moderate 档存在');
        if (mod && mod.weights) {
            var wsum = mod.weights.reduce(function (s, x) { return s + Number(x || 0); }, 0);
            ok(Math.abs(wsum - 1) < 0.02, '组合权重之和约等于 1 (实际 ' + wsum.toFixed(3) + ')');
        }
    }
    let bad = 0;
    for (const k in C.GM_FITTING_COMBOS) {
        const c = C.GM_FITTING_COMBOS[k];
        ['few', 'moderate', 'many', 'smart'].forEach(function (lv) {
            const r = c[lv];
            if (!r || !r.layers || !r.layers.length) { bad++; return; }
            r.layers.forEach(function (inst) {
                if (inst < 0 || inst > 19) bad++;
            });
            const sum = (r.weights || []).reduce(function (s, x) { return s + Number(x || 0); }, 0);
            if (sum <= 0.01) bad++;
            // 不带音量模式: flat_weights 必须全为 1
            if (!Array.isArray(r.flat_weights) || r.flat_weights.length !== r.layers.length) bad++;
            else if (r.flat_weights.some(function (x) { return Number(x) !== 1; })) bad++;
        });
        // 档位对应音符数量
        if (c.few.layers.length !== 1) bad++;
        if (c.moderate.layers.length !== 2) bad++;
        if (c.many.layers.length !== 3) bad++;
    }
    ok(bad === 0, '四档组合槽位/权重/flat_weights 有效 (异常 ' + bad + ')');
} else {
    console.log('  [SKIP] gm_timbre_match.js 尚未生成，跳过组合数据检查');
}

// ---------------------------------------------------------------- 延音集合
console.log('== 延音检测 ==');
ok(C.GM_SUSTAIN_PROGRAMS[0] === false, '钢琴不应出现在“明显持续型”集合');
ok(C.GM_SUSTAIN_PROGRAMS[16] === true, 'Drawbar Organ 应为明显持续型');
ok(C.GM_SUSTAIN_PROGRAMS[40] === true, 'Violin 应为明显持续型');
ok(C.GM_POSSIBLE_SUSTAIN_PROGRAMS[4] === true,
    '开启“带音量延音”时，电钢琴应进入宽松集合');

// ---------------------------------------------------------------- 延音音量
function buildMidi(program, note, durTicks, ppq, bpm) {
    const bytes = [];
    const push = (d) => { for (const x of d) bytes.push(x & 0xFF); };
    const u16 = (v) => push([(v >> 8) & 0xFF, v & 0xFF]);
    const u32 = (v) => push([(v >>> 24) & 0xFF, (v >>> 16) & 0xFF, (v >>> 8) & 0xFF, v & 0xFF]);
    const vlq = (v) => {
        const a = [v & 0x7F];
        while ((v >>= 7) > 0) a.push((v & 0x7F) | 0x80);
        return a.reverse();
    };
    const meta = (t, d) => {
        const a = [0xFF, t & 0xFF, d.length];
        Array.prototype.push.apply(a, d);
        return a;
    };
    push([0x4D, 0x54, 0x68, 0x64]); u32(6); u16(0); u16(1); u16(ppq);
    const ev = [];
    const tempo = Math.round(60000000 / bpm);
    Array.prototype.push.apply(ev, vlq(0));
    Array.prototype.push.apply(ev, meta(0x51, [(tempo >> 16) & 0xFF, (tempo >> 8) & 0xFF, tempo & 0xFF]));
    Array.prototype.push.apply(ev, vlq(0)); Array.prototype.push.apply(ev, [0xC0, program & 0x7F]);
    Array.prototype.push.apply(ev, vlq(0)); Array.prototype.push.apply(ev, [0x90, note & 0x7F, 100]);
    Array.prototype.push.apply(ev, vlq(durTicks)); Array.prototype.push.apply(ev, [0x80, note & 0x7F, 0]);
    Array.prototype.push.apply(ev, vlq(0)); Array.prototype.push.apply(ev, meta(0x2F, []));
    push([0x4D, 0x54, 0x72, 0x6B]); u32(ev.length); push(ev);
    return new Uint8Array(bytes).buffer;
}

const settings = {
    channel_instruments: {}, channel_octaves: {}, channel_keys: {},
    percussion_instruments: {}, percussion_pitches: {},
    remove_silent: true, name_layers: true, name_after_patches: true,
    same_tempo: true, tempo_changes: false, read_velocity: true,
    precision: 1, keep_note_length: 'all', dedupe_notes: false, dedupe_reorder: false,
    sustain_tracks: [], snap_enabled: false, snap_beat: 4,
    octave_mode: 1, smart_substitute_enabled: false, force_fold_enabled: false,
    timbre_fitting: null, sustain_volume_fade: true
};

function sustainSeries(program, durTicks) {
    const song = C._convertMidiToNBS(buildMidi(program, 60, durTicks, 480, 120), settings);
    const byTick = {};
    for (const n of song.notes) {
        if (!byTick[n.tick]) byTick[n.tick] = [];
        byTick[n.tick].push(n);
    }
    return Object.keys(byTick).map(Number).sort((a, b) => a - b).map((t) => byTick[t][0]);
}

console.log('== 延音音量 ==');
const piano = sustainSeries(0, 1920);
ok(piano.length > 8, '钢琴长音生成了延音音符 (n=' + piano.length + ')');
let mono = true;
for (let i = 1; i < piano.length; i++) {
    if (piano[i].velocity > piano[i - 1].velocity) mono = false;
}
ok(mono, '钢琴延音音量单调非增');
const p0 = piano[0].velocity;
const pEnd = piano[piano.length - 1].velocity;
// 1.6 秒时钢琴自然还剩约 15% 能量；要求明显衰减且不过度冻结
ok(pEnd <= p0 * 0.3, '钢琴 1.6s 延音应明显衰减 (首=' + p0 + ' 末=' + pEnd + ')');
ok(piano[piano.length - 1].instrument === 0, '钢琴延音使用 Harp(0) 音色');

// 更长的音符: 衰减到静音后必须停止生成 (不能冻结在 2% 音量一直重触发)
const pianoLong = sustainSeries(0, 3840);
const plEnd = pianoLong[pianoLong.length - 1].velocity;
ok(plEnd <= 4, '钢琴 3.2s 长音尾部应接近静音 (末=' + plEnd + ')');

const strings = sustainSeries(40, 1920);
const s0 = strings[0].velocity;
const sMid = strings[Math.floor(strings.length / 2)].velocity;
const sEnd = strings[strings.length - 1].velocity;
ok(sMid >= s0 * 0.45, '弦乐中段音量不应被压得过低 (首=' + s0 + ' 中=' + sMid + ')');
ok(sEnd <= sMid, '弦乐结尾应淡出 (中=' + sMid + ' 末=' + sEnd + ')');

// ---------------------------------------------------------------- 离线数据
console.log('== 离线内嵌数据 ==');
ok(!!sandbox.window.GM_SF2_PROFILE_DATA, 'gm_sf2_profile.js 已注入 window.GM_SF2_PROFILE_DATA');
if (sandbox.window.GM_SF2_PROFILE_DATA && sandbox.window.GM_SF2_PROFILE_DATA['0']) {
    const prof = sandbox.window.GM_SF2_PROFILE_DATA['0'];
    ok(prof.env && prof.env[prof.env.length - 1] <= 0.02,
        '钢琴包络末点应接近 0，实际 ' + (prof.env || []).slice(-1)[0]);
    ok(prof.env_window_ms > 0, '包络包含绝对时间窗口 env_window_ms');
    ok(prof.silence_ms > 0, '包络包含静音时间 silence_ms');
}

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
