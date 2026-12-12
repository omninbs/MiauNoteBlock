<template>
  <!--
    移动端悬浮操作按钮 (Vue)
    取消选择按钮 + 「+」按钮 + 长按唤出的快捷菜单, 行为由 20-mobile.js 按 id 绑定。
  -->
  <div class="mobile-fab-deselect" id="mobile-fab-deselect" style="display:none;position:fixed;bottom:84px;right:72px;z-index:9997;width:40px;height:40px;border-radius:50%;background:rgba(30,30,46,0.92);border:1px solid rgba(255,255,255,0.12);color:#eaeaea;cursor:pointer;font-size:15px;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.3);">
    <i class="fa-solid fa-xmark"></i>
  </div>

  <div class="mobile-fab-single" id="mobile-fab-single" style="display:none;position:fixed;bottom:80px;right:16px;z-index:9997;width:48px;height:48px;border-radius:50%;background:var(--accent);color:#fff;border:none;box-shadow:0 4px 16px rgba(0,0,0,0.3);cursor:pointer;font-size:18px;align-items:center;justify-content:center;">
    <i class="fa-solid fa-plus"></i>
  </div>

  <div class="fab-context-menu" id="fab-context-menu" style="display:none;position:fixed;z-index:9996;bottom:140px;right:16px;background:rgba(22,33,62,0.96);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:6px 0;min-width:150px;box-shadow:0 8px 32px rgba(0,0,0,0.5);color:#eaeaea;font-size:13px;">
    <div class="fab-context-menu-item" data-action="select-all" id="fab-select-all" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-object-group"></i> 全选</div>
    <div class="fab-context-menu-divider" style="height:1px;background:rgba(255,255,255,0.06);margin:4px 0;"></div>
    <div class="fab-context-menu-item" data-action="copy" id="fab-copy" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-copy"></i> 复制</div>
    <div class="fab-context-menu-item" data-action="cut" id="fab-cut" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-scissors"></i> 剪切</div>
    <div class="fab-context-menu-item" data-action="paste" id="fab-paste" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-paste"></i> 粘贴</div>
    <div class="fab-context-menu-item" data-action="delete" id="fab-delete" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-trash"></i> 删除</div>
    <div class="fab-context-menu-divider" style="height:1px;background:rgba(255,255,255,0.06);margin:4px 0;"></div>
    <div class="fab-context-menu-item" data-action="change-instrument" id="fab-change-instrument" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-music"></i> 更改乐器</div>
    <div class="fab-context-menu-item" data-action="change-volume" id="fab-change-volume" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-volume-high"></i> 更改音量</div>
  </div>
</template>
