<template>
  <!--
    MIDI 音色替换弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="midi-substitute-popup" style="display:none;">
            <div class="popup-content" style="max-width:760px;max-height:90vh;display:flex;flex-direction:column;">
                <div class="settings-header">
                    <i class="fa-solid fa-shuffle"></i>
                    <h4>音色替代设置</h4>
                    <button class="settings-close-btn" id="midi-substitute-close-btn">&times;</button>
                </div>
                <div class="midi-sub-tab-bar">
                    <button class="midi-sub-tab active" data-subtab="sub-track">应用音轨</button>
                    <button class="midi-sub-tab" data-subtab="sub-instrument">音色替代配置</button>
                </div>
                <div class="settings-body" style="padding:10px 16px;min-height:240px;overflow-y:auto;">
                    <!-- Tab 1: 应用音轨 -->
                    <div id="midi-substitute-tab-track" class="midi-sub-tab-content">
                        <div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px;line-height:1.5;">
                            <i class="fa-solid fa-circle-info"></i>
                            选择需要应用音色替代的 MIDI 音轨。未选中的音轨中超出音域的音符将保留原状。右侧迷你图为该轨道音符预览（Y=音高，X=时间），点击可从该位置开始试听。
                        </div>
                        <div id="midi-substitute-tracks" class="sustain-tracks-list"></div>
                    </div>
                    <!-- Tab 2: 音色替代配置 -->
                    <div id="midi-substitute-tab-instrument" class="midi-sub-tab-content" style="display:none;">
                        <div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px;line-height:1.5;">
                            <i class="fa-solid fa-circle-info"></i>
                            为每个 NBS 音色配置高音/低音替代乐器。超出 MC 音域 (F#3~F#5) 的音符将切换到替代音色并使用等音高换算，保证实际播放音高不变。点击音色槽打开菜单试听当前音色，选择新音色后也会立即试听。
                        </div>
                        <div id="midi-substitute-warning" style="display:none;font-size:11px;color:var(--accent-orange,#ff8c42);margin-bottom:10px;padding:6px 8px;background:rgba(255,140,66,0.08);border-radius:4px;border:1px solid rgba(255,140,66,0.3);"></div>
                        <div style="max-height:320px;overflow-y:auto;">
                            <table class="midi-table midi-substitute-table" style="width:100%;font-size:11px;">
                                <thead>
                                    <tr>
                                        <th style="width:130px;">NBS 音色</th>
                                        <th style="width:70px;">音域</th>
                                        <th>高音替代</th>
                                        <th>低音替代</th>
                                    </tr>
                                </thead>
                                <tbody id="midi-substitute-rows"></tbody>
                            </table>
                        </div>
                    </div>
                </div>
                <div class="popup-actions" style="flex-shrink:0;">
                    <button class="popup-btn" id="midi-substitute-reset-btn" style="margin-right:auto;">恢复默认</button>
                    <button class="popup-btn popup-btn-cancel" id="midi-substitute-cancel-btn">取消</button>
                    <button class="popup-btn popup-btn-primary" id="midi-substitute-save-btn">保存</button>
                </div>
            </div>
        </div>
  </Teleport>
</template>
