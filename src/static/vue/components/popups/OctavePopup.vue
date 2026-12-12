<template>
  <!--
    八度设置弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="octave-popup" style="display:none;">
            <div class="popup-content" style="max-width:360px;">
                <div class="settings-header">
                    <i class="fa-solid fa-triangle-exclamation" style="color:var(--accent-orange);"></i>
                    <h4>音符超出范围</h4>
                    <button class="settings-close-btn" id="octave-close-x">&times;</button>
                </div>
                <div class="settings-body">
                    <p style="margin:0 0 8px;font-size:13px;">部分音符超出了 Minecraft 标准音域 (F#3 ~ F#5):</p>
                    <p style="margin:0 0 8px;font-size:24px;font-weight:700;text-align:center;color:var(--accent-orange);">
                        <span id="octave-count">0</span> 个音符
                    </p>
                    <p style="margin:0;font-size:12px;color:var(--text-tertiary);">超出范围的音符在 Minecraft 中播放可能音色异常。你可以在"功能"菜单中使用"转8度内"修正。</p>
                </div>
                <div class="popup-actions">
                    <button class="popup-btn popup-btn-primary" id="octave-close-btn">知道了</button>
                </div>
            </div>
        </div>
  </Teleport>
</template>
