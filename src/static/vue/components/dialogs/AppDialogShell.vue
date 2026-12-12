<template>
  <!--
    通用对话框骨架 (Vue)
    统一「遮罩 + 弹窗卡片 + 头部 + 正文 + 按钮区」的外壳, 与静态弹窗共用
    .popup-content / .settings-* 样式, 使运行期弹出的对话框与页面内弹窗视觉一致。
    只负责外观、Escape 关闭与悬浮定位, 具体内容由各业务对话框填充。
  -->
  <Teleport to="body">
    <div
      class="app-dialog-overlay"
      :style="overlayStyle"
      @click.self="requestCancel"
    >
      <div ref="boxEl" class="app-dialog-box popup-content" :style="boxStyle">
        <div class="settings-header">
          <i :class="icon"></i>
          <h4>{{ title }}</h4>
          <button class="settings-close-btn" id="app-dialog-x" title="关闭" @click="requestCancel">&times;</button>
        </div>
        <div class="settings-body" :style="bodyStyle"><slot /></div>
        <div class="popup-actions"><slot name="actions" /></div>
      </div>
    </div>
  </Teleport>

</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps({
  title: { type: String, default: '' },
  icon: { type: String, default: 'fa-solid fa-circle-info' },
  maxWidth: { type: Number, default: 400 },
  // 内容较高的对话框 (如歌词编辑器) 用它限制容器高度, 超出部分由 .settings-body 滚动
  maxHeight: { type: String, default: '' },
  // 悬浮小窗: 有锚点且桌面端宽度时贴着触发点弹出, 遮罩不拦截点击
  anchor: { type: Object, default: null },
  // 正文是否保留换行 (消息类对话框需要, 表单类不需要)
  preline: { type: Boolean, default: true },
});

const emit = defineEmits(['cancel']);

const boxEl = ref(null);

// 320px 以下的小屏与外部的浮窗判定保持一致: 只有桌面端才做悬浮
const floating = computed(() => !!props.anchor && window.innerWidth > 768);

const overlayStyle = computed(() => (floating.value
  ? 'position:fixed;inset:0;background:transparent;z-index:100400;display:block;padding:0;pointer-events:none;animation:none;'
  : 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:100400;display:flex;align-items:center;justify-content:center;padding:16px;animation:fadeIn 0.15s ease;'));

const boxStyle = computed(() => (floating.value
  ? 'position:fixed;width:300px;max-width:calc(100vw - 24px);pointer-events:auto;'
  : 'width:100%;max-width:' + props.maxWidth + 'px;' + (props.maxHeight ? 'max-height:' + props.maxHeight + ';' : '')));

const bodyStyle = computed(() => (props.preline ? 'white-space:pre-line;' : ''));

function requestCancel() {
  emit('cancel');
}

function onKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    requestCancel();
  }
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  if (floating.value && boxEl.value && typeof window.WebNBSPositionFlyout === 'function') {
    window.WebNBSPositionFlyout(boxEl.value, props.anchor);
  }
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
});
</script>
