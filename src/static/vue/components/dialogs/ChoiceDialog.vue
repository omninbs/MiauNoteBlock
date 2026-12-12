<template>
  <!--
    多选一对话框
    与确认框的区别在于按钮承载的是「互斥的处置方式」而不是同意/拒绝, 因此每个按钮带值,
    关闭 (叉号 / 遮罩 / Esc) 一律 resolve null, 由调用方按取消处理。
  -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    @cancel="emit('close', null)"
  >
    <span>{{ dialog.message }}</span>
    <div v-if="dialog.tip" class="choice-tip">{{ dialog.tip }}</div>
    <template #actions>
      <button
        v-for="(o, i) in dialog.options"
        :key="o.value"
        :ref="(el) => { if (i === 0) firstBtn = el; }"
        class="popup-btn"
        :class="o.primary ? 'popup-btn-primary' : 'popup-btn-cancel'"
        @click="emit('close', o.value)"
      >{{ o.label }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const firstBtn = ref(null);

onMounted(() => {
  setTimeout(() => { if (firstBtn.value && firstBtn.value.focus) firstBtn.value.focus(); }, 50);
});
</script>

<style scoped>
.choice-tip {
  font-size: 12px;
  color: var(--text-tertiary, #888);
  margin-bottom: 4px;
}
</style>
