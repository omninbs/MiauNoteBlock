<template>
  <!--
    选轨浮窗: 不遮挡画布的底部浮条, 由画布音轨行的点击事件驱动勾选。
    与普通对话框不同, 它不渲染遮罩, 因此底下的钢琴卷帘仍可交互。
  -->
  <Teleport to="body">
    <div class="popup-content cs-track-picker">
    <div class="settings-header">
      <i class="fa-solid fa-layer-group"></i>
      <h4>{{ dialog.title }}</h4>
    </div>
    <div class="settings-body">
      <div class="dlg-hint">
        <i class="fa-solid fa-circle-info"></i><span>{{ dialog.hint }}</span>
      </div>
      <div class="cs-pick-list">{{ dialog.listText }}</div>
    </div>
    <div class="popup-actions">
      <button class="popup-btn popup-btn-cancel" @click="emit('close', false)">{{ dialog.cancelText }}</button>
      <button class="popup-btn popup-btn-primary" @click="emit('close', true)">{{ dialog.okText }}</button>
    </div>
    </div>
  </Teleport>
</template>

<script setup>
defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);
</script>

<style scoped>
.cs-track-picker {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: 8%;
  z-index: 100002;
  width: min(520px, 92vw);
  max-height: 46vh;
  display: flex;
  flex-direction: column;
}
.cs-pick-list {
  font-size: 12px;
  color: var(--text-primary);
  line-height: 1.6;
  word-break: break-all;
}
</style>
