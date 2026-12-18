<template>
  <!--
    音频导出对话框 (Vue)
    文件名 + 格式/码率 + 音效风格 + 试听(可实时换风格/拖动进度) + 渲染进度。
    渲染仍走原生 AudioRender / renderSongToBlob, 组件只负责选择、试听控制与进度展示。
  -->
  <AppDialogShell
    title="导出为音频"
    icon="fa-solid fa-music"
    :max-width="460"
    :preline="false"
    @cancel="close"
  >
    <div class="ae">
      <!-- 文件名 -->
      <div class="ae-field">
        <label class="ae-label" for="ae-name">文件名</label>
        <input
          id="ae-name"
          ref="nameEl"
          v-model="name"
          class="ae-input"
          type="text"
          placeholder="请输入文件名"
          spellcheck="false"
          @keydown.enter.prevent="doExport"
        />
      </div>

      <!-- 格式 / 码率 -->
      <div class="ae-grid">
        <div class="ae-field">
          <span class="ae-label">格式</span>
          <div class="ae-seg">
            <button
              v-for="(label, i) in FORMATS"
              :key="label"
              type="button"
              :class="{ on: format === i }"
              :disabled="exporting"
              @click="format = i"
            >{{ label }}</button>
          </div>
        </div>
        <div v-show="format === 0" class="ae-field">
          <span class="ae-label">码率</span>
          <div class="ae-seg">
            <button
              v-for="(label, i) in KBPS"
              :key="label"
              type="button"
              :class="{ on: kbpsIdx === i }"
              :disabled="exporting"
              @click="kbpsIdx = i"
            >{{ label }}</button>
          </div>
        </div>
      </div>

      <!-- 音效风格 -->
      <div class="ae-field">
        <span class="ae-label">风格</span>
        <div class="ae-chips">
          <button
            v-for="(id, i) in styleOrder"
            :key="id"
            type="button"
            class="ae-chip"
            :class="{ on: styleIdx === i }"
            :disabled="exporting"
            @click="chooseStyle(i)"
          >{{ styleName(id) }}</button>
        </div>
        <p class="ae-desc">{{ styleDesc }}</p>
      </div>

      <!-- 试听 -->
      <div class="ae-player">
        <button
          type="button"
          class="ae-play"
          :class="{ playing: previewing }"
          :title="previewing ? '停止' : '试听'"
          @click="togglePreview"
        >
          <i :class="previewing ? 'fa-solid fa-stop' : 'fa-solid fa-play'"></i>
        </button>
        <div
          ref="trackEl"
          class="ae-track"
          :class="{ disabled: totalTicks <= 0 }"
          @pointerdown="onSeekDown"
        >
          <div class="ae-track-rail">
            <div class="ae-track-fill" :style="{ width: previewPct + '%' }"></div>
            <span class="ae-track-knob" :style="{ left: previewPct + '%' }"></span>
          </div>
        </div>
        <span class="ae-time" data-i18n-skip>{{ curTime }} / {{ totalTime }}</span>
      </div>

      <!-- 渲染进度 -->
      <transition name="ae-fade">
        <div v-if="progressVisible" class="ae-render">
          <div class="ae-render-head">
            <span class="ae-render-label" data-i18n-skip>{{ progressLabel }}</span>
            <span class="ae-render-pct" data-i18n-skip>{{ Math.round(progressPct) }}%</span>
          </div>
          <div class="ae-render-rail">
            <div class="ae-render-fill" :style="{ width: progressPct + '%' }"></div>
          </div>
        </div>
      </transition>
    </div>

    <template #actions>
      <button class="popup-btn popup-btn-primary" :disabled="exporting" @click="doExport">
        <i :class="exporting ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-download'" style="margin-right:5px;"></i>
        {{ exporting ? '渲染中…' : '渲染并导出' }}
      </button>
      <button class="popup-btn popup-btn-cancel" @click="close">关闭</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const FORMATS = ['MP3', 'WAV'];
const KBPS = ['128k', '192k', '320k'];
const KBPS_VALUES = [128, 192, 320];

const name = ref(props.dialog.defaultName || 'song');
const nameEl = ref(null);
const format = ref(0);
const kbpsIdx = ref(1);
const exporting = ref(false);

// 渲染引擎由 audio_render.js 提前加载, 这里延迟取值, 避免依赖脚本加载顺序
function audioRender() {
  return window.AudioRender;
}

