<template>
  <!--
    缺失自定义音色处理
    每个缺失槽位一行下拉选择 (替换为库内/内置音色, 或跳过静音); 全部选择后才允许「替换并加载」,
    因为部分替换会让歌曲的音色映射处于半完成状态。
  -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    :preline="false"
    @cancel="emit('close', null)"
  >
    <div class="mi-intro" v-html="dialog.introHtml"></div>

    <div v-for="row in dialog.rows" :key="row.no">
      <div class="mi-row-title">
        <span style="font-weight:500;">{{ row.name }}</span>
        <span class="mi-slot">(槽位 {{ row.slot }})</span>
      </div>
      <select v-model="picked[row.no]" class="mi-select">
        <option value="">— 请选择替换音色 —</option>
        <option v-for="o in row.options" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
    </div>

    <div class="mi-tip">{{ dialog.tip }}</div>

    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="emit('close', null)">{{ dialog.cancelText }}</button>
      <button ref="okBtn" class="popup-btn popup-btn-primary" :disabled="!allChosen" @click="apply">{{ dialog.okText }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const okBtn = ref(null);
const picked = reactive({});
props.dialog.rows.forEach((row) => { picked[row.no] = ''; });

const allChosen = computed(() => props.dialog.rows.every((row) => picked[row.no] !== ''));

function apply() {
  // 交回 { 槽位: 目标值 } 映射, 由调用方决定如何改写歌曲
  const values = {};
  props.dialog.rows.forEach((row) => { values[row.no] = picked[row.no]; });
  emit('close', values);
}

onMounted(() => {
  setTimeout(() => { if (okBtn.value) okBtn.value.focus(); }, 50);
});
</script>

<style scoped>
.mi-intro {
  font-size: 13px;
  color: var(--text-secondary, #aaa);
  line-height: 1.7;
  margin-bottom: 4px;
}
.mi-row-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 4px;
  font-size: 12px;
  color: var(--text-secondary, #aaa);
}
.mi-slot {
  color: var(--text-tertiary, #888);
  font-size: 11px;
}
.mi-select {
  width: 100%;
  padding: 7px 8px;
  font-size: 13px;
  border: 1px solid var(--ctrl-stroke-default, #444);
  border-radius: var(--radius-sm, 6px);
  background: var(--ctrl-fill-default, #1c1c1c);
  color: var(--text-primary, #fff);
  box-sizing: border-box;
}
.mi-tip {
  font-size: 12px;
  color: var(--text-tertiary, #888);
  margin-top: 10px;
  line-height: 1.6;
}
</style>
