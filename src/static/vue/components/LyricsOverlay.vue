<template>
  <!--
    歌词播放浮层 + 片段编辑提示条 (Vue)
    结构与 id 与原 index.html 一致, 显示/隐藏与文本写入仍由 21-lyrics.js、
    22-segment-ui.js 按 id 驱动。
  -->
  <div class="lyrics-overlay" id="lyrics-overlay" style="display:none;"><span class="lyrics-overlay-text" id="lyrics-overlay-text" data-i18n-skip></span></div>

  <div class="lyrics-edit-bar segment-edit-bar" id="segment-edit-bar" style="display:none;">
    <i class="fa-solid fa-film"></i>
    <span class="lyrics-edit-bar-text">片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙</span>
    <div class="lyrics-edit-bar-ops">
      <button class="lyrics-op-btn" id="segment-split" type="button" title="在播放头处分割选中片段">分割</button>
      <button class="lyrics-op-btn" id="segment-trim-left" type="button" title="把选中片段的起点裁到播放头">左剪裁</button>
      <button class="lyrics-op-btn" id="segment-trim-right" type="button" title="把选中片段的终点裁到播放头">右剪裁</button>
      <button class="lyrics-op-btn" id="segment-copy" type="button">复制</button>
      <button class="lyrics-op-btn" id="segment-paste" type="button">粘贴</button>
      <button class="lyrics-op-btn" id="segment-delete" type="button">删除</button>
      <button class="lyrics-op-btn" id="segment-merge" type="button" title="把所有片段首尾相接合并为一个完整片段">合并全部</button>
    </div>
    <span class="lyrics-edit-bar-count"><span id="segment-count">1</span> 个片段</span>
    <button class="lyrics-edit-bar-exit" id="segment-edit-exit" type="button">退出</button>
  </div>
</template>
