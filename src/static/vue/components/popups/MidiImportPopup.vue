<template>
  <!--
    MIDI 导入弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="midi-popup" style="display:none;">
            <div class="popup-content midi-import-dialog" style="display:flex;flex-direction:column;">
                <!-- 标题 -->
                <div class="settings-header midi-header">
                    <span class="midi-header-glyph"><i class="fa-solid fa-file-import"></i></span>
                    <div class="midi-header-copy">
                        <h4>MIDI 导入</h4>
                        <span class="midi-header-file" id="midi-file-name"></span>
                    </div>
                    <button class="settings-close-btn" id="midi-close-btn" title="关闭">&times;</button>
                </div>

                <!-- 文件信息胶囊 -->
                <div class="midi-file-info">
                    <span class="midi-meta-chip"><i class="fa-solid fa-file-audio"></i><span id="midi-type">-</span></span>
                    <span class="midi-meta-chip"><i class="fa-regular fa-clock"></i><span id="midi-duration">-</span></span>
                    <span class="midi-meta-chip"><i class="fa-solid fa-layer-group"></i><span id="midi-tracks">-</span></span>
                    <span class="midi-meta-chip"><i class="fa-solid fa-music"></i><span id="midi-notes">-</span></span>
                </div>

                <!-- 侧边导航 + 内容 -->
                <div class="midi-body">

                <!-- 主标签页 -->
                <nav class="midi-tabs" role="tablist">
                    <button class="midi-tab active" data-tab="midi-basic"><i class="fa-solid fa-sliders"></i><span>基本设置</span></button>
                    <button class="midi-tab" data-tab="midi-tracks"><i class="fa-solid fa-list-ul"></i><span>音轨</span></button>
                    <button class="midi-tab" data-tab="midi-timbre"><i class="fa-solid fa-wave-square"></i><span>音色拟合</span></button>
                    <button class="midi-tab" data-tab="midi-post"><i class="fa-solid fa-wand-magic-sparkles"></i><span>后处理</span></button>
                </nav>

                <!-- ======= 标签页内容区域 ======= -->
                <div class="midi-tab-content">

                    <!-- 基本设置面板 -->
                    <div class="midi-tab-panel active" id="midi-tab-basic">
                        <div class="midi-settings">
                            <section class="midi-group">
                                <div class="midi-group-head">
                                    <h5 class="midi-group-title"><i class="fa-solid fa-list-ul"></i>轨道处理</h5>
                                    <p class="midi-group-desc">按 MIDI 通道自动命名导入后的音轨</p>
                                </div>
                                <div class="midi-card">
                                    <div class="midi-row">
                                        <label class="midi-check"><input type="checkbox" id="midi-name-layers" checked><span>自动命名轨道</span></label>
                                    </div>
                                    <div class="midi-row midi-row-sub">
                                        <span class="midi-row-label">命名依据</span>
                                        <div class="midi-choice">
                                            <label class="midi-choice-item"><input type="radio" name="midi-name-mode" value="patches" checked><span>通道名</span></label>
                                            <label class="midi-choice-item"><input type="radio" name="midi-name-mode" value="channels"><span>通道号</span></label>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            <section class="midi-group">
                                <div class="midi-group-head">
                                    <h5 class="midi-group-title"><i class="fa-solid fa-arrows-up-down"></i>音域处理</h5>
                                    <p class="midi-group-desc">把超出 Minecraft 音域的音符放回可播放范围</p>
                                </div>
                                <div class="midi-card">
                                    <div class="midi-row">
                                        <span class="midi-row-label">处理方式</span>
                                        <select id="midi-octave-mode" class="midi-control">
                                            <option value="0">不启用</option>
                                            <option value="1">单独音符归一法</option>
                                            <option value="2" selected>整体八度偏移法</option>
                                            <option value="3">整体音调偏移法</option>
                                        </select>
                                        <button class="midi-mini-btn" id="midi-substitute-settings-btn" title="配置超出音域音符的音色替代方案">
                                            <i class="fa-solid fa-shuffle"></i><span>音色替代</span>
                                        </button>
                                    </div>
                                    <div class="midi-row midi-row-sub" id="midi-smart-substitute-label" style="display:none;">
                                        <label class="midi-check">
                                            <input type="checkbox" id="midi-smart-substitute" checked>
                                            <span>启用智能音色替代</span>
                                            <i class="fa-solid fa-circle-question midi-help" id="midi-smart-substitute-tip" title="优先使用音色替代解决超限音符，替代无法完全覆盖时才动用整体偏移。仅在模式2/3可用"></i>
                                        </label>
                                        <label class="midi-check" id="midi-force-fold-label" style="display:none;">
                                            <input type="checkbox" id="midi-force-fold">
                                            <span>溢出强制归位</span>
                                            <i class="fa-solid fa-circle-question midi-help" id="midi-force-fold-tip" title="音色替代链用尽仍有超限时，强制对 MIDI 数值进行 ±12 取模归位。仅在模式2/3可用"></i>
                                        </label>
                                    </div>
                                    <div class="midi-row midi-row-sub midi-row-warn" id="midi-octave-mode-hint" style="display:none;" title="Minecraft 标准音域 MIDI 54~78 (NBS key 33~57, F#3~F#5)">
                                        <i class="fa-solid fa-circle-info"></i>
                                        <span id="midi-octave-mode-hint-text">MC 音域 F#3~F#5 (MIDI 54~78)</span>
                                    </div>
                                </div>
                            </section>

                            <section class="midi-group">
                                <div class="midi-group-head">
                                    <h5 class="midi-group-title"><i class="fa-solid fa-gauge-high"></i>节奏与精度</h5>
                                    <p class="midi-group-desc">控制音符力度、吸附对齐与时间精度</p>
                                </div>
                                <div class="midi-card">
                                    <div class="midi-row">
                                        <label class="midi-check"><input type="checkbox" id="midi-read-velocity" checked><span>读取音符力度</span></label>
                                        <label class="midi-check"><input type="checkbox" id="midi-snap-enabled"><span>音符吸附</span></label>
                                        <label class="midi-inline-field" id="midi-snap-beat-label">
                                            <span class="midi-field-label">拍子</span>
                                            <select id="midi-snap-beat" class="midi-control midi-control-sm">
                                                <option value="2">1/2</option>
                                                <option value="4" selected>1/4</option>
                                                <option value="8">1/8</option>
                                                <option value="16">1/16</option>
                                                <option value="32">1/32</option>
                                            </select>
                                        </label>
                                        <span id="midi-snap-grid-info" class="midi-hint-text"></span>
                                    </div>
                                    <div class="midi-row">
                                        <span class="midi-row-label">歌曲精度</span>
                                        <select id="midi-precision" class="midi-control midi-control-sm">
                                            <option value="0">1x</option>
                                            <option value="1" selected>2x</option>
                                            <option value="3">4x</option>
                                            <option value="7">8x</option>
                                        </select>
                                    </div>
                                </div>
                            </section>

                            <section class="midi-group">
                                <div class="midi-group-head">
                                    <h5 class="midi-group-title"><i class="fa-solid fa-water"></i>延音</h5>
                                    <p class="midi-group-desc">保留长音，并按采样包络还原音量衰减</p>
                                </div>
                                <div class="midi-card">
                                    <div class="midi-row">
                                        <span class="midi-row-label">延音处理</span>
                                        <select id="midi-keep-note-length" class="midi-control">
                                            <option value="none">不保留</option>
                                            <option value="all">全部保留</option>
                                            <option value="sustain">按轨道选择</option>
                                        </select>
                                        <button class="midi-mini-btn" id="midi-sustain-tracks-btn" style="display:none;">选择轨道</button>
                                        <span id="midi-sustain-tracks-count" class="midi-hint-text" style="display:none;"></span>
                                    </div>
                                    <div class="midi-row">
                                        <label class="midi-check" title="按 SF2 真实采样包络衰减每个重复音符的音量；开启时会自动按「全部可能的延音」选择轨道，关闭时仅保留明显持续型音色">
                                            <input type="checkbox" id="midi-sustain-volume-fade" checked>
                                            <span>带音量变化的延音</span>
                                        </label>
                                    </div>
                                    <div class="midi-row">
                                        <span class="midi-row-label">延音质量</span>
                                        <select id="midi-sustain-quality" class="midi-control" title="最大质量不留空；中/低质量按歌曲速度在重复音符之间留空，速度太慢时自动退化为不留空">
                                            <option value="max">最大质量</option>
                                            <option value="medium">中质量</option>
                                            <option value="low">低质量</option>
                                        </select>
                                    </div>
                                </div>
                            </section>
                        </div>
                    </div>

                    <!-- 音轨面板 -->
                    <div class="midi-tab-panel" id="midi-tab-tracks">
                        <div class="midi-sub-tabs">
                            <button class="midi-sub-tab active" data-subtab="instruments">通道映射</button>
                            <button class="midi-sub-tab" data-subtab="percussion">打击乐</button>
                            <button class="midi-sub-tab" data-subtab="tracks">轨道</button>
                        </div>
                        <div class="midi-sub-panel active" id="midi-sub-instruments">
                            <div class="midi-table-wrap">
                                <table class="midi-table midi-table-panel">
                                    <thead>
                                        <tr>
                                            <th style="width:42px;">通道</th>
                                            <th>音色</th>
                                            <th style="width:110px;">NBS 乐器</th>
                                            <th style="width:96px;">偏移前音域</th>
                                            <th style="width:62px;">八度</th>
                                            <th style="width:62px;">音调</th>
                                            <th style="width:96px;">偏移后音域</th>
                                            <th style="width:72px;">试听</th>
                                        </tr>
                                    </thead>
                                    <tbody id="midi-channel-rows"></tbody>
                                </table>
                            </div>
                        </div>
                        <div class="midi-sub-panel" id="midi-sub-percussion">
                            <div class="midi-table-wrap">
                                <table class="midi-table">
                                    <thead>
                                        <tr>
                                            <th style="width:80px;">MIDI 音符</th>
                                            <th>名称</th>
                                            <th>NBS 乐器</th>
                                            <th style="width:80px;">NBS 音高</th>
                                        </tr>
                                    </thead>
                                    <tbody id="midi-percussion-rows"></tbody>
                                </table>
                            </div>
                        </div>
                        <div class="midi-sub-panel" id="midi-sub-tracks">
                            <div class="midi-track-panel-wrap">
                                <div class="midi-table-wrap" id="midi-track-table-wrap">
                                    <table class="midi-table midi-track-table">
                                        <thead>
                                            <tr>
                                                <th>#</th>
                                                <th>名称</th>
                                                <th>事件</th>
                                                <th>音符</th>
                                                <th style="width:40px;">M</th>
                                                <th style="width:40px;">S</th>
                                                <th style="width:40px;">X</th>
                                                <th>预览</th>
                                            </tr>
                                        </thead>
                                        <tbody id="midi-track-rows"></tbody>
                                    </table>
                                </div>
                                <div class="midi-track-player" id="midi-track-player">
                                    <button class="midi-track-player-btn play" id="midi-track-play"><i class="fa-solid fa-play"></i></button>
                                    <button class="midi-track-player-btn" id="midi-track-stop"><i class="fa-solid fa-stop"></i></button>
                                    <div class="midi-track-progress-wrap">
                                        <div class="midi-track-progress" id="midi-track-progress">
                                            <div class="midi-track-progress-fill" id="midi-track-progress-fill"></div>
                                            <div class="midi-track-progress-handle" id="midi-track-progress-handle"></div>
                                        </div>
                                        <span class="midi-track-progress-time" id="midi-track-progress-time">0:00 / 0:00</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- 音色拟合面板 -->
                    <div class="midi-tab-panel" id="midi-tab-timbre">
                        <div class="midi-sub-tabs">
                            <button class="midi-sub-tab active" data-subtab="timbre-melody">旋律</button>
                            <button class="midi-sub-tab" data-subtab="timbre-percussion">打击乐</button>
                            <div class="fitting-level" id="midi-fitting-level">
                                <span class="fitting-level-label" title="全量搜索所有单/双/三音色组合，每个档位取该音符数量下的最优解">推荐选项</span>
                                <div class="fitting-level-seg">
                                    <button type="button" class="fitting-level-btn active" data-level="few" title="1 个音色的最优解（全量搜索）">少音符</button>
                                    <button type="button" class="fitting-level-btn" data-level="moderate" title="2 个音色的最优解（全量搜索 + 真实混音验证）">适量</button>
                                    <button type="button" class="fitting-level-btn" data-level="many" title="3 个音色的最优解（全量搜索 + 真实混音验证）">多音符</button>
                                    <button type="button" class="fitting-level-btn" data-level="smart" title="无视等级，只追求最像：在单/双/三音色的全局最优中取分数最高者，可能改变主音色">智能</button>
                                </div>
                            </div>
                        </div>
                        <div class="fitting-level fitting-level-inline" id="midi-fitting-volume-mode">
                            <span class="fitting-level-label">副槽音量</span>
                            <div class="fitting-level-seg">
                                <button type="button" class="fitting-level-btn fitting-volume-mode-btn active" data-mode="weighted" title="主槽 100，副槽按模型匹配权重降低音量">按匹配权重</button>
                                <button type="button" class="fitting-level-btn fitting-volume-mode-btn" data-mode="flat" title="所有音色槽都用 100 音量（不带音量权重的推荐）">全部 100</button>
                            </div>
                        </div>
                        <div class="midi-sub-panel active" id="midi-sub-timbre-melody">
                            <div class="midi-table-wrap">
                                <table class="midi-table midi-table-timbre">
                                    <thead>
                                        <tr>
                                            <th class="timbre-col-name">乐器</th>
                                            <th class="timbre-col-preview">MIDI 试听</th>
                                            <th class="timbre-col-preview">NBS 试听</th>
                                            <th>音色槽 1</th>
                                            <th>音色槽 2</th>
                                            <th>音色槽 3</th>
                                        </tr>
                                    </thead>
                                    <tbody id="midi-timbre-melody-rows"></tbody>
                                </table>
                            </div>
                        </div>
                        <div class="midi-sub-panel" id="midi-sub-timbre-percussion">
                            <div class="midi-table-wrap">
                                <table class="midi-table midi-table-timbre">
                                    <thead>
                                        <tr>
                                            <th class="timbre-col-name">打击乐</th>
                                            <th class="timbre-col-preview">MIDI 试听</th>
                                            <th class="timbre-col-preview">NBS 试听</th>
                                            <th>音色槽 1</th>
                                            <th>音色槽 2</th>
                                            <th>音色槽 3</th>
                                        </tr>
                                    </thead>
                                    <tbody id="midi-timbre-percussion-rows"></tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <!-- 后处理面板 -->
                    <div class="midi-tab-panel" id="midi-tab-post">
                        <div class="midi-settings">
                            <section class="midi-group">
                                <div class="midi-group-head">
                                    <h5 class="midi-group-title"><i class="fa-solid fa-layer-group"></i>片段结构</h5>
                                    <p class="midi-group-desc">把导入结果切分成可循环的片段，并识别重复段落</p>
                                </div>
                                <div class="midi-card">
                                    <div class="midi-row">
                                        <label class="midi-check">
                                            <input type="checkbox" id="midi-auto-split-segments" checked>
                                            <span>自动分割片段</span>
                                            <i class="fa-solid fa-circle-question midi-help" title="按 MIDI 通道把导入结果拆成多条片段轨道（每个通道一条，打击乐合并为一条）；关闭则所有音符进入单一片段轨"></i>
                                        </label>
                                    </div>
                                    <div class="midi-row midi-row-sub">
                                        <label class="midi-check">
                                            <input type="checkbox" id="midi-split-repeats" checked>
                                            <span>查找并分割重复片段</span>
                                            <i class="fa-solid fa-circle-question midi-help" title="在 MIDI 事件层分析旋律重复，并把每条片段轨道按小节切成多个循环块；内容相同的片段会得到相同名称（A/B/C…）。长音符不会被从中间断开"></i>
                                        </label>
                                    </div>
                                    <div class="midi-row midi-row-sub">
                                        <span class="midi-row-label">颗粒度等级</span>
                                        <select id="midi-repeat-granularity" class="midi-control">
                                            <option value="small">小 · 最小 1 小节</option>
                                            <option value="medium" selected>中 · 最小 2 小节</option>
                                            <option value="large">大 · 最小 4 小节</option>
                                        </select>
                                        <i class="fa-solid fa-circle-question midi-help" title="控制允许的最小片段长度：小档更容易出现短片段，大档只保留较长的重复块。打击乐固定按 1 小节识别，不受此限制"></i>
                                    </div>
                                </div>
                            </section>

                            <section class="midi-group">
                                <div class="midi-group-head">
                                    <h5 class="midi-group-title"><i class="fa-solid fa-people-arrows"></i>声部分离</h5>
                                    <p class="midi-group-desc">拆分挤在同一轨道里的左右手或主旋律与伴奏</p>
                                </div>
                                <div class="midi-card">
                                    <div class="midi-row">
                                        <label class="midi-check">
                                            <input type="checkbox" id="midi-separate-voices" checked>
                                            <span>分离混在同一条轨道里的声部</span>
                                            <i class="fa-solid fa-circle-question midi-help" title="有些 MIDI 会把钢琴左右手、或人声与伴奏写在同一个轨道/通道里，导入后它们会挤在一条音轨上。开启后会自动拆成两条（左右手 / 主旋律与伴奏），方便分别调音量、单独静音或按声部切片段；只有一个声部的乐器（笛子、贝斯、鼓等）不会被拆分"></i>
                                        </label>
                                    </div>
                                    <div class="midi-row midi-row-sub">
                                        <label class="midi-check">
                                            <input type="checkbox" id="midi-voice-ignore-metadata">
                                            <span>忽略 MIDI 元数据，直接算法处理</span>
                                            <i class="fa-solid fa-circle-question midi-help" title="默认优先使用文件自带的轨道(track)划分和名称线索来分离，这种方式最准确。若某些 MIDI 的元数据标错、导致分离结果不理想，勾选此项可改为只依据音高分布与时间连续性推断声部"></i>
                                        </label>
                                    </div>
                                </div>
                            </section>

                            <section class="midi-group">
                                <div class="midi-group-head">
                                    <h5 class="midi-group-title"><i class="fa-solid fa-broom"></i>清理</h5>
                                    <p class="midi-group-desc">移除空轨道并合并没有意义的重复音符</p>
                                </div>
                                <div class="midi-card">
                                    <div class="midi-row">
                                        <label class="midi-check"><input type="checkbox" id="midi-remove-silent" checked><span>移除无音符轨道</span></label>
                                    </div>
                                    <div class="midi-row midi-row-checks">
                                        <label class="midi-check">
                                            <input type="checkbox" id="midi-dedupe-notes">
                                            <span>消除重复音符</span>
                                            <i class="fa-solid fa-circle-question midi-help" title="删除同一时间中音色和音调完全相同的重复音符"></i>
                                        </label>
                                        <label class="midi-check">
                                            <input type="checkbox" id="midi-dedupe-reorder" checked>
                                            <span>重排序音符</span>
                                            <i class="fa-solid fa-circle-question midi-help" title="删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞"></i>
                                        </label>
                                    </div>
                                </div>
                            </section>

                            <p class="midi-note-bar">
                                <i class="fa-solid fa-circle-info"></i>
                                后处理按小节对齐切割，长音符不会被从中间断开；配置按文件内容记忆，刷新后恢复默认
                            </p>
                        </div>
                    </div>

                </div>
                <!-- /midi-tab-content -->

                </div>
                <!-- /midi-body -->

                <!-- 底部按钮 -->
                <div class="popup-actions">
                    <button class="popup-btn popup-btn-cancel" id="midi-cancel-btn">取消</button>
                    <button class="popup-btn popup-btn-primary" id="midi-import-btn">导入</button>
                </div>
            </div>
        </div>
  </Teleport>
</template>
