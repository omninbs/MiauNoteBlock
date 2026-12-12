<template>
  <!-- 更新日志对话框: 只读文本域 + 关闭按钮 -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    @cancel="close"
  >
    <textarea
      class="release-notes-area"
      readonly
      :aria-label="dialog.title"
      :value="dialog.notes"
    ></textarea>
    <template #actions>
      <button ref="okBtn" class="popup-btn popup-btn-primary" @click="close">{{ dialog.okText }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const okBtn = ref(null);

function close() {
  emit('close', null);
}

onMounted(() => {
  setTimeout(() => { if (okBtn.value) okBtn.value.focus(); }, 50);
});
</script>

<style scoped>
.release-notes-area {
  width: 100%;
  min-height: 130px;
  resize: vertical;
  box-sizing: border-box;
  padding: 8px;
  border: 0;
  border-radius: 6px;
  background: var(--ctrl-fill-default);
  color: var(--text-primary);
  font: 12px/1.55 var(--font-family);
}
</style>
