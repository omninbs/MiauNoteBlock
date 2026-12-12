<template>
  <!--
    歌曲压缩对话框
    与迁移前的原生弹窗逐项对应: 压缩方式分段按钮、压缩等级滑块与预估、算法模型选择、
    伪延音开关、轨道选择行、重排序开关; 数值与文案由调用方通过记录字段提供。
  -->
  <AppDialogShell
    :title="t.title"
    :icon="t.icon"
    :max-width="t.maxWidth"
    :preline="false"
    @cancel="cancel"
  >
    <!-- 压缩方式 -->
    <div style="margin-bottom:14px;">
      <label class="cs-label">{{ t.modeTitle }}: </label>
      <div class="assist-seg" style="margin-bottom:0;">
        <button
          type="button"
          class="assist-seg-btn"
          :class="{ active: cfg.mode === 'dedupe' }"
          data-compress-mode="dedupe"
          :title="t.modeDedupeTitle"
          @click="setMode('dedupe')"
        >{{ t.modeDedupe }}</button>
        <button
          type="button"
          class="assist-seg-btn"
          :class="{ active: cfg.mode !== 'dedupe' }"
          data-compress-mode="compress"
          :title="t.modeCompressTitle"
          @click="setMode('compress')"
        >{{ t.modeCompress }}</button>
      </div>
      <div class="dlg-hint" :title="t.modeHintTitle">
        <i class="fa-solid fa-circle-info"></i><span>{{ modeHint }}</span>
      </div>
      <!-- 预估行挂在方式选择器下方: 去重模式下同样可见 -->
      <div class="cs-est">{{ dialog.estText }}</div>
    </div>

    <!-- 以下控件仅在「使用压缩算法」模式下有意义 -->
    <div v-show="cfg.mode !== 'dedupe'">
      <!-- 压缩等级 -->
      <div style="margin-bottom:16px;">
        <label class="cs-label">
          {{ t.qualityTitle }}: <span class="cs-accent">{{ levelLabel }}</span>
        </label>
        <input
          v-model.number="cfg.qualityIdx"
          class="cs-slider"
          type="range"
          min="0"
          :max="levels.length - 1"
          step="1"
          @input="onQuality"
        />
        <div v-show="qualityWarn" class="cs-warn">{{ t.warn }}</div>
      </div>

      <!-- 算法模型 -->
      <div style="margin-bottom:16px;">
        <label class="cs-label">{{ t.modelTitle }}: </label>
        <select v-model="cfg.model" class="cs-select" :title="t.modelTitle" @change="onModel">
          <option v-for="o in t.options" :key="o.value" :value="o.value" :title="o.title">{{ o.label }}</option>
        </select>
        <div class="dlg-hint" :title="t.modelHint">
          <i class="fa-solid fa-circle-info"></i><span>{{ t.modelHintShort }}</span>
        </div>
      </div>

      <!-- 伪延音合并/消除 -->
      <label class="cs-check">
        <input v-model="pseudoChecked" type="checkbox" :title="t.pseudoTitle" @change="onPseudo" />
        <span :title="t.pseudoTitle">{{ t.pseudoLabel }}</span>
      </label>
      <div class="dlg-hint" :title="t.pseudoHint">
        <i class="fa-solid fa-circle-info"></i><span>{{ t.pseudoHintShort }}</span>
      </div>

      <!-- 减轻处理的轨道 -->
      <div class="cs-track-row">
        <span class="cs-track-label">{{ t.trackLighten }}</span>
        <span class="cs-track-summary" :title="dialog.trackSummary.lighten">{{ dialog.trackSummary.lighten }}</span>
        <button type="button" class="popup-btn" @click="pickTrack('lighten')">{{ t.trackPick }}</button>
      </div>
    </div>

    <!-- 不被处理的轨道 (原实现即在有损控件区之外) -->
    <div class="cs-track-row">
      <span class="cs-track-label">{{ t.trackExclude }}</span>
      <span class="cs-track-summary" :title="dialog.trackSummary.exclude">{{ dialog.trackSummary.exclude }}</span>
      <button type="button" class="popup-btn" @click="pickTrack('exclude')">{{ t.trackPick }}</button>
    </div>

    <!-- 重排序音符 -->
    <label class="cs-check">
      <input v-model="cfg.reorder" type="checkbox" @change="onReorder" />
      <span :title="t.reorderTitle">{{ t.reorderLabel }}</span>
    </label>

    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="cancel">{{ t.cancel }}</button>
      <button ref="okBtn" class="popup-btn popup-btn-primary" @click="emit('close', 'ok')">{{ t.ok }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const t = props.dialog.t;
const cfg = props.dialog.cfg;
const levels = props.dialog.levels;
const okBtn = ref(null);

const levelLabel = computed(() => (levels[cfg.qualityIdx] || {}).label || '');
const qualityWarn = computed(() => cfg.mode !== 'dedupe' && cfg.qualityIdx >= props.dialog.warnBelow);
const modeHint = computed(() => (cfg.mode === 'dedupe' ? t.modeHintDedupe : t.modeHintCompress));
const pseudoChecked = computed({
  get: () => cfg.pseudoSustain[cfg.model] === true,
  set: (v) => { cfg.pseudoSustain[cfg.model] = !!v; },
});

function setMode(mode) {
  if (cfg.mode === mode) return;
  cfg.mode = mode;
  props.dialog.handlers.onMode(mode);
}

function onQuality() {
  props.dialog.handlers.onQuality(cfg.qualityIdx);
}

function onModel() {
  props.dialog.handlers.onModel(cfg.model);
}

function onPseudo() {
  props.dialog.handlers.onPseudo(pseudoChecked.value);
}

function onReorder() {
  props.dialog.handlers.onReorder(cfg.reorder);
}

function pickTrack(kind) {
  props.dialog.handlers.onPickTrack(kind);
}

function cancel() {
  emit('close', null);
}

onMounted(() => {
  setTimeout(() => { if (okBtn.value) okBtn.value.focus(); }, 50);
});
</script>

<style scoped>
.cs-label {
  display: block;
  font-size: 13px;
  color: var(--text-primary, #fff);
  margin-bottom: 6px;
}
.cs-accent {
  color: var(--accent, #4c9aff);
  font-weight: bold;
}
.cs-slider {
  width: 100%;
}
.cs-warn {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.45;
  color: #f5c542;
}
.cs-est {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-secondary, #a0a0a0);
}
.cs-select {
  width: 100%;
  padding: 6px 8px;
  font-size: 13px;
  border: 1px solid var(--ctrl-stroke-default, #444);
  border-radius: var(--radius-sm, 6px);
  background: var(--ctrl-fill-default, #1c1c1c);
  color: var(--text-primary, #fff);
}
.cs-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-primary, #fff);
  cursor: pointer;
  user-select: none;
  margin-bottom: 4px;
}
.cs-track-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.cs-track-label {
  flex: 0 0 auto;
  font-size: 13px;
  color: var(--text-primary, #fff);
}
.cs-track-summary {
  flex: 1 1 auto;
  font-size: 12px;
  color: var(--text-secondary, #a0a0a0);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
