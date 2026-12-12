<template>
  <!--
    音频导出对话框 (Vue)
    文件名 + 格式/码率 + 音效风格 + 独立试听 + 渲染进度。渲染与下载仍走原生的
    AudioRender / renderSongToBlob, 组件只保存用户选择并驱动进度显示。
  -->
  <AppDialogShell
    title="导出为音频"
    icon="fa-solid fa-music"
    :max-width="420"
    :preline="false"
    @cancel="close"
  >
    <label style="display:block;font-size:13px;color:var(--text-primary,#fff);margin-bottom:6px;font-weight:500;">文件名:</label>
    <input
      ref="nameEl"
      v-model="name"
      type="text"
      placeholder="请输入文件名"
      style="width:100%;padding:8px 10px;font-size:13px;border:1px solid var(--ctrl-stroke-default,#444);border-radius:var(--radius-sm,6px);background:var(--ctrl-fill-default,#1c1c1c);color:var(--text-primary,#fff);box-sizing:border-box;"
      @keydown.enter.prevent="doExport"
    />

    <div style="margin-top:10px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <span style="font-size:12px;color:var(--text-primary,#fff);min-width:38px;">格式</span>
        <div style="display:flex;gap:6px;">
          <button
            v-for="(label, i) in FORMATS"
            :key="label"
            type="button"
            :style="segStyle(format === i)"
            @click="format = i"
          >{{ label }}</button>
        </div>
      </div>

      <div v-show="format === 0" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <span style="font-size:12px;color:var(--text-primary,#fff);min-width:38px;">码率</span>
        <div style="display:flex;gap:6px;">
          <button
            v-for="(label, i) in KBPS"
            :key="label"
            type="button"
            :style="segStyle(kbpsIdx === i)"
            @click="kbpsIdx = i"
          >{{ label }}</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
        <span style="font-size:12px;color:var(--text-primary,#fff);min-width:38px;">风格</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button
            v-for="(id, i) in styleOrder"
            :key="id"
            type="button"
            :style="segStyle(styleIdx === i)"
            @click="chooseStyle(i)"
          >{{ styleName(id) }}</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
        <div style="font-size:11px;color:var(--text-tertiary,#888);line-height:1.5;flex:1;">{{ styleDesc }}</div>
        <button type="button" :style="PREVIEW_STYLE" @click="togglePreview">
          <i :class="previewing ? 'fa-solid fa-stop' : 'fa-solid fa-play'" style="margin-right:4px;"></i>{{ previewing ? '停止' : '试听' }}
        </button>
      </div>

      <div v-show="progressVisible" style="margin-bottom:8px;">
        <div style="font-size:11px;color:var(--text-secondary,#aaa);margin-bottom:4px;">{{ progressLabel }}</div>
        <div style="height:6px;border-radius:3px;background:var(--ctrl-fill-default,#1c1c1c);overflow:hidden;border:1px solid var(--ctrl-stroke-default,#444);">
          <div :style="{ height: '100%', width: progressPct + '%', background: 'var(--accent-primary,#4aa3ff)', transition: 'width 0.2s' }"></div>
        </div>
      </div>
    </div>

    <template #actions>
      <button class="popup-btn popup-btn-primary" :disabled="exporting" @click="doExport">
        <i class="fa-solid fa-download" style="margin-right:5px;"></i>渲染并导出
      </button>
      <button class="popup-btn popup-btn-cancel" @click="close">关闭</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const FORMATS = ['MP3', 'WAV'];
const KBPS = ['128k', '192k', '320k'];
const KBPS_VALUES = [128, 192, 320];

const SEG_OFF = 'padding:5px 12px;font-size:12px;border:1px solid var(--ctrl-stroke-default,#555);border-radius:var(--radius-sm,6px);background:var(--ctrl-fill-default,#1c1c1c);color:var(--text-secondary,#aaa);cursor:pointer;';
const SEG_ON = 'padding:5px 12px;font-size:12px;border:1px solid var(--accent-primary,#4aa3ff);border-radius:var(--radius-sm,6px);background:var(--accent-primary,#4aa3ff);color:#fff;cursor:pointer;';
const PREVIEW_STYLE = 'padding:4px 10px;font-size:11px;border:1px solid var(--accent-secondary,#2f9e6e);border-radius:var(--radius-sm,6px);background:rgba(47,158,110,0.12);color:var(--accent-secondary,#2f9e6e);cursor:pointer;white-space:nowrap;';

const name = ref(props.dialog.defaultName || 'song');
const format = ref(0);
const kbpsIdx = ref(1);
const exporting = ref(false);
const progressVisible = ref(false);
const progressLabel = ref('准备渲染…');
const progressPct = ref(0);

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

function segStyle(on) {
  return on ? SEG_ON : SEG_OFF;
}

function chooseStyle(i) {
  styleIdx.value = i;
}

// ---- 试听: 用所选风格跑一遍实时播放, 15 秒后自动停止并还原风格 ----
const previewing = ref(false);
let savedStyle = null;
let previewStopTimer = null;

function stopPreview() {
  if (!previewing.value) return;
  previewing.value = false;
  if (previewStopTimer) { clearTimeout(previewStopTimer); previewStopTimer = null; }
  const N = window.WebNBS;
  // 停止当前播放循环并静音所有音源, 再恢复之前的实时风格
  if (N.state.isPlaying) {
    N.stopPlaybackLoop();
    if (window.AudioEngine && AudioEngine.stopAll) AudioEngine.stopAll();
    N.setPlayButtonIcon(false);
    N.updateProgressUI();
    if (N.state.pianoRoll) {
      N.state.pianoRoll.isPlaying = false;
      N.state.pianoRoll.clearPlayHighlights();
    }
  }
  N.state.isPlaying = false;
  if (savedStyle !== null && window.AudioEngine && AudioEngine.setStyle) {
    AudioEngine.setStyle(savedStyle);
  }
  savedStyle = null;
}

function togglePreview() {
  if (previewing.value) { stopPreview(); return; }
  const N = window.WebNBS;
  previewing.value = true;
  if (window.AudioEngine && AudioEngine.getStyle) savedStyle = AudioEngine.getStyle();
  if (window.AudioEngine && AudioEngine.setStyle) AudioEngine.setStyle(styleOrder.value[styleIdx.value]);
  if (N.state.isPlaying) N.stopPlaybackLoop();
  if (window.AudioEngine && AudioEngine.init) AudioEngine.init();
  N.state.isPlaying = true;
  N.setPlayButtonIcon(true);
  N.startPlaybackLoop();
  previewStopTimer = setTimeout(stopPreview, 15000);
}

// ---- 渲染导出 ----
function setProgress(label, pct) {
  progressVisible.value = true;
  if (label) progressLabel.value = label;
  progressPct.value = Math.max(2, Math.min(100, pct));
}

function doExport() {
  if (exporting.value) return;
  const N = window.WebNBS;
  let songName = (name.value || props.dialog.defaultName || 'song').trim();
  songName = songName.replace(/\.(nbs|mp3|wav)$/i, '');
  if (!songName) songName = 'song';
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

const nameEl = ref(null);

onMounted(() => {
  setTimeout(() => {
    if (!nameEl.value) return;
    nameEl.value.focus();
    nameEl.value.select();
  }, 50);
});

onBeforeUnmount(() => {
  stopPreview();
});
</script>
