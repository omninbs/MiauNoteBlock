<template>
  <!--
    演奏模式设置弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="performance-setup-popup" style="display:none;">
            <div class="popup-content settings-dialog" style="max-width:480px;">
                <div class="settings-header">
                    <i class="fa-solid fa-music"></i>
                    <h4>演奏模式设置</h4>
                    <button class="settings-close-btn" id="performance-setup-close-btn">&times;</button>
                </div>
                <div class="settings-body">
                    <div class="settings-row">
                        <label class="settings-label">节拍器:</label>
                        <select id="perf-beat" style="padding:4px 8px;border:1px solid var(--ctrl-stroke-default);border-radius:4px;background:var(--ctrl-fill-default);color:var(--text-primary);font-size:12px;">
                            <option value="4">4/4</option>
                            <option value="2">2/4</option>
                            <option value="3">3/4</option>
                        </select>
                        <label style="display:flex;align-items:center;gap:4px;margin-left:12px;cursor:pointer;font-size:12px;">
                            <input type="checkbox" id="perf-metronome-enabled" checked> 启用
                        </label>
                    </div>
                    <div class="settings-row">
                        <label class="settings-label">速度:</label>
                        <input type="number" id="perf-tempo" value="20" min="0" max="512" step="0.01" style="width:70px;padding:4px 6px;font-size:12px;border:1px solid var(--ctrl-stroke-default);border-radius:4px;background:var(--ctrl-fill-default);color:var(--text-primary);text-align:center;">
                        <span style="font-size:11px;color:var(--text-tertiary);">TPS</span>
                    </div>
                    <div class="settings-row" style="flex-direction:column;align-items:flex-start;gap:4px;">
                        <label class="settings-label" style="display:flex;align-items:center;gap:6px;">
                            <input type="checkbox" id="perf-snap-enabled"> 音符吸附
                        </label>
                        <select id="perf-snap-beat" style="padding:4px 8px;border:1px solid var(--ctrl-stroke-default);border-radius:4px;background:var(--ctrl-fill-default);color:var(--text-primary);font-size:12px;">
                            <option value="2">1/2</option>
                            <option value="4" selected>1/4</option>
                            <option value="8">1/8</option>
                            <option value="16">1/16</option>
                            <option value="32">1/32</option>
                        </select>
                        <span id="perf-snap-info" style="font-size:11px;color:var(--text-tertiary);display:none;"></span>
                    </div>
                    <div class="settings-row" style="font-size:12px;padding:8px;background:var(--ctrl-fill-tertiary);border-radius:4px;flex-direction:column;align-items:flex-start;gap:4px;">
                        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                            <input type="checkbox" id="perf-sustain-record"> 延音录制
                        </label>
                        <div style="font-size:11px;color:var(--text-tertiary);padding-left:22px;">按住琴键会按持续时长补齐音符</div>
                    </div>
                    <div class="settings-row" id="perf-track-info" style="font-size:12px;color:var(--text-secondary);padding:8px;background:var(--ctrl-fill-tertiary);border-radius:4px;flex-direction:column;align-items:flex-start;gap:4px;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <i class="fa-solid fa-layer-group"></i>
                            <span id="perf-track-name">请在画布中点击选择要录制的音轨</span>
                        </div>
                        <div style="font-size:11px;color:var(--text-tertiary);">提示: 在画布中点击音轨行可选择/取消选择，可多选</div>
                    </div>
                    <div class="settings-row" style="font-size:12px;padding:8px;background:var(--ctrl-fill-tertiary);border-radius:4px;flex-direction:column;align-items:flex-start;gap:6px;">
                        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                            <input type="checkbox" id="perf-midi-device"> 外部 MIDI 设备输入
                        </label>
                        <div id="perf-midi-device-status" style="font-size:11px;color:var(--text-tertiary);padding-left:22px;">未连接</div>
                        <div style="font-size:11px;color:var(--text-tertiary);padding-left:22px;">勾选后可连接外部 MIDI 键盘/架子鼓进行输入</div>
                    </div>
                </div>
                <div class="popup-actions">
                    <button class="popup-btn popup-btn-cancel" id="perf-cancel-btn">取消</button>
                    <button class="popup-btn popup-btn-primary" id="perf-start-btn">开始演奏</button>
                </div>
            </div>
        </div>
  </Teleport>
</template>
