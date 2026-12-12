<template>
  <!--
    移动端工具切换器 (Vue)
    「+」按钮下方的工具条, 切换逻辑由 20-mobile.js / 08-app-init.js 按 data-tool 绑定。
  -->
  <div class="mobile-tool-switcher" id="mobile-tool-switcher">
    <div class="mobile-tool-bar" id="mobile-tool-bar">
      <button class="tool-btn mobile-tool-btn active" data-tool="default" title="默认工具"><i class="fa-solid fa-arrow-pointer"></i></button>
      <button class="tool-btn mobile-tool-btn" data-tool="select" title="选择工具"><i class="fa-solid fa-vector-square"></i></button>
      <button class="tool-btn mobile-tool-btn" data-tool="eraser" title="橡皮擦"><i class="fa-solid fa-eraser"></i></button>
      <button class="tool-btn mobile-tool-btn" data-tool="brush" title="画笔"><i class="fa-solid fa-paintbrush"></i></button>
      <button class="tool-btn mobile-tool-btn" data-tool="performance" title="演奏模式"><i class="fa-solid fa-music"></i></button>
    </div>
    <button class="mobile-tool-trigger" id="mobile-tool-trigger" title="工具">
      <i class="fa-solid fa-arrow-pointer"></i>
    </button>
  </div>
</template>
