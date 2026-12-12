<template>
  <!--
    本地缓存管理 (设置窗口入口)
    上半部分只读展示各分区占用, 中间按时间范围预览将被删除的工程, 下方是其它缓存的可选清理项。
    时间筛选与预览在组件内完成, 真正删除仍交给原生侧, 因为要同时处理 IndexedDB 与当前文档。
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
      <div v-for="p in dialog.parts" :key="p.label" class="storage-clean-row storage-clean-row-static">
        <span class="storage-clean-name">{{ p.label }}</span>
        <span class="storage-clean-size">{{ p.sizeText }}</span>
      </div>
    </div>

    <div class="storage-manager-section">
      <div class="storage-manager-section-title">{{ dialog.sectionProjects }}</div>
      <div class="storage-manager-range">
        <select v-model="range" class="settings-control">
          <option v-for="o in dialog.rangeOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>
      <div v-show="range !== 'none'" class="storage-manager-preview">
        <div v-if="!removable.length" class="storage-manager-empty">{{ dialog.emptyText }}</div>
        <div v-for="e in removable" :key="e.id" class="storage-manager-preview-row">
          <span class="storage-clean-name">{{ e.label }}</span>
          <span class="storage-clean-size">{{ e.sizeText }}</span>
        </div>
      </div>
      <div class="storage-manager-summary">{{ summary }}</div>
    </div>

    <div class="storage-manager-section">
      <div class="storage-manager-section-title">{{ dialog.sectionExtras }}</div>
      <label v-for="it in dialog.extras" :key="it.key" class="storage-clean-row">
        <input v-model="extras[it.key]" type="checkbox" :disabled="it.disabled" />
        <span class="storage-clean-name">{{ it.label }}</span>
        <span class="storage-clean-size">{{ it.sizeText }}</span>
      </label>
    </div>

    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="emit('close', null)">{{ dialog.cancelText }}</button>
      <button ref="cleanBtn" class="popup-btn popup-btn-primary" @click="clean">{{ dialog.cleanText }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const range = ref('none');
const cleanBtn = ref(null);
const extras = reactive({});
props.dialog.extras.forEach((it) => { extras[it.key] = false; });

// 时间范围内命中的工程 (含当前打开的工程)
const inRange = computed(() => {
  if (range.value === 'none') return [];
  if (range.value === 'all') return props.dialog.entries;
  const days = parseInt(range.value, 10) || 0;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return props.dialog.entries.filter((e) => e.ts < cutoff);
});

// 当前打开的工程永远保留, 不计入可删除列表
const removable = computed(() => inRange.value.filter((e) => !e.isCurrent));

const summary = computed(() => {
  if (!removable.value.length) return '';
  const tip = inRange.value.length > removable.value.length ? props.dialog.keepCurrentText : '';
  return props.dialog.deleteText.replace('{n}', String(removable.value.length)) + tip;
});

function clean() {
  const extraKeys = props.dialog.extras
    .filter((it) => extras[it.key] && !it.disabled)
    .map((it) => it.key);
  if (!removable.value.length && !extraKeys.length) {
    props.dialog.handlers.onEmpty();
    return;
  }
  emit('close', {
    projectIds: removable.value.map((e) => e.id),
    extraKeys: extraKeys,
  });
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
</style>