const styleOrder = computed(() => {
  const render = audioRender();
  return (render && render.STYLE_ORDER) ? render.STYLE_ORDER : ['dry'];
});
const styleIdx = ref(0);

const styleDesc = computed(() => {
  const render = audioRender();
  const entry = render && render.STYLES ? render.STYLES[styleOrder.value[styleIdx.value]] : null;
  return entry ? entry.desc : '';
});

function styleName(id) {
  const render = audioRender();
  const entry = render && render.STYLES ? render.STYLES[id] : null;
  return entry ? entry.name : id;
}

function chooseStyle(i) {
  styleIdx.value = i;
}

// ---- 试听: 复用实时播放, 进度条反映真实播放位置 ----
const previewing = ref(false);
const curTick = ref(0);
const totalTicks = ref(0);
const tempo = ref(20);
const trackEl = ref(null);

let savedStyle = null;
let rafId = 0;
let dragging = false;

function syncSongMeta() {
  const N = window.WebNBS;
  if (!N) return;
  totalTicks.value = typeof N.getSongLengthTicks === 'function' ? N.getSongLengthTicks() : 0;
  tempo.value = (N.state && N.state.tempo) || 20;
  curTick.value = Math.max(0, Math.min(totalTicks.value, N.state.currentTick || 0));
}

const previewPct = computed(() => {
  if (totalTicks.value <= 0) return 0;
  return Math.max(0, Math.min(100, curTick.value / totalTicks.value * 100));
});

function fmtTime(ticks) {
  const t = tempo.value > 0 ? ticks / tempo.value : 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return m + ':' + String(s).padStart(2, '0');
}
const curTime = computed(() => fmtTime(curTick.value));
const totalTime = computed(() => fmtTime(totalTicks.value));

function tickLoop() {
  if (!previewing.value) return;
  const N = window.WebNBS;
  const total = totalTicks.value;
  const tick = Math.max(0, Math.min(total, N.state.currentTick || 0));
  // 高频路径: 只在整数 tick 变化时写响应式值, 避免每帧触发无意义更新
  if (tick !== curTick.value) curTick.value = tick;
  // 播放自然结束 (到达曲尾) 时收尾, 不需要用户手动停
  if (!N.state.isPlaying) {
    finishPreview();
    return;
  }
  rafId = requestAnimationFrame(tickLoop);
}

function applyPreviewStyle() {
  const id = styleOrder.value[styleIdx.value];
  if (window.AudioEngine && AudioEngine.setStyle) AudioEngine.setStyle(id);
}

function startPreview() {
  const N = window.WebNBS;
  if (!N) return;
  syncSongMeta();
  if (window.AudioEngine && AudioEngine.getStyle) savedStyle = AudioEngine.getStyle();
  // 换风格只重建效果链, 不停止播放循环, 所以试听可以边听边换
  applyPreviewStyle();
  if (window.AudioEngine && AudioEngine.init) AudioEngine.init();
  if (!N.state.isPlaying) {
    if (totalTicks.value > 0 && N.state.currentTick >= totalTicks.value - 1) {
      N.seekToTick(0, true);
    }
    N.state.isPlaying = true;
    N.setPlayButtonIcon(true);
    N.startPlaybackLoop();
  }
  previewing.value = true;
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(tickLoop);
}

// 播放自然结束时只收尾, 不再重复 stop
function finishPreview() {
  if (!previewing.value) return;
  cancelAnimationFrame(rafId);
  previewing.value = false;
  const N = window.WebNBS;
  if (N) {
    N.setPlayButtonIcon(false);
    if (N.updateProgressUI) N.updateProgressUI();
    if (N.state.pianoRoll) {
      N.state.pianoRoll.isPlaying = false;
      N.state.pianoRoll.clearPlayHighlights();
    }
  }
  restoreStyle();
}

function stopPreview() {
  if (!previewing.value) return;
  cancelAnimationFrame(rafId);
  previewing.value = false;
  const N = window.WebNBS;
  if (N && N.state.isPlaying) {
    N.stopPlaybackLoop();
    if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
    N.setPlayButtonIcon(false);
    N.updateProgressUI();
    if (N.state.pianoRoll) {
      N.state.pianoRoll.isPlaying = false;
      N.state.pianoRoll.clearPlayHighlights();
    }
  }
  if (N) N.state.isPlaying = false;
  restoreStyle();
}

