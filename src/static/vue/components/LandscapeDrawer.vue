<template>
  <!--
    移动端侧边抽屉 (Vue)
    骨架与原 index.html 一致, 一级/二级列表由 20-mobile.js 生成到
    #drawer-main-list 与 #drawer-subpage。
  -->
  <div class="landscape-drawer" id="landscape-drawer" role="dialog" aria-modal="true" aria-label="菜单" aria-hidden="true">
    <div class="landscape-drawer-header">
      <button class="landscape-drawer-back" id="landscape-drawer-back" type="button" title="返回" aria-label="返回">
        <i class="fa-solid fa-chevron-left"></i>
      </button>
      <span class="landscape-drawer-title" id="landscape-drawer-title">菜单</span>
      <button class="landscape-drawer-close" id="landscape-drawer-close" type="button" title="关闭" aria-label="关闭">&times;</button>
    </div>
    <!-- 主列表 (一级) -->
    <div class="landscape-drawer-body" id="landscape-drawer-body">
      <div class="drawer-main-list" id="drawer-main-list"></div>
    </div>
    <!-- 子页 (二级): 带菜单的按钮在这里展开, 左上角返回 -->
    <div class="drawer-subpage" id="drawer-subpage" hidden></div>
  </div>
  <div class="landscape-drawer-mask" id="landscape-drawer-mask"></div>
</template>
