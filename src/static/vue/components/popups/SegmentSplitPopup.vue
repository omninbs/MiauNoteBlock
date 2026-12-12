<template>
  <!--
    片段分割弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
    <div class="seg-split-overlay" id="seg-split-popup" style="display:none;">
        <div class="seg-split-dialog" role="dialog" aria-modal="true" aria-labelledby="seg-split-title">
            <div class="seg-split-header">
                <h3 id="seg-split-title">片段分割</h3>
                <button class="seg-split-close" id="seg-split-close" title="关闭"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="seg-split-body">
                <p class="seg-split-warning" title="基于当前 NBS 工程（先自动清除延音）把每条轨道切成循环块；效果不如 MIDI 导入时的后处理分割。"
                   style="font-weight:400;color:var(--text-secondary);"><i class="fa-solid fa-circle-info"></i><span>按小节重复规律把轨道切成循环片段</span></p>
                <label class="seg-split-check">
                    <input type="checkbox" id="seg-split-enabled" checked>
                    <span>分割重复片段</span>
                </label>
                <label class="seg-split-check">
                    <input type="checkbox" id="seg-split-merge-tracks">
                    <span>合并相同轨道（音色可不同）</span>
                </label>
                <div class="seg-split-row">
                    <span class="seg-split-label">颗粒度</span>
                    <select id="seg-split-granularity" class="seg-split-select">
                        <option value="small">小（1 小节）</option>
                        <option value="medium" selected>中（2 小节）</option>
                        <option value="large">大（4 小节）</option>
                    </select>
                </div>
                <p class="seg-split-warning"><i class="fa-solid fa-triangle-exclamation"></i><span>对 NBS 数据处理可能效果很差</span></p>
            </div>
            <div class="seg-split-footer">
                <button class="seg-split-btn" id="seg-split-cancel">取消</button>
                <button class="seg-split-btn primary" id="seg-split-ok">开始分割</button>
            </div>
        </div>
    </div>
  </Teleport>
</template>