function restoreStyle() {
  if (savedStyle !== null && window.AudioEngine && AudioEngine.setStyle) {
    AudioEngine.setStyle(savedStyle);
  }
  savedStyle = null;
}

function togglePreview() {
  if (previewing.value) stopPreview();
  else startPreview();
}

// 试听中改风格: 立即应用到实时效果链, 播放不中断
watch(styleIdx, () => {
  if (previewing.value) applyPreviewStyle();
});

// ---- 进度条拖动 (相对整曲的 tick 位置) ----
function tickFromPointer(e) {
  const el = trackEl.value;
  if (!el || totalTicks.value <= 0) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0) return null;
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  return Math.round(ratio * totalTicks.value);
}

function seekToPointer(e) {
  const tick = tickFromPointer(e);
  if (tick === null) return;
  const N = window.WebNBS;
  curTick.value = tick;
  if (N && typeof N.seekToTick === 'function') N.seekToTick(tick, true);
}

function onSeekDown(e) {
  if (!previewing.value || totalTicks.value <= 0) return;
  e.preventDefault();
  dragging = true;
  seekToPointer(e);
  window.addEventListener('pointermove', onSeekMove);
  window.addEventListener('pointerup', onSeekUp);
  window.addEventListener('pointercancel', onSeekUp);
}

function onSeekMove(e) {
  if (dragging) seekToPointer(e);
}

function onSeekUp() {
  dragging = false;
  window.removeEventListener('pointermove', onSeekMove);
  window.removeEventListener('pointerup', onSeekUp);
  window.removeEventListener('pointercancel', onSeekUp);
}

// ---- 渲染导出 ----
const progressVisible = ref(false);
const progressLabel = ref('准备渲染…');
const progressPct = ref(0);

function setProgress(label, pct) {
  progressVisible.value = true;
  if (label) progressLabel.value = label;
  progressPct.value = Math.max(2, Math.min(100, Number(pct) || 0));
}

function doExport() {
  if (exporting.value) return;
  const N = window.WebNBS;
  let songName = (name.value || props.dialog.defaultName || 'song').trim();
  songName = songName.replace(/\.(nbs|mp3|wav)$/i, '');
  if (!songName) songName = 'song';
  // 试听与离线渲染同时跑会互相抢 CPU, 导出前先停掉试听
  if (previewing.value) stopPreview();
  exporting.value = true;
  setProgress('准备渲染…', 3);
  N.renderSongToBlob({
    name: songName,
    format: format.value === 0 ? 'mp3' : 'wav',
    kbps: KBPS_VALUES[kbpsIdx.value],
    styleId: styleOrder.value[styleIdx.value],
    onProgress: setProgress,
  }).then((res) => {
    progressVisible.value = false;
    exporting.value = false;
    audioRender().downloadBlob(res.blob, res.filename);
    N.showToast(N.i18nText('音频已导出') + ': ' + res.filename, { icon: 'fa-solid fa-music' });
  }).catch((err) => {
    progressVisible.value = false;
    exporting.value = false;
    N.showAppAlert('音频导出失败：' + (err && err.message ? err.message : '未知错误'), {
      title: '音频导出',
      icon: 'fa-solid fa-triangle-exclamation',
    });
  });
}

function close() {
  stopPreview();
  emit('close', null);
}

onMounted(() => {
  syncSongMeta();
  setTimeout(() => {
    if (!nameEl.value) return;
    nameEl.value.focus();
    nameEl.value.select();
  }, 50);
});

onBeforeUnmount(() => {
  stopPreview();
  cancelAnimationFrame(rafId);
  onSeekUp();
});
</script>

