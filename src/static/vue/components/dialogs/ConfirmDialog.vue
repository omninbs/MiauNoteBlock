<template>
  <!-- 确认对话框: 取消/确定两个按钮; 带 checkbox 时 resolve {ok, checked}, 否则 resolve boolean -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    @cancel="close(false)"
  >
    <span v-html="dialog.message"></span>
    <label
      v-if="dialog.checkbox"
      style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;color:var(--text-primary,#fff);cursor:pointer;user-select:none;"
    >
      <input v-model="checked" type="checkbox" />
      <span :title="dialog.checkbox.title || ''">{{ dialog.checkbox.label }}</span>
    </label>
    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="close(false)">{{ dialog.cancelText }}</button>
      <button ref="okBtn" class="popup-btn popup-btn-primary" @click="close(true)">{{ dialog.okText }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const checked = ref(!!(props.dialog.checkbox && props.dialog.checkbox.checked));
const okBtn = ref(null);

// 有 checkbox 时把勾选状态一并带回, 与原生实现的返回结构保持一致
function close(ok) {
  emit('close', props.dialog.checkbox ? { ok: ok, checked: checked.value } : ok);
}

onMounted(() => {
  setTimeout(() => { if (okBtn.value) okBtn.value.focus(); }, 50);
});
</script>
