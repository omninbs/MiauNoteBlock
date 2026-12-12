<template>
  <!--
    任务进度弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="task-progress-popup" style="display:none;">
            <div class="popup-content" style="max-width:340px;">
                <div class="settings-header">
                    <i class="fa-solid fa-spinner fa-spin"></i>
                    <h4 id="task-progress-title">处理中</h4>
                </div>
                <div class="settings-body">
                    <p id="task-progress-filename" data-i18n-skip style="margin:0 0 8px;font-size:12px;color:var(--text-secondary);"></p>
                    <div style="height:6px;background:var(--ctrl-fill-default);border-radius:3px;overflow:hidden;margin-bottom:8px;">
                        <div id="task-progress-bar" style="height:100%;width:0%;background:var(--accent);border-radius:3px;transition:width 0.2s;"></div>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-tertiary);">
                        <span id="task-progress-percent" data-i18n-skip>0%</span>
                        <span id="task-progress-speed" data-i18n-skip>0 B/s</span>
                        <span id="task-progress-eta">计算中…</span>
                    </div>
                    <p id="task-progress-phase" style="margin:4px 0 0;font-size:11px;color:var(--text-tertiary);"></p>
                </div>
            </div>
        </div>
  </Teleport>
</template>
