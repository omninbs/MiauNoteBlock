<template>
  <!--
    设置弹窗 (通用/编辑器/显示/个性化 四个标签页) (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="settings-popup" style="display:none;">
            <div class="popup-content settings-dialog">
                <div class="settings-header">
                    <i class="fa-solid fa-gear"></i>
                    <h4>设置</h4>
                    <button class="settings-close-btn" id="settings-close-btn">&times;</button>
                </div>
                <div class="settings-tabs">
                    <button class="settings-tab active" data-settings-tab="general">通用</button>
                    <button class="settings-tab" data-settings-tab="editor">编辑器</button>
                    <button class="settings-tab" data-settings-tab="display">显示</button>
                    <button class="settings-tab" data-settings-tab="personal">个性化</button>
                </div>
                <div class="settings-body">
                    <!-- ===== 通用: 界面 / 性能 / 音频资源 ===== -->
                    <div class="settings-tab-panel active" id="settings-tab-general">
                        <!-- ===== 界面 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">界面</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label" for="settings-language">语言</label>
                                <select id="settings-language" class="settings-control" aria-label="语言">
                                    <option value="zh-CN">🇨🇳 简体中文</option>
                                    <option value="en-US">🇺🇸 English (United States)</option>
                                    <option value="es-ES">🇪🇸 Español</option>
                                    <option value="pt-BR">🇧🇷 Português (Brasil)</option>
                                    <option value="ru-RU">🇷🇺 Русский</option>
                                    <option value="de-DE">🇩🇪 Deutsch</option>
                                    <option value="fr-FR">🇫🇷 Français</option>
                                    <option value="ja-JP">🇯🇵 日本語</option>
                                    <option value="ko-KR">🇰🇷 한국어</option>
                                    <option value="id-ID">🇮🇩 Bahasa Indonesia</option>
                                </select>
                            </div>
                            <div class="settings-row settings-btn-row">
                                <button class="popup-btn settings-action-btn" id="settings-storage-clean-btn">清理本地缓存</button>
                                <button class="popup-btn settings-action-btn" id="settings-about-btn">关于 MiauNoteBlock</button>
                            </div>
                        </div>
                        <!-- ===== 性能 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">性能</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label" for="settings-render-fps">画面帧率</label>
                                <select id="settings-render-fps" class="settings-control">
                                    <option value="30">30 FPS</option>
                                    <option value="60" selected>60 FPS</option>
                                    <option value="0">垂直同步</option>
                                </select>
                            </div>
                            <div class="settings-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-audio-enhance"> 空间音效
                                </label>
                            </div>
                        </div>
                        <!-- ===== MIDI 音色库 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">MIDI 音色库</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">音色库</label>
                                <div class="settings-control settings-control-wide">
                                    <select id="settings-midi-sf-mode">
                                        <option value="ask" selected>播放时询问</option>
                                        <option value="auto">自动后台下载</option>
                                        <option value="off">不使用 (内置合成器)</option>
                                    </select>
                                    <button id="settings-midi-sf-download" class="settings-mini-btn">立即下载</button>
                                    <button id="settings-midi-sf-clear" class="settings-mini-btn">清除缓存</button>
                                </div>
                            </div>
                            <div class="settings-row">
                                <span class="settings-hint">音色库状态: <span id="settings-midi-sf-status">未下载</span></span>
                            </div>
                        </div>
                        <!-- ===== 本地 MCP 连接 ===== -->
                        <div class="settings-group" id="settings-mcp-group">
                            <div class="settings-group-title">本地 MCP</div>
                            <div class="settings-row">
                                <span class="settings-hint">连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。</span>
                            </div>
                            <div class="settings-row settings-btn-row">
                                <button id="settings-mcp-connect-btn" class="popup-btn settings-action-btn">连接本地 MCP</button>
                                <button id="settings-mcp-disconnect-btn" class="popup-btn settings-action-btn" style="display:none;">断开连接</button>
                            </div>
                            <div class="settings-row">
                                <span class="settings-hint">连接状态: <span id="settings-mcp-status">未连接</span></span>
                            </div>
                            <div class="settings-row" id="settings-mcp-message-row" style="display:none;">
                                <span class="settings-hint" id="settings-mcp-message"></span>
                            </div>
                        </div>
                    </div>
                    <!-- ===== 编辑器: NBS 钢琴卷帘相关 ===== -->
                    <div class="settings-tab-panel" id="settings-tab-editor">
                        <!-- ===== 播放 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">播放</div>
                            <div class="settings-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-smooth-scroll"> 跟随播放指示器
                                </label>
                            </div>
                            <div class="settings-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-region-start-play"> 在区间时开始播放
                                </label>
                            </div>
                            <div class="settings-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-region-stop-after"> 在区间后停止播放
                                </label>
                            </div>
                            <div class="settings-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-highlight-animation"> 音符播放高亮
                                </label>
                            </div>
                            <div class="settings-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-track-highlight"> 音符触发时轨道高亮
                                </label>
                            </div>
                            <div class="settings-row settings-sub-row" id="settings-track-highlight-color-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-track-highlight-color"> 高亮跟随音色颜色
                                </label>
                            </div>
                            <div class="settings-row settings-sub-row" id="settings-track-highlight-pos-row">
                                <label class="settings-label">
                                    <input type="radio" name="settings-track-highlight-pos" id="settings-track-highlight-pos-volume" value="volume"> 根据音量调整位置
                                </label>
                            </div>
                            <div class="settings-row settings-sub-row" id="settings-track-highlight-pos-pitch-row">
                                <label class="settings-label">
                                    <input type="radio" name="settings-track-highlight-pos" id="settings-track-highlight-pos-pitch" value="pitch" checked> 根据音调调整位置
                                </label>
                            </div>
                        </div>
                        <!-- ===== 歌词 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">歌词</div>
                            <div class="settings-row">
                                <label class="settings-label">
                                    <input type="checkbox" id="settings-streaming-lyrics"> 流式歌词
                                </label>
                            </div>
                        </div>
                        <!-- ===== 时间栏 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">时间栏</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label" for="settings-timeline-height">时间栏视图高度</label>
                                <select id="settings-timeline-height" class="settings-control">
                                    <option value="small" selected>小</option>
                                    <option value="medium">中</option>
                                    <option value="large">大</option>
                                </select>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label" for="settings-timeline-pos-nbs">时间栏位置（NBS）</label>
                                <select id="settings-timeline-pos-nbs" class="settings-control">
                                    <option value="top" selected>顶部</option>
                                    <option value="bottom">底部</option>
                                </select>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label" for="settings-timeline-pos-seg">时间栏位置（片段）</label>
                                <select id="settings-timeline-pos-seg" class="settings-control">
                                    <option value="top">顶部</option>
                                    <option value="bottom" selected>底部</option>
                                </select>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label" for="settings-timeline-map-mode">时间栏地图显示</label>
                                <select id="settings-timeline-map-mode" class="settings-control">
                                    <option value="track" selected>根据轨道位置</option>
                                    <option value="pitch">根据音调大小</option>
                                </select>
                            </div>
                        </div>
                        <!-- ===== 片段显示 (NBS 视图中的片段轨道) ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">片段显示</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label" for="settings-seg-annotation">标注片段轨道信息</label>
                                <select id="settings-seg-annotation" class="settings-control">
                                    <option value="both">两者都显示</option>
                                    <option value="lane" selected>仅音轨栏显示</option>
                                    <option value="notes">仅音符面板显示</option>
                                </select>
                            </div>
                        </div>
                    </div>
                    <!-- ===== 显示: 音符显示 / 片段模式 / 琴键 ===== -->
                    <div class="settings-tab-panel" id="settings-tab-display">
                        <div class="settings-subtabs">
                            <button class="settings-subtab active" data-display-subtab="note">音符显示</button>
                            <button class="settings-subtab" data-display-subtab="segment">片段模式</button>
                            <button class="settings-subtab" data-display-subtab="keys">琴键</button>
                        </div>
                        <div class="settings-subpanel active" id="settings-subpanel-note">
                            <!-- 实时预览 -->
                            <div class="settings-group">
                                <div class="settings-group-title">预览</div>
                                <div class="settings-row">
                                    <canvas id="note-display-preview" class="note-display-preview" width="520" height="132"></canvas>
                                </div>
                            </div>
                            <!-- 音符纹理 (Vue 组件挂载点: NoteTexturePicker) -->
                            <div class="settings-group">
                                <div class="settings-group-title">音符纹理</div>
                                <div id="note-texture-picker"></div>
                            </div>
                            <!-- 显示内容开关 -->
                            <div class="settings-group">
                                <div class="settings-group-title">显示内容</div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-volume-opacity"> 音符透明度跟随音量
                                    </label>
                                </div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-show-octave"> 显示八度序号
                                    </label>
                                </div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-show-note-clicks"> 显示音符序号
                                    </label>
                                </div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-show-note-block"> 音符显示音色方块
                                    </label>
                                </div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-mark-out-of-range" checked> 标记超出音域的音符
                                    </label>
                                </div>
                            </div>
                            <!-- 音色图标 -->
                            <details class="settings-expander">
                                <summary class="settings-expander-head">音色图标</summary>
                                <div class="settings-expander-body">
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-icon-size">大小</label>
                                        <select id="settings-note-icon-size" class="settings-control">
                                            <option value="large">大</option>
                                            <option value="medium">中</option>
                                            <option value="small" selected>小</option>
                                        </select>
                                    </div>
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-icon-pos">位置</label>
                                        <select id="settings-note-icon-pos" class="settings-control">
                                            <option value="top-left">左上角</option>
                                            <option value="top-right">右上角</option>
                                            <option value="bottom-left">左下角</option>
                                            <option value="bottom-right" selected>右下角</option>
                                        </select>
                                    </div>
                                </div>
                            </details>
                            <!-- 音调文字 -->
                            <details class="settings-expander">
                                <summary class="settings-expander-head">音调文字</summary>
                                <div class="settings-expander-body">
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-pitch-size">大小</label>
                                        <select id="settings-note-pitch-size" class="settings-control">
                                            <option value="large">大</option>
                                            <option value="medium">中</option>
                                            <option value="small" selected>小</option>
                                        </select>
                                    </div>
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label">颜色</label>
                                        <button class="settings-color-btn" id="settings-note-pitch-color" type="button">
                                            <span class="settings-color-dot"></span><span class="settings-color-hex">#ffffff</span>
                                        </button>
                                    </div>
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-pitch-pos">位置</label>
                                        <select id="settings-note-pitch-pos" class="settings-control">
                                            <option value="top-left" selected>左上角</option>
                                            <option value="top-right">右上角</option>
                                            <option value="bottom-left">左下角</option>
                                            <option value="bottom-right">右下角</option>
                                        </select>
                                    </div>
                                </div>
                            </details>
                            <!-- 方块名 -->
                            <details class="settings-expander">
                                <summary class="settings-expander-head">方块名</summary>
                                <div class="settings-expander-body">
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-block-size">大小</label>
                                        <select id="settings-note-block-size" class="settings-control">
                                            <option value="large">大</option>
                                            <option value="medium">中</option>
                                            <option value="small" selected>小</option>
                                        </select>
                                    </div>
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label">颜色</label>
                                        <button class="settings-color-btn" id="settings-note-block-color" type="button">
                                            <span class="settings-color-dot"></span><span class="settings-color-hex">#ffffff</span>
                                        </button>
                                    </div>
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-block-pos">位置</label>
                                        <select id="settings-note-block-pos" class="settings-control">
                                            <option value="top-left">左上角</option>
                                            <option value="top-right">右上角</option>
                                            <option value="bottom-left" selected>左下角</option>
                                            <option value="bottom-right">右下角</option>
                                        </select>
                                    </div>
                                </div>
                            </details>
                            <!-- 音符序号 -->
                            <details class="settings-expander">
                                <summary class="settings-expander-head">音符序号</summary>
                                <div class="settings-expander-body">
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-index-size">大小</label>
                                        <select id="settings-note-index-size" class="settings-control">
                                            <option value="large">大</option>
                                            <option value="medium">中</option>
                                            <option value="small" selected>小</option>
                                        </select>
                                    </div>
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label">颜色</label>
                                        <button class="settings-color-btn" id="settings-note-index-color" type="button">
                                            <span class="settings-color-dot"></span><span class="settings-color-hex">#ffffff</span>
                                        </button>
                                    </div>
                                    <div class="settings-row settings-inline-row">
                                        <label class="settings-label" for="settings-note-index-pos">位置</label>
                                        <select id="settings-note-index-pos" class="settings-control">
                                            <option value="top-left">左上角</option>
                                            <option value="top-right" selected>右上角</option>
                                            <option value="bottom-left">左下角</option>
                                            <option value="bottom-right">右下角</option>
                                        </select>
                                    </div>
                                </div>
                            </details>
                        </div>
                        <div class="settings-subpanel" id="settings-subpanel-segment">
                            <!-- ===== 片段音符预览 ===== -->
                            <div class="settings-group">
                                <div class="settings-group-title">片段音符预览</div>
                                <div class="settings-row settings-inline-row">
                                    <label class="settings-label" for="settings-segment-preview-mode">纵轴排列方式</label>
                                    <select id="settings-segment-preview-mode" class="settings-control">
                                        <option value="track">根据轨道位置</option>
                                        <option value="pitch">根据音调大小</option>
                                        <option value="physical" selected>根据物理音调</option>
                                    </select>
                                </div>
                            </div>
                            <!-- ===== 钢琴窗 ===== -->
                            <div class="settings-group">
                                <div class="settings-group-title">钢琴窗</div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-spw-ruler" checked> 显示时间栏
                                    </label>
                                </div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-spw-minimap" checked> 显示进度条地图
                                    </label>
                                </div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-spw-velocity" checked> 显示力度控制器
                                    </label>
                                </div>
                            </div>
                        </div>
                        <div class="settings-subpanel" id="settings-subpanel-keys">
                            <div class="settings-group">
                                <div class="settings-group-title">琴键</div>
                                <div class="settings-row">
                                    <label class="settings-label">
                                        <input type="checkbox" id="settings-use-flat-notation"> 使用降调记号
                                    </label>
                                </div>
                                <div class="settings-row">
                                    <span class="settings-hint">开启后琴键显示为 Db / Eb / Gb / Ab / Bb</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <!-- ===== 个性化: 配色 / 背景 / 材质 ===== -->
                    <div class="settings-tab-panel" id="settings-tab-personal">
                        <!-- ===== UI 配色 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">UI 配色</div>
                            <div class="settings-row">
                                <div class="settings-theme-grid" id="settings-theme-grid"></div>
                            </div>
                            <div class="settings-row">
                                <span class="settings-hint">强调色应用于按钮、选中状态、焦点描边等界面元素</span>
                            </div>
                        </div>
                        <!-- ===== 背景 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">背景</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">背景图片 / 视频</label>
                                <div class="settings-control settings-control-wide">
                                    <input type="file" id="settings-bg-media" accept="image/*,video/*" class="settings-file-input">
                                    <span id="settings-bg-media-filename" class="settings-file-name"></span>
                                    <button id="settings-bg-media-clear" class="settings-mini-btn">清除</button>
                                </div>
                            </div>
                            <div class="settings-row settings-bg-video-meta-row" id="settings-bg-video-meta-row" style="display:none;">
                                <span class="settings-hint" id="settings-bg-video-meta"></span>
                            </div>
                            <div class="settings-row bg-fill-row">
                                <label class="settings-label">填充方式</label>
                                <div class="bg-fill-grid" id="settings-bg-fill" role="radiogroup" aria-label="背景填充方式">
                                    <button type="button" class="bg-fill-card" data-fill="cover" title="等比放大铺满整个屏幕，超出部分裁切">
                                        <span class="bg-fill-preview fill-cover"><i class="fa-solid fa-expand"></i></span>
                                        <span class="bg-fill-name">填满</span>
                                    </button>
                                    <button type="button" class="bg-fill-card" data-fill="contain" title="完整显示画面，空余区域露出背景底色">
                                        <span class="bg-fill-preview fill-contain"><i class="fa-solid fa-compress"></i></span>
                                        <span class="bg-fill-name">适应</span>
                                    </button>
                                    <button type="button" class="bg-fill-card" data-fill="stretch" title="拉伸铺满屏幕，画面比例会变形">
                                        <span class="bg-fill-preview fill-stretch"><i class="fa-solid fa-arrows-left-right"></i></span>
                                        <span class="bg-fill-name">拉伸</span>
                                    </button>
                                    <button type="button" class="bg-fill-card" data-fill="tile" title="保持原始尺寸重复平铺">
                                        <span class="bg-fill-preview fill-tile"><i class="fa-solid fa-border-all"></i></span>
                                        <span class="bg-fill-name">平铺</span>
                                    </button>
                                    <button type="button" class="bg-fill-card" data-fill="center" title="原始尺寸居中显示，四周露出背景底色">
                                        <span class="bg-fill-preview fill-center"><i class="fa-solid fa-circle-dot"></i></span>
                                        <span class="bg-fill-name">居中</span>
                                    </button>
                                </div>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">背景透明度</label>
                                <div class="settings-control settings-control-wide settings-range-wrap">
                                    <input type="range" id="settings-bg-opacity" min="0" max="100" step="5" value="0">
                                    <span id="settings-bg-opacity-value" class="settings-value">0%</span>
                                </div>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">背景底色</label>
                                <div class="settings-control settings-control-wide">
                                    <input type="color" id="settings-bg-color" class="settings-color-input" value="#1a1a2e" title="图片未铺满区域（适应/居中）或没有媒体时显示的颜色">
                                    <button id="settings-bg-color-reset" class="settings-mini-btn">默认</button>
                                </div>
                            </div>
                        </div>
                        <!-- ===== 面板与材质 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">面板与材质</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">表面材质</label>
                                <select id="settings-bg-material" class="settings-control">
                                    <option value="plain">普通半透明</option>
                                    <option value="frosted" selected>毛玻璃</option>
                                    <option value="acrylic">亚克力</option>
                                </select>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">面板透明度</label>
                                <div class="settings-control settings-control-wide settings-range-wrap">
                                    <input type="range" id="settings-panel-opacity" min="0" max="100" step="5" value="50">
                                    <span id="settings-panel-opacity-value" class="settings-value">50%</span>
                                </div>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">音轨栏透明度</label>
                                <div class="settings-control settings-control-wide settings-range-wrap">
                                    <input type="range" id="settings-track-panel-opacity" min="0" max="100" step="5" value="60">
                                    <span id="settings-track-panel-opacity-value" class="settings-value">60%</span>
                                </div>
                            </div>
                        </div>
                        <!-- ===== 网格 ===== -->
                        <div class="settings-group">
                            <div class="settings-group-title">网格</div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">网格材质</label>
                                <select id="settings-grid-material" class="settings-control">
                                    <option value="plain" selected>普通半透明</option>
                                    <option value="frosted">毛玻璃</option>
                                    <option value="acrylic">亚克力</option>
                                </select>
                            </div>
                            <div class="settings-row settings-inline-row">
                                <label class="settings-label">网格透明度</label>
                                <div class="settings-control settings-control-wide settings-range-wrap">
                                    <input type="range" id="settings-grid-opacity" min="0" max="1" step="0.05" value="0.25">
                                    <span id="settings-grid-opacity-value" class="settings-value">25%</span>
                                </div>
                            </div>
                        </div>
                        <div class="settings-group">
                            <div class="settings-hint settings-hint-block">背景图片或视频覆盖整个网页，视频会自动静音循环播放；填充方式决定画面如何铺满屏幕；不透明度 100% 完全透明, 0% 不透明；表面材质控制工具栏, 网格材质单独控制音符网格区域；面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
  </Teleport>
</template>
