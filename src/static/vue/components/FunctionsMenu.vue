<template>
  <!--
    功能菜单外壳 (Vue)
    条目与 data-action 与原 index.html 一致, 点击分发仍由 08-app-init.js 负责。
  -->
  <div class="functions-menu" id="functions-menu" style="display:none;">
    <div class="functions-menu-item" data-action="compress-song" title="通过有损删除音符降低总音符数。质量越高失真越小；99% 等同完全去重。可切换算法模型，删除后自动补洞">
      <i class="fa-solid fa-compress"></i>
      <span>歌曲压缩</span>
    </div>
    <div class="functions-menu-item" data-action="scale-precision">
      <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
      <span>缩放精度</span>
    </div>
    <div class="functions-menu-item" data-action="transpose-octave">
      <i class="fa-solid fa-arrow-up"></i>
      <span>转8度内</span>
    </div>
    <div class="functions-menu-item" data-action="range-process">
      <i class="fa-solid fa-sliders"></i>
      <span>音域处理</span>
    </div>
    <div class="functions-menu-item" data-action="snap-notes">
      <i class="fa-solid fa-magnet"></i>
      <span>音符吸附</span>
    </div>
    <div class="functions-menu-item" data-action="find-notes">
      <i class="fa-solid fa-magnifying-glass"></i>
      <span>查找</span>
    </div>
    <div class="functions-menu-item" data-action="replace-notes">
      <i class="fa-solid fa-right-left"></i>
      <span>替换</span>
    </div>
    <div class="functions-menu-item" data-action="lyrics-quick-add">
      <i class="fa-solid fa-wand-magic-sparkles"></i>
      <span>快速添加歌词</span>
    </div>
    <div class="functions-menu-item" data-action="split-segments" title="基于当前 NBS 工程（先自动清除延音）把每条轨道切成循环块；效果不如 MIDI 导入时的后处理分割">
      <i class="fa-solid fa-scissors"></i>
      <span>片段分割</span>
    </div>
    <div class="functions-menu-item" data-action="piano-view" title="打开钢琴窗视图，直接编辑整曲">
      <i class="fa-solid fa-piano-keyboard"></i>
      <span>钢琴窗</span>
    </div>
    <div class="functions-menu-item" data-action="remove-empty-tracks">
      <i class="fa-solid fa-trash-can"></i>
      <span>清除空轨道</span>
    </div>
  </div>
</template>
