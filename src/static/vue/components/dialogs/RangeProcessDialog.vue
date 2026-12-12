<template>
  <!--
    音域处理对话框
    三阶段处理 (偏移转换 → 音色替代 → 强制归位) 的参数在这里收集, 实际处理由原生侧执行;
    排版沿用 .settings-row / .midi-check / .range-track-grid, 与其它设置类弹窗一致。
  -->
  <AppDialogShell
    :title="t.title"
    :icon="t.icon"
    :max-width="t.maxWidth"
    :preline="false"
    @cancel="emit('close', null)"
  >
    <div class="dlg-hint" :title="t.hintTitle">
      <i class="fa-solid fa-circle-info"></i><span>{{ t.hint }}</span>
    </div>

    <div class="settings-row">
      <span class="settings-label">{{ t.modeLabel }}</span>
      <select id="range-mode" v-model.number="values.mode" class="settings-control">
        <option v-for="o in t.modeOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
    </div>

    <div v-show="values.mode === 3" id="range-key-bias-row" class="settings-row">
      <span class="settings-label">{{ t.biasLabel }}</span>
      <select id="range-key-bias" v-model="values.bias" class="settings-control">
        <option v-for="o in t.biasOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
    </div>

    <div class="settings-row">
      <label class="midi-check" style="margin:0;">
        <input id="range-substitute" v-model="values.substitute" type="checkbox" /> {{ t.substituteLabel }}
      </label>
      <button id="range-substitute-settings" class="popup-btn" @click="handlers.onSubSettings()">{{ t.substituteSettings }}</button>
      <button id="range-substitute-reset" class="popup-btn" @click="handlers.onSubReset()">{{ t.substituteReset }}</button>
    </div>

    <div class="settings-row">
      <label class="midi-check" style="margin:0;">
        <input id="range-force-fold" v-model="values.forceFold" type="checkbox" /> {{ t.forceLabel }}
      </label>
    </div>

    <div class="settings-row" style="justify-content:space-between;">
      <span class="settings-label">{{ t.tracksLabel }}</span>
      <label class="midi-check" style="margin:0;">
        <input id="range-all-tracks" v-model="values.allTracks" type="checkbox" @change="onAllTracks" /> {{ t.allLabel }}
      </label>
    </div>
    <div id="range-track-list" class="range-track-grid">
      <label v-for="tr in tracks" :key="tr.index" class="cs-track-item">
        <input v-model="values.selected" class="range-track" type="checkbox" :value="tr.index" @change="onTrackChange" /> {{ tr.name }}
      </label>
    </div>

    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="emit('close', null)">{{ t.cancel }}</button>
      <button ref="applyBtn" class="popup-btn popup-btn-primary" @click="emit('close', snapshot())">{{ t.apply }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const t = props.dialog.t;
const tracks = props.dialog.tracks;
const values = props.dialog.values;
const handlers = props.dialog.handlers;
const applyBtn = ref(null);

// 「全部」勾选直接改写各轨道的勾选状态, 取消勾选后仍可逐轨调整
function onAllTracks() {
  values.selected = values.allTracks ? tracks.map((tr) => tr.index) : [];
}

function onTrackChange() {
  if (values.selected.length !== tracks.length) values.allTracks = false;
}

function snapshot() {
  return {
    mode: values.mode,
    selected: values.selected.slice(),
    substitute: values.substitute,
    forceFold: values.forceFold,
  };
}

onMounted(() => {
  setTimeout(() => { if (applyBtn.value) applyBtn.value.focus(); }, 50);
});
</script>

<style scoped>
.cs-track-item {
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
