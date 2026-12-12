<template>
  <!-- 演奏模式倒计时覆盖层 (Vue): 数字由 12-keyboard.js 写入 -->
  <div id="performance-countdown" style="display:none;position:fixed;inset:0;z-index:10002;background:rgba(0,0,0,0.7);align-items:center;justify-content:center;">
    <div id="performance-countdown-text" style="font-size:120px;font-weight:700;color:var(--accent);text-shadow:0 0 40px rgba(76,194,255,0.6);font-family:var(--font-family);"></div>
  </div>
</template>
