<template>
  <!-- 提示对话框: 只有一个确定按钮, 关闭即 resolve -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    @cancel="close()"
  >
    <span v-html="dialog.message"></span>
    <template #actions>
      <button ref="okBtn" class="popup-btn popup-btn-primary" @click="close()">{{ dialog.okText }}</button>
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
  emit('close');
}

onMounted(() => {
  setTimeout(() => { if (okBtn.value) okBtn.value.focus(); }, 50);
});
</script>
