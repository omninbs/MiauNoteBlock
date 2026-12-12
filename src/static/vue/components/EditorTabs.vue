<template>
  <!--
    多文件标签页外壳 (Vue)
    结构与 id 与原 index.html 一致, 列表内容仍由 07-tabs.js 按 id 动态渲染。
  -->
  <div class="editor-tabs" id="editor-tabs" style="display:none;">
    <div class="editor-tabs-list" id="editor-tabs-list"></div>
    <button class="editor-tab-add" id="editor-tab-add" type="button" title="新建标签页" aria-label="新建标签页">
      <i class="fa-solid fa-plus"></i>
    </button>
    <button class="editor-tab-all" id="editor-tab-menu" type="button" title="全部标签页" aria-label="全部标签页">
      <i class="fa-solid fa-chevron-down"></i>
    </button>
  </div>
</template>
