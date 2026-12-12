<template>
  <!--
    本地缓存清理
    列出各类缓存占用并提供勾选; 体积为 0 的项目禁用勾选, 「忽略」会把当前占用记为阈值,
    只有继续增长才会再次提醒。
  -->
  <AppDialogShell
    :title="dialog.title"
    :icon="dialog.icon"
    :max-width="dialog.maxWidth"
    :preline="false"
    @cancel="emit('close', null)"
  >
    <p class="storage-clean-desc">{{ dialog.desc }}</p>
    <div class="storage-clean-list">
      <template v-for="it in dialog.items" :key="it.key">
        <label class="storage-clean-row">
          <input v-model="checked[it.key]" type="checkbox" :disabled="it.disabled" />
          <span class="storage-clean-name">{{ it.label }}</span>
          <span class="storage-clean-size">{{ it.sizeText }}</span>
        </label>
        <div v-if="it.warn" class="storage-clean-warn">{{ it.warn }}</div>
      </template>
    </div>
    <div class="storage-clean-total">{{ dialog.totalText }}</div>

    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="emit('close', { action: 'ignore' })">{{ dialog.ignoreText }}</button>
      <button ref="cleanBtn" class="popup-btn popup-btn-primary" @click="clean">{{ dialog.cleanText }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const cleanBtn = ref(null);
const checked = reactive({});
props.dialog.items.forEach((it) => { checked[it.key] = it.checked && !it.disabled; });

function clean() {
  const picked = props.dialog.items
    .filter((it) => checked[it.key] && !it.disabled)
    .map((it) => it.key);
  emit('close', { action: 'clean', picked: picked });
}

onMounted(() => {
  setTimeout(() => { if (cleanBtn.value) cleanBtn.value.focus(); }, 50);
});
</script>

<style scoped>
.storage-clean-desc {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--text-secondary, #aaa);
  line-height: 1.6;
}
.storage-clean-total {
  margin-top: 10px;
  font-size: 12px;
  color: var(--text-secondary, #aaa);
}
</style>
