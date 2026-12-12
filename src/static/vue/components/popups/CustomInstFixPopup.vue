<template>
  <!--
    自定义音色修复弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="custom-inst-fix-popup" style="display:none;">
            <div class="popup-content settings-dialog" style="width:920px;max-width:96vw;display:flex;flex-direction:column;">
                <div class="settings-header">
                    <i class="fa-solid fa-wand-magic-sparkles"></i>
                    <h4>音频修正</h4>
                    <button class="settings-close-btn" id="custom-inst-fix-close" title="关闭">&times;</button>
                </div>
                <div class="settings-body">
                    <div id="custom-inst-fix-source" class="ci-fix-source"></div>
                    <div class="ci-fix-layout">
                        <div class="ci-fix-left">
                            <canvas id="ci-fix-wave" class="ci-fix-wave"></canvas>
                        </div>
                        <div class="ci-fix-right">
                            <div class="ci-fix-detect" id="ci-fix-detect">正在检测音高…</div>
                            <div class="ci-fix-slider-row">
                                <span class="ci-fix-slider-label">半音</span>
                                <input type="range" id="ci-fix-semi" min="-24" max="24" step="1" value="0">
                                <span class="ci-fix-slider-val" id="ci-fix-semi-val">+0</span>
                            </div>
                            <div class="ci-fix-slider-row">
                                <span class="ci-fix-slider-label">音分</span>
                                <input type="range" id="ci-fix-cents" min="-50" max="50" step="1" value="0">
                                <span class="ci-fix-slider-val" id="ci-fix-cents-val">+0¢</span>
                            </div>
                            <div class="ci-fix-base-row">
                                <span>修正后基准: <b id="ci-fix-base">--</b></span>
                                <span class="ci-fix-tip">以 F#3 为参照, 音频原样(1x)播放时的音高</span>
                            </div>
                            <div class="ci-fix-btns">
                                <button class="popup-btn" id="ci-fix-auto" type="button">自动调整</button>
                                <button class="popup-btn" id="ci-fix-play" type="button">▶ 试听</button>
                                <button class="popup-btn" id="ci-fix-redetect" type="button">重新检测</button>
                            </div>
                            <div class="ci-fix-tip" id="ci-fix-explain">拖动滑块或点「自动调整」修正音准, 拖动后自动试听修正结果</div>
                        </div>
                    </div>
                    <div class="ci-fix-monitor-wrap">
                        <canvas id="ci-fix-monitor" class="ci-fix-monitor"></canvas>
                        <span class="ci-fix-live" id="ci-fix-live">实时监视: 播放时显示波形与频率</span>
                    </div>
                </div>
                <div class="popup-actions">
                    <button class="popup-btn popup-btn-primary" id="custom-inst-fix-next" disabled>下一步: 设置音色信息</button>
                </div>
            </div>
        </div>
  </Teleport>
</template>
