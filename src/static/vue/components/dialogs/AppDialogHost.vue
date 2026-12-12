<template>
  <!-- 通用对话框宿主: 按 type 分发到具体对话框组件, 关闭时把结果回传给原生调用方 -->
  <component
    :is="COMPONENTS[d.type]"
    v-for="d in visibleDialogs"
    :key="d.id"
    :dialog="d"
    @close="finish(d, $event)"
  />
</template>

<script setup>
import { computed } from 'vue';
import { ui, closeAppDialog } from '../../store';
import AlertDialog from './AlertDialog.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import PromptDialog from './PromptDialog.vue';
import AudioExportDialog from './AudioExportDialog.vue';
import ExportMetaDialog from './ExportMetaDialog.vue';
import ReleaseNotesDialog from './ReleaseNotesDialog.vue';
import ProgressDialog from './ProgressDialog.vue';
import CompressSongDialog from './CompressSongDialog.vue';
import TrackPickerDialog from './TrackPickerDialog.vue';
import ColorPickerDialog from './ColorPickerDialog.vue';
import RangeProcessDialog from './RangeProcessDialog.vue';
import BatchExportDialog from './BatchExportDialog.vue';
import ChoiceDialog from './ChoiceDialog.vue';
import MissingInstrumentsDialog from './MissingInstrumentsDialog.vue';
import StorageCleanupDialog from './StorageCleanupDialog.vue';
import StorageManagerDialog from './StorageManagerDialog.vue';
import LyricsQuickDialog from './LyricsQuickDialog.vue';
import MgsongExportDialog from './MgsongExportDialog.vue';

const COMPONENTS = {
  alert: AlertDialog,
  confirm: ConfirmDialog,
  prompt: PromptDialog,
  audioExport: AudioExportDialog,
  exportMeta: ExportMetaDialog,
  releaseNotes: ReleaseNotesDialog,
  progress: ProgressDialog,
  compressSong: CompressSongDialog,
  trackPicker: TrackPickerDialog,
  colorPicker: ColorPickerDialog,
  rangeProcess: RangeProcessDialog,
  batchExport: BatchExportDialog,
  choice: ChoiceDialog,
  missingInstruments: MissingInstrumentsDialog,
  storageCleanup: StorageCleanupDialog,
  storageManager: StorageManagerDialog,
  lyricsQuick: LyricsQuickDialog,
  mgsongExport: MgsongExportDialog,
};

// hidden 记录仍在栈里 (保留状态与 Promise), 只是暂时不渲染:
// 压缩弹窗为了在画布上选轨需要临时让位, 关掉再开代价是丢控件状态。
const visibleDialogs = computed(() => ui.appDialogs.filter((d) => !d.hidden));

function finish(dialog, value) {
  closeAppDialog(dialog, value);
}
</script>
