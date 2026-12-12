<template>
  <!--
    顶部工具栏外壳 (Vue)
    结构与 id 与原 index.html 完全一致: 按钮、进度条与速度控件的读写仍由原生模块
    按 id 完成, Vue 只负责把它们稳定地渲染到 #app 的纵向布局中。
  -->
  <div class="toolbar" id="toolbar">
    <div class="toolbar-section">
      <button class="toolbar-btn" id="btn-file" title="文件">
        <i class="fa-solid fa-file icon"></i>
      </button>
      <button class="toolbar-btn" id="btn-save" title="保存 (Ctrl+S)">
        <i class="fa-solid fa-floppy-disk icon"></i>
      </button>
      <span class="toolbar-divider"></span>
      <span class="toolbar-title" id="toolbar-title" style="font-size:14px;font-weight:600;color:var(--text-primary);margin:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px;">
        <span id="song-name">MiauNoteBlock</span>
      </span>
    </div>

    <div class="toolbar-section">
      <button class="toolbar-btn" id="btn-undo" title="撤销 (Ctrl+Z)" disabled>
        <i class="fa-solid fa-rotate-left icon"></i>
      </button>
      <button class="toolbar-btn" id="btn-redo" title="重做 (Ctrl+Y)" disabled>
        <i class="fa-solid fa-rotate-right icon"></i>
      </button>
    </div>

    <!-- 移动端: 速度输入框被顶栏的进度信息 (中间的速度控件) 取代, 整块隐藏 -->
    <div class="toolbar-section toolbar-tempo-section">
      <span style="font-size:12px;color:var(--text-secondary);margin-right:2px;white-space:nowrap;">速度</span>
      <input type="number" id="tempo-value" value="20" min="0" max="512" step="0.01" placeholder="t/s" style="width:60px;padding:2px 6px;font-size:12px;text-align:center;background:transparent;border:1px solid var(--ctrl-stroke-default);border-radius:4px;color:var(--text-primary);font-variant-numeric:tabular-nums;" title="速度 (Tick/秒)">
    </div>

    <!-- 进度信息 (全端可见): 实际秒数 + 速度 + 节拍进度
         移动端: 抽屉按钮打开收纳柜, 速度控件取代原来的速度输入框
         桌面端: 保留原速度输入框, 这里只显示时间与节拍进度 -->
    <div class="mobile-bar-progress" id="mobile-bar-progress">
      <button class="mbp-drawer-btn" id="mobile-drawer-btn" type="button" title="菜单" aria-label="菜单">
        <i class="fa-solid fa-bars"></i>
      </button>
      <div class="mbp-group">
        <div class="mbp-time" id="mbp-time" title="实际时长 / 全长">
          <span class="mbp-time-current" id="mbp-time-current" data-i18n-skip>00:00:00;000</span>
          <span class="mbp-time-total" id="mbp-time-total" data-i18n-skip>/ 00:00:00;000</span>
        </div>
        <div class="mbp-chip mbp-tempo" id="mbp-tempo">
          <button type="button" class="mbp-tempo-readout" id="mbp-tempo-readout"
                  title="速度 (Tick/秒) — 上下拖动调整, 点击输入">
            <span id="mbp-tempo-value" data-i18n-skip>20.00</span><span class="mbp-tempo-unit">t/s</span>
          </button>
          <input type="number" class="mbp-tempo-input" id="mbp-tempo-input" min="0" max="512" step="0.01"
                 inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="速度 (Tick/秒)">
        </div>
        <div class="mbp-chip mbp-beat" id="mbp-beat" title="节拍进度: 全音 · 四分 · 十六分">
          <span id="mbp-beat-whole" data-i18n-skip>1</span><span class="mbp-beat-sep">·</span><span id="mbp-beat-quarter" data-i18n-skip>1</span><span class="mbp-beat-sep">·</span><span id="mbp-beat-sixteenth" data-i18n-skip>1</span>
        </div>
      </div>
    </div>

    <div class="toolbar-section toolbar-right">
      <button class="toolbar-btn toolbar-collapsible" id="btn-settings" data-group="overflow" title="设置">
        <i class="fa-solid fa-gear icon"></i>
      </button>
      <button class="toolbar-btn toolbar-collapsible" id="btn-about" data-group="overflow" title="关于">
        <i class="fa-solid fa-circle-info icon"></i>
      </button>
      <button class="toolbar-btn toolbar-collapsible" id="btn-assist" data-group="overflow" title="创作辅助">
        <i class="fa-solid fa-wand-magic-sparkles icon"></i>
      </button>
      <button class="toolbar-btn toolbar-collapsible" id="btn-custom-instruments" data-group="overflow" title="自定义音色">
        <i class="fa-solid fa-wave-square icon"></i>
      </button>
      <button class="toolbar-btn toolbar-collapsible" id="btn-functions" data-group="overflow" title="功能">
        <i class="fa-solid fa-table-cells-large icon"></i>
      </button>
      <button class="toolbar-more-btn" id="btn-toolbar-more" title="更多" style="display:none;">
        <i class="fa-solid fa-ellipsis"></i>
      </button>
    </div>
  </div>
</template>
