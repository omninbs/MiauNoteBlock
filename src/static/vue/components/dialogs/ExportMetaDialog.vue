<template>
  <!-- 导出元数据对话框: 文件名/作者/描述, 确认后 resolve {name, author, description} -->
  <AppDialogShell
    :title="isMnb ? '导出为 MNB 工程' : '导出为 NBS'"
    :icon="isMnb ? 'fa-solid fa-box-archive' : 'fa-solid fa-file-export'"
    :max-width="440"
    :preline="false"
    @cancel="close(null)"
  >
    <div
      class="dlg-hint"
      :title="isMnb
        ? '压缩包格式, 内含歌曲、歌词、片段与自定义音色, 可用「打开文件」重新导入'
        : '标准 NBS 歌曲文件, 不含歌词与片段信息'"
    >
      <i class="fa-solid fa-circle-info"></i><span>{{ isMnb ? '工程包' : '歌曲文件' }}</span>
    </div>

    <div class="dlg-field">
      <label class="dlg-label">文件名</label>
      <input ref="nameEl" v-model="form.name" type="text" class="dlg-input" placeholder="不含扩展名" @keydown.enter.prevent="submit" />
    </div>
    <div class="dlg-field">
      <label class="dlg-label">作者</label>
      <input v-model="form.author" type="text" class="dlg-input" placeholder="可选" @keydown.enter.prevent="submit" />
    </div>
    <div class="dlg-field">
      <label class="dlg-label">描述</label>
      <textarea v-model="form.description" class="dlg-input" rows="3" placeholder="可选"></textarea>
    </div>

    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="close(null)">取消</button>
      <button class="popup-btn popup-btn-primary" @click="submit">导出</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const defaults = props.dialog.defaults || {};
const isMnb = props.dialog.format === 'mnb';

const form = reactive({
  name: defaults.name || '',
  author: defaults.author || '',
  description: defaults.description || '',
});
const nameEl = ref(null);

function close(result) {
  emit('close', result);
}

function submit() {
  close({
    name: form.name.trim() || defaults.name || 'Untitled',
    author: form.author.trim(),
    description: form.description.trim(),
  });
}

onMounted(() => {
  setTimeout(() => {
    if (!nameEl.value) return;
    nameEl.value.focus();
    nameEl.value.select();
  }, 50);
});
</script>
