<template>
  <!--
    速度设置弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="tempo-popup" style="display:none;">
            <div class="popup-content" style="max-width:320px;">
                <div class="settings-header">
                    <i class="fa-solid fa-gauge-high"></i>
                    <h4>调节速度</h4>
                    <button class="settings-close-btn" id="tempo-close-btn">&times;</button>
                </div>
                <div class="settings-body">
                    <div class="settings-row" style="flex-direction:column;align-items:stretch;gap:8px;">
                        <label class="settings-label" style="font-size:12px;">速度 (Tick/秒):</label>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <input type="range" id="settings-tempo-slider" min="5" max="655" step="0.5" value="20" style="flex:1;">
                            <input type="text" id="settings-tempo-input" value="20" style="width:60px;padding:4px 6px;font-size:13px;border:1px solid var(--ctrl-stroke-default);border-radius:4px;background:var(--ctrl-fill-default);color:var(--text-primary);text-align:center;">
                            <span id="settings-tempo-value" style="font-size:13px;color:var(--accent);min-width:40px;text-align:right;">20</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
  </Teleport>
</template>
