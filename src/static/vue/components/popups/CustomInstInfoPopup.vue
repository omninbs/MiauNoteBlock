<template>
  <!--
    自定义音色详情弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="custom-inst-info-popup" style="display:none;">
            <div class="popup-content settings-dialog" style="width:460px;max-width:92vw;display:flex;flex-direction:column;">
                <div class="settings-header">
                    <i class="fa-solid fa-sliders"></i>
                    <h4>设置音色信息</h4>
                    <button class="settings-close-btn" id="custom-inst-info-close" title="关闭">&times;</button>
                </div>
                <div class="settings-body">
                    <div id="custom-inst-info-source" style="font-size:11px;color:var(--text-tertiary);margin-bottom:12px;"></div>
                    <div class="settings-row">
                        <label class="settings-label" style="min-width:64px;">名称</label>
                        <input type="text" id="custom-inst-name" maxlength="40" placeholder="输入音色名称">
                    </div>
                    <div id="custom-inst-name-err" class="ci-name-err" style="display:none;"></div>
                    <div class="ci-color-section">
                        <label class="settings-label" style="margin-bottom:8px;">图标颜色</label>
                        <div class="ci-rgb-picker" id="custom-inst-colors">
                            <div class="ci-rgb-preview-row">
                                <span class="ci-rgb-preview" id="ci-rgb-preview"></span>
                                <input type="text" id="ci-hex-input" class="ci-hex-input" maxlength="7" value="#4aa3ff">
                            </div>
                            <div class="ci-rgb-sliders">
                                <div class="ci-rgb-slider-row">
                                    <span class="ci-rgb-slider-label">R</span>
                                    <input type="range" id="ci-slider-r" min="0" max="255" step="1" value="74" class="ci-rgb-slider ci-slider-r">
                                    <span class="ci-rgb-slider-val" id="ci-val-r">74</span>
                                </div>
                                <div class="ci-rgb-slider-row">
                                    <span class="ci-rgb-slider-label">G</span>
                                    <input type="range" id="ci-slider-g" min="0" max="255" step="1" value="163" class="ci-rgb-slider ci-slider-g">
                                    <span class="ci-rgb-slider-val" id="ci-val-g">163</span>
                                </div>
                                <div class="ci-rgb-slider-row">
                                    <span class="ci-rgb-slider-label">B</span>
                                    <input type="range" id="ci-slider-b" min="0" max="255" step="1" value="255" class="ci-rgb-slider ci-slider-b">
                                    <span class="ci-rgb-slider-val" id="ci-val-b">255</span>
                                </div>
                            </div>
                            <div class="ci-rgb-presets" id="ci-rgb-presets"></div>
                        </div>
                    </div>
                    <div class="ci-basekey-row">
                        <label class="settings-label" style="min-width:64px;">基准音高</label>
                        <span class="ci-basekey-hint" id="custom-inst-pitch-hint">33 (F#3)</span>
                        <span class="ci-basekey-tip">音频原样播放对应的音高</span>
                    </div>
                    <div class="settings-row" style="margin-top:6px;gap:6px;">
                        <button class="popup-btn" id="custom-inst-preview" type="button">试听</button>
                        <button class="popup-btn" id="custom-inst-preview-low" type="button" title="低 7 个半音试听">试听(低7)</button>
                        <button class="popup-btn" id="custom-inst-preview-high" type="button" title="高 7 个半音试听">试听(高7)</button>
                    </div>
                </div>
                <div class="popup-actions">
                    <button class="popup-btn" id="custom-inst-info-back" type="button" style="margin-right:auto;">‹ 上一步</button>
                    <button class="popup-btn popup-btn-primary" id="custom-inst-info-ok" disabled>完成</button>
                </div>
            </div>
        </div>
  </Teleport>
</template>
