<template>
  <!-- 输入对话框: 回车提交, Escape/取消返回 null; 带锚点时贴触发点悬浮 -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    :anchor="dialog.anchor"
    @cancel="close(null)"
  >
    <span>{{ dialog.message }}</span>
    <input
      ref="inputEl"
      v-model="value"
      type="text"
      :placeholder="dialog.placeholder"
      style="width:100%;margin-top:8px;padding:8px 10px;font-size:13px;border:1px solid var(--ctrl-stroke-default,#444);border-radius:var(--radius-sm,6px);background:var(--ctrl-fill-default,#1c1c1c);color:var(--text-primary,#fff);box-sizing:border-box;"
      @keydown.enter.prevent="close(value)"
      @keydown.esc.prevent="close(null)"
    />
    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="close(null)">{{ dialog.cancelText }}</button>
      <button class="popup-btn popup-btn-primary" @click="close(value)">{{ dialog.okText }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const value = ref(props.dialog.value || '');
const inputEl = ref(null);

function close(result) {
  emit('close', result);
}

onMounted(() => {
  setTimeout(() => {
    if (!inputEl.value) return;
    inputEl.value.focus();
    inputEl.value.select();
  }, 50);
});
</script>
