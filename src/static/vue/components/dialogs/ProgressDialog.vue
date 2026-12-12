<template>
  <!-- 进度对话框: 只有进度条与百分比, 由调用方通过记录上的 progress 字段驱动 -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    :preline="false"
    @cancel="close"
  >
    <div class="progress-track">
      <div class="progress-bar" :style="{ width: pct + '%' }"></div>
    </div>
    <div class="progress-text">{{ pct }}%</div>
  </AppDialogShell>
</template>

<script setup>
import { computed } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const pct = computed(() => Math.round(Math.max(0, Math.min(100, Number(props.dialog.progress) || 0))));

function close() {
  emit('close', null);
}
</script>

<style scoped>
.progress-track {
  width: 100%;
  height: 10px;
  border-radius: 5px;
  background: var(--ctrl-fill-default, #1c1c1c);
  overflow: hidden;
}
.progress-bar {
  height: 100%;
  background: var(--accent, #4c9aff);
  border-radius: 5px;
  transition: width 0.12s linear;
}
.progress-text {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary, #a0a0a0);
  text-align: right;
}
</style>
