<template>
  <!-- 批量导出: 说明文本 + ZIP/逐个下载二选一 + 提示, 确认后 resolve 所选模式 -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    :preline="false"
    @cancel="emit('close', null)"
  >
    <div class="be-tip">{{ dialog.tipText }}</div>
    <label v-for="o in dialog.options" :key="o.value" class="be-radio">
      <input v-model="mode" type="radio" name="batch-export-mode" :value="o.value" />
      <span>{{ o.label }}</span>
    </label>
    <div class="be-hint">{{ dialog.hint }}</div>
    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="emit('close', null)">{{ dialog.cancelText }}</button>
      <button ref="okBtn" class="popup-btn popup-btn-primary" @click="emit('close', mode)">{{ dialog.okText }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const mode = ref(props.dialog.options[0].value);
const okBtn = ref(null);

onMounted(() => {
  setTimeout(() => { if (okBtn.value) okBtn.value.focus(); }, 50);
});
</script>

<style scoped>
.be-tip {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.7;
  margin-bottom: 10px;
}
.be-radio {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 13px;
  color: var(--text-primary);
  cursor: pointer;
  line-height: 1.7;
  margin-top: 6px;
}
.be-radio input {
  accent-color: var(--accent, #4ecdc4);
  width: 14px;
  height: 14px;
  margin-top: 3px;
  flex-shrink: 0;
}
.be-hint {
  font-size: 11px;
  color: var(--text-tertiary);
  line-height: 1.6;
  margin-top: 8px;
}
</style>