<style scoped>
.ae {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ae-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.ae-label {
  font-size: 12px;
  color: var(--text-secondary, #aaa);
  line-height: 1.4;
}

.ae-input {
  width: 100%;
  padding: 8px 10px;
  font-size: 13px;
  border: 1px solid var(--ctrl-stroke-default, #444);
  border-radius: var(--radius-sm, 6px);
  background: var(--ctrl-fill-default, #1c1c1c);
  color: var(--text-primary, #fff);
  box-sizing: border-box;
  outline: none;
}
.ae-input:focus {
  border-color: var(--accent-primary, #4aa3ff);
}

.ae-grid {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}

.ae-seg {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--ctrl-stroke-default, #3a3a3a);
  border-radius: 8px;
  background: var(--ctrl-fill-default, #1c1c1c);
}
.ae-seg button {
  flex: 1 1 auto;
  min-width: 56px;
  padding: 6px 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary, #aaa);
  font-size: 12px;
  cursor: pointer;
  transition: background .15s ease, color .15s ease;
}
.ae-seg button:hover:not(:disabled) {
  color: var(--text-primary, #fff);
  background: rgba(255, 255, 255, .06);
}
.ae-seg button.on {
  background: var(--accent-primary, #4aa3ff);
  color: #fff;
}
.ae-seg button:disabled {
  opacity: .55;
  cursor: default;
}

.ae-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ae-chip {
  padding: 5px 11px;
  font-size: 12px;
  border: 1px solid var(--ctrl-stroke-default, #444);
  border-radius: 6px;
  background: var(--ctrl-fill-default, #1c1c1c);
  color: var(--text-secondary, #aaa);
  cursor: pointer;
  transition: border-color .15s ease, color .15s ease, background .15s ease;
}
.ae-chip:hover:not(:disabled) {
  color: var(--text-primary, #fff);
  border-color: var(--text-tertiary, #666);
}
.ae-chip.on {
  color: var(--accent-primary, #4aa3ff);
  border-color: var(--accent-primary, #4aa3ff);
  background: rgba(74, 163, 255, .14);
}
.ae-chip:disabled {
  opacity: .55;
  cursor: default;
}

.ae-desc {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-tertiary, #888);
  min-height: 17px;
}

.ae-player {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--ctrl-stroke-default, #3a3a3a);
  border-radius: 8px;
  background: rgba(255, 255, 255, .02);
}
.ae-play {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--accent-secondary, #2f9e6e);
  border-radius: 50%;
  background: rgba(47, 158, 110, .14);
  color: var(--accent-secondary, #2f9e6e);
  font-size: 11px;
  cursor: pointer;
}
.ae-play.playing {
  border-color: var(--accent-primary, #4aa3ff);
  background: rgba(74, 163, 255, .16);
  color: var(--accent-primary, #4aa3ff);
}

.ae-track {
  position: relative;
  flex: 1 1 auto;
  height: 20px;
  display: flex;
  align-items: center;
  cursor: pointer;
  touch-action: none;
}
.ae-track.disabled {
  cursor: default;
  opacity: .5;
}
.ae-track-rail {
  position: relative;
  width: 100%;
  height: 4px;
  border-radius: 2px;
  background: var(--ctrl-fill-default, #1c1c1c);
  border: 1px solid var(--ctrl-stroke-default, #3a3a3a);
  overflow: visible;
}
.ae-track-fill {
  height: 100%;
  border-radius: 2px;
  background: var(--accent-primary, #4aa3ff);
}
.ae-track-knob {
  position: absolute;
  top: 50%;
  width: 10px;
  height: 10px;
  margin-left: -5px;
  border-radius: 50%;
  background: var(--text-primary, #fff);
  border: 2px solid var(--accent-primary, #4aa3ff);
  transform: translateY(-50%);
  box-shadow: 0 1px 3px rgba(0, 0, 0, .45);
}

.ae-time {
  flex: 0 0 auto;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--text-tertiary, #888);
  min-width: 74px;
  text-align: right;
}

.ae-render {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border: 1px solid var(--ctrl-stroke-default, #3a3a3a);
  border-radius: 8px;
  background: rgba(74, 163, 255, .06);
}
.ae-render-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11px;
  color: var(--text-secondary, #aaa);
}
.ae-render-pct {
  font-variant-numeric: tabular-nums;
  color: var(--text-primary, #fff);
}
.ae-render-rail {
  height: 5px;
  border-radius: 3px;
  background: var(--ctrl-fill-default, #1c1c1c);
  overflow: hidden;
}
.ae-render-fill {
  height: 100%;
  border-radius: 3px;
  background: var(--accent-primary, #4aa3ff);
  transition: width .18s ease;
}

.ae-fade-enter-active,
.ae-fade-leave-active {
  transition: opacity .15s ease;
}
.ae-fade-enter-from,
.ae-fade-leave-to {
  opacity: 0;
}
</style>
