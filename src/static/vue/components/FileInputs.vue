<template>
  <!--
    隐藏的文件输入 (Vue)
    三个 input 只作为文件选择入口, 由 27-file-io.js 等模块按 id 触发 click 并读取。
  -->
  <input type="file" id="file-input" accept=".nbs,.mnb,.mid,.midi" style="display:none;">
  <input type="file" id="midi-file-input" accept=".mid,.midi,audio/midi" style="display:none;">
  <input type="file" id="lyrics-file-input" accept=".json,application/json" style="display:none;">
</template>
