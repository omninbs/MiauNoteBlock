/* Temp/nbw_seg_physical_test.js — 片段音符预览默认物理音调 + 物理音调公式回归
   运行: node Temp/nbw_seg_physical_test.js（需先 npm run build）*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.join(__dirname, '..', 'blbl-toy');
const PORT = 8152;
const results = [];
const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
    '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};
function record(name, status, detail) {
    results.push({ name, status });
    console.log(`[${status}] ${name}${detail ? ' — ' + detail : ''}`);
}
function startServer() {
    return new Promise((resolve) => {
        const srv = http.createServer((req, res) => {
            let p = decodeURIComponent((req.url || '/').split('?')[0]);
            if (p.endsWith('/')) p += 'index.html';
            fs.readFile(path.join(ROOT, p), (err, data) => {
                if (err) { res.writeHead(404); res.end('not found'); return; }
                res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' });
                res.end(data);
            });
        });
        srv.listen(PORT, '127.0.0.1', () => resolve(srv));
    });
}

let srv, browser, ctx, page;
(async () => {
    srv = await startServer();
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('webnbs_privacy_agreed', '1'); } catch (e) {} });
    page = await ctx.newPage();
    page.on('pageerror', e => console.log('[pageerror]', e.message));
    await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.WebNBS && WebNBS.state && WebNBS.state.pianoRoll, null, { timeout: 20000 });
    await page.waitForTimeout(1200);

    try {
        /* S1: 无保存偏好时, 设置下拉默认值为 physical */
        const s1 = await page.evaluate(() => {
            const sel = document.getElementById('settings-segment-preview-mode');
            const saved = localStorage.getItem('noteblock.segment_preview_mode');
            return {
                value: sel ? sel.value : null,
                saved: saved,
                mode: WebNBS.state.pianoRoll.segmentPreviewMode
            };
        });
        record('S1 默认预览模式为 physical',
            (s1.value === 'physical' && s1.mode === 'physical') ? 'PASS' : 'FAIL', JSON.stringify(s1));

        /* S2: 内置音色物理音调 = key + INSTRUMENT_OFFSET（与 MIDI 智能音色替换一致） */
        const s2 = await page.evaluate(() => {
            const N = WebNBS, st = N.state, roll = st.pianoRoll;
            st.song = st.song || {};
            st.song.layers = [{ name: 'L0', volume: 100, stereo: 100, lock: 0 }];
            st.segmentLanes = [{ id: 1, name: 'L0', muted: false, solo: false, volume: 100, height: 64, layerKeys: [0] }];
            st.notes = [{ id: 'n1', tick: 0, layer: 0, instrument: 0, key: 10, velocity: 100, pan: 100, pitch: 0 }];
            st.segments = [{ id: 1, lane: 0, start: 0, end: 60, name: 'seg', notes: st.notes.slice() }];
            st.trackCount = 1;
            st.segmentsEditMode = true;
            roll.segmentsEditMode = true;
            roll.notes = st.notes;
            roll._segKeyMin = undefined; roll._segKeyMax = undefined; roll._segKeyDirty = true;
            roll.setSegmentPreviewMode('physical');
            roll.render();
            return { min: roll._segKeyMin, max: roll._segKeyMax, shared: WebNBS.INSTRUMENT_OFFSET };
        });
        record('S2 内置音色物理音调 = key + 智能替换偏移 (harp 0 → 10)',
            (s2.min === 10 && s2.max === 10) ? 'PASS' : 'FAIL', JSON.stringify(s2));

        /* S2b: 各内置音色偏移与 MIDI 智能替换表一致 */
        const s2b = await page.evaluate(() => {
            const N = WebNBS, st = N.state, roll = st.pianoRoll;
            const cases = [
                { inst: 0, key: 45, exp: 45 },   // 竖琴 0
                { inst: 1, key: 45, exp: 21 },   // 贝斯 -24
                { inst: 5, key: 45, exp: 33 },   // 吉他 -12
                { inst: 6, key: 45, exp: 57 },   // 长笛 +12
                { inst: 7, key: 33, exp: 57 },   // 钟 +24
                { inst: 12, key: 45, exp: 21 }   // 迪吉里杜管 -24
            ];
            const out = [];
            for (const c of cases) {
                st.notes = [{ id: 'n', tick: 0, layer: 0, instrument: c.inst, key: c.key, velocity: 100, pan: 100, pitch: 0 }];
                st.segments = [{ id: 1, lane: 0, start: 0, end: 60, name: 'seg', notes: st.notes.slice() }];
                roll.notes = st.notes;
                roll._segKeyMin = undefined; roll._segKeyMax = undefined; roll._segKeyDirty = true;
                roll.render();
                out.push({ inst: c.inst, got: roll._segKeyMin, exp: c.exp });
            }
            return { out, ok: out.every(o => o.got === o.exp) };
        });
        record('S2b 各乐器偏移 = 智能替换 INSTRUMENT_OFFSET', s2b.ok ? 'PASS' : 'FAIL', JSON.stringify(s2b));

        /* S3: 自定义音色物理音调 = key + (基准音高 baseKey - 33)（旧实现会得到 key + 音分=10） */
        const s3 = await page.evaluate(() => {
            const N = WebNBS, st = N.state, roll = st.pianoRoll;
            const realGet = window.CustomInstruments && window.CustomInstruments.getByInstrument;
            window.CustomInstruments = window.CustomInstruments || {};
            window.CustomInstruments.getByInstrument = function (i) {
                return i === 20 ? { id: 'ci_t', instrument: 20, pitch: 30, name: 'test' } : null;
            };
            st.notes = [{ id: 'n2', tick: 0, layer: 0, instrument: 20, key: 10, velocity: 100, pan: 100, pitch: 0 }];
            st.segments = [{ id: 1, lane: 0, start: 0, end: 60, name: 'seg', notes: st.notes.slice() }];
            roll.notes = st.notes;
            roll._segKeyMin = undefined; roll._segKeyMax = undefined; roll._segKeyDirty = true;
            roll.setSegmentPreviewMode('physical');
            roll.render();
            const out = { min: roll._segKeyMin, max: roll._segKeyMax };
            if (realGet) window.CustomInstruments.getByInstrument = realGet;
            return out;
        });
        record('S3 自定义音色物理音调 = key 10 + (baseKey 30 - 33) = 7',
            (s3.min === 7 && s3.max === 7) ? 'PASS' : 'FAIL', JSON.stringify(s3));

        /* S4: 自定义音色查不到定义时回退 0（不抛错） */
        const s4 = await page.evaluate(() => {
            const N = WebNBS, st = N.state, roll = st.pianoRoll;
            const realGet = window.CustomInstruments && window.CustomInstruments.getByInstrument;
            window.CustomInstruments = window.CustomInstruments || {};
            window.CustomInstruments.getByInstrument = function () { return null; };
            st.notes = [{ id: 'n3', tick: 0, layer: 0, instrument: 25, key: 12, velocity: 100, pan: 100, pitch: 0 }];
            st.segments = [{ id: 1, lane: 0, start: 0, end: 60, name: 'seg', notes: st.notes.slice() }];
            roll.notes = st.notes;
            roll._segKeyMin = undefined; roll._segKeyMax = undefined; roll._segKeyDirty = true;
            roll.setSegmentPreviewMode('physical');
            roll.render();
            const out = { min: roll._segKeyMin, max: roll._segKeyMax };
            if (realGet) window.CustomInstruments.getByInstrument = realGet;
            return out;
        });
        record('S4 自定义音色缺失定义时基音回退 0',
            (s4.min === 12 && s4.max === 12) ? 'PASS' : 'FAIL', JSON.stringify(s4));

        /* S5: 切换回 pitch 模式仍只按 key（不受影响） */
        const s5 = await page.evaluate(() => {
            const N = WebNBS, st = N.state, roll = st.pianoRoll;
            st.notes = [{ id: 'n4', tick: 0, layer: 0, instrument: 0, key: 33, velocity: 100, pan: 100, pitch: 0 }];
            st.segments = [{ id: 1, lane: 0, start: 0, end: 60, name: 'seg', notes: st.notes.slice() }];
            roll.notes = st.notes;
            roll._segKeyMin = undefined; roll._segKeyMax = undefined; roll._segKeyDirty = true;
            roll.setSegmentPreviewMode('pitch');
            roll.render();
            const out = { min: roll._segKeyMin, max: roll._segKeyMax, mode: roll.segmentPreviewMode };
            roll.setSegmentPreviewMode('physical');
            return out;
        });
        record('S5 pitch 模式仍按 key (33) 且模式可切换',
            (s5.min === 33 && s5.max === 33 && s5.mode === 'pitch') ? 'PASS' : 'FAIL', JSON.stringify(s5));
    } catch (e) {
        record('EXCEPTION', 'FAIL', e && e.message ? e.message : String(e));
    }

    const passed = results.filter(r => r.status === 'PASS').length;
    console.log(`\n结果: ${passed}/${results.length} PASS`);
    try { await ctx.close(); await browser.close(); srv.close(); } catch (e) {}
    process.exit(passed === results.length ? 0 : 1);
})();
