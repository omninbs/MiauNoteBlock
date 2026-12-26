/**
 * NBS / 分段视图共用的画布引擎
 *
 * 方块网格对齐、时间轴、长按优化、颜色对比增强。视图生命周期与三档切换
 * 位于 static/js/views/；本文件只负责渲染与画布交互。
 */
(function() {
    'use strict';

    // ============ 配置 ============
    // ============ 顶部导航条 (时间栏预览视图 / minimap) 高度档位 ============
    // 「时间栏视图高度」设置: 小(当前尺寸, 默认) / 中 / 大
    var TIMELINE_BAR_HEIGHTS = { small: 28, medium: 48, large: 72 };
    var RULER_BAR_HEIGHT = 28;              // 时间轴标尺 (显示 tick 数字) 高度, 固定
    // 主画布设备像素预算: 超过后按 √(预算/显示面积) 降低渲染比例
    var RENDER_PIXEL_BUDGET = 3200000;
    var gTimelineBarLevel = 'small';
    var gTimelineBarHeight = TIMELINE_BAR_HEIGHTS.small;

    function getConfig() {
        var isMobile = window.innerWidth < 768 || ('ontouchstart' in window);
        return {
            cellW: isMobile ? 24 : 32,       // 每个网格单元宽度 (tick方向): 桌面32px, 移动端24px
            cellH: isMobile ? 24 : 32,       // 每个网格单元高度 (layer方向): 桌面32px, 移动端24px
            sidePanelWidth: 134,             // 左侧音轨信息区宽度（显示 Layer / M / S / ☒）
            timelineHeight: gTimelineBarHeight + RULER_BAR_HEIGHT,  // 顶部总高度 (导航条 + 时间轴标尺)
            progressBarHeight: gTimelineBarHeight,                  // 顶部导航条高度 (含音符缩略 map, 可由设置调整)
            longPressDelay: 600,             // 长按触发延迟 0.6s
            doubleTapDelay: 300,
            defaultZoom: isMobile ? 1.2 : 1.0,
            gridLineColor: 'rgba(255,255,255,0.06)',
            gridBeatColor: 'rgba(255,255,255,0.12)',
            selectionColor: 'rgba(233,69,96,0.25)',
            selectionBorder: '#e94560'
        };
    }

    // ============ NBS 乐器颜色 (增强对比度) ============
    var INSTRUMENT_COLORS = [
        '#e8a840', // 0 Harp - 亮金
        '#6b3a1f', // 1 Double Bass - 深棕
        '#d43030', // 2 Bass Drum - 鲜红
        '#e8d44d', // 3 Snare Drum - 亮黄
        '#c0c0c0', // 4 Click - 银灰
        '#4a8c2a', // 5 Guitar - 深绿
        '#40b8e8', // 6 Flute - 亮蓝
        '#f0e060', // 7 Bell - 金黄
        '#e8a0c0', // 8 Chime - 粉红
        '#f070a0', // 9 Xylophone - 玫红
        '#90a8c8', // 10 Iron Xylophone - 钢蓝
        '#d09020', // 11 Cow Bell - 橙棕
        '#b07030', // 12 Didgeridoo - 棕橙
        '#ffe040', // 13 Bit - 亮黄
        '#e05050', // 14 Banjo - 红
        '#b080e0', // 15 Pling - 紫
        '#c46b3d', // 16 Copper Horn - 铜橙
        '#8b6f47', // 17 Exposed Copper Horn - 斑驳棕
        '#5c8b5c', // 18 Weathered Copper Horn - 锈蚀绿
        '#3d7a6b'  // 19 Oxidized Copper Horn - 氧化青
    ];

    // NBS 乐器基音偏移 (相对 key 的半音偏移) 见下方 instrumentBaseOffset:
    // 与 MIDI 导入「智能音色替换」的 INSTRUMENT_OFFSET 保持一致, 仅用于片段「物理音调」预览的纵向映射。

    // 音色基准偏移: 与 MIDI 导入「智能音色替换」使用同一套音域偏移量。
    // 那边定义「实际音高 = NBS key + 21 + offset」(21 为常数), 预览只需比较相对音高,
    // 因此这里省去常数 21, 直接 key + offset:
    //   内置音色 → NBS.INSTRUMENT_OFFSET (竖琴 0 / 贝斯 -24 / 长笛 +12 / 钟 +24 ...)
    //   自定义音色 → 基准音高 baseKey 相对竖琴基准 key 33 的偏移
    // (旧实现用了另一套自造表, 导致内置音色物理音调整体错位)
    var INSTRUMENT_OFFSET_FALLBACK = {
        0: 0, 1: -24, 5: -12, 6: 12, 7: 24, 8: 24, 9: 24, 10: 0,
        11: 12, 12: -24, 13: 0, 14: 0, 15: 0, 16: 0, 17: 0, 18: 0, 19: -12
    };
    var CUSTOM_BASE_KEY = 33;   // 竖琴基准 key (智能替换 offset = 0 的锚点)

    function instrumentBaseOffset(inst) {
        var idx = isFinite(inst) ? inst : 0;
        if (idx >= 20) {
            var ci = window.CustomInstruments;
            var item = (ci && typeof ci.getByInstrument === 'function') ? ci.getByInstrument(idx) : null;
            var baseKey = (item && isFinite(item.pitch)) ? item.pitch : CUSTOM_BASE_KEY;
            return baseKey - CUSTOM_BASE_KEY;
        }
        var table = (window.WebNBS && window.WebNBS.INSTRUMENT_OFFSET) || INSTRUMENT_OFFSET_FALLBACK;
        return table[idx] || 0;
    }

    // 片段的「物理音调」: 音色基准偏移 + 音符 key
    function segPhysicalPitch(n) {
        var key = (n && isFinite(n.key)) ? n.key : 0;
        var inst = (n && isFinite(n.instrument)) ? n.instrument : 0;
        return key + instrumentBaseOffset(inst);
    }

    // NBS key 0 is MIDI A0; labels must use the MIDI pitch class, not key % 12.
    var PITCH_LABELS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    var PITCH_LABELS_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

    // 音调标签是否显示八度数字 (如 A4/C5), 与主界面设置 show_octave_labels 同步, 默认开启
    var octaveLabelEnabled = true;
    try { octaveLabelEnabled = localStorage.getItem('show_octave_labels') !== '0'; } catch (e) {}
    function pitchClassLabel(pitchKey) {
        var idx = ((pitchKey + 9) % 12 + 12) % 12;
        // 降调记号 (Db/Eb/...) 由设置 → 显示 → 琴键 控制
        var flat = !!(window.WebNBS && window.WebNBS.shared && window.WebNBS.shared.flatNotationEnabled);
        var names = flat ? PITCH_LABELS_FLAT : PITCH_LABELS;
        return names[idx] + (octaveLabelEnabled ? (Math.floor((pitchKey + 21) / 12) - 1) : '');
    }

    // 音符上额外显示: 点击次数 / 方块名 是两个独立开关 (主界面设置, 默认关闭)
    var noteClicksEnabled = false;
    var noteBlockEnabled = false;
    try {
        noteClicksEnabled = localStorage.getItem('noteblock.show_note_clicks') === '1';
        noteBlockEnabled = localStorage.getItem('noteblock.show_note_block') === '1';
    } catch (e) {}

    // 音符块纹理贴图表: 键即设置项 texture 的取值
    // 设计目的: 花纹贴图只影响观感, 与乐器色、文字、图标相互独立, 因此做成可换的贴图而非
    // 多套绘制代码; 新增纹理只需在此加一条并在设置界面露出一张卡片。
    // 约定: 所有贴图在构造时一次性预加载, 切换时只换引用, 不重建 Image 以免闪白。
    var NOTE_TEXTURES = {
        default: 'static/sprites/spr_block/note_block.png',
        lowpixel: 'static/sprites/spr_block/note_block_lowpixel.png'
    };

    // 音符显示配置 (设置 → 显示 → 音符显示): 图标/文字的尺寸、位置与颜色
    // 档位语义: 「小」= 旧版的「中」尺寸, 中/大整体上移一级
    var NOTE_DISPLAY_VERSION = 3;
    var noteDisplayCfg = {
        v: NOTE_DISPLAY_VERSION,
        iconSize: 'small', iconPos: 'bottom-right',
        pitchSize: 'small', pitchColor: '#ffffff', pitchPos: 'top-left',
        blockSize: 'small', blockColor: '#ffffff', blockPos: 'bottom-left',
        indexSize: 'small', indexColor: '#ffffff', indexPos: 'top-right',
        markOutOfRange: true,
        texture: 'default'
    };
    (function loadNoteDisplayCfg() {
        var raw = null;
        try { raw = localStorage.getItem('noteblock.note_display'); } catch (e) {}
        if (!raw) return;
        var migrated = false;
        try {
            var obj = JSON.parse(raw);
            if (obj && typeof obj === 'object') {
                for (var k in noteDisplayCfg) {
                    if (obj[k] !== undefined && obj[k] !== null) noteDisplayCfg[k] = obj[k];
                }
                // v1/v2 → v3: 档位重排, 原「中」视为「小」, 因此所有 *Size 下移一级,
                // 保证老存档的视觉尺寸不变, 仅档位名称变了 (仅迁移一次)
                if (obj.v !== NOTE_DISPLAY_VERSION) {
                    var shift = { large: 'medium', medium: 'small', small: 'small' };
                    var sizeKeys = ['iconSize', 'pitchSize', 'blockSize', 'indexSize'];
                    for (var si = 0; si < sizeKeys.length; si++) {
                        var cur = noteDisplayCfg[sizeKeys[si]];
                        if (shift[cur]) noteDisplayCfg[sizeKeys[si]] = shift[cur];
                    }
                    noteDisplayCfg.v = NOTE_DISPLAY_VERSION;
                    migrated = true;
                }
            }
        } catch (e) {}
        // 纹理名可能来自旧存档或被手工改坏, 非法值回落到原版纹理
        if (!NOTE_TEXTURES[noteDisplayCfg.texture]) noteDisplayCfg.texture = 'default';
        if (migrated) {
            try { localStorage.setItem('noteblock.note_display', JSON.stringify(noteDisplayCfg)); } catch (e2) {}
        }
    })();

    // 四角锚点: 返回 [水平靠右?, 垂直靠下?]
    function noteCornerFlags(corner) {
        return [corner === 'top-right' || corner === 'bottom-right',
                corner === 'bottom-left' || corner === 'bottom-right'];
    }
    // 按档位计算文字字号 (随音符块宽度缩放)
    // 档位尺寸: 小 = 旧版中, 中 = 旧版大, 大 = 更大
    function noteTextSize(mode, bw) {
        var factor = mode === 'large' ? 0.52 : (mode === 'small' ? 0.30 : 0.40);
        var max = mode === 'large' ? 22 : (mode === 'small' ? 12 : 16);
        return Math.max(6, Math.min(bw * factor, max));
    }
    // 按档位计算音色图标边长 (档位尺寸与文字保持同一语义)
    function noteIconSize(mode, bw) {
        var factor = mode === 'large' ? 0.50 : (mode === 'small' ? 0.28 : 0.38);
        var max = mode === 'large' ? 24 : (mode === 'small' ? 12 : 18);
        return Math.max(5, Math.min(bw * factor, max));
    }

    // Minecraft 音符盒标准方块 (对应 NBS instrument 0~19, 中文方块名)
    // 顺序必须与音色索引严格一致, 名称即该音色所对应的 Minecraft 方块
    var NOTE_BLOCK_NAMES = [
        '泥土', '橡木木板', '石头', '沙子', '玻璃', '羊毛', '黏土', '金块', '浮冰', '骨头块',
        '铁块', '灵魂沙', '南瓜', '绿宝石块', '干草块', '萤石',
        '铜块', '斑驳铜块', '风化铜块', '氧化铜块'
    ];

    // 音符盒点击次数: 从最低音 F#3 (NBS key 33) 基准, 每次右键升半音, 共 24 档 (0~24)
    var NOTE_BLOCK_BASE_KEY = 33;
    function noteBlockClicks(pitchKey) {
        if (typeof pitchKey !== 'number' || !isFinite(pitchKey)) return 0;
        return ((pitchKey - NOTE_BLOCK_BASE_KEY) % 24 + 24) % 24;
    }

    // 键盘钢琴映射: NBS key → 键盘按键名 (反向映射)
    var KEY_LABELS = {
        36:'Z',37:'S',38:'X',39:'D',40:'C',41:'V',42:'G',43:'B',44:'H',45:'N',46:'J',47:'M',
        48:'Q',49:'2',50:'W',51:'3',52:'E',53:'R',54:'5',55:'T',56:'6',57:'Y',58:'7',59:'U',
        60:'I',61:'9',62:'O',63:'0',64:'P',65:'[',66:'=',67:']'
    };

    // Minecraft 音符盒标准音域 (NBS key 33~57, 对应 F#3 ~ F#5)
    // 超出此范围的音符在 NBS 中仍可播放 (0~87)，但音色会偏离 Minecraft 原版效果
    var MINECRAFT_PITCH_MIN = 33;
    var MINECRAFT_PITCH_MAX = 57;

    // ============ 片段编辑模式配色 ============
    // 工具型界面: 中性冷灰阶承载层级, 只用一种低饱和蓝作为强调色。
    // 不使用渐变/发光/多彩色块, 保证长时间注视不刺眼。
    var SEG_THEME = {
        bg: '#15181c',              // 画布底色
        areaBg: '#181c21',          // 片段绘画区底色
        laneEven: '#1b1f24',        // 偶数轨道
        laneOdd: '#171b20',         // 奇数轨道
        divider: 'rgba(255,255,255,0.07)',   // 轨道/分割分隔线
        block: '#2a3138',           // 片段块 (略提亮, 与底色拉开层次)
        blockSelected: '#364049',   // 选中片段块
        blockBorder: 'rgba(140,170,200,0.55)',     // 未选中边框 (冷蓝灰, 明显可辨)
        blockBorderSelected: '#ffffff',
        chip: 'rgba(0,0,0,0.55)',   // 片段名称底色
        text: '#e4e8ec',            // 主要文字
        textDim: '#98a2ac',         // 次要文字
        textFaint: '#6d7680',       // 提示文字
        accent: '#4a90d9',          // 唯一强调色 (低饱和蓝)
        accentSoft: 'rgba(74,144,217,0.16)',
        accentLine: 'rgba(74,144,217,0.55)'
    };

    // ============ 颜色工具 ============
    function hexToRgb(hex) {
        var h = hex.replace('#', '');
        if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
        var num = parseInt(h, 16);
        return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
    }
    function rgbToStr(r, g, b) {
        return 'rgb(' + Math.round(Math.max(0,Math.min(255,r))) + ',' + Math.round(Math.max(0,Math.min(255,g))) + ',' + Math.round(Math.max(0,Math.min(255,b))) + ')';
    }
    function multiplyColor(hex, factor) {
        var c = hexToRgb(hex);
        return rgbToStr(c.r * factor, c.g * factor, c.b * factor);
    }
    // 数值夹取 (min <= v <= max, 越界回退 fallback)
    function clampInt(v, min, max, fallback) {
        if (typeof v !== 'number' || isNaN(v)) v = fallback;
        return Math.max(min, Math.min(max, Math.round(v)));
    }

    // ============ 构造函数 ============
    function PianoRoll(canvasId) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) { console.warn('PianoRoll: canvas not found'); return; }
        this.ctx = this.canvas.getContext('2d');
        this._cfg = getConfig();

        // 数据
        this.notes = [];
        this.selectedNotes = {};
        this.clipboard = [];
        this._noteIdCounter = 1;

        // 视图
        this.scrollX = 0;
        this.scrollY = 0;
        this.zoom = this._cfg.defaultZoom;
        this.zoomX = 1;   // 横向额外缩放 (片段编辑模式可独立调整)
        this.zoomY = 1;   // 纵向额外缩放
        this.displayWidth = 0;
        this.displayHeight = 0;
        // 音符间隔 (左右内边距, 单位 px; 0-16; 不持久, 仅当前工程)
        this.notePadding = 0;

        // 性能优化: RAF 节流 + 音符空间索引
        this._renderRAF = null;        // render 的 RAF 句柄
        this._notesByTick = {};        // tick -> [noteIndex...] 空间索引
        this._noteIndexDirty = true;   // 索引是否需要重建

        // 音符贴图缓存: 同外观音符预渲染成小位图, 渲染时每音符只一次 drawImage
        // 签名描述所有影响外观的输入, 签名变化即整体失效 (缩放/DPI/显示设置)
        this._noteTileCache = null;
        this._noteTileSig = null;
        // 极小缩放 + 密集音符的像素级快速绘制缓冲 (见 _drawNotes)
        this._noteFastCanvas = null;
        this._noteFastCtx = null;
        this._noteFastImage = null;
        this._noteFastBuf = null;
        this._noteFastW = 0;
        this._noteFastH = 0;
        // 层 → 屏幕 Y 的帧内缓存, 避免逐音符重建行布局签名
        this._layerYCache = null;
        this._layerYStamp = null;
        this._frameSeq = 0;

        // 自适应渲染比例: 0 = 尚未初始化, 由 _setupCanvas 按设备像素预算设定
        // _maxRenderScale 为当前屏幕允许的上限, _renderScale 为实际使用的比例
        this._renderScale = 0;
        this._maxRenderScale = 1;
        this._lastFrameSampleAt = 0;
        this._frameSamples = [];
        this._fastFrameSince = 0;
        this._lastScaleChangeAt = 0;
        this._overlayHidden = false;

        // 离屏 Canvas: 静态层缓存 (背景/网格/标尺/面板/蒙版/钢琴键盘)
        this._staticLayerCanvas = null;
        this._staticLayerCtx = null;
        this._staticLayerDirty = true;
        this._staticLayerScrollX = -1;
        this._staticLayerScrollY = -1;
        this._staticLayerZoom = -1;
        this._staticLayerTrackCount = -1;
        this._staticLayerTotalTicks = -1;
        this._staticLayerWidth = -1;
        this._staticLayerHeight = -1;

        // 选择框: 锚点网格坐标 (避免滚动时选择框偏移)
        this._selectStartTick = 0;
        this._selectStartLayer = 0;

        // 鼠标状态
        this._mouseDown = false;
        this._mouseButton = -1;
        this._dragStartX = 0;
        this._dragStartY = 0;
        this._dragNoteStart = {};
        // 音符拖动预览: 拖动中音符跟随鼠标实时预览 + 目标格描边
        this._dragPreview = null;
        this._hasMoved = false;
        this._isSelecting = false;
        this._selectionRect = null;
        this._dragThreshold = 6;       // 桌面端点击/拖动判定阈值 (px)
        this._pendingPlace = false;    // 左键点击空白准备放置
        this._isPanning = false;       // 中键 / Space+左键平移画布 (右键只弹菜单, 不平移)
        this._panButton = -1;          // 当前平移使用的鼠标按键 (0=左键+Space, 1=中键)
        this._rightDragMoved = false;  // 兼容旧状态字段 (右键已不再参与平移)
        this._spaceHeld = false;       // Space 键是否按住 (用于 Space+左键平移)
        // 「添加」下拉按钮的展开状态: null=收起, 'down'/'up'=菜单展开方向
        // 展开时按钮与 HTML 下拉层拼合成一个整体 (取消相接侧圆角/边线)
        this._addEntryMenuOpen = null;
        this._addEntryBtnRect = null;  // 按钮在 canvas 内的 CSS px 矩形

        // 触摸状态
        this._touchMode = 'none';
        this._touchStartTime = 0;
        this._touchStartX = 0;
        this._touchStartY = 0;
        this._lastTouchX = 0;
        this._lastTouchY = 0;
        this._pinchDist = 0;
        this._pinchMidX = 0;
        this._pinchMidY = 0;
        this._touchMoved = false;
        // 双指缩放状态: 两指间距决定整体缩放 (NBS) / 分轴间距决定分轴缩放 (片段)
        this._pinchLastDist = 0;
        this._pinchLastDX = 0;
        this._pinchLastDY = 0;
        // 触屏长按片段打开全屏
        this._segLongPressTimer = null;
        this._segLongPressFired = false;
        this._segLongPressAt = 0;
        this._segLongPressX = 0;
        this._segLongPressY = 0;
        // 触屏长按时间栏打开时间栏菜单
        this._timelineLongPressTimer = null;
        this._timelineLongPressX = 0;
        this._timelineLongPressY = 0;
        // 片段模式空白区滑动: null / 'scroll' (上下滚动视图) / 'seek' (拖动播放头)
        this._segBlankAxis = null;
        this._longPressTimer = null;
        this._longPressFired = false;
        this._pendingContextMenu = false;
        this._touchedNote = null;
        this._lastTapTime = 0;
        this._lastTapX = 0;
        this._lastTapY = 0;

        // 长按动画状态
        this._isAnimating = false;
        this._animStartTime = 0;
        this._animNoteIds = null;
        this._animDuration = 1000;    // 播放高亮动画 1 秒
        this._animHoldAtEnd = false;  // 动画完成后保持在最后一帧
        // 长按手指位置灰白扩散环 (希沃白板风格)
        this._lpActive = false;       // 是否正在显示脉冲环
        this._lpAnimStart = 0;        // 脉冲环动画起始时间
        this._lpAnimDuration = 360;   // 脉冲环/长按放大动画时长 (ms), 比播放高亮快
        this._lpMaxScale = 1.22;      // 长按音符放大倍率

        // 当前乐器
        this.currentInstrument = 0;

        // 当前工具模式
        this.currentTool = 'default';

        // 演奏模式: 选中的音轨列表
        this.performanceSelectedLayers = [];
        this._highlightLayer = -1;

        // 通用选轨模式 (歌曲压缩等复用): 为真时点击音轨行切换选中; 选中列表独立于演奏模式
        this._trackSelectMode = null;          // null | 'compression'
        this.compressionSelectedLayers = [];
        this.onTrackSelectChanged = null;      // 选中变化回调 (layers)

        // 键盘钢琴键标签显示
        this._showKeyLabels = false;

        // 音轨信息 (layer -> track info)
        this.trackInfo = {};  // { layer: { name, muted, solo } }
        // 音轨面板多选: Ctrl/Shift+点击静音圆钮增选轨道, 之后点击静音/右键独奏批量作用
        this.trackPanelSelectedLayers = [];

        // 2D 音符盒 sprite: 全部纹理一次预加载, 当前贴图由 noteDisplayCfg.texture 决定
        this._noteBlockImgs = {};
        this._noteBlockImg = null;
        var selfImg = this;
        for (var texName in NOTE_TEXTURES) {
            (function(name) {
                var img = new Image();
                img.src = NOTE_TEXTURES[name];
                img.onload = function() { selfImg._noteTileCache = null; selfImg.render(); };
                selfImg._noteBlockImgs[name] = img;
            })(texName);
        }
        this._applyNoteTexture(noteDisplayCfg.texture);

        // 乐器图标
        this._instrumentImages = [];
        for (var ii = 0; ii < 20; ii++) {
            (function(idx) {
                var img = new Image();
                img.src = 'static/sprites/spr_instrumenticons/inst_' + idx + '.png';
                selfImg._instrumentImages[idx] = img;
                img.onload = function() { selfImg._noteTileCache = null; selfImg.render(); };
            })(ii);
        }

        // 回调
        this.onNoteAdded = null;
        this.onNotesChanged = null;
        this.onNoteDragStart = null;  // function() - 音符拖拽开始, 用于 pushUndo
        this.onContextMenu = null;
        this.onNotePreview = null;
        this.onSelectionChanged = null;
        this.onPianoKeyClick = null;
        this.onNoteGroupAdded = null;  // function(group, isStart) - 整组放置(延音), 用于一次撤销
        this.onEraseStart = null;      // function() - 清除手势开始, 用于 pushUndo

        // 创作辅助配置 (由 main.js 通过 setAssistConfig 注入)
        this.assistConfig = null;
        // 延音放置预览: 悬停单元格列表 [{tick, layer, velocity}] 或 null
        this._hoverSustainCells = null;
        // 查找浮层当前命中音符 id (独立高亮)
        this._findHighlightId = null;

        // 放置/删除动画队列
        this._noteAnims = [];
        // 音符播放高亮: noteId -> 起始时间 (Map, 避免每帧 Object.keys 分配大数组)
        this._playHighlights = new Map();
        this.onTimelineSeek = null;  // function(tick) - 时间轴点击/拖拽
        this.onTimelineContextMenu = null; // function(clientX, clientY, tick) - 时间栏右键菜单
        this.playheadTick = 0;       // 播放头位置(tick)

        // 区间 (region): 在时间栏右键菜单创建, -1 表示未设置
        this.regionStart = -1;
        this.regionEnd = -1;

        // 歌词标注: [{ id, tick, text, duration, lane }, ...]
        //   lane: 0..2 共 3 条歌词轨道 (允许不同轨道在同一 tick 重叠)
        //   duration: 固定时长(tick), 恒 >= 1; 新建默认为 DEFAULT_LYRIC_DURATION
        this.lyricTicks = [];
        // ---- 片段编辑模式 (多轨剪辑: 独立时间线视图) ----
        // segments: [{ id, lane, start, end, name, notes }] 由 main.js 注入的同一数组引用
        // segmentLanes: [{ id, muted, solo, volume, height }]
        this.segmentsEditMode = false;
        this.segmentSelectedId = null;
        this.segmentSelectedIds = [];
        this.segments = [];
        this.segmentLanes = [];
        this._segScrollY = 0;
        this._segHover = null;
        this._segmentPreview = null;
        this._segMarquee = null;
        this._segPointerActive = false;
        // 片段模式下歌词特殊轨道的拖动状态 / 选中高亮 (音频轨道仍只读)
        this._segLyricDrag = null;
        this._segLyricSelectedId = null;
        // 空白处左键按下后拖动播放头 (连续 seek)
        this._segSeekDrag = false;
        // 片段纵向滚动回调 (main.js 用于同步 DOM 侧边板)
        this.onSegmentScroll = null;
        this._segKeyMin = 0;
        this._segKeyMax = 87;
        this._segKeyDirty = true;
        // 片段模式独立横向缩放 (与 NBS 的 zoom/zoomX 完全隔离)
        this._segZoomX = 1;
        this._segZoomInit = false;
        // 音符缩略图纵轴映射: 'pitch' 按音高 / 'track' 按轨道位置
        this.timelineMapMode = 'track';
        // 从设置直接恢复, 避免设置界面初始化顺序导致预览模式退回默认值
        // 片段预览模式: 'track' 按轨道位置 / 'pitch' 按音调大小 / 'physical' 物理音调 (默认)
        this.segmentPreviewMode = 'physical';
        try {
            var segPrev = localStorage.getItem('noteblock.segment_preview_mode')
                || localStorage.getItem('segment_preview_mode');
            if (segPrev === 'track' || segPrev === 'pitch' || segPrev === 'physical') {
                this.segmentPreviewMode = segPrev;
            }
        } catch (e) {}
        // 标注片段轨道信息: both / lane / notes / off (默认仅音轨栏)
        this.segmentAnnotationMode = 'lane';
        this._nbsLayerGroups = [];
        this._segmentMuteRel = null;
        // 时间栏位置: false=顶部 (默认) / true=底部 (由设置项控制, 片段模式默认底部)
        this.timelineAtBottom = false;
        this._tlHeight = gTimelineBarHeight + RULER_BAR_HEIGHT;
        // 底部预留高度 (px): 钢琴键盘展开时底部时间栏让位于键盘上方
        this._kbReserve = 0;
        // ---- 歌词轨道 (「额外轨道」, 追加显示在所有 NBS 轨道之后) ----
        //   不是 NBS 轨道: 不写入 .nbs, 只能承载歌词块, 行高与 NBS 轨道一致
        this.lyricLanes = [];          // [{ id, name }] 由 main 侧 syncLyricsToRoll 注入
        this.DEFAULT_LYRIC_DURATION = 4;
        this._baseTimelineHeight = this._cfg.timelineHeight; // 时间轴标尺(真实高度)的底边
        this._lyricDrag = null;        // { id, mode:'move'|'left'|'right', startX, startY, origTick, origLane, origDuration, origEnd, pxFrac }
        this._lyricLaneClick = false;  // 本次按下是否落在歌词行内 (用于 mouseup 分支收口)
        this._lyricTapTick = null;     // 触摸端空白处轻点待新建的 tick
        this._lyricTapLane = 0;        // 触摸端空白处轻点待新建的轨道
        this._lyricLongPressTimer = null; // 触摸端在轨道空白处长按新建
        this.lyricSelectedId = null;   // 当前选中的歌词片段 id
        this.lyricSelectedIds = [];    // 批量选中的歌词片段 id (「全选」等)
        this._lyricHover = null;       // { id, zone } 悬停高亮
        this._addEntryBtnRect = null;     // 「添加」按钮命中区 (弹出轨道类型菜单)
        this._lyricLaneBtnLayout = null;  // 歌词行右侧按钮布局缓存
        // ---- 音频轨道 (「额外轨道」, 机制同歌词轨道, 行内放音频块) ----
        this.audioLanes = [];             // [{ id, name, after }] 由 main 侧 syncAudioToRoll 注入
        this.audioClips = [];             // [{ id, lane, tick, dur, offsetSec, bufferId, gain, name }]
        this._audioDrag = null;           // 音频块拖动状态 { id, mode, startX, startY, origTick, origLane, origDur, ... }
        this.audioSelectedId = null;      // 当前选中的音频块 id
        this._audioHover = null;          // { id, zone } 悬停高亮
        this.audioBuffers = null;         // { id: { name, buffer, duration } } 外部注入的引用 (仅内存)
        this._audioPeaks = {};            // 波形缓存 key = clip.id → { sig, bars, peaks }
        this._wavePeaks = {};             // 缺失音频时用 clip.wave 重采样的峰值缓存
        this._audioLaneClick = false;     // 本次按下是否落在音频行内 (用于 mouseup 分支收口)
        this._audioLongPressTimer = null; // 触摸端长按音频块 → 右键菜单
        this.DEFAULT_AUDIOCLIP_DURATION = 4;
        // 音频轨道回调 (由 main 侧注入)
        this.onAudioClipContextMenu = null; // function(id, clientX, clientY) - 右键/长按音频块
        this.onAudioLaneContextMenu = null; // function(lane, tick, clientX, clientY) - 右键音频轨道空白区
        this.onAudioClipCommit = null;      // function(id, origTick, origLane) - 拖动结束提交
        this.onAudioClipDragStart = null;   // function() - 首次移动回调 (pushUndo)
        this.onDeleteAudioLane = null;      // function(laneIndex)
        this.onRenameAudioLane = null;      // function(laneIndex, newName)
        this.onReorderAudioLane = null;     // function(fromLane, after)
        // 回调 (由 main.js 注入)
        this.onLyricClipEdit = null;     // function(id, clientX, clientY) - 双击/轻点编辑文本
        this.onLyricClipCreate = null;   // function(tick, lane, clientX, clientY) - 空白处双击/长按新建
        this.onLyricClipCommit = null;   // function(id, origTick, origLane) - 拖动结束后提交(含交换位置)
        this.onLyricClipDragStart = null;// function() - 首次发生移动时回调, 用于 pushUndo
        this.onLyricClipSelect = null;   // function(id) - 选中变化
        this.onLyricClipContextMenu = null; // function(id, clientX, clientY) - 右键菜单
        this.onLyricLaneContextMenu = null; // function(lane, tick, clientX, clientY) - 右键歌词轨道空白区
        this.onAddLyricLane = null;      // function() - 添加歌词轨道
        this.onDeleteLyricLane = null;   // function(laneIndex) - 删除歌词轨道
        this.onRenameLyricLane = null;   // function(laneIndex, newName) - 重命名歌词轨道
        this.onReorderLyricLane = null;  // function(fromLane, after) - 拖拽排序歌词轨道 (after = 第几条 NBS 轨道下方)

        // 进度条
        this.currentTick = 0;
        this.totalTicks = 0;
        this.onSeek = null;          // function(tick) - 进度条 seek

        // 轨道操作回调
        this.onMoveTrack = null;       // function(layer, direction)
        this.onReorderTrack = null;    // function(fromLayer, toLayer) - 拖拽排序
        this.onDeleteTrack = null;     // function(layer)
        this.onSetTrackVolume = null;  // function(layer, volume)
        this.onVolumeChangeStart = null; // function(layer) - 音量滑块开始拖动, 用于 pushUndo
        this.onTrackRename = null;     // function(layer, newName)
        this.onSelectAllInLayer = null; // function(layer)
        this.onAddTrack = null;        // function()

        // 平滑翻页 / 播放状态
        this.smoothScrollEnabled = false;
        this.isPlaying = false;

        // 进度条/播放头拖拽
        this._isDraggingPlayhead = false;
        this._isDraggingProgressBar = false;  // 顶部进度条拖拽 (按住拖动连续 seek)
        // 播放中拖动查看: 按住平移/进度条时暂停自动翻页, 松开后平滑回到播放头位置
        this._playbackViewHold = false;
        this._playbackReturnRAF = null;

        // 全量重绘标记
        this._fullRedrawNeeded = true;

        // 动态音轨数量
        this.trackCount = 1;

        // 可折叠面板动画
        // Input capability decides the editor chrome. A touch phone in landscape must
        // keep the mobile controls even when its viewport becomes wider than 768px.
        var isDesktop = !(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) && window.innerWidth >= 769;
        var defaultPanelW = isDesktop ? 220 : 134;
        this._isDesktop = isDesktop;
        this._panelAnimating = false;
        this._panelTargetWidth = defaultPanelW;
        this._panelAnimStart = 0;
        this._panelAnimStartWidth = defaultPanelW;
        this._currentPanelWidth = defaultPanelW;

        // 轨道拖拽排序 (NBS 轨道与歌词轨道共用同一套动画状态机, 键均为「行号」)
        this._isDraggingTrack = false;
        this._draggedTrackLayer = -1;   // 被拖行号 (NBS 轨道行号 = layer; 歌词 = trackCount + lane)
        this._dragTargetLayer = -1;     // 落点行号
        this._trackDragKind = 'track';  // 'track' = NBS 轨道, 'lyric' = 歌词轨道
        this._trackDragStartY = 0;
        this._trackDragGrabY = 0;    // 拖拽开始时鼠标/手指的 y (被拖轨道跟手的基准)

        // 轨道排序平滑动画 (拖动让位 / 松手归位): off=当前偏移, target=目标偏移
        this._trackAnim = { off: {}, target: {}, raf: null, active: false };
        this._trackAnimPendingReorder = null;  // { from, to, kind } 动画收敛后只提交一次

        // 音轨信息栏按钮悬浮/按下状态 (用于 hover/点击动画)
        this._trackPanelHover = null;
        this._trackPanelPressed = null;
        // 按钮高亮缓动值 (key = layer:type, 0..1) 与是否还需继续刷新
        this._btnGlowMap = {};
        this._btnGlowDirty = false;
        // 旋钮拖动是否处于指针锁定 (锁定后鼠标隐藏, 用 movementY 累计)
        this._knobPointerLocked = false;
        // 系统「减少动态效果」: 跳过 canvas 内的小动画, 直接呈现最终状态
        this._reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        // 拖动缓动动画状态
        this._dragAnimRAF = null;
        this._dragAnimTargets = {};  // id -> {tick, layer}
        this._dragAnimCurrent = {};  // id -> {tick, layer}
        this._dragAnimDuration = 90; // 缓动时长 ms (快, 不拖拉)

        // 音量透明度映射 (0-100 → 不透明-80%)
        this.volumeOpacityEnabled = false;

        // 音符触发时轨道高亮: 总开关默认关 + 子选项(默认开)
        this.trackHighlightEnabled = false;
        this.trackHighlightColorEnabled = true;   // 高亮使用触发音符的音色颜色
        this.trackHighlightPositionMode = 'pitch'; // 高亮中心位置: 'pitch' 按音调(默认) / 'volume' 按音量
        this._trackHighlights = {};               // layer -> [ { startTime, duration, color, volume, key } ] (可并发多个)
        // 面板透明度 (0-1, 1=不透明; 设置网页背景图后用于透出背景)
        this.panelAlpha = 1.0;
        // 左侧音轨信息栏透明度 (独立于面板透明度, 可单独调整)
        this.trackPanelAlpha = 1.0;
        this.gridOpacity = 0; // 网格透明度 (0=不透明, 1=完全透明)

        this._init();
    }

    PianoRoll.prototype.setTool = function(tool) {
        this.currentTool = tool;
        this._hoverSustainCells = null;
        if (tool !== 'performance') {
            this.performanceSelectedLayers = [];
            this._highlightLayer = -1;
        }
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.getPerformanceLayers = function() {
        return this.performanceSelectedLayers.slice();
    };

    // ---- 通用选轨模式 (歌曲压缩: 减轻处理 / 不被处理的轨道) ----
    PianoRoll.prototype.getCompressionLayers = function() {
        return this.compressionSelectedLayers.slice();
    };

    PianoRoll.prototype.setCompressionLayers = function(layers) {
        this.compressionSelectedLayers = (layers || []).slice();
        this.render();
    };

    PianoRoll.prototype.setPerformanceLayers = function(layers) {
        this.performanceSelectedLayers = layers.slice();
        this._highlightLayer = layers.length > 0 ? layers[layers.length - 1] : -1;
        this.render();
    };

    PianoRoll.prototype._removeNoteAtPos = function(tick, layer) {
        for (var i = this.notes.length - 1; i >= 0; i--) {
            if (this.notes[i].tick === tick && this.notes[i].layer === layer) {
                this.notes.splice(i, 1);
                return;
            }
        }
    };

    PianoRoll.prototype._addDeleteAnim = function(tick, layer) {
        this._noteAnims.push({
            tick: tick, layer: layer,
            startTime: performance.now(),
            duration: 300,
            type: 'delete-flash'
        });
        this._startAnimLoop();
    };

    PianoRoll.prototype._init = function() {
        this._setupCanvas();
        this._bindEvents();
        this.render();
    };

    // ============ Canvas 设置 ============
    PianoRoll.prototype._setupCanvas = function() {
        var container = this.canvas.parentElement;
        if (!container) return;
        var rect = container.getBoundingClientRect();
        var cs = window.getComputedStyle(container);
        // 容器暂时不可见 (切换窗口/隐藏标签页) 时不重建: 否则会用兜底尺寸覆盖有效尺寸,
        // 之后所有绘制与命中都会错位
        if ((!(rect.width > 0) || !(rect.height > 0)) && this.displayWidth > 1 && this.displayHeight > 1) {
            return;
        }
        var padLeft = parseFloat(cs.paddingLeft) || 0;
        var padRight = parseFloat(cs.paddingRight) || 0;
        var padTop = parseFloat(cs.paddingTop) || 0;
        var padBottom = parseFloat(cs.paddingBottom) || 0;
        this.displayWidth = Math.max(1, (rect.width || 800) - padLeft - padRight);
        this.displayHeight = Math.max(1, (rect.height || 400) - padTop - padBottom);

        // 自适应渲染比例: 用设备像素预算替代固定 DPR 上限, 大屏/高 DPR 时自动降采样
        // (上限仍为 min(DPR,2); 预算约 3.2e6 设备像素, 低于 1 会明显发虚, 故下限 1)
        var maxDpr = Math.min(window.devicePixelRatio || 1, 2);
        var displayPx = Math.max(1, this.displayWidth * this.displayHeight);
        if (displayPx * maxDpr * maxDpr > RENDER_PIXEL_BUDGET) {
            maxDpr = Math.sqrt(RENDER_PIXEL_BUDGET / displayPx);
            if (maxDpr < 1) maxDpr = 1;
        }
        this._maxRenderScale = maxDpr;
        // 布局尺寸或 DPR 变化时重置上限: 窗口缩回后必须能恢复到原生分辨率
        var anchor = this._scaleAnchor;
        var layoutChanged = !anchor || anchor.w !== this.displayWidth
            || anchor.h !== this.displayHeight || anchor.dpr !== maxDpr;
        this._scaleAnchor = { w: this.displayWidth, h: this.displayHeight, dpr: maxDpr };
        // 尺寸未变时保留自调优降档后的比例; 变化时回到上限重新评估
        if (layoutChanged) this._renderScale = maxDpr;
        if (!(this._renderScale > 0) || this._renderScale > maxDpr) this._renderScale = maxDpr;

        if (!this._overlayCanvas) {
            this._overlayCanvas = document.createElement('canvas');
            this._overlayCanvas.setAttribute('aria-hidden', 'true');
            this._overlayCanvas.style.position = 'absolute';
            this._overlayCanvas.style.left = '0';
            this._overlayCanvas.style.top = '0';
            this._overlayCanvas.style.width = '100%';
            this._overlayCanvas.style.height = '100%';
            this._overlayCanvas.style.pointerEvents = 'none';
            this._overlayCanvas.style.zIndex = '2';
            container.appendChild(this._overlayCanvas);
        }
        this._resizeCanvasBackingStore();

        this._cfg = getConfig();
        if (this.zoom < 0.5) this.zoom = this._cfg.defaultZoom;
        // 高度档位/时间栏位置可能在本次重建前发生变化, 统一重算编辑区几何
        // (getConfig 会重置 timelineHeight, 必须重新套用顶部/底部布局)
        this.setTimelinePosition(this.timelineAtBottom ? 'bottom' : 'top');
        // 缩略 map 的尺寸/总长变化由 _rebuildMiniMap 自行检测, 这里不强制标脏

        var newIsDesktop = !(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) && window.innerWidth >= 769;
        if (newIsDesktop !== this._isDesktop) {
            this._isDesktop = newIsDesktop;
            // 片段模式的左边界是固定侧边板宽度, 不能被 NBS 音轨栏宽度覆盖
            if (!this.segmentsEditMode) {
                var newPanelW = newIsDesktop ? 220 : 134;
                this._panelTargetWidth = newPanelW;
                this._panelAnimStartWidth = newPanelW;
                this._currentPanelWidth = newPanelW;
            }
        }
        if (this.segmentsEditMode) this._currentPanelWidth = this.getSegmentPanelWidth();

        this._fullRedrawNeeded = true;
    };

    // 按当前 _renderScale 重建主画布与 overlay 的后备缓冲区并重设坐标缩放
    //
    // 自调优只走这里, 不重算布局, 避免 _setupCanvas 内 setTimelinePosition 触发 render 递归
    //
    // 调用前必须已有有效的 displayWidth/Height, 且 _overlayCanvas 已创建
    PianoRoll.prototype._resizeCanvasBackingStore = function() {
        var dpr = this._renderScale > 0 ? this._renderScale : 1;
        var cw = Math.max(1, Math.round(this.displayWidth * dpr));
        var ch = Math.max(1, Math.round(this.displayHeight * dpr));
        // 仅在像素尺寸真正变化时才重设 canvas.width/height:
        // 赋值会重建后备缓冲区 (清空 + 重新分配), 切窗口/resize 反复触发时是无谓开销
        if (this.canvas.width !== cw || this.canvas.height !== ch) {
            this.canvas.width = cw;
            this.canvas.height = ch;
        }
        this.canvas.style.width = this.displayWidth + 'px';
        this.canvas.style.height = this.displayHeight + 'px';

        // 浏览器底层渲染优化: alpha:true 透明画布, 透出容器 CSS 背景/网页背景图
        // (不能使用 alpha:false, 否则 clearRect 会填为不透明黑色, 背景图被遮挡)
        try {
            var newCtx = this.canvas.getContext('2d', { alpha: true });
            if (newCtx) { this.ctx = newCtx; }
        } catch(e) { /* 降级到默认上下文 */ }
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.scale(dpr, dpr);

        if (this._overlayCanvas) {
            if (this._overlayCanvas.width !== cw || this._overlayCanvas.height !== ch) {
                this._overlayCanvas.width = cw;
                this._overlayCanvas.height = ch;
            }
            this._overlayCanvas.style.width = this.displayWidth + 'px';
            this._overlayCanvas.style.height = this.displayHeight + 'px';
            this._overlayCtx = this._overlayCanvas.getContext('2d', { alpha: true });
            this._overlayCtx.setTransform(1, 0, 0, 1, 0, 0);
            this._overlayCtx.scale(dpr, dpr);
        }
        this._canvasRebuildAt = performance.now();
        // 重建冷却: 自适应调档与窗口 resize 共用, 保证最多约每 2s 重建一次
        this._lastScaleChangeAt = this._canvasRebuildAt;
    };

    // 是否处于拖拽手势 (拖拽期间禁止重建画布, 避免掉帧与指针状态错乱)
    //
    // 覆盖鼠标拖拽、框选、平移、轨道排序、歌词/音频块拖动等全部手势
    //
    // 返回 true 表示本帧不可调整渲染比例
    PianoRoll.prototype._isDraggingGesture = function() {
        return !!(this._mouseDown || this._isDraggingNote || this._isDraggingPlayhead
            || this._isDraggingProgressBar || this._isTimelineDrag || this._isSelecting
            || this._isPanning || this._isDraggingTrack || this._lyricDrag || this._audioDrag
            || this._volumeKnobDrag || this._segDrag || this._segLyricDrag || this._segSeekDrag);
    };

    // 应用新的渲染比例并重建后备缓冲区 (1 为下限, _maxRenderScale 为上限)
    //
    // 比例未变化时直接返回, 避免无谓清空画布
    //
    // 切换后清空帧样本, 让下一次判断重新积累当前比例下的真实耗时
    PianoRoll.prototype._setRenderScale = function(scale) {
        var maxScale = this._maxRenderScale > 0 ? this._maxRenderScale : 1;
        if (scale > maxScale) scale = maxScale;
        if (scale < 1) scale = 1;
        if (!(scale > 0) || Math.abs(scale - this._renderScale) < 0.001) return;
        this._renderScale = scale;
        this._resizeCanvasBackingStore();
        this._fullRedrawNeeded = true;
        if (this._frameSamples) this._frameSamples.length = 0;
        this._fastFrameSince = 0;
        this._lastFrameSampleAt = 0;
    };

    // 帧耗时自调优: 用相邻 render() 的 performance.now() 差值做滚动平均
    //
    // 门槛随用户帧率上限缩放: 超出预算 1.6 倍降一档, 保持在预算 1.1 倍内持续约 1.5s 升一档
    //
    // 2s 冷却 + 拖拽中冻结
    //
    // 空闲/后台间隔 (>200ms) 不计入样本, 只在播放的连续绘制中生效
    PianoRoll.prototype._trackFrameCost = function() {
        var now = performance.now();
        var last = this._lastFrameSampleAt;
        this._lastFrameSampleAt = now;
        var samples = this._frameSamples || (this._frameSamples = []);
        // 动画循环固定 30fps, 会被误判为慢帧, 因此只在播放时调档
        if (!this.isPlaying) {
            samples.length = 0;
            this._fastFrameSince = 0;
            return;
        }
        if (!last) return;
        var dt = now - last;
        if (dt > 200) {
            samples.length = 0;
            this._fastFrameSince = 0;
            return;
        }
        samples.push(dt);
        if (samples.length > 30) samples.shift();
        if (samples.length < 15) return;

        var sum = 0;
        for (var i = 0; i < samples.length; i++) sum += samples[i];
        var avg = sum / samples.length;
        var scale = this._renderScale > 0 ? this._renderScale : 1;
        var maxScale = this._maxRenderScale > 0 ? this._maxRenderScale : 1;
        var cooled = (now - (this._lastScaleChangeAt || 0)) >= 2000;
        var dragging = this._isDraggingGesture();
        // 门槛跟着用户设定的帧率上限走, 否则 30fps 上限下的正常节奏会被误判为慢帧
        var fpsLimit = (typeof N !== 'undefined' && N.state && N.state.renderFpsLimit) || 60;
        var budget = 1000 / fpsLimit;

        // 慢帧: 超出预算 1.6 倍, 立即降一档 (0.25), 不低于 1
        if (avg > budget * 1.6 && cooled && !dragging && scale > 1) {
            this._setRenderScale(Math.max(1, scale - 0.25));
            return;
        }
        // 快帧: 需要持续保持在预算 1.1 倍内, 再逐步升回当前屏幕允许的上限
        if (avg < budget * 1.1) {
            if (!this._fastFrameSince) this._fastFrameSince = now;
        } else {
            this._fastFrameSince = 0;
        }
        if (this._fastFrameSince && cooled && !dragging
            && now - this._fastFrameSince >= 1500 && scale < maxScale - 0.001) {
            this._setRenderScale(Math.min(maxScale, scale + 0.25));
        }
    };

    PianoRoll.prototype._getMaxScrollX = function() {
        var cellW = this._cfg ? this._cfg.cellW * this._zoomX() : 16;
        var contentWidth = Math.max(0, this.totalTicks * cellW);
        // 片段模式按侧边板宽度计算可视区, 与 _tickToScreen 的原点保持一致
        var editWidth = Math.max(0, this.displayWidth - this._editOriginX());
        // 内容之外额外留一屏余量: 允许横向滚出内容末尾 (配合播放/浏览不强制回弹)
        var extraMargin = editWidth;
        return Math.max(0, contentWidth - editWidth + extraMargin);
    };

    // 把 scrollX 钳制回合法范围 [0, maxScrollX]
    // 缩放/时间栏变化/画布尺寸变化后必须调用, 否则视图会停在歌曲之外的空白处
    // (表现为「缩放了但画面没变」, 需要点一次进度条才恢复)
    PianoRoll.prototype._clampScrollX = function() {
        if (!isFinite(this.scrollX)) this.scrollX = 0;
        this.scrollX = Math.max(0, Math.min(this._getMaxScrollX(), this.scrollX));
    };

    // 顶部导航条: 根据 x 比例滚动视图 (左右翻页)
    // animate=true 时用快速缓动动画平滑过渡 (点击跳转), false 时直接跟手 (拖动)
    PianoRoll.prototype._scrollFromSliderX = function(x, animate) {
        var ratio = Math.max(0, Math.min(1, x / Math.max(1, this.displayWidth)));
        var maxScroll = this._getMaxScrollX();
        var target = ratio * maxScroll;
        if (animate) { this._animateScrollTo(target); return; }
        this._cancelScrollAnim();
        this.scrollX = target;
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 平滑滚动到目标 scrollX (快速 ease-out, 保证「跟手」手感)
    PianoRoll.prototype._animateScrollTo = function(target) {
        var maxScroll = this._getMaxScrollX();
        if (!isFinite(target)) return;
        if (target < 0) target = 0;
        if (target > maxScroll) target = maxScroll;
        this._cancelScrollAnim();
        var from = this.scrollX;
        var dist = target - from;
        if (Math.abs(dist) < 0.5) {
            this.scrollX = target;
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }
        var self = this;
        var startTime = performance.now();
        // 距离越远时长略长, 但整体保持快速 (120~260ms)
        var dur = Math.min(260, Math.max(120, Math.abs(dist) * 0.45));
        var step = function(now) {
            var t = Math.min(1, (now - startTime) / dur);
            var e = 1 - Math.pow(1 - t, 3);   // easeOutCubic
            self.scrollX = from + dist * e;
            self._fullRedrawNeeded = true;
            self.render();
            if (t < 1) {
                self._scrollAnimRAF = requestAnimationFrame(step);
            } else {
                self._scrollAnimRAF = null;
                self.scrollX = target;
                self._fullRedrawNeeded = true;
                self.render();
            }
        };
        this._scrollAnimRAF = requestAnimationFrame(step);
    };

    PianoRoll.prototype._cancelScrollAnim = function() {
        if (this._scrollAnimRAF) {
            cancelAnimationFrame(this._scrollAnimRAF);
            this._scrollAnimRAF = null;
        }
    };

    // 设置「时间栏视图高度」: 'small'(默认) / 'medium' / 'large'
    PianoRoll.prototype.setTimelineBarHeight = function(level) {
        if (!TIMELINE_BAR_HEIGHTS[level]) level = 'small';
        gTimelineBarLevel = level;
        gTimelineBarHeight = TIMELINE_BAR_HEIGHTS[level];
        if (this._cfg) this._cfg.progressBarHeight = gTimelineBarHeight;
        // 高度变化必须经 setTimelinePosition 统一重算 (_tlHeight / 编辑区原点 / 歌词轨),
        // 否则底部布局会残留顶部布局的高度, 导致内容与时间栏错位
        this._lyricLaneBase = null;
        this.setTimelinePosition(this.timelineAtBottom ? 'bottom' : 'top');
    };

    PianoRoll.prototype.getTimelineBarLevel = function() { return gTimelineBarLevel; };

    // 时间栏位置: 'top'(默认) / 'bottom'
    // 底部模式: 编辑区从 y=0 开始, 时间栏绘制在画布底部 (刻度在上, 进度条在下)
    PianoRoll.prototype.setTimelinePosition = function(pos) {
        var atBottom = (pos === 'bottom');
        this.timelineAtBottom = atBottom;
        var tlH = gTimelineBarHeight + RULER_BAR_HEIGHT;
        this._tlHeight = tlH;
        this._cfg.timelineHeight = atBottom ? 0 : tlH;
        this._baseTimelineHeight = atBottom ? 0 : tlH;
        this._lyricLaneBase = this._cfg.timelineHeight;
        this._applyLyricsLaneHeight();
        this._miniMapDirty = true;
        this._clampScrollX();
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 时间栏缩略地图纵轴: 'pitch' 按音高 / 'track' 按轨道位置
    PianoRoll.prototype.setTimelineMapMode = function(mode) {
        this.timelineMapMode = (mode === 'pitch') ? 'pitch' : 'track';
        this._miniMapDirty = true;
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 片段内音符预览纵轴: 'pitch' 按音高 / 'track' 按相对轨道位置 / 'physical' 物理音调
    PianoRoll.prototype.setSegmentPreviewMode = function(mode) {
        this.segmentPreviewMode = (mode === 'pitch' || mode === 'physical') ? mode : 'track';
        this._segKeyDirty = true;
        this._segThumbCache = {};
        this._fullRedrawNeeded = true;
        this.render();
    };

    // groups: [{ lane, from: 起始层, to: 结束层 }] (升序、不重叠)
    PianoRoll.prototype.setLayerGroups = function(groups) {
        this._nbsLayerGroups = Array.isArray(groups) ? groups : [];
        this._annColorCache = null;
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 层号 -> 片段轨道颜色 (每次分组变化后失效重算; 首次加载直接向应用层取)
    PianoRoll.prototype._getAnnColorMap = function() {
        var st = window.WebNBS && WebNBS.state;
        var sig = st
            ? ((st.segments || []).length + '|' + (st.segmentLanes || []).length + '|'
                + this.trackCount + '|' + (st._segRevision || 0))
            : '';
        if (this._annColorCache && this._annColorSig === sig) return this._annColorCache;
        var map = null;
        if (window.WebNBS && WebNBS.buildNbsLayerColorMap) {
            try { map = WebNBS.buildNbsLayerColorMap(); } catch (e) { map = null; }
        }
        // 兜底: 应用层函数不可用时退回分组信息
        if (!map) {
            map = {};
            var groups = this._nbsLayerGroups || [];
            var lanes = (window.WebNBS && WebNBS.state && WebNBS.state.segmentLanes) || [];
            for (var i = 0; i < groups.length; i++) {
                var ln = lanes[groups[i].lane];
                if (!ln || ln.special) continue;
                var c = (typeof ln.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(ln.color)) ? ln.color : null;
                if (!c) continue;
                for (var L = groups[i].from; L <= groups[i].to; L++) map[L] = c;
            }
        }
        this._annColorCache = map;
        this._annColorSig = sig;
        return map;
    };

    // 片段轨道归属标注固定为「仅音轨信息栏显示小圆点」, 保留兼容入口但忽略传入模式
    PianoRoll.prototype.setSegmentAnnotationMode = function(mode) {
        this.segmentAnnotationMode = 'lane';
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 该 NBS 轨道是否为所属片段轨道的首条轨道 (且不是第一条轨道) → 该行上方画分组分割线
    PianoRoll.prototype._isLaneGroupStart = function(layer) {
        if (layer <= 0) return false;
        var groups = this._nbsLayerGroups || [];
        for (var i = 0; i < groups.length; i++) {
            if (groups[i] && groups[i].from === layer) return true;
        }
        return false;
    };

    // 取某条 NBS 轨道所属片段轨道的颜色 (无归属时返回 null)
    PianoRoll.prototype._segmentLaneColorForLayer = function(layer) {
        var map = this._getAnnColorMap();
        return map[layer] || null;
    };

    // 片段音符预览: 传入「片段轨道 → 相对层 → 是否静音」映射, 供缩略图按静音透明度绘制
    PianoRoll.prototype.setSegmentMuteInfo = function(map) {
        this._segmentMuteRel = map || null;
        this._segThumbCache = {};
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // ============ 时间栏几何 (顶部/底部布局的唯一数据源) ============
    // 所有与时间栏相关的绘制/命中都必须经过这里, 避免各处重复写三元表达式。
    // 底部模式: 时间栏沉到画布底部 (钢琴键盘展开时整体上移让位)

    // 时间栏整体区域 (进度条 + 时间刻度标尺)
    PianoRoll.prototype._timelineRect = function() {
        var tlH = this._tlHeight || (gTimelineBarHeight + RULER_BAR_HEIGHT);
        // 底部模式: 预留高度 (钢琴键盘) 不能把时间栏顶出画布, 至少留出自身高度
        var bottom = this.timelineAtBottom
            ? Math.max(tlH, this.displayHeight - this._kbReserve)
            : tlH;
        return { top: bottom - tlH, bottom: bottom, height: tlH };
    };

    // 进度条 (导航条 / 音符缩略地图) 区域
    PianoRoll.prototype._progressBarRect = function() {
        var tl = this._timelineRect();
        var barH = Math.min(tl.height, this._cfg.progressBarHeight);
        if (!(barH > 0)) barH = tl.height;
        // 顶部布局: 进度条贴在时间栏上沿; 底部布局: 贴在时间栏下沿 (镜像)
        var bottom = this.timelineAtBottom ? tl.bottom : barH;
        return { top: bottom - barH, bottom: bottom, height: barH };
    };

    // 时间刻度标尺区域 (顶部模式在进度条下方; 底部模式在进度条上方, 形成镜像)
    PianoRoll.prototype._rulerRect = function() {
        var tl = this._timelineRect();
        var pb = this._progressBarRect();
        if (this.timelineAtBottom) {
            return { top: tl.top, bottom: pb.top, height: Math.max(0, pb.top - tl.top) };
        }
        return { top: pb.bottom, bottom: tl.bottom, height: Math.max(0, tl.bottom - pb.bottom) };
    };

    // 编辑区上下边界 (时间栏之外的部分)
    PianoRoll.prototype._editAreaTop = function() {
        return this.timelineAtBottom ? 0 : this._timelineRect().bottom;
    };
    PianoRoll.prototype._editAreaBottom = function() {
        return this.timelineAtBottom ? this._timelineRect().top : this.displayHeight;
    };

    // 时间栏内分区: 'progress' 进度条 / 'ruler' 刻度标尺 / null 编辑区
    PianoRoll.prototype._timelineZoneAt = function(y) {
        var pb = this._progressBarRect();
        if (pb.height > 0 && y >= pb.top && y < pb.bottom) return 'progress';
        var rb = this._rulerRect();
        if (rb.height > 0 && y >= rb.top && y < rb.bottom) return 'ruler';
        return null;
    };

    // 片段编辑区判定: 排除时间栏与顶部工具栏 (统一 mousedown/mousemove/触摸 的分派条件)
    PianoRoll.prototype._segAreaContains = function(y) {
        return y >= this.getSegmentAreaTop() && y < this._editAreaBottom();
    };

    // 底部预留高度: 钢琴键盘展开时调用 (键盘高度), 收起时传 0
    PianoRoll.prototype.setBottomReserve = function(h) {
        h = Math.max(0, Number(h) || 0);
        if (this._kbReserve === h) return;
        this._kbReserve = h;
        this._miniMapDirty = true;
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 重建时间栏音符缩略 map (离屏缓存, 仅在音符/尺寸变化时重建)
    // 颜色 = 音色, 透明度 = 音量; 纵向按音高分布 (低音在下, 高音在上)
    PianoRoll.prototype._rebuildMiniMap = function() {
        var w = Math.floor(this.displayWidth);
        var h = this._cfg ? Math.floor(this._cfg.progressBarHeight) : 28;
        // 画布尚未完成布局: 保持 dirty, 等尺寸就绪后重建
        if (w <= 0 || h <= 0) { this._miniMapCanvas = null; return; }
        if (!this._miniMapCanvas) this._miniMapCanvas = document.createElement('canvas');
        var c = this._miniMapCanvas;
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        var mc = c.getContext('2d');
        // 记录本次构建依据的范围/尺寸, 后续任何变化都会触发重建
        this._miniMapTicks = this.totalTicks;
        this._miniMapW = w;
        this._miniMapH = h;
        if (!this.notes || !this.notes.length || !(this.totalTicks > 0)) {
            mc.clearRect(0, 0, w, h);
            this._miniMapDirty = false;
            return;
        }

        var minKey = 127, maxKey = -1;
        for (var i = 0; i < this.notes.length; i++) {
            var k = this.notes[i].key;
            if (!isFinite(k)) continue;
            if (k < minKey) minKey = k;
            if (k > maxKey) maxKey = k;
        }
        if (maxKey < 0) {
            mc.clearRect(0, 0, w, h);
            this._miniMapDirty = false;
            return;
        }

        var span = Math.max(1, maxKey - minKey);
        var padTop = 2, padBot = 2;
        var availH = Math.max(1, h - padTop - padBot);
        var blockH = Math.max(1, Math.min(4, availH * 0.08));
        var pxPerTick = w / this.totalTicks;

        // 轨道模式: 用 layer 分布 (layer 0 在最上方)
        var useTrack = (this.timelineMapMode === 'track');
        var minL = Infinity, maxL = -Infinity;
        if (useTrack) {
            for (var lc = 0; lc < this.notes.length; lc++) {
                var lv = isFinite(this.notes[lc].layer) ? this.notes[lc].layer : 0;
                if (lv < minL) minL = lv;
                if (lv > maxL) maxL = lv;
            }
            if (!isFinite(minL)) { minL = 0; maxL = 0; }
        }
        var spanL = Math.max(1, maxL - minL);

        // 像素缓冲绘制: 十万音符逐次 fillRect + 切换 fillStyle/globalAlpha 约 300ms,
        // 改为写入 Uint32Array 后一次 putImageData (预乘 alpha 累加, 末尾还原为直通 RGBA)
        var img = mc.createImageData(w, h);
        var buf = new Uint32Array(img.data.buffer);
        var colorCache = {};
        var blockW = Math.max(1, Math.round(pxPerTick * 0.9));
        var bh = Math.max(1, Math.round(blockH));
        for (var j = 0; j < this.notes.length; j++) {
            var n = this.notes[j];
            var nt = n.tick;
            if (!isFinite(nt)) continue;
            var x0 = Math.floor((nt / this.totalTicks) * w);
            var frac;
            if (useTrack) {
                var ly = isFinite(n.layer) ? n.layer : 0;
                frac = (ly - minL) / spanL;
            } else {
                var key = isFinite(n.key) ? n.key : minKey;
                frac = (key - minKey) / span;
            }
            // 轨道模式下 layer 越小越靠上; 音高模式保持高音在上
            var y0 = Math.floor(useTrack
                ? padTop + frac * (availH - blockH)
                : padTop + (1 - frac) * (availH - blockH));
            var inst = n.instrument;
            var col = colorCache[inst];
            if (!col) {
                var u = fastColorU32(this._getInstrumentColor(inst), 0xFFFFCC00);
                col = colorCache[inst] = { r: u & 255, g: (u >> 8) & 255, b: (u >> 16) & 255 };
            }
            var vel = isFinite(n.velocity) ? n.velocity : 100;
            var ai = Math.round((0.2 + 0.8 * Math.max(0, Math.min(1, vel / 100))) * 255);
            var inv = 255 - ai;
            var sr = (col.r * ai / 255) | 0;
            var sg = (col.g * ai / 255) | 0;
            var sb = (col.b * ai / 255) | 0;
            var x1 = x0 + blockW;
            var y1 = y0 + bh;
            if (x0 < 0) x0 = 0;
            if (y0 < 0) y0 = 0;
            if (x1 > w) x1 = w;
            if (y1 > h) y1 = h;
            for (var yy = y0; yy < y1; yy++) {
                var row = yy * w;
                for (var xx = x0; xx < x1; xx++) {
                    var idx = row + xx;
                    var d = buf[idx];
                    if (d === 0) {
                        buf[idx] = ((ai << 24) | (sb << 16) | (sg << 8) | sr) >>> 0;
                        continue;
                    }
                    var da = d >>> 24;
                    var na = ai + ((da * inv) / 255 | 0);
                    if (na > 255) na = 255;
                    var nr = sr + (((d & 255) * inv) / 255 | 0);
                    var ng = sg + ((((d >> 8) & 255) * inv) / 255 | 0);
                    var nb = sb + ((((d >> 16) & 255) * inv) / 255 | 0);
                    if (nr > 255) nr = 255;
                    if (ng > 255) ng = 255;
                    if (nb > 255) nb = 255;
                    buf[idx] = ((na << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
                }
            }
        }
        // 预乘 -> 直通 RGBA
        var out = img.data;
        for (var pi = 0, pn = w * h; pi < pn; pi++) {
            var v = buf[pi];
            var pa = v >>> 24;
            if (!pa) continue;
            var o = pi * 4;
            out[o] = ((v & 255) * 255 / pa) | 0;
            out[o + 1] = (((v >> 8) & 255) * 255 / pa) | 0;
            out[o + 2] = (((v >> 16) & 255) * 255 / pa) | 0;
            out[o + 3] = pa;
        }
        mc.putImageData(img, 0, 0);
        this._miniMapDirty = false;
    };

    // 获取当前用于渲染的 tick
    // - 播放中: 按 tick 间隔做线性插值, 使播放头平滑
    // - 非播放: 优先使用 _smoothedPlayheadTick (跳转补间动画的当前值)
    PianoRoll.prototype._getDisplayTick = function() {
        var tick = (this.playheadTick != null) ? this.playheadTick : this.currentTick;
        if (tick === undefined || tick === null) tick = 0;
        if (this.isPlaying && this._lastTickTime && this._tickDuration > 0) {
            var elapsed = performance.now() - this._lastTickTime;
            var frac = Math.max(0, Math.min(1, elapsed / this._tickDuration));
            tick += frac;
        } else if (this._smoothedPlayheadTick != null) {
            tick = this._smoothedPlayheadTick;
        }
        return tick;
    };

    // 播放头跳转补间: 以 ease-out 平滑移动到目标 tick (非播放状态下生效)
    PianoRoll.prototype.animatePlayheadTo = function(tick) {
        if (tick === undefined || tick === null || !isFinite(tick)) return;
        if (this.isPlaying) {
            this._smoothedPlayheadTick = tick;
            return;
        }
        var from = (this._smoothedPlayheadTick != null)
            ? this._smoothedPlayheadTick
            : ((this.playheadTick != null) ? this.playheadTick : tick);
        if (Math.abs(tick - from) < 0.01) {
            this._smoothedPlayheadTick = tick;
            this.redrawPlaybackOverlay();
            return;
        }
        if (this._playheadAnimRAF) cancelAnimationFrame(this._playheadAnimRAF);
        var self = this;
        var dist = Math.abs(tick - from);
        // 近距离快速到位 (90ms), 远距离最多 200ms
        var dur = Math.min(200, Math.max(90, dist * 4));
        var startTime = performance.now();
        var step = function(now) {
            var t = Math.min(1, (now - startTime) / dur);
            var e = 1 - Math.pow(1 - t, 3);
            self._smoothedPlayheadTick = from + (tick - from) * e;
            self.redrawPlaybackOverlay();
            if (t < 1) {
                self._playheadAnimRAF = requestAnimationFrame(step);
            } else {
                self._playheadAnimRAF = null;
                self._smoothedPlayheadTick = tick;
                self.redrawPlaybackOverlay();
            }
        };
        this._playheadAnimRAF = requestAnimationFrame(step);
    };

    // 播放头的屏幕 x: 居中跟随确实锁定时钉在视口左 1/3, 否则落在真实 tick 位置
    //
    // 设计目的: 歌曲开头/结尾与过短歌曲会让滚动目标被夹住, 拖拽查看时跟随又被挂起,
    // 这些时刻居中其实没有生效; 若仍把线钉在 1/3, 扫描线就会脱离正在发声的音符.
    //
    // 约定: 仅当跟随开启、非按页、滚动目标未被 [0, maxScrollX] 夹住且无拖拽挂起时钉住.
    PianoRoll.prototype._playheadDrawX = function(tick) {
        var w = this.displayWidth;
        var pw = this._editOriginX();
        var cellW = this._cfg.cellW * this._zoomX();
        var real = tick * cellW - this.scrollX + pw;
        if (!(cellW > 0) || !this.isPlaying) return real;
        if (this._playbackViewHold || this._playbackReturnRAF) return real;
        var fs = this._followState();
        if (!fs.centered) return real;
        // 与 _followScrollTarget 同一套量化与夹取规则
        var target = (fs.mode === 'tick' ? Math.floor(tick) : tick) * cellW - (w - pw) / 3;
        if (target < 0 || target > this._getMaxScrollX()) return real;
        return pw + (w - pw) / 3;
    };

    // 播放头竖线 + 三角 (主画布与 overlay 共用, 顶部/底部布局自动镜像)
    PianoRoll.prototype._drawPlayheadLine = function(ctx, x) {
        if (!isFinite(x)) return;
        var top = this.timelineAtBottom ? this._editAreaTop() : this._baseTimelineHeight;
        var bottom = this.timelineAtBottom ? this._editAreaBottom() : this.displayHeight;
        ctx.save();
        ctx.strokeStyle = '#e94560';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        // 亮色辅助线 (模拟发光, 无 shadow 开销)
        ctx.strokeStyle = 'rgba(255, 100, 130, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - 1, top);
        ctx.lineTo(x - 1, bottom);
        ctx.stroke();
        // 三角: 底部布局向下伸展, 顶部布局向上伸展 (镜像)
        ctx.fillStyle = '#e94560';
        ctx.beginPath();
        ctx.moveTo(x, top);
        if (this.timelineAtBottom) {
            ctx.lineTo(x - 6, top + 8);
            ctx.lineTo(x + 6, top + 8);
        } else {
            ctx.lineTo(x - 6, top - 8);
            ctx.lineTo(x + 6, top - 8);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    };

    // 进度条上的播放头标记 (细红线, 仅显示)
    PianoRoll.prototype._drawProgressPlayheadMark = function(ctx, tick, totalTicks) {
        if (!(totalTicks > 0) || !isFinite(tick)) return;
        var pb = this._progressBarRect();
        var px = (tick / totalTicks) * this.displayWidth;
        ctx.fillStyle = 'rgba(233, 69, 96, 0.85)';
        ctx.fillRect(px - 1, pb.top + 2, 2, Math.max(1, pb.height - 4));
    };

    // 切换 overlay 画布显隐 (播放中隐藏, 让合成器只混合主画布一层)
    //
    // 播放头改由 render() 直接画进主画布; 暂停后恢复显示并继续由 overlay 绘制
    //
    // 仅在 _overlayCanvas 已创建后调用, 重复设置同一状态时不做 DOM 写入
    PianoRoll.prototype._setOverlayHidden = function(hidden) {
        hidden = !!hidden;
        if (this._overlayHidden === hidden) return;
        this._overlayHidden = hidden;
        if (this._overlayCanvas) {
            this._overlayCanvas.style.display = hidden ? 'none' : '';
        }
    };

    PianoRoll.prototype.redrawPlaybackOverlay = function() {
        if (!this._overlayCtx) return;
        // 播放中 overlay 已隐藏: 播放头由主画布绘制, 这里跳过全屏清空/重绘
        if (this._overlayHidden) {
            if (this.isPlaying) return;
            // 停止路径可能没把 isPlaying 复位就走到这里, 先恢复 overlay 再补一帧
            // 主画布上还留着播放中绘制的播放头, 由下一帧 render 清除主画布并恢复 overlay
            this._setOverlayHidden(false);
            this.requestRender();
            return;
        }
        var ctx = this._overlayCtx;
        var w = this.displayWidth;
        var h = this.displayHeight;
        var pw = this._editOriginX();
        ctx.clearRect(0, 0, w, h);
        // 暂停/编辑状态下也保持播放头可见 (playheadTick === null 表示已停止, 需要隐藏)
        if (this.playheadTick === null || this.playheadTick === undefined) return;

        var displayTick = this._getDisplayTick();
        // 居中跟随锁定成功时钉在左 1/3, 其余情况按真实位置 (见 _playheadDrawX)
        var x = this._playheadDrawX(displayTick);
        if (x >= pw && x <= w) {
            this._drawPlayheadLine(ctx, x);
        }
        this._drawProgressPlayheadMark(ctx, displayTick, this.totalTicks);
    };

    // 只读判定: 嵌入预览 / 宿主不支持原位保存时由 41-embed.js 设置
    PianoRoll.prototype.isReadOnlyMode = function() {
        if (this.readOnly) return true;
        var N = window.WebNBS;
        return !!(N && N.state && N.state.readonly);
    };

    // ============ 事件绑定 ============
    PianoRoll.prototype._bindEvents = function() {
        var self = this;
        this.canvas.addEventListener('mousedown', function(e) {
            // 按住拖动期间捕获指针: 鼠标移出画布 (如左侧音轨面板覆盖区) 时仍能收到
            // move/up 事件, 保证选择框连续跟随 + 边缘自动翻页 (越过左边界全速向左) 生效
            try {
                if (self.canvas.setPointerCapture && e.pointerId !== undefined) {
                    self.canvas.setPointerCapture(e.pointerId);
                }
            } catch (err) {}
            self._onMouseDown(e);
        });
        this.canvas.addEventListener('mousemove', function(e) { self._onMouseMove(e); });
        // 拖动期间在 window 上兜底: 鼠标移出画布进入 DOM 覆盖层 (如片段模式左侧轨道板) 时
        // canvas 的 mousemove 不再触发, 会导致框选中断、边缘自动翻页失效。
        // mousemove 不受 setPointerCapture 影响, 因此必须在这里继续驱动。
        window.addEventListener('mousemove', function(e) {
            if (!self._mouseDown) return;
            if (e.target === self.canvas) return; // 画布内已由上面的监听处理, 避免重复
            self._onMouseMove(e);
        });
        this.canvas.addEventListener('mouseup', function(e) { self._onMouseUp(e); });
        // A drag can end outside the canvas. Finalize it globally to avoid a stale
        // selection or note-drag state affecting the next gesture.
        window.addEventListener('mouseup', function(e) { self._onMouseUp(e); });
        this.canvas.addEventListener('mouseleave', function() {
            self._clearTrackPanelTooltip();
            // 清除延音放置预览
            if (self._hoverSustainCells) {
                self._hoverSustainCells = null;
                self._fullRedrawNeeded = true;
                self.requestRender();
            }
            if (self._trackPanelHover || self._trackPanelPressed) {
                self._trackPanelHover = null;
                self._trackPanelPressed = null;
                self._fullRedrawNeeded = true;
                self.requestRender();
            }
            if (self._lyricHover) {
                self._lyricHover = null;
                self._fullRedrawNeeded = true;
                self.requestRender();
            }
        });
        this.canvas.addEventListener('wheel', function(e) { self._onWheel(e); }, { passive: false });
        this.canvas.addEventListener('contextmenu', function(e) {
            // 片段编辑模式使用独立右键菜单, 不能再触发 NBS 菜单
            if (self.segmentsEditMode) return;
            self._onContextMenu(e);
        });
        // 歌词临时轨道: 双击片段编辑文本 / 双击空白新建片段
        this.canvas.addEventListener('dblclick', function(e) {
            // 只读模式不进入歌词编辑
            if (self.isReadOnlyMode()) return;
            // 音量旋钮双击: 复位到 100%
            if (self._tryVolumeKnobDoubleClick(e)) return;
            self._onLyricLaneDblClick(e);
        });

        this.canvas.addEventListener('touchstart', function(e) { self._onTouchStart(e); }, { passive: false });
        this.canvas.addEventListener('touchmove', function(e) { self._onTouchMove(e); }, { passive: false });
        this.canvas.addEventListener('touchend', function(e) { self._onTouchEnd(e); });
        this.canvas.addEventListener('touchcancel', function(e) { self._onTouchEnd(e); });

        window.addEventListener('resize', function() {
            self._setupCanvas();
            self.render();
            // 布局可能在下一帧才稳定 (滚动条/键盘/侧栏动画), 再补一帧确保时间栏等内容完整绘制
            requestAnimationFrame(function() {
                self._setupCanvas();
                self.render();
            });
        });

        // 窗口重新获得焦点 / 从后台恢复:
        // 浏览器可能在这期间回收画布合成层或改变 devicePixelRatio, 导致后续每帧改为软件光栅化而变卡。
        // 重建一次画布 (含 DPR) 并重绘, 可恢复正常的绘制路径。
        var _resumeTimer = null;
        var refreshOnResume = function() {
            if (document.hidden) return;
            if (_resumeTimer) return;
            _resumeTimer = setTimeout(function() {
                _resumeTimer = null;
                // 刚因 resize 重建过画布: 只重绘, 避免重复重建造成闪烁
                if (performance.now() - (self._canvasRebuildAt || 0) < 150) {
                    self.render();
                    return;
                }
                self._setupCanvas();
                // 缩略 map 只依赖音符/总长/宽度, 宽度变化时 _rebuildMiniMap 会自行重建,
                // 这里不再强制标脏 (十万级工程重建一次约 300ms)
                self._segThumbCache = {};
                self.render();
            }, 80);
        };
        window.addEventListener('focus', refreshOnResume);
        document.addEventListener('visibilitychange', refreshOnResume);

        // Space+左键拖动平移 (右键平移的可靠替代, 不受浏览器手势干扰)
        window.addEventListener('keydown', function(e) {
            if (e.code === 'Space' && !e.repeat) {
                self._spaceHeld = true;
            }
        });
        window.addEventListener('keyup', function(e) {
            if (e.code === 'Space') {
                self._spaceHeld = false;
                if (self._panButton === 0) {
                    self._isPanning = false;
                    self._panButton = -1;
                    self.canvas.style.cursor = 'crosshair';
                }
            }
        });
    };

    // ============ 坐标转换 ============
    // 编辑区起点: x = currentPanelWidth, y = timelineHeight
    // 编辑区左原点: 片段模式固定为侧边板宽度, 不受 NBS 音轨栏折叠/展开影响
    // (两者混用会让片段块从错误位置开始, 被侧边板盖住)
    PianoRoll.prototype._editOriginX = function() {
        return this.segmentsEditMode ? this.getSegmentPanelWidth() : this._currentPanelWidth;
    };
    PianoRoll.prototype._editOriginY = function() { return this._cfg.timelineHeight; };

    PianoRoll.prototype._screenToTick = function(screenX) {
        return Math.floor((screenX - this._editOriginX() + this.scrollX) / (this._cfg.cellW * this._zoomX()));
    };

    PianoRoll.prototype._screenToTickNearest = function(screenX) {
        return Math.round((screenX - this._editOriginX() + this.scrollX) / (this._cfg.cellW * this._zoomX()));
    };

    PianoRoll.prototype._screenToTickFloat = function(screenX) {
        return (screenX - this._editOriginX() + this.scrollX) / (this._cfg.cellW * this._zoomX());
    };

    // 注: 歌词行坐标换算见行模型区块 (_screenToLyricLaneFloat / _lyricLaneAtY)

    // y → NBS 轨道 (layer); 落在歌词轨道行或空白处返回 -1 (歌词行不允许放音符)
    PianoRoll.prototype._screenToLayer = function(screenY) {
        if (this.segmentsEditMode) {
            return Math.floor((screenY - this._editOriginY() + this.scrollY) / (this._cfg.cellH * this._zoomY()));
        }
        var row = this._rowAt(screenY);
        if (!isFinite(row) || row < 0) return -1;
        var item = this._rowLayout().rows[row];
        if (!item || item.type !== 'track') return -1;
        return item.layer;
    };

    PianoRoll.prototype._tickToScreen = function(tick) {
        return tick * this._cfg.cellW * this._zoomX() - this.scrollX + this._editOriginX();
    };

    // NBS 轨道行号 (越界时落到首行 / 所有行之后, 便于绘制边界)
    PianoRoll.prototype._trackRowOrEdge = function(layer) {
        var row = this._rowIndexOfTrack(layer);
        if (row >= 0) return row;
        return (layer < 0) ? 0 : this._rowCount();
    };

    // 轨道行的原始基准坐标 (不含轨道排序动画偏移, 用于命中判定/DOM 定位/落点指示)
    PianoRoll.prototype._layerBaseY = function(layer) {
        return this._rowY(this._trackRowOrEdge(layer));
    };

    // 轨道排序动画: 该 NBS 轨道当前的纵向动画偏移 (无动画时为 0)
    PianoRoll.prototype._trackOffsetOf = function(layer) {
        return this._rowOffsetOf(this._trackRowOrEdge(layer));
    };

    PianoRoll.prototype._layerToScreen = function(layer) {
        // 支持浮点 layer (拖动预览时音符平滑跟随鼠标): 整数部分定位行, 小数部分按行高偏移
        var baseLayer = Math.floor(layer);
        var frac = layer - baseLayer;
        var row = this._trackRowOrEdge(baseLayer);
        return this._rowY(row) + this._rowOffsetOf(row) + frac * this._cfg.cellH * this._zoomY();
    };

    // ============ 行模型: NBS 轨道 + 歌词轨道 (交织显示) ============
    // 歌词轨道带 after 字段: 显示在第 after 条 NBS 轨道下方 (-1 = 所有轨道之上);
    // 同一 after 的多条歌词轨道按 lyricLanes 数组顺序依次堆叠。
    // 因为歌词行可以插在任意两条 NBS 轨道之间, 行号不再等于 layer:
    // 一切行号换算都必须走 _rowLayout() / _rowIndexOfTrack() / _rowIndexOfLyric()。
    PianoRoll.prototype.setLyricLanes = function(lanes) {
        // 复制成轻量对象: 入参是 state.lyricLanes 本体, 直接引用会让变化检测永远失效
        var list = [];
        if (Array.isArray(lanes)) {
            for (var s = 0; s < lanes.length; s++) {
                var src = lanes[s] || {};
                list.push({ id: src.id, name: src.name, after: src.after });
            }
        }
        // 只在真正变化时重绘, 避免 syncLyricsToRoll 每帧都触发全量重绘
        var changed = list.length !== (this.lyricLanes ? this.lyricLanes.length : 0);
        if (!changed && this.lyricLanes) {
            for (var i = 0; i < list.length; i++) {
                var a = list[i] || {}, b = this.lyricLanes[i] || {};
                if (a.id !== b.id || a.name !== b.name || a.after !== b.after) { changed = true; break; }
            }
        }
        this.lyricLanes = list;
        this._rowLayoutSig = null;
        if (changed) {
            if (this.lyricSelectedId != null) {
                var still = false;
                for (var j = 0; j < (this.lyricTicks || []).length; j++) {
                    if (this.lyricTicks[j].id === this.lyricSelectedId) { still = true; break; }
                }
                if (!still) this.lyricSelectedId = null;
            }
            this._fullRedrawNeeded = true;
            this.requestRender();
        }
    };

    PianoRoll.prototype._lyricLaneCount = function() {
        return (this.lyricLanes && this.lyricLanes.length) ? this.lyricLanes.length : 0;
    };

    // 某条歌词轨道的插入位置 (第几条 NBS 轨道下方, -1 = 最上方), 已按当前轨道数钳制
    PianoRoll.prototype._lyricAfterOf = function(lane) {
        var tc = Math.max(0, this.trackCount | 0);
        var src = this.lyricLanes ? this.lyricLanes[lane] : null;
        var a = src ? parseInt(src.after, 10) : -1;
        if (!isFinite(a) || a < -1) a = tc - 1;
        if (a > tc - 1) a = tc - 1;
        if (a < -1) a = -1;
        return a;
    };

    // 行布局 (带签名缓存): rows = [{type:'track',layer} | {type:'lyric',lane} | {type:'audio',lane}]
    //   trackRow[layer] = 行号; lyricRow[lane] = 行号; audioRow[lane] = 行号
    //   同一 after 桶内顺序: NBS 轨道行 → 歌词行 → 音频行
    PianoRoll.prototype._rowLayout = function() {
        var tc = Math.max(0, this.trackCount | 0);
        var lanes = this.lyricLanes || [];
        var alanes = this.audioLanes || [];
        var sig = tc + '|';
        for (var s = 0; s < lanes.length; s++) {
            sig += (lanes[s].id || '') + '@' + this._lyricAfterOf(s) + ',';
        }
        for (var sa = 0; sa < alanes.length; sa++) {
            sig += 'A' + (alanes[sa].id || '') + '@' + this._audioAfterOf(sa) + ',';
        }
        if (this._rowLayoutSig === sig && this._rowLayoutCache) return this._rowLayoutCache;

        var buckets = {};
        for (var i = 0; i < lanes.length; i++) {
            var a = this._lyricAfterOf(i);
            if (!buckets[a]) buckets[a] = [];
            buckets[a].push(i);
        }
        var abuckets = {};
        for (var ia = 0; ia < alanes.length; ia++) {
            var aa = this._audioAfterOf(ia);
            if (!abuckets[aa]) abuckets[aa] = [];
            abuckets[aa].push(ia);
        }
        var rows = [];
        var trackRow = [];
        var lyricRow = [];
        var audioRow = [];
        var pushBucket = function(k) {
            var arr = buckets[k];
            if (!arr) return;
            for (var j = 0; j < arr.length; j++) {
                lyricRow[arr[j]] = rows.length;
                rows.push({ type: 'lyric', lane: arr[j] });
            }
        };
        var pushAudioBucket = function(k) {
            var arr = abuckets[k];
            if (!arr) return;
            for (var j = 0; j < arr.length; j++) {
                audioRow[arr[j]] = rows.length;
                rows.push({ type: 'audio', lane: arr[j] });
            }
        };
        pushBucket(-1);
        pushAudioBucket(-1);
        for (var L = 0; L < tc; L++) {
            trackRow[L] = rows.length;
            rows.push({ type: 'track', layer: L });
            pushBucket(L);
            pushAudioBucket(L);
        }
        var layout = { rows: rows, trackRow: trackRow, lyricRow: lyricRow, audioRow: audioRow };
        this._rowLayoutSig = sig;
        this._rowLayoutCache = layout;
        return layout;
    };

    PianoRoll.prototype._rowIndexOfTrack = function(layer) {
        var r = this._rowLayout().trackRow[layer];
        return isFinite(r) ? r : -1;
    };

    PianoRoll.prototype._rowIndexOfLyric = function(lane) {
        var r = this._rowLayout().lyricRow[lane];
        return isFinite(r) ? r : -1;
    };

    // 总行数 (片段编辑模式使用自己的 lane 数)
    PianoRoll.prototype._rowCount = function() {
        if (this.segmentsEditMode) return this.SEGMENT_LANE_COUNT || 1;
        return this._rowLayout().rows.length;
    };

    // 片段轨道固定高度 (剪辑软件风格, 需要容纳音符缩略图)
    PianoRoll.prototype._segLaneH = function() { return 48; };

    // 某行的顶边 y (row 为 _rowLayout().rows 的索引, 不再等于 layer)
    PianoRoll.prototype._rowY = function(row) {
        return row * this._cfg.cellH * this._zoomY() - this.scrollY + this._editOriginY();
    };

    // 轨道排序动画: 该行的纵向动画偏移 (键为行号; 无动画时为 0)
    //   NBS 轨道行号与歌词轨道行号都来自 _rowLayout(), 两类轨道共用同一组偏移
    PianoRoll.prototype._rowOffsetOf = function(row) {
        if (!this._trackAnim || !this._trackAnim.off) return 0;
        return this._trackAnim.off[row] || 0;
    };

    // 行在屏幕上的 y (含轨道排序动画偏移)
    PianoRoll.prototype._rowScreenY = function(row) {
        return this._rowY(row) + this._rowOffsetOf(row);
    };

    // 歌词轨道行的屏幕 y (含动画偏移)
    PianoRoll.prototype._lyricRowScreenY = function(lane) {
        var row = this._rowIndexOfLyric(lane);
        if (row < 0) return this._rowY(this._rowCount());
        return this._rowScreenY(row);
    };

    // 命中 y 落在哪一行 (可能越界, 调用方自行判断)
    PianoRoll.prototype._rowAt = function(y) {
        var cellH = this._cfg.cellH * this._zoomY();
        if (!(cellH > 0)) return 0;
        return Math.floor((y - this._editOriginY() + this.scrollY) / cellH);
    };

    // 歌词轨道所在行号 (未找到返回 -1)
    PianoRoll.prototype._lyricRow = function(lane) {
        return this._rowIndexOfLyric(lane);
    };

    // y 命中的歌词轨道索引; 不是歌词行返回 -1
    PianoRoll.prototype._lyricLaneAtY = function(y) {
        if (this.segmentsEditMode) return -1;
        var row = this._rowAt(y);
        var item = this._rowLayout().rows[row];
        if (!item || item.type !== 'lyric') return -1;
        return item.lane;
    };

    // y 最接近的歌词轨道索引 (浮动值 = 该轨道索引, 用于拖动歌词块时的纵向吸附)
    PianoRoll.prototype._screenToLyricLaneFloat = function(y) {
        if (this.segmentsEditMode || this._lyricLaneCount() <= 0) return 0;
        var cellH = this._cfg.cellH * this._zoomY();
        if (!(cellH > 0)) return 0;
        var fRow = (y - this._editOriginY() + this.scrollY) / cellH;
        var layout = this._rowLayout();
        var bestLane = 0, bestDist = Infinity;
        for (var i = 0; i < layout.rows.length; i++) {
            if (layout.rows[i].type !== 'lyric') continue;
            var d = Math.abs((i + 0.5) - fRow);
            if (d < bestDist) { bestDist = d; bestLane = layout.rows[i].lane; }
        }
        return bestLane;
    };

    // 歌词轨道行的纵向显示范围 (与 NBS 轨道行同高, 块上下留少量内边距; 含动画偏移)
    PianoRoll.prototype._lyricRowRect = function(lane) {
        var cellH = this._cfg.cellH * this._zoomY();
        var pad = Math.min(3, cellH * 0.12);
        return { top: this._lyricRowScreenY(lane) + pad, h: Math.max(4, cellH - pad * 2) };
    };

    // ============ 音频轨道 (机制同歌词轨道, 行内放音频块) ============
    // audioLanes: [{ id, name, after, volume, muted }] 由 main 侧注入 (外部数据, 只读快照);
    // audioClips: [{ id, lane, tick, dur, offsetSec, bufferId, gain, name, missing }] 同为外部快照。
    // 拖拽期间直接改快照对象的 tick/lane/dur, 松手后经 onAudioClipCommit 交由外部写回 state。
    PianoRoll.prototype.setAudioLanes = function(lanes) {
        // 复制成轻量对象: 入参是 state.audioLanes 本体, 直接引用会让变化检测永远失效
        var list = [];
        if (Array.isArray(lanes)) {
            for (var s = 0; s < lanes.length; s++) {
                var src = lanes[s] || {};
                list.push({ id: src.id, name: src.name, after: src.after, volume: src.volume, muted: src.muted });
            }
        }
        // 只在真正变化时重绘, 避免每帧同步都触发全量重绘
        var changed = list.length !== (this.audioLanes ? this.audioLanes.length : 0);
        if (!changed && this.audioLanes) {
            for (var i = 0; i < list.length; i++) {
                var a = list[i] || {}, b = this.audioLanes[i] || {};
                if (a.id !== b.id || a.name !== b.name || a.after !== b.after
                    || a.volume !== b.volume || a.muted !== b.muted) { changed = true; break; }
            }
        }
        this.audioLanes = list;
        this._rowLayoutSig = null;
        if (changed) {
            if (this.audioSelectedId != null) {
                var still = false;
                for (var j = 0; j < (this.audioClips || []).length; j++) {
                    if (this.audioClips[j].id === this.audioSelectedId) { still = true; break; }
                }
                if (!still) this.audioSelectedId = null;
            }
            this._fullRedrawNeeded = true;
            this.requestRender();
        }
    };

    // 音频 buffer 表: { id: { name, buffer, duration } } — 浅存引用
    //   仅在引用整体替换时清空波形缓存; 同一对象内追加 buffer 时保留已有 key 的峰值缓存,
    //   避免每次轨道编辑 (syncAudioToRoll) 后把所有波形重算一遍
    PianoRoll.prototype.setAudioBuffers = function(map) {
        var next = map || null;
        var changed = (this.audioBuffers !== next);
        this.audioBuffers = next;
        if (changed) {
            this._audioPeaks = {};
            this._wavePeaks = {};
        }
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    PianoRoll.prototype._audioLaneCount = function() {
        return (this.audioLanes && this.audioLanes.length) ? this.audioLanes.length : 0;
    };

    // 某条音频轨道的插入位置 (第几条 NBS 轨道下方, -1 = 最上方), 已按当前轨道数钳制
    PianoRoll.prototype._audioAfterOf = function(lane) {
        var tc = Math.max(0, this.trackCount | 0);
        var src = this.audioLanes ? this.audioLanes[lane] : null;
        var a = src ? parseInt(src.after, 10) : -1;
        if (!isFinite(a) || a < -1) a = tc - 1;
        if (a > tc - 1) a = tc - 1;
        if (a < -1) a = -1;
        return a;
    };

    PianoRoll.prototype._rowIndexOfAudio = function(lane) {
        var r = this._rowLayout().audioRow[lane];
        return isFinite(r) ? r : -1;
    };

    // 音频轨道行的屏幕 y (含动画偏移)
    PianoRoll.prototype._audioRowScreenY = function(lane) {
        var row = this._rowIndexOfAudio(lane);
        if (row < 0) return this._rowY(this._rowCount());
        return this._rowScreenY(row);
    };

    // y 命中的音频轨道索引; 不是音频行返回 -1
    PianoRoll.prototype._audioLaneAtY = function(y) {
        if (this.segmentsEditMode) return -1;
        var row = this._rowAt(y);
        var item = this._rowLayout().rows[row];
        if (!item || item.type !== 'audio') return -1;
        return item.lane;
    };

    // y 最接近的音频轨道索引 (浮动值, 用于拖动音频块时的纵向吸附)
    PianoRoll.prototype._screenToAudioLaneFloat = function(y) {
        if (this.segmentsEditMode || this._audioLaneCount() <= 0) return 0;
        var cellH = this._cfg.cellH * this._zoomY();
        if (!(cellH > 0)) return 0;
        var fRow = (y - this._editOriginY() + this.scrollY) / cellH;
        var layout = this._rowLayout();
        var bestLane = 0, bestDist = Infinity;
        for (var i = 0; i < layout.rows.length; i++) {
            if (layout.rows[i].type !== 'audio') continue;
            var d = Math.abs((i + 0.5) - fRow);
            if (d < bestDist) { bestDist = d; bestLane = layout.rows[i].lane; }
        }
        return bestLane;
    };

    // 音频轨道行的纵向显示范围 (与 NBS 轨道行同高; 含动画偏移)
    PianoRoll.prototype._audioRowRect = function(lane) {
        var cellH = this._cfg.cellH * this._zoomY();
        var pad = Math.min(3, cellH * 0.12);
        return { top: this._audioRowScreenY(lane) + pad, h: Math.max(4, cellH - pad * 2) };
    };

    // 音频片段的时长 (tick, 恒 >= 1)
    PianoRoll.prototype._audioClipDuration = function(clip) {
        var d = (clip && typeof clip.dur === 'number') ? Math.round(clip.dur) : 0;
        if (!isFinite(d) || d < 1) d = this.DEFAULT_AUDIOCLIP_DURATION || 4;
        return d;
    };
    PianoRoll.prototype._audioClipEndTick = function(clip) {
        return clip.tick + this._audioClipDuration(clip);
    };

    // 音频片段的实际时长 (秒): dur 个 tick 按 1 tick = 1000/tempo ms 换算 (与播放步进一致)
    PianoRoll.prototype._audioClipSeconds = function(clip) {
        var st = (window.WebNBS && window.WebNBS.state) || {};
        var tempo = parseFloat(st.tempo);
        if (!isFinite(tempo) || tempo <= 0) tempo = 20;
        return this._audioClipDuration(clip) / tempo;
    };

    PianoRoll.prototype._findAudioById = function(id) {
        for (var i = 0; i < (this.audioClips || []).length; i++) {
            if (this.audioClips[i].id === id) return this.audioClips[i];
        }
        return null;
    };

    PianoRoll.prototype._setAudioSelected = function(id) {
        if (this.audioSelectedId === id) return;
        this.audioSelectedId = id;
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 命中测试: 返回 { clip, zone, lane } ; zone = 'left' | 'right' | 'move'
    //   只在音频轨道行内命中; lane 为音频轨道索引
    PianoRoll.prototype._hitAudioClip = function(x, y) {
        var lane = this._audioLaneAtY(y);
        if (lane < 0) return null;
        var cellH = this._cfg.cellH * this._zoomY();
        var edge = Math.min(7, cellH / 3);
        for (var i = (this.audioClips || []).length - 1; i >= 0; i--) {
            var clip = this.audioClips[i];
            if ((clip.lane || 0) !== lane) continue;
            var x0 = this._tickToScreen(clip.tick);
            var x1 = this._tickToScreen(this._audioClipEndTick(clip));
            if (x1 - x0 < 2) x1 = x0 + 2;
            if (x < x0 || x > x1) continue;
            var zone = 'move';
            if (x1 - x0 > edge * 2.2) {
                if (x - x0 <= edge) zone = 'left';
                else if (x1 - x <= edge) zone = 'right';
            }
            return { clip: clip, zone: zone, lane: lane };
        }
        return null;
    };

    // 开始拖拽: 记录原始位置/时长, 直接改快照数据 (松手后由外部提交)
    PianoRoll.prototype._beginAudioDrag = function(hit, x, y) {
        var clip = hit.clip;
        this._audioDrag = {
            id: clip.id,
            mode: hit.zone,
            startX: x,
            startY: y,
            origTick: clip.tick,
            origLane: clip.lane || 0,
            origDur: this._audioClipDuration(clip),
            origEnd: this._audioClipEndTick(clip),
            moved: false,
            _startNotified: false
        };
        this._setAudioSelected(clip.id);
    };

    // 拖拽计算: move 改 tick/lane (tick 取整吸附); right 改 dur; left 同时改 tick 与 dur (终点保持)
    PianoRoll.prototype._applyAudioDrag = function(x, y) {
        var d = this._audioDrag;
        if (!d) return false;
        var clip = this._findAudioById(d.id);
        if (!clip) { this._audioDrag = null; return false; }
        var cellW = this._cfg.cellW * this._zoomX();
        if (!(cellW > 0)) return false;
        var dispTick = Math.round((x - d.startX) / cellW);

        if (d.mode === 'move') {
            var pointerTick = this._screenToTickFloat(x);
            var grabTickOffset = this._screenToTickFloat(d.startX) - d.origTick;
            var tTick = Math.max(0, Math.round(pointerTick - grabTickOffset));
            var laneMax = Math.max(0, this._audioLaneCount() - 1);
            var grabLaneOffset = this._screenToAudioLaneFloat(d.startY) - d.origLane;
            var tLane = Math.max(0, Math.min(laneMax, Math.round(this._screenToAudioLaneFloat(y) - grabLaneOffset)));
            clip.tick = tTick;
            clip.lane = tLane;
            d.moved = d.moved || (tTick !== d.origTick) || (tLane !== d.origLane);
        } else if (d.mode === 'right') {
            var newDur = Math.max(1, d.origDur + dispTick);
            clip.dur = newDur;
            d.moved = d.moved || (newDur !== d.origDur);
        } else if (d.mode === 'left') {
            // 起点移动, 终点保持不变 (origEnd), dur 恒 >= 1
            var newTick = Math.max(0, d.origTick + dispTick);
            if (newTick > d.origEnd - 1) newTick = d.origEnd - 1;
            var newDur2 = d.origEnd - newTick;
            clip.tick = newTick;
            clip.dur = newDur2;
            d.moved = d.moved || (newTick !== d.origTick) || (newDur2 !== d.origDur);
        }

        // 首次移动意图: 通知外部 (pushUndo 等副作用)
        if (d.moved && !d._startNotified) {
            d._startNotified = true;
            if (this.onAudioClipDragStart) this.onAudioClipDragStart();
        }
        this._fullRedrawNeeded = true;
        this.requestRender();
        return true;
    };

    // 结束拖拽: 快照数据已改, 交由外部写回 state
    PianoRoll.prototype._endAudioDrag = function() {
        var d = this._audioDrag;
        this._audioDrag = null;
        if (!d) return;
        if (d.moved && this.onAudioClipCommit) {
            this.onAudioClipCommit(d.id, d.origTick, d.origLane, d.mode);
        }
    };

    // 触摸端: 长按音频块 → 右键菜单 (与桌面右键等价)
    PianoRoll.prototype._startAudioClipLongPress = function(clipId, clientX, clientY) {
        var self = this;
        this._cancelAudioLongPress();
        this._audioLongPressTimer = setTimeout(function() {
            self._audioLongPressTimer = null;
            self._touchMoved = true;        // 阻止 touchend 再走「轻点选中」
            self._touchMode = 'none';
            self._audioDrag = null;
            self._setAudioSelected(clipId);
            if (self.onAudioClipContextMenu) self.onAudioClipContextMenu(clipId, clientX, clientY);
        }, 550);
    };

    PianoRoll.prototype._cancelAudioLongPress = function() {
        if (this._audioLongPressTimer) {
            clearTimeout(this._audioLongPressTimer);
            this._audioLongPressTimer = null;
        }
    };

    // 波形峰值缓存 (key = clip.id): 取 buffer 通道数据, 按 offsetSec + dur 秒窗口聚合 min/max 柱
    //   bars: 聚合柱数 (由绘制宽度决定; 柱数越多形状越贴近真实波形)
    //   计算失败 (无 buffer / 异常) 静默降级返回 null
    PianoRoll.prototype._computeAudioPeaks = function(clip, bars) {
        try {
            var entry = this.audioBuffers ? this.audioBuffers[clip.bufferId] : null;
            var buffer = entry && entry.buffer;
            if (!buffer || !buffer.getChannelData || !(buffer.length > 0)) return null;
            var durSec = this._audioClipSeconds(clip);
            if (!(durSec > 0)) return null;
            var sr = buffer.sampleRate || 44100;
            // 采样区间严格按 clip 的 offsetSec 与 dur (tick → 秒) 换算, 并 clamp 到 buffer 范围
            var offsetSec = (typeof clip.offsetSec === 'number' && isFinite(clip.offsetSec)) ? clip.offsetSec : 0;
            var startS = Math.floor(offsetSec * sr);
            var endS = Math.floor((offsetSec + durSec) * sr);
            if (startS < 0) startS = 0;
            if (startS > buffer.length - 2) return null;
            if (endS > buffer.length) endS = buffer.length;
            if (endS - startS < 2) return null;
            // 立体声: 两声道一起取极值 (只用左声道时, 右声道独有内容会显示成空白)
            var dataL = buffer.getChannelData(0);
            var dataR = (buffer.numberOfChannels > 1) ? buffer.getChannelData(1) : null;
            bars = Math.max(4, Math.min(4000, Math.round(bars) || 60));
            var step = (endS - startS) / bars;
            // 抽样聚合: 每根柱最多采样 160 个点。
            // 若逐样本扫描, 几分钟的音频会有上千万次比较, 播放开始首次绘制波形时
            // 会阻塞主线程数百毫秒 (用户感知为「开头卡」)。抽样后成本与音频长度无关。
            var SAMPLES_PER_BAR = 160;
            var peaks = [];
            var maxAbs = 0;
            for (var b = 0; b < bars; b++) {
                var s0 = startS + Math.floor(b * step);
                var s1 = startS + Math.floor((b + 1) * step);
                if (s1 <= s0) s1 = s0 + 1;
                if (s1 > endS) s1 = endS;
                var span = s1 - s0;
                var stride = Math.max(1, Math.floor(span / SAMPLES_PER_BAR));
                var mn = 1, mx = -1;
                for (var si = s0; si < s1; si += stride) {
                    var v = dataL[si];
                    if (v < mn) mn = v;
                    if (v > mx) mx = v;
                    if (dataR) {
                        var vr = dataR[si];
                        if (vr < mn) mn = vr;
                        if (vr > mx) mx = vr;
                    }
                }
                // 补采本柱最后一个样本, 避免峰值恰好落在步长间隙
                if (s1 - 1 >= s0) {
                    var lv = dataL[s1 - 1];
                    if (lv < mn) mn = lv;
                    if (lv > mx) mx = lv;
                    if (dataR) {
                        var rv = dataR[s1 - 1];
                        if (rv < mn) mn = rv;
                        if (rv > mx) mx = rv;
                    }
                }
                if (mn > mx) { mn = 0; mx = 0; }
                peaks.push({ min: mn, max: mx });
                if (mx > maxAbs) maxAbs = mx;
                if (-mn > maxAbs) maxAbs = -mn;
            }
            // 窗口内最大绝对峰值: 绘制时按此归一化, 让低响度音频的波形也能看清形状
            peaks.maxAbs = maxAbs;
            return peaks;
        } catch (e) {
            return null;
        }
    };

    // 取波形缓存 (带签名防陈旧; 计算失败缓存 null 避免每帧重试)
    //   签名必须包含 clip.id + bufferId + offsetSec + dur + tempo:
    //   裁剪/分割后 offset/dur 变化、或改速度 (tick→秒换算变化) 都要立即重算
    //   bars 单独比对: 不同显示宽度需要不同柱数, 避免拿到低分辨率缓存
    PianoRoll.prototype._getAudioPeaks = function(clip, bars) {
        bars = Math.max(4, Math.min(4000, Math.round(bars) || 60));
        var st = (window.WebNBS && window.WebNBS.state) || {};
        var tempo = parseFloat(st.tempo);
        if (!isFinite(tempo) || tempo <= 0) tempo = 20;
        var sig = (clip.id || '') + '@' + (clip.bufferId || '') + '@'
            + (clip.offsetSec || 0) + '@' + this._audioClipDuration(clip) + '@' + tempo;
        var entry = this._audioPeaks[clip.id];
        if (entry && entry.sig === sig && entry.bars === bars) return entry.peaks;
        // 播放中限制聚合柱数: 波形略粗但绝不会整段空白
        // (旧实现播放时直接返回 null 等异步结果, 用户看着「没有波形」)
        var playing = !!(window.WebNBS && window.WebNBS.state && window.WebNBS.state.isPlaying);
        if (playing && bars > 800) {
            bars = 800;
            if (entry && entry.sig === sig && entry.bars === bars) return entry.peaks;
        }
        var peaks = this._computeAudioPeaks(clip, bars);
        this._audioPeaks[clip.id] = { sig: sig, bars: bars, peaks: peaks };
        return peaks;
    };

    // 从 AudioBuffer 生成可持久化的波形概览 (随工程一起保存)
    //   返回 { dur: 音频总时长(秒), data: [min0,max0,min1,max1,...] } (0~255 量化)
    //   目的: 音频缓冲丢失 (刷新/换设备/file:// 无 IndexedDB/旧工程) 时仍能画出真实波形
    PianoRoll.prototype.buildClipWaveData = function(buffer, n) {
        try {
            if (!buffer || !buffer.getChannelData || !(buffer.length > 0)) return null;
            n = Math.max(120, Math.min(2000, n || 800));
            var dataL = buffer.getChannelData(0);
            var dataR = (buffer.numberOfChannels > 1) ? buffer.getChannelData(1) : null;
            var total = buffer.length;
            var step = total / n;
            var out = new Array(n * 2);
            for (var b = 0; b < n; b++) {
                var s0 = Math.floor(b * step);
                var s1 = Math.floor((b + 1) * step);
                if (s1 <= s0) s1 = s0 + 1;
                if (s1 > total) s1 = total;
                var stride = Math.max(1, Math.floor((s1 - s0) / 120));
                var mn = 1, mx = -1;
                for (var i = s0; i < s1; i += stride) {
                    var v = dataL[i];
                    if (v < mn) mn = v;
                    if (v > mx) mx = v;
                    if (dataR) {
                        var vr = dataR[i];
                        if (vr < mn) mn = vr;
                        if (vr > mx) mx = vr;
                    }
                }
                if (mn > mx) { mn = 0; mx = 0; }
                out[b * 2] = Math.round((Math.max(-1, mn) + 1) * 127.5);
                out[b * 2 + 1] = Math.round((Math.max(-1, mx) + 1) * 127.5);
            }
            return { dur: buffer.duration || 0, data: out };
        } catch (e) {
            return null;
        }
    };

    // 用持久化的波形概览 (clip.wave) 生成峰值柱: buffer 不可用时的兜底
    //   clip.wave.data 描述整段音频, 按 clip 的 offsetSec/dur 截取对应窗口再重采样到 bars
    PianoRoll.prototype._peaksFromWaveData = function(clip, bars) {
        var w = clip && clip.wave;
        if (!w || !w.data || !(w.data.length >= 4) || !(w.dur > 0)) return null;
        var totalN = Math.floor(w.data.length / 2);
        var durSec = this._audioClipSeconds(clip);
        if (!(durSec > 0)) return null;
        bars = Math.max(4, Math.min(2000, Math.round(bars) || 60));
        // 缓存: 缺失音频时每帧都要用概览重采样, 不缓存会持续吃 CPU
        var st = (window.WebNBS && window.WebNBS.state) || {};
        var tempo = parseFloat(st.tempo);
        if (!isFinite(tempo) || tempo <= 0) tempo = 20;
        var key = bars + '|' + (clip.offsetSec || 0) + '|' + this._audioClipDuration(clip)
            + '|' + tempo + '|' + totalN;
        var cache = this._wavePeaks || (this._wavePeaks = {});
        var hit = cache[clip.id];
        if (hit && hit.key === key) return hit.peaks;
        var off = (typeof clip.offsetSec === 'number' && isFinite(clip.offsetSec)) ? clip.offsetSec : 0;
        var t0 = Math.max(0, Math.min(1, off / w.dur));
        var t1 = Math.max(t0, Math.min(1, (off + durSec) / w.dur));
        var i0 = Math.floor(t0 * totalN);
        var i1 = Math.ceil(t1 * totalN);
        if (i1 <= i0) i1 = i0 + 1;
        if (i1 > totalN) i1 = totalN;
        var count = i1 - i0;
        bars = Math.max(4, Math.min(4000, Math.round(bars) || 60));
        var out = new Array(bars);
        var maxAbs = 0;
        for (var b = 0; b < bars; b++) {
            var a = i0 + Math.floor(b * count / bars);
            var z = i0 + Math.floor((b + 1) * count / bars);
            if (z <= a) z = a + 1;
            if (z > totalN) z = totalN;
            var mn = 1, mx = -1;
            for (var i = a; i < z; i++) {
                var vmin = w.data[i * 2] / 127.5 - 1;
                var vmax = w.data[i * 2 + 1] / 127.5 - 1;
                if (vmin < mn) mn = vmin;
                if (vmax > mx) mx = vmax;
            }
            if (mn > mx) { mn = 0; mx = 0; }
            out[b] = { min: mn, max: mx };
            if (mx > maxAbs) maxAbs = mx;
            if (-mn > maxAbs) maxAbs = -mn;
        }
        out.maxAbs = maxAbs;
        cache[clip.id] = { key: key, peaks: out };
        return out;
    };

    // 音频块波形绘制 (NBS 音频轨与片段模式音频同步块共用)
    //   x0/wpx: 块的水平屏幕区间; top/h: 波形可用的纵向区间 (块内)
    //   参考「导出曲谱」弹窗的画法: 按列取 min/max 填充
    //   振幅按本窗口最大峰值归一化 + pow(0.8) 感知压缩: 低响度音频也能看清起伏
    PianoRoll.prototype._drawClipWaveform = function(ctx, clip, x0, wpx, top, h) {
        var padX = 2;
        var waveW = wpx - padX * 2;
        if (waveW < 4 || h < 2) return;
        // 约 1.5px 一根柱: 波形更细腻, 同时把绘制次数减半
        var bars = Math.max(6, Math.min(2000, Math.round(waveW / 1.5)));
        var peaks = this._getAudioPeaks(clip, bars);
        if (!peaks || !peaks.length) {
            // buffer 不可用 (音频缺失/刷新后未解码) → 用随工程保存的波形概览兜底
            peaks = this._peaksFromWaveData(clip, bars);
            if (!peaks || !peaks.length) return;
        }
        var midY = top + h / 2;
        var halfH = Math.max(1, h / 2) * 0.92;   // 上下留一点空隙, 波形不会顶到块边
        var bw = waveW / peaks.length;
        // 柱宽跟随柱间距 (+0.4 防亚像素缝隙, 宽块上不会出现梳齿状空隙)
        var barW = Math.max(1, bw + 0.4);
        // 归一化: 窗口内最大峰值映射到满幅; 极静音窗口 (峰值过小) 不放大, 以免画成满幅噪声
        var maxAbs = peaks.maxAbs || 0;
        var norm = (maxAbs > 0.04) ? (1 / maxAbs) : 1;
        var waveX0 = x0 + padX;
        // 只绘制视口内的柱: 长音频的宽块可能有上百根柱不可见
        var visW = this.displayWidth || 4000;
        var bwSafe = Math.max(0.5, bw);
        var i0 = Math.max(0, Math.floor((0 - waveX0) / bwSafe) - 1);
        var i1 = Math.min(peaks.length, Math.ceil((visW - waveX0) / bwSafe) + 1);
        // 单条路径批量填充: 比逐柱 fillRect 少大量调用开销, 且半透明不会叠加变色
        ctx.fillStyle = 'rgba(198,232,248,0.92)';
        ctx.beginPath();
        for (var p = i0; p < i1; p++) {
            var pk = peaks[p];
            var up = halfH * Math.pow(Math.max(0, pk.max) * norm, 0.8);
            var dn = halfH * Math.pow(Math.max(0, -pk.min) * norm, 0.8);
            if (up > halfH) up = halfH;
            if (dn > halfH) dn = halfH;
            var bx = waveX0 + p * bw;
            // 静音处保留 1px 中线, 块内不会出现断裂空白
            var y0 = midY - Math.max(0.5, up);
            var y1 = midY + Math.max(0.5, dn);
            ctx.rect(bx, y0, barW, Math.max(1, y1 - y0));
        }
        ctx.fill();
    };

    // ============ 片段编辑模式 (剪映/AE 风格的整曲片段剪辑) ============
    PianoRoll.prototype.setSegmentsEditMode = function(on) {
        on = !!on;
        if (this.segmentsEditMode === on) return;
        this.segmentsEditMode = on;
        if (on) {
            // 音轨栏若还在折叠动画中, 先立即收尾, 保证快照到的是稳定宽度
            if (this._panelAnimating) {
                this._panelAnimating = false;
                if (this._panelTargetWidth !== undefined && this._panelTargetWidth !== null) {
                    this._currentPanelWidth = this._panelTargetWidth;
                }
            }
            // 片段模式使用独立的左侧宽度 (侧边板 120px)
            this._segPrevPanelWidth = this._currentPanelWidth;
            this._currentPanelWidth = this.getSegmentPanelWidth();
            // 切换模式保留各自视图: 暂存 NBS 的滚动位置, 恢复上次片段模式的滚动位置
            this._viewSnapNbs = { scrollX: this.scrollX, scrollY: this.scrollY };
            if (!this._viewSnapSeg) this._viewSnapSeg = { scrollX: 0, segScrollY: 0 };
            this._segScrollY = this._viewSnapSeg.segScrollY || 0;
            this._segKeyDirty = true;
            this.initSegmentZoomDefault(true);
            // initSegmentZoomDefault 会 clamp scrollX, 之后恢复片段视图位置
            this.scrollX = this._viewSnapSeg.scrollX || 0;
            this._segClampScroll();
            this._clampScrollX();
            this._segBindEvents();
            // 应用片段模式的时间栏位置设置 (默认底部)
            var segPos = 'bottom';
            try {
                var sp = localStorage.getItem('timeline_pos_segment');
                if (sp === 'top' || sp === 'bottom') segPos = sp;
            } catch (e) {}
            this.setTimelinePosition(segPos);
        } else {
            this._segDrag = null;
            this._segLyricDrag = null;
            this._segLyricSelectedId = null;
            this._segHover = null;
            this.segmentSelectedIds = [];
            this.segmentSelectedId = null;
            this._segmentPreview = null;
            this._segMarquee = null;
            this._segPointerActive = false;
            this._segSeekDrag = false;
            if (this._segPrevPanelWidth) {
                this._currentPanelWidth = this._segPrevPanelWidth;
                this._segPrevPanelWidth = null;
            }
            // 暂存片段视图, 并恢复进入片段模式前的 NBS 视图位置
            this._viewSnapSeg = { scrollX: this.scrollX, segScrollY: this._segScrollY || 0 };
            if (this._viewSnapNbs) {
                this.scrollX = this._viewSnapNbs.scrollX || 0;
                this.scrollY = this._viewSnapNbs.scrollY || 0;
            }
            this._clampScrollX();
            this.canvas.style.cursor = 'crosshair';
            // 恢复 NBS 模式的时间栏位置设置 (默认顶部)
            var nbsPos = 'top';
            try {
                var np = localStorage.getItem('timeline_pos_nbs');
                if (np === 'top' || np === 'bottom') nbsPos = np;
            } catch (e) {}
            this.setTimelinePosition(nbsPos);
        }
        this._applyLyricsLaneHeight();
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 片段模式专用事件 (右键菜单 / 双击跳转), 只绑定一次
    PianoRoll.prototype._segBindEvents = function() {
        if (this._segEventsBound) return;
        this._segEventsBound = true;
        var self = this;
        this.canvas.addEventListener('contextmenu', function(ev) {
            if (!self.segmentsEditMode) return;
            ev.preventDefault();
            // 长按打开全屏后, 浏览器补发的右键菜单事件直接忽略
            if (self._segLongPressFired && Date.now() - self._segLongPressAt < 800) return;
            var rect = self.canvas.getBoundingClientRect();
            var x = ev.clientX - rect.left;
            var y = ev.clientY - rect.top;
            // 时间栏 (进度条/刻度区) 右键: 与 NBS 模式共用同一套「区间 + 播放跟随」菜单
            var tlRect = self._timelineRect();
            if (y >= tlRect.top && y <= tlRect.bottom) {
                if (x < self.getSegmentPanelWidth()) return;
                var tlTick = Math.max(0, Math.round(self._screenToTick(x)));
                if (self.onTimelineContextMenu) self.onTimelineContextMenu(ev.clientX, ev.clientY, tlTick);
                return;
            }
            if (y < self.getSegmentAreaTop()) return;
            var hit = self._segHitTest(x, y);
            // 歌词块右键: 不当作片段处理 (交给歌词自己的编辑入口)
            if (!hit || !hit.seg) return;
            var ids = self.segmentSelectedIds || [];
            if (ids.indexOf(hit.seg.id) < 0) {
                self.segmentSelectedIds = [hit.seg.id];
                self.segmentSelectedId = hit.seg.id;
                self._fullRedrawNeeded = true;
                self.requestRender();
            }
            if (typeof self.onSegmentContextMenu === 'function') {
                self.onSegmentContextMenu(hit.seg.id, ev.clientX, ev.clientY);
            }
        });
        this.canvas.addEventListener('dblclick', function(ev) {
            if (!self.segmentsEditMode) return;
            // 触屏长按已打开全屏: 忽略紧随其后的双击事件
            if (self._segLongPressFired && Date.now() - self._segLongPressAt < 800) return;
            var rect = self.canvas.getBoundingClientRect();
            var x = ev.clientX - rect.left;
            var y = ev.clientY - rect.top;
            var hit = self._segHitTest(x, y);
            if (hit && hit.type === 'seg-lyric') {
                // 双击歌词块: 进入文本编辑 (与 NBS 模式一致)
                self._segOpenLyricEditor(hit.clip.id, ev.clientX, ev.clientY);
                return;
            }
            if (hit && hit.seg && typeof self.onSegmentOpen === 'function') self.onSegmentOpen(hit.seg);
        });
    };

    // 同步片段列表 (main.js 传入同一数组引用, 保证拖动/编辑后立即反映)
    PianoRoll.prototype.setSegments = function(list) {
        this.segments = Array.isArray(list) ? list : [];
        // 片段数据变了, 缩略图缓存全部失效
        this._segThumbCache = {};
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // ============ 片段编辑模式: 独立多轨时间线 (剪映风格) ============
    PianoRoll.prototype.setSegmentLanes = function(list) {
        this.segmentLanes = Array.isArray(list) ? list : [];
        this._segClampScroll();
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    PianoRoll.prototype.getSegmentPanelWidth = function() { return 120; };

    // 画布内片段工具栏的顶边 (与 CSS/DOM 定位共用同一算法, 避免重叠)
    PianoRoll.prototype.getSegmentToolbarTop = function() {
        // 时间栏在顶部时贴在时间栏下方; 在底部时贴画布顶边。
        // 画布本身已位于 DOM 顶部工具栏之下, 无需再预留 64px, 否则顶栏与画版间出现大片空位
        return this._editAreaTop() + 6;
    };
    PianoRoll.prototype.getSegmentToolbarHeight = function() { return 34; };

    // 片段绘画区顶边 = 工具栏底部 + 间距
    PianoRoll.prototype.getSegmentAreaTop = function() {
        return this.getSegmentToolbarTop() + this.getSegmentToolbarHeight() + 10;
    };

    PianoRoll.prototype.getSegmentScrollY = function() { return this._segScrollY || 0; };

    PianoRoll.prototype._segTotalHeight = function() {
        var lanes = this.segmentLanes || [];
        var total = 0;
        for (var i = 0; i < lanes.length; i++) total += lanes[i].height;
        return total;
    };

    PianoRoll.prototype._segClampScroll = function() {
        // 可视高度 = 片段绘画区上下边界之差 (底部布局需扣掉时间栏)
        var areaH = Math.max(0, this._editAreaBottom() - this.getSegmentAreaTop());
        var max = Math.max(0, this._segTotalHeight() - areaH + 16);
        if (!isFinite(this._segScrollY)) this._segScrollY = 0;
        this._segScrollY = Math.max(0, Math.min(max, this._segScrollY));
    };

    // 修改纵向滚动位置并通知外部 (DOM 侧边板需要跟着滚动重排)
    PianoRoll.prototype._setSegmentScrollY = function(v) {
        var old = this._segScrollY || 0;
        this._segScrollY = v;
        this._segClampScroll();
        if (this._segScrollY !== old && typeof this.onSegmentScroll === 'function') {
            this.onSegmentScroll(this._segScrollY);
        }
    };

    PianoRoll.prototype.getSegmentLaneTop = function(i) {
        var y = this.getSegmentAreaTop() - (this._segScrollY || 0);
        var lanes = this.segmentLanes || [];
        for (var k = 0; k < i && k < lanes.length; k++) y += lanes[k].height;
        return y;
    };

    PianoRoll.prototype.getSegmentLaneRelTop = function(i) {
        return this.getSegmentLaneTop(i) - this.getSegmentAreaTop();
    };

    PianoRoll.prototype.segmentLaneAtY = function(y) {
        var lanes = this.segmentLanes || [];
        if (!lanes.length) return 0;
        var yy = y - this.getSegmentAreaTop() + (this._segScrollY || 0);
        var acc = 0;
        for (var i = 0; i < lanes.length; i++) {
            if (yy < acc + lanes[i].height) return i;
            acc += lanes[i].height;
        }
        return lanes.length - 1;
    };

    // 片段绘制/命中顺序: lane 升序 → 同 lane 内 start 升序 → start 相同按 id 升序。
    // 返回排序副本, 不修改 this.segments 自身顺序; 末尾元素即最上层片段。
    PianoRoll.prototype._segRenderOrder = function() {
        var list = (this.segments || []).slice();
        list.sort(function(a, b) {
            var la = isFinite(a.lane) ? a.lane : 0;
            var lb = isFinite(b.lane) ? b.lane : 0;
            if (la !== lb) return la - lb;
            if (a.start !== b.start) return a.start - b.start;
            return (isFinite(a.id) ? a.id : 0) - (isFinite(b.id) ? b.id : 0);
        });
        return list;
    };

    // 命中测试: 返回 { seg, zone:'left'|'right'|'body' } 或 { type:'seg-lyric', clip, zone }
    // 按绘制顺序反向遍历 (从最上层开始), 同轨重叠时优先命中后绘制的片段
    PianoRoll.prototype._segHitTest = function(x, y) {
        if (y < this.getSegmentAreaTop()) return null;
        var pw = this.getSegmentPanelWidth();
        if (x < pw) return null;
        var lanes = this.segmentLanes || [];
        var lane = this.segmentLaneAtY(y);
        if (!lanes[lane]) return null;
        var lt = this.getSegmentLaneTop(lane);
        var lh = lanes[lane].height;
        if (y < lt + 4 || y > lt + lh - 4) return null;
        // 歌词特殊轨道: 允许命中/编辑歌词块 (音频特殊轨道保持只读)
        var sp = lanes[lane].special;
        if (sp && sp.kind === 'lyric') {
            return this._segHitLyricClip(x, sp);
        }
        if (sp && sp.kind === 'audio') return null;
        var list = this._segRenderOrder();
        var edge = 7;
        for (var i = list.length - 1; i >= 0; i--) {
            var s = list[i];
            if (s.lane !== lane) continue;
            var x0 = this._tickToScreen(s.start);
            var x1 = this._tickToScreen(s.end);
            if (x < x0 - edge || x > x1 + edge) continue;
            var zone = 'body';
            if (x <= x0 + edge) zone = 'left';
            else if (x >= x1 - edge) zone = 'right';
            return { type: 'seg', seg: s, zone: zone, x0: x0, x1: x1 };
        }
        return null;
    };

    // 歌词特殊轨道命中: 用 _tickToScreen 与歌词轨道索引反查 state.lyrics 中的块
    PianoRoll.prototype._segHitLyricClip = function(x, sp) {
        var st = (window.WebNBS && window.WebNBS.state) || null;
        if (!st) return null;
        var srcLanes = st.lyricLanes || [];
        var laneIndex = -1;
        for (var i = 0; i < srcLanes.length; i++) {
            if (srcLanes[i] && srcLanes[i].id === sp.laneId) { laneIndex = i; break; }
        }
        if (laneIndex < 0) return null;
        var cellWpx = this._cfg.cellW * this._zoomX();
        var edge = 6;
        var lyrics = st.lyrics || [];
        for (var j = lyrics.length - 1; j >= 0; j--) {
            var c = lyrics[j];
            if (!c || (c.lane || 0) !== laneIndex) continue;
            var dur = (typeof c.duration === 'number' && isFinite(c.duration) && c.duration >= 1)
                ? Math.round(c.duration) : 4;
            var x0 = this._tickToScreen(c.tick);
            var x1 = x0 + Math.max(3, cellWpx * dur);
            if (x < x0 - 2 || x > x1 + 2) continue;
            var zone = 'move';
            if (x1 - x0 > edge * 2.2) {
                if (x - x0 <= edge) zone = 'left';
                else if (x1 - x <= edge) zone = 'right';
            }
            return { type: 'seg-lyric', clip: c, zone: zone, x0: x0, x1: x1 };
        }
        return null;
    };

    // 片段模式歌词拖动: 按下时记录原始位置/时长, 拖动期间直接改 state.lyrics 实时预览
    PianoRoll.prototype._segBeginLyricDrag = function(hit, x, y) {
        var clip = hit.clip;
        var dur = (typeof clip.duration === 'number' && isFinite(clip.duration) && clip.duration >= 1)
            ? Math.round(clip.duration) : 4;
        this._segLyricDrag = {
            id: clip.id,
            mode: hit.zone,
            startX: x,
            startY: y,
            origTick: clip.tick,
            origLane: clip.lane || 0,
            origDuration: dur,
            origEnd: clip.tick + dur,
            anchorOffset: this._screenToTickFloat(x) - clip.tick,
            moved: false,
            undoPushed: false
        };
        this._segLyricSelectedId = clip.id;
        this._segHover = null;
    };

    PianoRoll.prototype._segFindLyricById = function(id) {
        var st = (window.WebNBS && window.WebNBS.state) || null;
        var lyrics = (st && st.lyrics) || [];
        for (var i = 0; i < lyrics.length; i++) {
            if (lyrics[i] && lyrics[i].id === id) return lyrics[i];
        }
        return null;
    };

    PianoRoll.prototype._segApplyLyricDrag = function(x, y) {
        var d = this._segLyricDrag;
        if (!d) return false;
        var clip = this._segFindLyricById(d.id);
        if (!clip) return false;
        if (!d.moved) {
            if (Math.abs(x - d.startX) < 2 && Math.abs(y - d.startY) < 2) return false;
            d.moved = true;
        }
        // snap 到整数 tick
        var tickNow = Math.round(this._screenToTickFloat(x));
        var newTick = clip.tick;
        var newDur = d.origDuration;
        if (d.mode === 'move') {
            newTick = Math.max(0, Math.round(this._screenToTickFloat(x) - d.anchorOffset));
        } else if (d.mode === 'right') {
            newDur = Math.max(1, tickNow - d.origTick);
        } else if (d.mode === 'left') {
            var ns = Math.max(0, Math.min(d.origEnd - 1, tickNow));
            newTick = ns;
            newDur = d.origEnd - ns;
        }
        if (newTick === clip.tick && newDur === (clip.duration || d.origDuration)) {
            this.canvas.style.cursor = (d.mode === 'move') ? 'grabbing' : 'ew-resize';
            return false;
        }
        // 首次真正改动前记录撤销点 (此时 state 尚未被修改)
        if (!d.undoPushed) {
            d.undoPushed = true;
            if (typeof this.onLyricClipDragStart === 'function') this.onLyricClipDragStart();
            else if (window.WebNBS && window.WebNBS.pushUndo) window.WebNBS.pushUndo();
        }
        // 实时预览: 直接写回 state.lyrics 中的对象
        clip.tick = newTick;
        clip.duration = newDur;
        this.canvas.style.cursor = (d.mode === 'move') ? 'grabbing' : 'ew-resize';
        this._fullRedrawNeeded = true;
        this.requestRender();
        return true;
    };

    PianoRoll.prototype._segEndLyricDrag = function() {
        var d = this._segLyricDrag;
        this._segLyricDrag = null;
        this.canvas.style.cursor = 'default';
        if (!d) return;
        if (!d.moved || !d.undoPushed) {
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }
        var N = window.WebNBS;
        if (N && typeof N.commitLyricClipDrag === 'function') {
            // 复用主侧提交: 重建索引 + 同步卷帘 + markDirty
            N.commitLyricClipDrag(d.id, d.origTick, d.origLane, d.mode);
        } else if (N) {
            if (typeof N.syncLyricsToRoll === 'function') N.syncLyricsToRoll();
            if (typeof N.markDirty === 'function') N.markDirty();
        }
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 片段模式双击歌词块: 打开与 NBS 一致的歌词文本编辑弹窗
    PianoRoll.prototype._segOpenLyricEditor = function(clipId, clientX, clientY) {
        var N = window.WebNBS;
        if (N && typeof N.showLyricEditorPop === 'function') {
            N.showLyricEditorPop(clipId, clientX, clientY);
            return;
        }
        var clip = this._segFindLyricById(clipId);
        if (!clip || !N || typeof N.showAppPrompt !== 'function') return;
        var self = this;
        N.showAppPrompt('歌词', clip.text || '', { title: '歌词' }).then(function(val) {
            if (val === null || val === undefined) return;
            var v = String(val).trim();
            if (!v) return;
            if (N.pushUndo) N.pushUndo();
            clip.text = v;
            if (typeof N.syncLyricsToRoll === 'function') N.syncLyricsToRoll();
            if (typeof N.markDirty === 'function') N.markDirty();
            self._fullRedrawNeeded = true;
            self.requestRender();
        });
    };

    PianoRoll.prototype._segSnapTick = function(tick, segId) {
        var cands = [0];
        var ph = this.playheadTick;
        if (ph !== null && ph !== undefined && isFinite(ph)) cands.push(Math.round(ph));
        var list = this.segments || [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === segId) continue;
            cands.push(list[i].start, list[i].end);
        }
        var best = tick, bestD = 3.5;
        for (var c = 0; c < cands.length; c++) {
            var d = Math.abs(cands[c] - tick);
            if (d < bestD) { bestD = d; best = cands[c]; }
        }
        return Math.round(best);
    };

    PianoRoll.prototype._segRoundRect = function(ctx, x, y, w, h, r) {
        r = Math.min(r, Math.max(1, Math.min(w, h) / 2));
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    };

    // 片段内部的音符缩略地图。
    // 逐音符绘制会伴随大量 fillStyle/globalAlpha 状态切换, 每帧重画是滚轮/缩放卡顿的主因,
    // 因此先画到离屏 canvas 缓存, 每帧只做一次 drawImage。
    // 双层缓存:
    //   overview = 整段概览图, 缩放/拖动中直接按比例拉伸, 内容与比例始终正确, 一帧一次 drawImage;
    //   slice    = 视口切片 1:1 高清图, 停手后分帧重建, 保证静止时清晰。
    // 概览图宽度量化到 2 的幂 (64~2048 设备像素), 既不会超过画布尺寸上限, 也不会随缩放每帧重建。
    PianoRoll.prototype._segDrawThumb = function(ctx, seg, x0, x1, top, hh, allowStale) {
        var arr = seg.notes || [];
        if (!arr.length) return;
        var fullW = x1 - x0;
        // 极窄片段 (最小缩放) 也保留预览: 只要宽度 >= 1px 就绘制, 避免整段空白
        if (fullW < 1 || hh < 4) return;
        var clipL = Math.max(x0, this.getSegmentPanelWidth());
        var clipR = Math.min(x1, this.displayWidth);
        if (clipR - clipL < 1) return;
        var dw = Math.max(1, Math.round(clipR - clipL));
        var dh = Math.max(1, Math.round(hh));
        var shift = Math.max(0, clipL - x0);   // 切片左侧被裁掉的 CSS 像素
        var dpr = Math.min(window.devicePixelRatio || 1, 2);

        var cache = this._segThumbCache || (this._segThumbCache = {});
        var entry = cache[seg.id];
        if (!entry || entry.v !== 2) {
            entry = cache[seg.id] = { v: 2, overview: null, overviewKey: '', slice: null, sliceKey: '' };
        }
        var baseKey = (this.segmentPreviewMode || 'track')
            + '|' + seg.start + '-' + seg.end
            + '|' + this._segKeyMin + '|' + this._segKeyMax + '|' + arr.length
            + '|dpr' + dpr + '|h' + dh;

        // ---- 整段概览图: 缩放过程中的拉伸源 ----
        var ovW = this._segOverviewWidth(Math.round(fullW * dpr));
        var ovKey = baseKey + '|ow' + ovW;
        if (entry.overviewKey !== ovKey && (!allowStale || !entry.overview)) {
            var oc = entry.overview || document.createElement('canvas');
            oc.width = ovW;
            oc.height = Math.max(1, Math.round(dh * dpr));
            var octx = oc.getContext('2d');
            octx.setTransform(1, 0, 0, 1, 0, 0);
            octx.clearRect(0, 0, oc.width, oc.height);
            octx.imageSmoothingEnabled = false;
            this._paintSegThumb(octx, seg, ovW, dh, dpr, 0, ovW);
            entry.overview = oc;
            entry.overviewKey = ovKey;
        }

        var prevSmooth = ctx.imageSmoothingEnabled;
        var ovSx = (shift / fullW) * entry.overview.width;
        var ovSw = (dw / fullW) * entry.overview.width;

        // 连续缩放/拖动: 只拉伸整段概览图, 不做任何画布重建, 保证跟手
        if (allowStale) {
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(entry.overview, ovSx, 0, ovSw, entry.overview.height,
                Math.round(clipL), Math.round(top), dw, dh);
            ctx.imageSmoothingEnabled = prevSmooth;
            return;
        }

        // ---- 视口切片: 静止时的 1:1 高清图 ----
        var sliceKey = baseKey + '|w' + dw + '|s' + Math.round(shift);
        var sliceOk = !!entry.slice && entry.sliceKey === sliceKey;
        if (!sliceOk && this._segSliceBudget > 0) {
            this._segSliceBudget--;
            var sc = entry.slice || document.createElement('canvas');
            sc.width = Math.max(1, Math.round(dw * dpr));
            sc.height = Math.max(1, Math.round(dh * dpr));
            var sctx = sc.getContext('2d');
            sctx.setTransform(1, 0, 0, 1, 0, 0);
            sctx.clearRect(0, 0, sc.width, sc.height);
            sctx.imageSmoothingEnabled = false;
            this._paintSegThumb(sctx, seg, Math.round(fullW * dpr), dh, dpr,
                Math.round(shift * dpr), Math.round(dw * dpr));
            entry.slice = sc;
            entry.sliceKey = sliceKey;
            sliceOk = true;
        }
        if (sliceOk) {
            // 精确 1:1 贴图关闭插值, 避免半透明晕边
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(entry.slice, Math.round(clipL), Math.round(top), dw, dh);
        } else {
            // 本帧切片预算用完 (滚动中): 用概览图过渡, 画面内容与比例仍然正确
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(entry.overview, ovSx, 0, ovSw, entry.overview.height,
                Math.round(clipL), Math.round(top), dw, dh);
        }
        ctx.imageSmoothingEnabled = prevSmooth;
    };

    // 整段概览图宽度: 量化到 2 的幂, 上限 2048 设备像素
    PianoRoll.prototype._segOverviewWidth = function (devW) {
        var w = Math.max(1, devW);
        if (w <= 64) return 64;
        var p = 64;
        while (p < w && p < 2048) p *= 2;
        return p;
    };

    // 缩略图实际绘制: 坐标以设备像素为单位, 原点 0,0
    // targetDevW 是整段映射到的设备像素宽度, shiftDev/thumbDevW 描述本次实际绘制的区间
    PianoRoll.prototype._paintSegThumb = function(ctx, seg, targetDevW, hh, scale, shiftDev, thumbDevW) {
        var arr = seg.notes || [];
        var s = (scale && scale > 0) ? scale : 1;
        var span = Math.max(1, seg.end - seg.start);
        var fullDevW = Math.max(1, targetDevW);
        var devH = hh * s;
        var clipDevW = Math.max(1, thumbDevW);
        var shift = Math.max(0, shiftDev || 0);
        // 统一使用全曲音域, 使不同片段的音高位置可直接比较
        var minK = (this._segKeyMin !== undefined) ? this._segKeyMin : 0;
        var maxK = (this._segKeyMax !== undefined) ? this._segKeyMax : 87;
        var spanK = Math.max(1, maxK - minK);
        var padY = 3 * s;
        var avail = Math.max(2, devH - padY * 2);
        var bh = Math.max(1, Math.min(3 * s, avail * 0.10));
        // 轨道模式: 按片段内相对轨道位置分布 (轨道号小的显示在上方)
        // pitch / physical 模式: 纵向按音高 (physical 为「音色基音 + key」的物理音调)
        var useTrack = (this.segmentPreviewMode === 'track');
        var usePhysical = (this.segmentPreviewMode === 'physical');
        var minL = Infinity, maxL = -Infinity;
        if (useTrack) {
            for (var lk = 0; lk < arr.length; lk++) {
                var lvv = isFinite(arr[lk].layer) ? arr[lk].layer : 0;
                if (lvv < minL) minL = lvv;
                if (lvv > maxL) maxL = lvv;
            }
            if (!isFinite(minL)) { minL = 0; maxL = 0; }
        }
        var spanL = Math.max(1, maxL - minL);
        ctx.save();
        ctx.beginPath();
        // 只在真正贴到整段左右边缘时内缩 1px, 避免缩略图压到圆角边框
        var insetL = (shift < 1) ? s : 0;
        var insetR = (shift + clipDevW > fullDevW - 1) ? s : 0;
        ctx.rect(insetL, s, Math.max(2, clipDevW - insetL - insetR), Math.max(1, devH - 2 * s));
        ctx.clip();
        var pxPerTick = fullDevW / span;
        // 每 tick 的设备像素宽就是音符宽度: 放大时相邻 tick 的音符自然相接。
        // 最小缩放时宽度不足 1px 也要画满 1 设备像素, 且不做抽样 (抽样会让相邻音符断开)
        var noteW = Math.max(1, pxPerTick);
        // 本次绘制区间对应的相对 tick 范围: 区间外的音符直接跳过
        var visStartRel = (shift / fullDevW) * span;
        var visEndRel = ((shift + clipDevW) / fullDevW) * span;
        for (var i = 0; i < arr.length; i++) {
            var n = arr[i];
            var rel = n.rel || 0;
            if (rel + 1 < visStartRel - 1 || rel > visEndRel + 1) continue;
            var rx = (rel / span) * fullDevW - shift;
            var ry;
            if (useTrack) {
                var nl = isFinite(n.layer) ? n.layer : 0;
                ry = padY + ((nl - minL) / spanL) * (avail - bh);
            } else {
                var key = usePhysical ? segPhysicalPitch(n) : (isFinite(n.key) ? n.key : minK);
                ry = padY + (1 - (key - minK) / spanK) * (avail - bh);
            }
            // 落点全部取整: 相邻音符边界严丝合缝, 不产生半透明抗锯齿像素
            var qx0 = Math.round(rx);
            var qx1 = Math.round(rx + noteW);
            if (qx1 <= qx0) qx1 = qx0 + 1;
            if (qx1 < 0 || qx0 > clipDevW) continue;
            var qy = Math.round(ry);
            var qh = Math.max(1, Math.round(bh));
            var vel = isFinite(n.velocity) ? n.velocity : 100;
            // 力度差异保留, 但下限抬高, 避免密集低力度音符叠加成一片灰色
            ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, Math.min(1, vel / 100));
            // 部分静音: 真正不发声的音符显示为静音透明度
            var relKey = seg.lane + ':' + (isFinite(n.layer) ? n.layer : 0);
            if (this._segmentMuteRel && this._segmentMuteRel[relKey]) ctx.globalAlpha *= 0.26;
            ctx.fillStyle = this._getInstrumentColor(n.instrument);
            ctx.fillRect(qx0, qy, qx1 - qx0, qh);
        }
        ctx.restore();
    };

    PianoRoll.prototype._renderSegmentEditor = function() {
        var ctx = this.ctx;
        var w = this.displayWidth;
        var h = this.displayHeight;
        var pw = this.getSegmentPanelWidth();
        var self = this;
        // 每帧最多重建 4 个视口切片: 滚动过程中先用整段概览过渡, 停手后一两帧内补齐高清
        this._segSliceBudget = 4;

        // 音高范围 (全曲固定映射; physical 模式按音色基音偏移后的物理音调计算)
        if (this._segKeyMin === undefined || this._segKeyDirty) {
            var mn = 999, mx = -1;
            var nl = this.notes || [];
            var usePhysicalKeys = (this.segmentPreviewMode === 'physical');
            for (var q = 0; q < nl.length; q++) {
                var k = usePhysicalKeys ? segPhysicalPitch(nl[q]) : nl[q].key;
                if (!isFinite(k)) continue;
                if (k < mn) mn = k;
                if (k > mx) mx = k;
            }
            this._segKeyMin = (mx < 0) ? 0 : mn;
            this._segKeyMax = (mx < 0) ? 87 : mx;
            this._segKeyDirty = false;
        }

        // 背景: 有自定义背景 (图片/视频) 时保持画布透明, 由容器与网格材质透出网页背景
        var bgActive = document.body.classList.contains('bg-active') ||
            document.body.classList.contains('bg-video-active');
        ctx.clearRect(0, 0, w, h);
        var areaTop = this.getSegmentAreaTop();
        // 片段区域底部让位于时间栏 (含钢琴键盘预留)
        var bottomLimit = this._editAreaBottom();
        if (!bgActive) {
            ctx.fillStyle = SEG_THEME.bg;
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = SEG_THEME.areaBg;
            ctx.fillRect(0, areaTop, w, Math.max(0, bottomLimit - areaTop));
        }

        // 顶部/底部时间栏 (左边界与绘制区一致, 由固定的 _currentPanelWidth 提供)
        this._drawProgressBar();
        this._drawTimeline();

        this._segClampScroll();
        var lanes = this.segmentLanes || [];
        var scrollY = this._segScrollY || 0;
        var laneEvenColor = bgActive ? 'rgba(27,31,36,0.55)' : SEG_THEME.laneEven;
        var laneOddColor = bgActive ? 'rgba(21,24,28,0.40)' : SEG_THEME.laneOdd;

        // ---- 轨道背景 ----
        for (var i = 0; i < lanes.length; i++) {
            var lt = this.getSegmentLaneTop(i);
            var lh = lanes[i].height;
            if (lt + lh < areaTop || lt > bottomLimit) continue;
            var bgH = Math.min(lh, Math.max(0, bottomLimit - lt));
            ctx.fillStyle = (i % 2 === 0) ? laneEvenColor : laneOddColor;
            ctx.fillRect(0, lt, w, bgH);
            ctx.fillStyle = SEG_THEME.divider;
            ctx.fillRect(pw, lt + bgH - 1, w - pw, 1);
        }

        // ---- 片段 ----
        ctx.save();
        ctx.beginPath();
        ctx.rect(pw, areaTop, Math.max(0, w - pw), Math.max(0, bottomLimit - areaTop));
        ctx.clip();

        var list = this._segRenderOrder();
        var selIds = this.segmentSelectedIds || [];
        var drag = this._segDrag;
        var preview = this._segmentPreview;
        // 连续缩放期间不重建缩略图, 而是拉伸上一帧缓存 (画面不空白), 停手后补全精确版本
        var staleThumb = this._isZooming();

        for (var s = 0; s < list.length; s++) {
            var seg = list[s];
            // 被拖动的片段本体不画, 由下面的预览实体代替, 避免重影
            if (drag && drag.moved && drag.id === seg.id) continue;
            this._segDrawBlock(ctx, seg, selIds, lanes, staleThumb);
        }

        // 拖动 / 改长度预览: 直接按预览的 start/end/lane 绘制片段实体 (与正式片段同一套颜色/圆角/标题)
        if (drag && drag.moved) {
            var pseg = drag.seg;
            var pStart = preview ? preview.start : drag.previewStart;
            var pEnd = preview ? preview.end : drag.previewEnd;
            var pLane = preview ? preview.lane : drag.previewLane;
            this._segDrawBlock(ctx, {
                id: pseg.id, lane: pLane, start: pStart, end: pEnd,
                name: pseg.name, notes: pseg.notes || []
            }, selIds, lanes, true);
        }

        // 特殊轨道只读块 (歌词/音频同步行): 每帧从 state 实时读取, 不缓存
        this._segDrawSpecialLanes(ctx, lanes, pw, areaTop, bottomLimit);

        // 框选矩形
        if (this._segMarquee) {
            var m = this._segMarquee;
            var mx0 = Math.min(m.x0, m.x1), mx1 = Math.max(m.x0, m.x1);
            var my0 = Math.min(m.y0, m.y1), my1 = Math.max(m.y0, m.y1);
            ctx.fillStyle = SEG_THEME.accentSoft;
            ctx.fillRect(mx0, my0, mx1 - mx0, my1 - my0);
            ctx.strokeStyle = SEG_THEME.accentLine;
            ctx.lineWidth = 1;
            ctx.strokeRect(mx0 + 0.5, my0 + 0.5, mx1 - mx0, my1 - my0);
        }

        ctx.restore();

        // ---- 左侧侧边板底衬 (DOM 侧边板覆盖其上) ----
        // 与 NBS 音轨信息栏共用同一透明度设置
        var sidePanelAlpha = (typeof this.trackPanelAlpha === 'number') ? this.trackPanelAlpha : 1;
        ctx.fillStyle = 'rgba(16, 19, 23, ' + sidePanelAlpha + ')';
        ctx.fillRect(0, areaTop, pw, Math.max(0, bottomLimit - areaTop));
        ctx.fillStyle = SEG_THEME.divider;
        ctx.fillRect(pw - 1, areaTop, 1, Math.max(0, bottomLimit - areaTop));

        // 片段边界不再绘制纵向虚线参考线 (片段块自带清晰边框, 虚线属冗余干扰)

        // 播放头由 overlay 画布统一绘制 (避免同时出现两个指示器)
    };

    // 绘制单个片段块 (staleThumb: 缩放/拖动中沿用上一帧缩略图拉伸, 避免闪白)
    PianoRoll.prototype._segDrawBlock = function(ctx, seg, selIds, lanes, staleThumb) {
        var lane = lanes[seg.lane];
        if (!lane) return;
        var x0 = this._tickToScreen(seg.start);
        var x1 = this._tickToScreen(seg.end);
        // 视口裁剪: 完全在侧板左侧或画布右侧之外的片段不入绘制流程
        if (x1 < this.getSegmentPanelWidth() || x0 > this.displayWidth) return;
        var top = this.getSegmentLaneTop(seg.lane) + 5;
        var hh = lane.height - 10;
        if (hh < 6) return;
        var selected = selIds.indexOf(seg.id) >= 0;
        var muted = !!lane.muted || (!!this.segmentSoloActive && !lane.solo);
        // 轨道颜色 (FL Studio 风格): 片段块底色与边框跟随所属轨道颜色
        var laneColor = (typeof lane.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(lane.color))
            ? lane.color : '#4a90d9';
        ctx.save();
        if (muted) ctx.globalAlpha = 0.5;
        // 扁平 2D: 纯色填充 + 细边框, 无渐变/阴影
        // 底色 = 轨道色压暗; 选中时同色系提亮 (而非换成灰色, 否则选中瞬间颜色突变显得异常)
        ctx.fillStyle = selected ? multiplyColor(laneColor, 0.55) : multiplyColor(laneColor, 0.38);
        this._segRoundRect(ctx, x0, top, Math.max(3, x1 - x0), hh, 4);
        ctx.fill();
        // 缩略图
        this._segDrawThumb(ctx, seg, x0, x1, top, hh, staleThumb);
        // 边框: 选中为白色高亮, 未选中保持中性冷蓝灰 (不跟随轨道色, 避免视觉过花)
        ctx.strokeStyle = selected ? SEG_THEME.blockBorderSelected : SEG_THEME.blockBorder;
        ctx.lineWidth = selected ? 2 : 1.25;
        this._segRoundRect(ctx, x0 + 0.5, top + 0.5, Math.max(2, x1 - x0 - 1), hh - 1, 4);
        ctx.stroke();
        // 左侧色条: 与侧边板色点呼应, 快速识别轨道归属
        if ((x1 - x0) > 10) {
            ctx.fillStyle = laneColor;
            this._segRoundRect(ctx, x0 + 1, top + 2, 3, Math.max(2, hh - 4), 2);
            ctx.fill();
        }
        // 名称 + 时长: 极窄片段不显示; 标签跟随视口裁剪 (块被裁掉时贴住可见区边缘)
        if (hh >= 34) {
            var padX = 4;
            var clipLeft = this.getSegmentPanelWidth() + 2;
            var clipRight = this.displayWidth - 2;
            var textLeft = Math.max(x0 + 2 + padX, clipLeft);
            var textRight = Math.min(x1 - 2, clipRight);
            var labelMaxW = textRight - textLeft - padX;
            if (labelMaxW >= 8) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(textLeft - padX, top, Math.max(0, textRight - (textLeft - padX)), hh);
                ctx.clip();

                ctx.font = '11px "Segoe UI", sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';

                var fullLabel = (seg.name || '片段') + '  ' + Math.max(1, seg.end - seg.start) + 't';
                var label = fullLabel;
                if (ctx.measureText(label).width > labelMaxW) {
                    // 二分查找最长可容纳前缀, 再补省略号 (避免逐字符反复测量)
                    var lo = 0, hi = label.length;
                    while (lo < hi) {
                        var mid = Math.ceil((lo + hi) / 2);
                        if (ctx.measureText(label.slice(0, mid) + '…').width <= labelMaxW) lo = mid;
                        else hi = mid - 1;
                    }
                    label = label.slice(0, lo) + '…';
                }

                // 背景宽度严格贴合文字 (左右各 padX)
                var tw = ctx.measureText(label).width + padX * 2;
                ctx.fillStyle = SEG_THEME.chip;
                this._segRoundRect(ctx, textLeft - padX, top + 4, tw, 15, 4);
                ctx.fill();
                ctx.fillStyle = SEG_THEME.text;
                ctx.fillText(label, textLeft, top + 12);
                ctx.restore();
            }
        }
        // 选中: 左右端点手柄
        if (selected && (x1 - x0) > 18) {
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.fillRect(x0 + 2, top + 3, 3, hh - 6);
            ctx.fillRect(x1 - 5, top + 3, 3, hh - 6);
        }
        ctx.restore();
    };

    // ============ 片段编辑器: 特殊轨道渲染 (歌词可编辑 / 音频只读) ============
    // lane.special = { kind:'lyric'|'audio', laneId } 由外部 03-segment-model.js 注入;
    // 每帧从 window.WebNBS.state 实时读取: 歌词块支持拖动/改长度/双击编辑, 音频块保持只读。
    PianoRoll.prototype._segDrawSpecialLanes = function(ctx, lanes, pw, areaTop, bottomLimit) {
        var st = (window.WebNBS && window.WebNBS.state) || null;
        for (var i = 0; i < lanes.length; i++) {
            var lane = lanes[i];
            var sp = lane && lane.special;
            if (!sp || (sp.kind !== 'lyric' && sp.kind !== 'audio')) continue;
            var lt = this.getSegmentLaneTop(i);
            var lh = lane.height;
            if (lt + lh < areaTop || lt > bottomLimit) continue;
            var w = this.displayWidth;
            var top = lt + 5;
            var hh = lh - 10;

            // 行背景稍暗 (特殊轨道视觉区分)
            ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
            ctx.fillRect(pw, lt, Math.max(0, w - pw), Math.min(lh, Math.max(0, bottomLimit - lt)));

            ctx.save();
            ctx.beginPath();
            ctx.rect(pw, areaTop, Math.max(0, w - pw), Math.max(0, bottomLimit - areaTop));
            ctx.clip();

            var cellWpx = this._cfg.cellW * this._zoomX();
            var isAudioKind = (sp.kind === 'audio');
            // 文本可见区 (跟随视口裁剪): 左界 = 侧栏右边, 右界 = 画布右边
            var textClipLeft = pw + 2;
            var textClipRight = w - 2;

            // special.laneId 是轨道 id (如 'al1'/'ll1'), 而 clip.lane 是索引 → 先反查索引
            var srcLanes = isAudioKind
                ? ((st && st.audioLanes) || [])
                : ((st && st.lyricLanes) || []);
            var specialLaneIndex = -1;
            for (var sli = 0; sli < srcLanes.length; sli++) {
                if (srcLanes[sli] && srcLanes[sli].id === sp.laneId) { specialLaneIndex = sli; break; }
            }
            if (specialLaneIndex < 0) {
                ctx.restore();
                continue;
            }

            if (isAudioKind) {
                // 音频同步行: 中性青灰只读块 + 简化波形示意 + 名称 (与 NBS 音频块同色系)
                var aclips = (st && st.audioClips) || [];
                for (var ac = 0; ac < aclips.length; ac++) {
                    var c = aclips[ac];
                    if ((c.lane || 0) !== specialLaneIndex) continue;
                    var dur = this._audioClipDuration(c);
                    var x0 = this._tickToScreen(c.tick);
                    var bw = Math.max(3, cellWpx * dur);
                    var x1 = x0 + bw;
                    if (x1 < pw || x0 > w) continue;
                    if (hh < 4) continue;
                    var missing = !!c.missing;
                    ctx.save();
                    // 极淡青灰底衬: 仅标示块范围, 让真实波形成为视觉主体
                    ctx.fillStyle = missing ? 'rgba(86,122,132,0.10)' : 'rgba(86,122,132,0.18)';
                    this._segRoundRect(ctx, x0, top, bw, hh, 4);
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(140,180,190,0.42)';
                    ctx.lineWidth = 1;
                    this._segRoundRect(ctx, x0 + 0.5, top + 0.5, Math.max(2, bw - 1), hh - 1, 4);
                    ctx.stroke();
                    if (missing && ctx.setLineDash) {
                        ctx.setLineDash([4, 3]);
                        ctx.strokeStyle = 'rgba(236,246,248,0.55)';
                        ctx.lineWidth = 1;
                        this._segRoundRect(ctx, x0 + 1, top + 1, Math.max(2, bw - 2), hh - 2, 4);
                        ctx.stroke();
                        ctx.setLineDash([]);
                    }
                    // 真实波形 (与 NBS 音频块同一套峰值聚合; 居中窄带)
                    this._drawClipWaveform(ctx, c, x0, bw, top + hh * 0.24, Math.max(2, hh * 0.52));
                    // 名称 (跟随视口裁剪 + 超宽省略)
                    var aLabel = missing
                        ? ((window.WebNBSI18n && WebNBSI18n.translate) ? WebNBSI18n.translate('缺失音频') : '缺失音频')
                        : String(c.name || '');
                    var aTextLeft = Math.max(x0 + 5, textClipLeft);
                    var aTextRight = Math.min(x1, textClipRight);
                    var aVisibleW = aTextRight - aTextLeft;
                    if (aVisibleW > 18 && aLabel) {
                        ctx.save();
                        ctx.beginPath();
                        ctx.rect(aTextLeft, top, aVisibleW, hh);
                        ctx.clip();
                        ctx.font = '10px "Segoe UI", sans-serif';
                        ctx.textAlign = 'left';
                        ctx.textBaseline = 'middle';
                        ctx.fillStyle = 'rgba(236,246,248,0.92)';
                        ctx.shadowColor = 'rgba(0,0,0,0.55)';
                        ctx.shadowBlur = 2;
                        var aMaxW = aVisibleW - 2;
                        var aDrawn = aLabel;
                        if (ctx.measureText(aDrawn).width > aMaxW) {
                            while (aDrawn.length > 1 && ctx.measureText(aDrawn + '…').width > aMaxW) aDrawn = aDrawn.slice(0, -1);
                            aDrawn += '…';
                        }
                        ctx.fillText(aDrawn, aTextLeft, top + hh / 2);
                        ctx.restore();
                    }
                    ctx.restore();
                }
            } else {
                // 歌词同步行: 米黄可编辑块 (数据源 state.lyrics, 支持拖动/改长度/双击编辑)
                var lyrics = (st && st.lyrics) || [];
                for (var lc = 0; lc < lyrics.length; lc++) {
                    var L = lyrics[lc];
                    if ((L.lane || 0) !== specialLaneIndex) continue;
                    var lDur = (typeof L.duration === 'number' && isFinite(L.duration) && L.duration >= 1) ? Math.round(L.duration) : 4;
                    var lx0 = this._tickToScreen(L.tick);
                    var lw = Math.max(3, cellWpx * lDur);
                    var lx1 = lx0 + lw;
                    if (lx1 < pw || lx0 > w) continue;
                    if (hh < 4) continue;
                    var lSelected = (this._segLyricSelectedId === L.id)
                        || (this._segLyricDrag && this._segLyricDrag.id === L.id);
                    ctx.fillStyle = 'rgba(222, 196, 143, 0.72)';   // 米黄
                    this._segRoundRect(ctx, lx0, top, lw, hh, 4);
                    ctx.fill();
                    // 选中: 亮色内描边 (简单高亮, 不改变填充)
                    ctx.strokeStyle = lSelected ? 'rgba(255,255,255,0.95)' : 'rgba(0,0,0,0.3)';
                    ctx.lineWidth = lSelected ? 1.5 : 1;
                    this._segRoundRect(ctx, lx0 + 0.5, top + 0.5, Math.max(2, lw - 1), hh - 1, 4);
                    ctx.stroke();
                    // 文本 (跟随视口裁剪 + 超宽省略)
                    var lLabel = String(L.text || '');
                    var lTextLeft = Math.max(lx0 + 5, textClipLeft);
                    var lTextRight = Math.min(lx1, textClipRight);
                    var lVisibleW = lTextRight - lTextLeft;
                    if (lVisibleW > 18 && lLabel) {
                        ctx.save();
                        ctx.beginPath();
                        ctx.rect(lTextLeft, top, lVisibleW, hh);
                        ctx.clip();
                        ctx.font = '10px "Segoe UI", sans-serif';
                        ctx.textAlign = 'left';
                        ctx.textBaseline = 'middle';
                        ctx.fillStyle = '#3a2f1d';
                        var lMaxW = lVisibleW - 2;
                        var lDrawn = lLabel;
                        if (ctx.measureText(lDrawn).width > lMaxW) {
                            while (lDrawn.length > 1 && ctx.measureText(lDrawn + '…').width > lMaxW) lDrawn = lDrawn.slice(0, -1);
                            lDrawn += '…';
                        }
                        ctx.fillText(lDrawn, lTextLeft, top + hh / 2);
                        ctx.restore();
                    }
                }
            }

            // 「同步」角标 (右上角, 青蓝色小字)
            var syncLabel = (window.WebNBSI18n && WebNBSI18n.translate) ? WebNBSI18n.translate('同步') : '同步';
            ctx.font = 'bold 9px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'top';
            ctx.fillStyle = 'rgba(109, 200, 220, 0.85)';
            ctx.fillText(syncLabel, w - 6, lt + 3);
            ctx.restore();
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    };

    // 触屏长按片段 (约 450ms): 打开全屏钢琴卷帘; 移动超过 10px 取消
    PianoRoll.prototype._cancelSegLongPress = function() {
        if (this._segLongPressTimer) {
            clearTimeout(this._segLongPressTimer);
            this._segLongPressTimer = null;
        }
    };

    // 触屏长按时间栏: 等价于桌面右键, 打开时间栏菜单
    PianoRoll.prototype._startTimelineLongPress = function(x, y, clientX, clientY) {
        this._cancelTimelineLongPress();
        var self = this;
        this._timelineLongPressX = x;
        this._timelineLongPressY = y;
        this._timelineLongPressTimer = setTimeout(function() {
            self._timelineLongPressTimer = null;
            self._timelineLongPressFired = true;
            // 长按已弹菜单: 不再按拖动播放头处理, 抬手也不跳转
            self._isTimelineDrag = false;
            self._touchMoved = true;
            self._touchMode = 'none';
            var tick = Math.max(0, Math.round(self._screenToTickFloat(self._timelineLongPressX)));
            if (typeof self.onTimelineContextMenu === 'function') {
                self.onTimelineContextMenu(clientX, clientY, tick);
            }
        }, 500);
    };

    PianoRoll.prototype._cancelTimelineLongPress = function() {
        if (this._timelineLongPressTimer) {
            clearTimeout(this._timelineLongPressTimer);
            this._timelineLongPressTimer = null;
        }
    };

    PianoRoll.prototype._startSegLongPress = function(seg, clientX, clientY) {
        if (!seg) return;
        this._cancelSegLongPress();
        var self = this;
        this._segLongPressFired = false;
        this._segLongPressX = clientX;
        this._segLongPressY = clientY;
        this._segLongPressTimer = setTimeout(function() {
            self._segLongPressTimer = null;
            self._segLongPressFired = true;
            self._segLongPressAt = Date.now();
            // 长按不触发拖动/右键菜单: 清空按下时的拖动与 seek 状态
            self._segDrag = null;
            self._segMarquee = null;
            self._segSeekDrag = false;
            self._segPointerActive = false;
            self._segmentPreview = null;
            self._mouseDown = false;
            if (self._stopEdgeAutoScroll) self._stopEdgeAutoScroll();
            self._touchMode = 'seg-open';
            self._touchMoved = true;
            self._fullRedrawNeeded = true;
            if (typeof self.onSegmentOpen === 'function') self.onSegmentOpen(seg);
            self.requestRender();
        }, 450);
    };

    // 片段编辑器鼠标事件
    // 交互规则: 左键按在片段上 = 选中/拖动/改长度; 左键按在空白 = 播放头 seek (可按住连续拖动),
    //           Shift+左键拖拽空白 = 框选; 右键交给 contextmenu
    PianoRoll.prototype._segMouseDown = function(e, x, y) {
        // 只处理左键: 右键不得改变 _mouseDown / 选择 / 播放头, 只走 contextmenu
        if (e.button !== undefined && e.button !== 0) return;
        this._mouseDown = true;
        this._segPointerActive = true;
        this._segDown = { x: x, y: y, button: e.button };
        var hit = this._segHitTest(x, y);
        var multi = e.ctrlKey || e.metaKey || e.shiftKey;
        if (hit && hit.type === 'seg-lyric') {
            // 歌词块: 单独一套拖动状态机, 不触发片段拖动/空白平移
            this._segDrag = null;
            this._segMarquee = null;
            this._segSeekDrag = false;
            this._segBeginLyricDrag(hit, x, y);
            this._fullRedrawNeeded = true;
            this.requestRender();
            e.preventDefault();
            return;
        }
        if (hit && hit.seg) {
            var ids = (this.segmentSelectedIds || []).slice();
            if (multi) {
                var idx = ids.indexOf(hit.seg.id);
                if (idx >= 0) ids.splice(idx, 1);
                else ids.push(hit.seg.id);
            } else if (ids.indexOf(hit.seg.id) < 0) {
                ids = [hit.seg.id];
            }
            this.segmentSelectedIds = ids;
            this.segmentSelectedId = ids.length ? ids[ids.length - 1] : null;
            this._segDrag = {
                id: hit.seg.id, seg: hit.seg, mode: hit.zone,
                startX: x, startY: y,
                grabOffset: x - this._tickToScreen(hit.seg.start),
                origStart: hit.seg.start, origEnd: hit.seg.end, origLane: hit.seg.lane,
                previewStart: hit.seg.start, previewEnd: hit.seg.end, previewLane: hit.seg.lane,
                moved: false
            };
            this._segMarquee = null;
            if (typeof this.onSegmentSelectionChange === 'function') this.onSegmentSelectionChange();
        } else {
            // 空白处: 不改变片段选择; 歌词块拖动/高亮一并清理
            this._segDrag = null;
            this._segLyricDrag = null;
            this._segLyricSelectedId = null;
            if (e.shiftKey) {
                // Shift + 拖拽空白 = 框选 (保留原有框选能力)
                this._segMarquee = {
                    x0: x, y0: y, x1: x, y1: y,
                    baseIds: (this.segmentSelectedIds || []).slice()
                };
            } else {
                // 普通左键点空白: 直接 seek 到该 X 对应 tick, 按住可连续拖动
                this._segMarquee = null;
                this._segSeekDrag = true;
                this._segSeekToX(x);
            }
            if (typeof this.onSegmentSelectionChange === 'function') this.onSegmentSelectionChange();
        }
        this._fullRedrawNeeded = true;
        this.requestRender();
        e.preventDefault();
    };

    // 片段模式空白处 seek: 复用时间栏同一套 seek 路径, 播放头直接跟手
    PianoRoll.prototype._segSeekToX = function(x) {
        var t = this._screenToTickNearest(x);
        if (!isFinite(t)) return;
        t = Math.max(0, Math.round(t));
        this.seekToTick(t, true);
        if (typeof this.onTimelineSeek === 'function') this.onTimelineSeek(t, true);
    };

    // 根据鼠标位置更新片段框选结果 (mousemove 与边缘自动滚动共用)
    PianoRoll.prototype._segApplyMarquee = function(x, y) {
        var m = this._segMarquee;
        if (!m) return;
        m.x1 = x; m.y1 = y;
        var mx0 = Math.min(m.x0, x), mx1 = Math.max(m.x0, x);
        var my0 = Math.min(m.y0, y), my1 = Math.max(m.y0, y);
        var ids = m.baseIds.slice();
        var lanes = this.segmentLanes || [];
        var order = this._segRenderOrder();
        for (var i = 0; i < order.length; i++) {
            var s = order[i];
            var lane = lanes[s.lane];
            if (!lane) continue;
            var lt = this.getSegmentLaneTop(s.lane);
            var sx0 = this._tickToScreen(s.start);
            var sx1 = this._tickToScreen(s.end);
            if (sx1 < mx0 || sx0 > mx1 || lt + lane.height < my0 || lt > my1) continue;
            if (ids.indexOf(s.id) < 0) ids.push(s.id);
        }
        this.segmentSelectedIds = ids;
        // 主片段 = 选中集合中绘制层级最高者 (排序列表中的最后一个)
        var mainId = null;
        for (var k = 0; k < order.length; k++) {
            if (ids.indexOf(order[k].id) >= 0) mainId = order[k].id;
        }
        this.segmentSelectedId = ids.length ? (mainId !== null ? mainId : ids[ids.length - 1]) : null;
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    PianoRoll.prototype._segMouseMove = function(e, x, y) {
        // 空白处按下拖动: 播放头连续跟随 (不改变片段选择, 不参与框选/边缘自动翻页)
        if (this._segSeekDrag) {
            this._segSeekToX(x);
            return;
        }
        // 框选
        if (this._segMarquee) {
            this._segApplyMarquee(x, y);
            // 靠近编辑区边缘时持续翻页 (与 NBS 框选一致)
            this._updateEdgeAutoScroll(x, y, false);
            return;
        }
        // 歌词块拖动: 实时预览移动/改长度
        if (this._segLyricDrag) {
            this._segApplyLyricDrag(x, y);
            return;
        }
        var d = this._segDrag;
        if (!d) {
            // 悬停光标 (含歌词块: 左右边缘改长度 / 中间移动)
            var hov = this._segHitTest(x, y);
            var cur = 'default';
            if (hov && hov.type === 'seg-lyric') {
                cur = (hov.zone === 'left' || hov.zone === 'right') ? 'ew-resize' : 'move';
            } else if (hov) {
                cur = (hov.zone === 'left' || hov.zone === 'right') ? 'ew-resize' : 'grab';
            }
            if (this.canvas.style.cursor !== cur) this.canvas.style.cursor = cur;
            return;
        }
        if (!d.moved) {
            if (Math.abs(x - d.startX) < 3 && Math.abs(y - d.startY) < 3) return;
            d.moved = true;
        }
        var tickNow = this._screenToTick(x);
        if (d.mode === 'body') {
            var startPx = x - d.grabOffset;
            var startTick = this._screenToTick(startPx);
            var dur = d.origEnd - d.origStart;
            // 移动: 起点 clamp 到 >= 0, 允许换轨, 不回退
            var ns = Math.max(0, this._segSnapTick(startTick, d.id));
            var ne = ns + dur;
            var lane = this.segmentLaneAtY(y);
            d.previewStart = ns;
            d.previewEnd = ne;
            d.previewLane = lane;
            this._segmentPreview = { id: d.id, start: ns, end: ne, lane: lane, fStart: ns, fEnd: ne };
        } else if (d.mode === 'left') {
            // 改左边缘: 起点 clamp 到 [0, end-1], 终点不变
            var ls = Math.min(this._segSnapTick(tickNow, d.id), d.origEnd - 1);
            ls = Math.max(0, ls);
            d.previewStart = ls;
            d.previewEnd = d.origEnd;
            this._segmentPreview = { id: d.id, start: ls, end: d.origEnd, lane: d.origLane, fStart: ls, fEnd: d.origEnd };
        } else {
            // 改右边缘: 终点取 max(tick, start+1), 不设上限
            var re = Math.max(this._segSnapTick(tickNow, d.id), d.origStart + 1);
            d.previewStart = d.origStart;
            d.previewEnd = re;
            this._segmentPreview = { id: d.id, start: d.origStart, end: re, lane: d.origLane, fStart: d.origStart, fEnd: re };
        }
        this.canvas.style.cursor = (d.mode === 'body') ? 'grabbing' : 'ew-resize';
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // Alt+滚轮: 等比调整所有片段轨道高度
    PianoRoll.prototype._segScaleLaneHeights = function(factor, anchorY) {
        var lanes = this.segmentLanes || [];
        var areaTop = this.getSegmentAreaTop();
        // 双指缩放以中点为锚点: 先记下该屏幕位置对应的轨道内容偏移, 缩放后还原
        var anchored = (anchorY !== undefined && anchorY !== null && isFinite(anchorY));
        var contentY = anchored ? (anchorY - areaTop + (this._segScrollY || 0)) : 0;
        for (var i = 0; i < lanes.length; i++) {
            lanes[i].height = Math.max(28, Math.min(180, lanes[i].height * factor));
        }
        if (anchored) this._segScrollY = contentY * factor + areaTop - anchorY;
        this._segClampScroll();
        if (typeof this.onSegmentLaneHeightChange === 'function') this.onSegmentLaneHeightChange();
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    PianoRoll.prototype._segMouseUp = function(e, x, y) {
        var committed = false;
        // 结束框选/seek 拖动时停止边缘自动翻页
        this._stopEdgeAutoScroll();
        if (this._segSeekDrag) {
            // 空白处 seek 拖动结束: 播放头已实时跟随, 无需提交
            this._segSeekDrag = false;
        } else if (this._segMarquee) {
            this._segMarquee = null;
        } else if (this._segLyricDrag) {
            // 歌词块拖动收口: 提交 + pushUndo/同步/markDirty
            this._segEndLyricDrag();
        } else if (this._segDrag) {
            var d = this._segDrag;
            if (d.moved && typeof this.onSegmentCommit === 'function') {
                this.onSegmentCommit(d.id, d.previewStart, d.previewEnd, d.previewLane, d.mode);
                committed = true;
            }
        }
        this._segDrag = null;
        this._segmentPreview = null;
        this._segPointerActive = false;
        this.canvas.style.cursor = 'default';
        this._fullRedrawNeeded = true;
        this.requestRender();
        return committed;
    };


    // 依据当前模式同步 _cfg.timelineHeight (_cfg 被 getConfig 重建后必须重新调用)
    PianoRoll.prototype._applyLyricsLaneHeight = function() {
        if (!this._cfg) return;
        // 歌词轨道改用普通行显示 (不再抬高时间栏), 时间栏高度恒为标尺本身
        this._baseTimelineHeight = this._cfg.timelineHeight;
    };

    // 歌词片段的时长 (固定时长, 恒 >= 1 tick)
    PianoRoll.prototype._lyricClipDuration = function(clip) {
        var d = (clip && typeof clip.duration === 'number') ? Math.round(clip.duration) : 0;
        if (!isFinite(d) || d < 1) d = this.DEFAULT_LYRIC_DURATION || 4;
        return d;
    };
    // 歌词片段的结束 tick (片段长度固定, 不随相邻片段变化)
    PianoRoll.prototype._lyricClipEndTick = function(clip) {
        return clip.tick + this._lyricClipDuration(clip);
    };

    // 同轨相邻片段边界 (用于拉伸时长时钳制): { prevEnd, nextTick }
    //   prevEnd: 同轨中位于 refTick 之前且最近的片段结束 tick (-1 表示无)
    //   nextTick: 同轨中位于 refTick 之后且最近的片段起始 tick (Infinity 表示无)
    PianoRoll.prototype._lyricNeighborBounds = function(clip, refTick) {
        var lane = clip.lane || 0;
        var ref = (typeof refTick === 'number') ? refTick : clip.tick;
        var prevEnd = -1, nextTick = Infinity;
        for (var i = 0; i < this.lyricTicks.length; i++) {
            var o = this.lyricTicks[i];
            if (o === clip || (o.lane || 0) !== lane) continue;
            var oEnd = this._lyricClipEndTick(o);
            if (oEnd <= ref) { if (oEnd > prevEnd) prevEnd = oEnd; }
            else if (o.tick >= ref) { if (o.tick < nextTick) nextTick = o.tick; }
        }
        return { prevEnd: prevEnd, nextTick: nextTick };
    };

    // 命中测试: 返回 { clip, zone, lane } ; zone = 'left' | 'right' | 'move'
    //   只在歌词轨道行内命中; lane 为歌词轨道索引
    PianoRoll.prototype._hitLyricClip = function(x, y) {
        var lane = this._lyricLaneAtY(y);
        if (lane < 0) return null;
        var cellH = this._cfg.cellH * this._zoomY();
        var edge = Math.min(7, cellH / 3);
        for (var i = this.lyricTicks.length - 1; i >= 0; i--) {
            var clip = this.lyricTicks[i];
            if ((clip.lane || 0) !== lane) continue;
            var x0 = this._tickToScreen(clip.tick);
            var x1 = this._tickToScreen(this._lyricClipEndTick(clip));
            if (x1 - x0 < 2) x1 = x0 + 2;
            if (x < x0 || x > x1) continue;
            var zone = 'move';
            if (x1 - x0 > edge * 2.2) {
                if (x - x0 <= edge) zone = 'left';
                else if (x1 - x <= edge) zone = 'right';
            }
            return { clip: clip, zone: zone, lane: lane };
        }
        return null;
    };

    // 歌词片段拖拽计算 (鼠标/触摸共用)
    //   设计与音符拖拽一致: 拖拽期间不改 clip 数据, 片段以浮点位置平滑跟随鼠标,
    //   同时计算 round 吸附目标 (落点), 由绘制层描边显示; 释放时 (_endLyricDrag) 才把目标写入 clip
    //   - move : 浮点 tick + 浮点 lane; 目标 = round 后的 tick/lane
    //   - right: 浮点终点; 目标终点 round 后钳制到同轨下一个片段起点
    //   - left : 浮点起点; 目标起点 round 后钳制到同轨上一个片段终点 (终点保持不变)
    PianoRoll.prototype._applyLyricDrag = function(x, y) {
        var d = this._lyricDrag;
        if (!d) return false;
        var clip = this._findLyricById(d.id);
        if (!clip) return false;
        var cellW = this._cfg.cellW * this._zoomX();
        if (cellW <= 0) return false;
        // 浮点位移 (tick): 像素级平滑跟随, 不跳格
        var dispTick = (x - d.startX) / cellW;
        var nb = this._lyricNeighborBounds(clip, d.origTick);
        var targetChanged = false;

        if (d.mode === 'move') {
            // 使用鼠标在片段内的抓取偏移计算预览位置, 保证按住片段任意位置都能 1:1 跟手
            var pointerTick = this._screenToTickFloat(x);
            var pointerLane = this._screenToLyricLaneFloat(y);
            var fTick = Math.max(0, pointerTick - d.anchorTickOffset);
            var laneMax = Math.max(0, this._lyricLaneCount() - 1);
            var fLane = Math.max(0, Math.min(laneMax, pointerLane - d.anchorLaneOffset));
            var tTick = Math.max(0, Math.floor(fTick));
            var tLane = Math.max(0, Math.min(laneMax, Math.floor(fLane)));
            d.previewTick = fTick;
            d.previewLane = fLane;
            d.pxFrac = 0;
            d.pyFrac = 0;
            if (tTick !== d.targetTick) { d.targetTick = tTick; targetChanged = true; }
            if (tLane !== d.targetLane) { d.targetLane = tLane; targetChanged = true; }
        } else if (d.mode === 'right') {
            // 浮点终点 (平滑), 视觉钳制到邻居边界 (撞边界时端点停止)
            var fEnd = d.origTick + d.origDuration + dispTick;
            var visEnd = fEnd;
            if (visEnd > nb.nextTick) visEnd = nb.nextTick;
            if (visEnd < d.origTick + 1) visEnd = d.origTick + 1;
            // 吸附目标 (round)
            var tEnd = Math.round(fEnd);
            if (tEnd > nb.nextTick) tEnd = nb.nextTick;
            var tDur = Math.max(1, tEnd - d.origTick);
            d.pxFrac = (visEnd - d.origEnd) * cellW;
            if (tDur !== d.targetDuration) { d.targetDuration = tDur; targetChanged = true; }
        } else if (d.mode === 'left') {
            // 浮点起点 (平滑), 视觉钳制到邻居边界
            var fStart = d.origTick + dispTick;
            var visStart = fStart;
            if (visStart < 0) visStart = 0;
            if (visStart > d.origEnd - 1) visStart = d.origEnd - 1;
            if (visStart < nb.prevEnd) visStart = nb.prevEnd;
            // 吸附目标 (round)
            var tStart = Math.round(fStart);
            if (tStart < 0) tStart = 0;
            if (tStart > d.origEnd - 1) tStart = d.origEnd - 1;
            if (tStart < nb.prevEnd) tStart = nb.prevEnd;
            var tDur2 = d.origEnd - tStart;
            d.pxFrac = (visStart - d.origTick) * cellW;
            if (tStart !== d.targetTick || tDur2 !== d.targetDuration) {
                d.targetTick = tStart; d.targetDuration = tDur2; targetChanged = true;
            }
        }

        if (d.mode === 'move') {
            d.moved = Math.abs(d.previewTick - d.origTick) > 0.001
                || Math.abs(d.previewLane - d.origLane) > 0.001;
        } else if (d.mode === 'left') {
            d.moved = Math.abs(d.pxFrac) > 0.5 || d.targetTick !== d.origTick;
        } else if (d.mode === 'right') {
            d.moved = Math.abs(d.pxFrac) > 0.5 || d.targetDuration !== d.origDuration;
        }
        if ((targetChanged || d.moved) && !d._undoPushed) {
            d._undoPushed = true;
            if (this.onLyricClipDragStart) this.onLyricClipDragStart();
        }
        // 始终重绘: 预览位置每帧都在变, 即使 tick 未跨格也需重绘
        this._fullRedrawNeeded = true;
        this.requestRender();
        return true;
    };

    // 开始拖拽: 记录原始位置/时长 + 吸附目标 (拖拽期间不改 clip 数据, 释放时才定位)
    PianoRoll.prototype._beginLyricDrag = function(hit, x, y) {
        var clip = hit.clip;
        this._lyricDrag = {
            id: clip.id,
            mode: hit.zone,
            startX: x,
            startY: y,
            origTick: clip.tick,
            origLane: clip.lane || 0,
            origDuration: this._lyricClipDuration(clip),
            origEnd: this._lyricClipEndTick(clip),
            // 像素级浮点偏移 (片段平滑跟随鼠标, 不跳格)
            pxFrac: 0,
            pyFrac: 0,
            // 吸附目标 (松手后落点, round 到 tick)
            anchorTickOffset: this._screenToTickFloat(x) - clip.tick,
            anchorLaneOffset: this._screenToLyricLaneFloat(y) - (clip.lane || 0),
            previewTick: clip.tick,
            previewLane: clip.lane || 0,
            targetTick: clip.tick,
            targetLane: clip.lane || 0,
            targetDuration: this._lyricClipDuration(clip),
            moved: false,
            _undoPushed: false
        };
        this._setLyricSelected(clip.id);
    };

    // 结束拖拽: 把吸附目标写入 clip 数据, 再回调 main.js 提交 (交换位置 / 重建索引)
    PianoRoll.prototype._endLyricDrag = function() {
        var d = this._lyricDrag;
        this._lyricDrag = null;
        if (!d) return;
        if (!d._undoPushed) return; // 未发生任何变化, 无需提交
        // 拖拽期间 clip 数据未改, 释放时才把目标定位写入 (与音符 _finalizeDragMove 一致)
        var clip = this._findLyricById(d.id);
        if (clip) {
            if (d.mode === 'move') {
                clip.tick = d.targetTick;
                clip.lane = d.targetLane;
            } else if (d.mode === 'right') {
                clip.duration = d.targetDuration;
            } else if (d.mode === 'left') {
                clip.tick = d.targetTick;
                clip.duration = d.targetDuration;
            }
        }
        // 传递 mode: 仅 move 模式需做「覆盖交换位置」, 端点拉伸无需交换
        if (this.onLyricClipCommit) this.onLyricClipCommit(d.id, d.origTick, d.origLane, d.mode);
    };

    PianoRoll.prototype._findLyricById = function(id) {
        for (var i = 0; i < this.lyricTicks.length; i++) {
            if (this.lyricTicks[i].id === id) return this.lyricTicks[i];
        }
        return null;
    };

    PianoRoll.prototype._setLyricSelected = function(id) {
        this.lyricSelectedIds = (id == null) ? [] : [id];
        if (this.lyricSelectedId === id) return;
        this.lyricSelectedId = id;
        if (this.onLyricClipSelect) this.onLyricClipSelect(id);
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 批量选中歌词片段 (轨道空白区「全选」): 主选中为首个片段
    PianoRoll.prototype.setLyricMultiSelection = function(ids) {
        ids = (ids || []).slice();
        this.lyricSelectedIds = ids;
        this.lyricSelectedId = ids.length ? ids[0] : null;
        this._fullRedrawNeeded = true;
        this.render();
        if (this.onLyricClipSelect) this.onLyricClipSelect(this.lyricSelectedId);
    };

    // 歌词轨道行: 双击片段 → 编辑文本; 双击空白 → 在该 tick 新建片段并编辑
    PianoRoll.prototype._onLyricLaneDblClick = function(e) {
        var rect = this.canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        var pw = this._currentPanelWidth;
        if (x < pw) return;
        var lane = this._lyricLaneAtY(y);
        if (lane < 0) return;
        e.preventDefault();
        var hit = this._hitLyricClip(x, y);
        if (hit) {
            this._setLyricSelected(hit.clip.id);
            if (this.onLyricClipEdit) this.onLyricClipEdit(hit.clip.id, e.clientX, e.clientY);
        } else {
            var tick = this._screenToTickNearest(x);
            if (tick >= 0 && this.onLyricClipCreate) this.onLyricClipCreate(tick, lane, e.clientX, e.clientY);
        }
    };

    // 触摸端: 歌词轨道空白处长按 → 新建片段 (手机端无需双击)
    PianoRoll.prototype._startLyricLongPress = function(tick, lane, clientX, clientY) {
        var self = this;
        this._cancelLyricLongPress();
        this._lyricLongPressTimer = setTimeout(function() {
            self._lyricLongPressTimer = null;
            self._touchMoved = true;        // 阻止 touchend 再走「轻点新建」
            self._touchMode = 'none';
            if (self.onLyricClipCreate) self.onLyricClipCreate(tick, lane, clientX, clientY);
        }, 550);
    };

    PianoRoll.prototype._cancelLyricLongPress = function() {
        if (this._lyricLongPressTimer) {
            clearTimeout(this._lyricLongPressTimer);
            this._lyricLongPressTimer = null;
        }
    };

    PianoRoll.prototype._getTrackPanelTooltipText = function(hit) {
        if (!hit) return '';
        var translate = window.WebNBSI18n && WebNBSI18n.translate ? WebNBSI18n.translate : function(text) { return text; };
        var info = hit.layer >= 0 ? this.getTrackInfo(hit.layer) : null;
        switch (hit.type) {
            case 'name': return translate('点击重命名音轨');
            case 'selectall': return translate('选择这一轨的全部音符');
            case 'drag': return translate('拖动调整音轨顺序');
            case 'delete': return translate('删除这一条音轨');
            case 'volume': return info ? (translate('拖动调节音量，双击复位') + ' (' + (info.volume !== undefined ? info.volume : 100) + '%)') : translate('拖动调节音量，双击复位');
            case 'mute': return translate('左键静音，右键独奏；Ctrl/Shift+点击可多选轨道');
            case 'addtrack': return translate('添加新音轨');
            case 'more': return translate('更多音轨操作');
            default: return '';
        }
    };

    PianoRoll.prototype._updateTrackPanelTooltip = function(x, y) {
        if (!this.canvas) return;
        var title = '';
        if (!this.segmentsEditMode && x < this._currentPanelWidth && y >= this._cfg.timelineHeight) {
            title = this._getTrackPanelTooltipText(this._hitTestTrackPanel(x, y));
        }
        if (this.canvas.title !== title) this.canvas.title = title;
    };

    PianoRoll.prototype._clearTrackPanelTooltip = function() {
        if (this.canvas && this.canvas.title) this.canvas.title = '';
    };

    // ============ 音符查找 ============
    PianoRoll.prototype._getNoteAt = function(x, y) {
        for (var i = this.notes.length - 1; i >= 0; i--) {
            var note = this.notes[i];
            var nx = this._tickToScreen(note.tick);
            var ny = this._layerBaseY(note.layer);
            var nw = this._cfg.cellW * this._zoomX();
            var nh = this._cfg.cellH * this._zoomY();
            if (x >= nx && x < nx + nw && y >= ny && y < ny + nh) {
                return note;
            }
        }
        return null;
    };

    PianoRoll.prototype._getNotesInRect = function(x1, y1, x2, y2) {
        var minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
        var minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
        var result = [];
        for (var i = 0; i < this.notes.length; i++) {
            var note = this.notes[i];
            var nx = this._tickToScreen(note.tick);
            var ny = this._layerBaseY(note.layer);
            var nw = this._cfg.cellW * this._zoomX();
            var nh = this._cfg.cellH * this._zoomY();
            if (nx + nw >= minX && nx <= maxX && ny + nh >= minY && ny <= maxY) {
                result.push(note);
            }
        }
        return result;
    };

    PianoRoll.prototype._findNoteById = function(id) {
        for (var i = 0; i < this.notes.length; i++) {
            if (this.notes[i].id === id) return i;
        }
        return -1;
    };

    PianoRoll.prototype._noteIdExists = function(id) {
        for (var i = 0; i < this.notes.length; i++) {
            if (this.notes[i].id === id) return true;
        }
        return false;
    };

    // 生成全局唯一音符 id
    // 防御: 若 _noteIdCounter 因 setNotes 重置/空洞而撞上已存在 id, 则继续递增直到唯一
    // (id 是选中/移动/播放高亮等所有状态按 id 索引的键, 一旦重复会导致音符"共享状态"错乱)
    PianoRoll.prototype._nextId = function() {
        var id;
        do {
            id = 'note_' + (this._noteIdCounter++);
        } while (this._noteIdExists(id));
        return id;
    };

    // ============ 选定操作 ============
    PianoRoll.prototype._selectNote = function(note, additive) {
        if (!additive) this.selectedNotes = {};
        if (note) { this.selectedNotes[note.id] = true; this._touchedNote = note; }
        if (this.onSelectionChanged) this.onSelectionChanged(this.getSelectedNotes());
    };

    PianoRoll.prototype._toggleSelection = function(note) {
        if (this.selectedNotes[note.id]) delete this.selectedNotes[note.id];
        else this.selectedNotes[note.id] = true;
        if (this.onSelectionChanged) this.onSelectionChanged(this.getSelectedNotes());
    };

    PianoRoll.prototype._clearSelection = function() {
        this.selectedNotes = {};
        this._touchedNote = null;
        if (this.onSelectionChanged) this.onSelectionChanged([]);
    };

    PianoRoll.prototype.clearSelection = function() {
        this._clearSelection();
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 选择矩形: 直接接收网格坐标 (tick/layer), 滚动时不会偏移
    PianoRoll.prototype._selectByRect = function(tick1, layer1, tick2, layer2, additive) {
        var tickStart = Math.min(tick1, tick2);
        var tickEnd = Math.max(tick1, tick2);
        var layerStart = Math.min(layer1, layer2);
        var layerEnd = Math.max(layer1, layer2);
        if (!additive) this.selectedNotes = {};
        for (var i = 0; i < this.notes.length; i++) {
            var n = this.notes[i];
            if (n.tick >= tickStart && n.tick <= tickEnd && n.layer >= layerStart && n.layer <= layerEnd) {
                this.selectedNotes[n.id] = true;
            }
        }
        if (this.onSelectionChanged) this.onSelectionChanged(this.getSelectedNotes());
    };

    // 从屏幕坐标创建选择矩形: 只保存网格坐标 (tick/layer)。
    // 绘制时再由网格坐标换算屏幕坐标, 因此滚动翻页时选择框始终锚定在网格上, 不会随视口漂移。
    PianoRoll.prototype._makeSelectionRect = function(x1, y1, x2, y2) {
        return {
            tick1: this._clampSelTick(this._screenToTick(x1)),
            layer1: this._clampSelLayer(this._screenToLayer(y1), y1),
            tick2: this._clampSelTick(this._screenToTick(x2)),
            layer2: this._clampSelLayer(this._screenToLayer(y2), y2)
        };
    };

    // 由固定的网格锚点 (_selectStartTick/_selectStartLayer) 与当前光标位置生成选择矩形,
    // 锚点在滚动翻页后仍指向同一格, 选区不会错位。
    PianoRoll.prototype._selectionRectTo = function(x2, y2) {
        return {
            tick1: this._selectStartTick,
            layer1: this._selectStartLayer,
            tick2: this._clampSelTick(this._screenToTick(x2)),
            layer2: this._clampSelLayer(this._screenToLayer(y2), y2)
        };
    };

    // 框选坐标收敛到有效网格: 鼠标移到音轨栏/时间栏/画布外时跟随到边缘,
    // 避免 _screenToLayer 返回 -1 导致选区范围翻转
    PianoRoll.prototype._clampSelTick = function(t) {
        if (!isFinite(t)) return 0;
        return Math.max(0, t);
    };
    PianoRoll.prototype._clampSelLayer = function(l, y) {
        var maxLayer = Math.max(0, (this.trackCount | 0) - 1);
        if (!isFinite(l) || l < 0) {
            // 无法映射到轨道行 (时间栏 / 歌词行 / 画布外): 按上下位置贴到边缘
            if (typeof y === 'number' && this.trackCount > 0) {
                var lastRow = this._rowIndexOfTrack(this.trackCount - 1);
                if (lastRow >= 0) {
                    var lastBottom = this._rowScreenY(lastRow) + this._cfg.cellH * this._zoomY();
                    if (y >= lastBottom) return maxLayer;
                }
            }
            return 0;
        }
        return Math.min(maxLayer, l);
    };

    // ============ 音符拖拽 ============
    PianoRoll.prototype._snapDragPositions = function() {
        this._dragNoteStart = {};
        var ids = Object.keys(this.selectedNotes);
        for (var i = 0; i < ids.length; i++) {
            var idx = this._findNoteById(ids[i]);
            if (idx >= 0) {
                var n = this.notes[idx];
                this._dragNoteStart[ids[i]] = { tick: n.tick, layer: n.layer, key: n.key };
            }
        }
        if (this.onNoteDragStart) this.onNoteDragStart();
    };

    // 开始拖动预览: 记录鼠标相对锚点音符的浮点偏移, 使音符始终跟随鼠标而不跳格
    // anchorId: 被按住的音符 (默认取第一个选中音符), 保证拖动的音符精确跟随鼠标
    // 设计要点:
    //   1) previewTick/previewLayer: 浮点预览位置, 抓取点始终贴着鼠标 (平滑 1:1 跟随)
    //   2) targetTick/targetLayer: 吸附目标格 = 鼠标当前所在格 (floor), 保证"鼠标放在哪格, 松手就落在哪格"
    PianoRoll.prototype._beginDragPreview = function(x, y, anchorId) {
        if (Object.keys(this.selectedNotes).length === 0) { this._dragPreview = null; return; }
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var cellW = cfg.cellW * this._zoomX(), cellH = cfg.cellH * this._zoomY();
        if (cellW <= 0 || cellH <= 0) { this._dragPreview = null; return; }
        var ids = Object.keys(this.selectedNotes);
        var aid = (anchorId && this.selectedNotes[anchorId]) ? anchorId : ids[0];
        var idx = this._findNoteById(aid);
        if (idx < 0) { this._dragPreview = null; return; }
        var base = this.notes[idx];
        // 鼠标在格坐标中的浮点位置 (相对锚点音符的偏移被固定, 移动时音符不跳格)
        var floatTick = (x - pw + this.scrollX) / cellW;
        var floatLayer = (y - cfg.timelineHeight + this.scrollY) / cellH;
        this._dragPreview = {
            anchorId: aid,
            anchorOffTick: floatTick - base.tick,
            anchorOffLayer: floatLayer - base.layer,
            baseTick: base.tick,
            baseLayer: base.layer,
            previewTick: base.tick,
            previewLayer: base.layer,
            targetTick: base.tick,
            targetLayer: base.layer,
            moved: false
        };
    };

    // 更新拖动预览: 音符视觉跟随鼠标 (浮点), 吸附目标格 = 鼠标所在格
    PianoRoll.prototype._updateDragPreview = function(currentX, currentY) {
        var pv = this._dragPreview;
        if (!pv) return;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var cellW = cfg.cellW * this._zoomX(), cellH = cfg.cellH * this._zoomY();
        if (cellW <= 0 || cellH <= 0) return;
        var floatTick = (currentX - pw + this.scrollX) / cellW;
        var floatLayer = (currentY - cfg.timelineHeight + this.scrollY) / cellH;
        // 预览渲染位置: 抓取点贴着鼠标 (浮点, 平滑跟随, 无跳格)
        pv.previewTick = floatTick - pv.anchorOffTick;
        pv.previewLayer = floatLayer - pv.anchorOffLayer;
        // 吸附目标: 鼠标所在格 (floor). 相比 round 锚点偏移, floor 保证无论从音符哪个位置抓取,
        // 松手后音符都落在鼠标当前所在的格子, 避免"永远差一格/有偏差"的感觉
        var tTick = Math.floor(floatTick);
        var tLayer = Math.floor(floatLayer);
        pv.targetTick = Math.max(0, tTick);
        pv.targetLayer = Math.max(0, Math.min(this.trackCount - 1, tLayer));
        if (pv.targetTick !== pv.baseTick || pv.targetLayer !== pv.baseLayer) pv.moved = true;
    };

    PianoRoll.prototype._moveSelectedNotes = function(tickDelta, layerDelta) {
        if (tickDelta === 0 && layerDelta === 0) return;
        var ids = Object.keys(this.selectedNotes);
        for (var i = 0; i < ids.length; i++) {
            var idx = this._findNoteById(ids[i]);
            if (idx < 0) continue;
            var note = this.notes[idx];
            var start = this._dragNoteStart[ids[i]];
            if (!start) continue;
            var newTick = Math.max(0, start.tick + tickDelta);
            var newLayer = Math.max(0, Math.min(this.trackCount - 1, start.layer + layerDelta));
            // 仅当目标格子变化时才更新 (避免精度问题导致卡住)
            if (note.tick !== newTick || note.layer !== newLayer) {
                note.tick = newTick;
                note.layer = newLayer;
            }
        }
        // tick 变化需要重建索引
        if (tickDelta !== 0) this._markNoteIndexDirty();
    };

    // 松手: 把预览目标格提交到音符 (音符在 _updateDragPreview 中已跟随鼠标预览)
    PianoRoll.prototype._finalizeDragMove = function() {
        var pv = this._dragPreview;
        if (pv && pv.moved) {
            this._moveSelectedNotes(pv.targetTick - pv.baseTick, pv.targetLayer - pv.baseLayer);
        }
        this._removeOverlappedNotes();
        this._dragNoteStart = {};
        this._dragPreview = null;
        if (this.onNotesChanged) this.onNotesChanged(this.getSelectedNotes());
    };

    // 移除被移动音符覆盖的其他音符（同一 tick+layer 位置）
    // 注意：完全不允许同一个格子出现多个音符
    PianoRoll.prototype._removeOverlappedNotes = function() {
        var selectedIds = this.selectedNotes;
        var toRemove = [];
        // 建立所有选中音符的位置集合
        var movedPositions = {};
        var selKeys = Object.keys(selectedIds);
        for (var i = 0; i < selKeys.length; i++) {
            var idx = this._findNoteById(selKeys[i]);
            if (idx >= 0) {
                var n = this.notes[idx];
                var posKey = n.tick + '_' + n.layer;
                if (movedPositions[posKey]) {
                    // 多个选中音符移动到了同一位置，后面的删掉
                    toRemove.push(n.id);
                } else {
                    movedPositions[posKey] = true;
                }
            }
        }
        // 找出被覆盖的非选中音符
        for (var j = this.notes.length - 1; j >= 0; j--) {
            var note = this.notes[j];
            if (selectedIds[note.id]) continue;  // 跳过选中的音符
            var posKey = note.tick + '_' + note.layer;
            if (movedPositions[posKey]) {
                toRemove.push(note.id);
            }
        }
        if (toRemove.length > 0) {
            this.removeNotesByIds(toRemove);
        }
    };

    // ============ 长按动画 ============
    var LONG_PRESS_DELAY = 600;

    PianoRoll.prototype._startLongPressTimer = function(note) {
        var self = this;
        this._cancelLongPress();
        this._longPressFired = false;
        this._longPressIsOnNote = !!note;

        this._longPressTimer = setTimeout(function() {
            self._longPressFired = true;
            // 标准触控逻辑: 长按达到延时后, 统一播放长按动画 (按住期间持续 hold)
            // 松开时: 如果没有移动过 → 弹出菜单; 如果移动过 → 已切换到选择框/拖拽模式
            var selectedIds = Object.keys(self.selectedNotes);
            // 无论长按音符还是空白, 手指位置始终播放"大灰白扩散环" (希沃白板风格),
            // 保证触控反馈在任何情况下都稳定可见 (不再受已选音符集合影响)
            self._startLongPressAnimation(selectedIds);
            self._touchMode = 'longpress-anim';
        }, LONG_PRESS_DELAY);
    };

    PianoRoll.prototype._cancelLongPress = function() {
        if (this._longPressTimer) {
            clearTimeout(this._longPressTimer);
            this._longPressTimer = null;
        }
        this._longPressFired = false;
    };

    // 开始长按反馈动画: 音符放大 + 手指位置的灰白扩散环, 完成后保持最后一帧
    PianoRoll.prototype._startLongPressAnimation = function(noteIds) {
        this._isAnimating = true;
        this._animHoldAtEnd = false;
        this._animShrinking = false;
        // 长按反馈使用更快的独立时长 (360ms), 避免沿用播放高亮的 1000ms 而显得迟钝
        this._lpAnimDuration = 360;
        this._animStartTime = performance.now();
        this._animNoteIds = noteIds;
        // 手指位置 (按下点) 的灰白扩散环
        this._lpActive = true;
        this._lpAnimStart = performance.now();
        var self = this;
        var animate = function(timestamp) {
            if (!self._isAnimating || self._animShrinking) return;
            var elapsed = timestamp - self._animStartTime;
            if (elapsed >= self._lpAnimDuration) {
                self._animHoldAtEnd = true;
                self.render();
                return;
            }
            self.render();
            requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
    };

    // 淡出动画 (从当前 scale 平滑回到 1.0) - 用 _animShrinking 标记
    PianoRoll.prototype._fadeOutAnimation = function() {
        // 手指位置的脉冲环随动画一起消失
        this._lpActive = false;
        // 仅在放大 hold 状态下做缩小动画；否则直接停止
        if (this._isAnimating || this._animHoldAtEnd) {
            this._animShrinking = true;
            this._shrinkStartTime = performance.now();
            this._shrinkFromScale = this._getAnimationScale();
            this._isAnimating = false;
            this._animHoldAtEnd = false;
            var self = this;
            var shrinkStep = function() {
                if (!self._animShrinking) return;
                var elapsed = performance.now() - self._shrinkStartTime;
                var dur = 160;
                if (elapsed >= dur) {
                    self._animShrinking = false;
                    self._animNoteIds = null;
                    self._shrinkFromScale = 1;
                    self.render();
                    return;
                }
                self.render();
                requestAnimationFrame(shrinkStep);
            };
            requestAnimationFrame(shrinkStep);
        } else {
            this._animNoteIds = null;
            this._animShrinking = false;
            this.render();
        }
    };

    // 松开时：显示菜单
    PianoRoll.prototype._showContextMenu = function() {
        // 与 _fadeOutAnimation 行为一致：先做缩小动画再显示菜单
        var self = this;
        this._fadeOutAnimation();
        if (this.onContextMenu && Object.keys(this.selectedNotes).length > 0) {
            // 缩短到 60ms 内弹出菜单，但仍先启动缩小
            setTimeout(function() {
                if (self.onContextMenu) {
                    self.onContextMenu(self._touchStartX, self._touchStartY, Object.keys(self.selectedNotes), true);
                }
            }, 80);
        }
        this._pendingContextMenu = false;
    };

    PianoRoll.prototype._getAnimationScale = function() {
        // shrink 阶段: 从 _shrinkFromScale 缓出到 1.0
        if (this._animShrinking) {
            var elapsed = performance.now() - this._shrinkStartTime;
            var dur = 160;
            var t = Math.min(1, elapsed / dur);
            // ease-out cubic
            var eased = 1 - Math.pow(1 - t, 3);
            var from = this._shrinkFromScale || 1.22;
            return from + (1.0 - from) * eased;
        }
        if (!this._isAnimating && !this._animHoldAtEnd) return 1;
        if (this._animHoldAtEnd) return 1.22;
        var elapsed = performance.now() - this._animStartTime;
        // 长按反馈用独立的快速时长 (360ms), 其余场景回退到 _animDuration
        var dur = this._lpAnimDuration || this._animDuration || 360;
        if (elapsed >= dur) return 1.22;
        var t = elapsed / dur;
        // 放大阶段也用 ease-out，避免刚开始突然蹦大
        var easedT = 1 - Math.pow(1 - t, 2.5);
        return 1 + 0.22 * easedT;
    };

    // ============ 放置/删除 动画 ============

    PianoRoll.prototype._addPlaceAnimation = function(note, skipPreview) {
        this._noteAnims.push({
            id: note.id,
            tick: note.tick,
            layer: note.layer,
            instrument: note.instrument,
            key: note.key,
            startTime: performance.now(),
            type: 'place',
            duration: 280
        });
        // 启动连续动画循环（如果还没启动）
        this._startAnimLoop();
        // 播放音色（skipPreview=true 时跳过，避免录制模式下双重播放）
        if (!skipPreview && this.onNotePreview && note.key !== undefined) {
            this.onNotePreview(note.instrument, note.key);
        }
    };

    PianoRoll.prototype._addDeleteAnimation = function(note) {
        // 关键：动画期间要保证 note 仍在 notes 列表中，否则 _drawNotes 会直接消失。
        // 注意：删除时调用者必须先用 removeNote 把 note 从主列表删除；
        // 动画使用 _noteAnims 中的快照坐标来维持视觉。
        var noteId = note.id;
        this._noteAnims.push({
            id: noteId,
            tick: note.tick,
            layer: note.layer,
            instrument: note.instrument,
            key: note.key,
            startTime: performance.now(),
            type: 'delete',
            duration: 260
        });
        this._startAnimLoop();
    };

    // 启动动画循环：使用 rAF 让所有 _noteAnims / 播放高亮 期间持续 render (节流到 30fps)
    PianoRoll.prototype._startAnimLoop = function() {
        if (this._animLoopRunning) return;
        this._animLoopRunning = true;
        var self = this;
        var _lastAnimFrame = 0;
        var step = function(timestamp) {
            if (!self._animLoopRunning) return;
            // 节流: 最多 30fps (每 33ms 渲染一次)
            if (timestamp - _lastAnimFrame < 33) {
                self._animLoopRAF = requestAnimationFrame(step);
                return;
            }
            _lastAnimFrame = timestamp;
            self._processNoteAnims();
            self._processPlayHighlights();
            if (!self.isPlaying) self.render();
            if (self._noteAnims.length > 0 || self._hasActiveHighlights()) {
                self._animLoopRAF = requestAnimationFrame(step);
            } else {
                self._animLoopRunning = false;
                self._animLoopRAF = null;
            }
        };
        self._animLoopRAF = requestAnimationFrame(step);
    };

    PianoRoll.prototype._processNoteAnims = function() {
        var now = performance.now();
        var alive = [];
        for (var i = 0; i < this._noteAnims.length; i++) {
            if (now - this._noteAnims[i].startTime < this._noteAnims[i].duration) {
                alive.push(this._noteAnims[i]);
            }
        }
        this._noteAnims = alive;
    };

    // ============ 轨道排序平滑动画 (rAF 缓动) ============
    // 拖动让位 / 松手归位共用一个 rAF 循环: 对 target 中的 layer 做指数缓动, 收敛后自动停表。
    PianoRoll.prototype._startTrackAnim = function() {
        if (!this._trackAnim || this._trackAnim.raf) return;
        var self = this;
        var step = function() {
            var anim = self._trackAnim;
            var off = anim.off, target = anim.target;
            var dragging = self._isDraggingTrack && self._draggedTrackLayer >= 0;
            var dragged = self._draggedTrackLayer;
            var done = true;
            for (var k in target) {
                if (off[k] === undefined) off[k] = 0;
                // 被拖轨道由跟手逻辑直接控制, 不参与缓动
                if (dragging && +k === dragged) continue;
                off[k] += (target[k] - off[k]) * 0.28;
                if (Math.abs(target[k] - off[k]) < 0.5) {
                    off[k] = target[k];
                } else {
                    done = false;
                }
            }
            self.requestRender();
            if (!done) {
                anim.raf = requestAnimationFrame(step);
                return;
            }
            anim.raf = null;
            // 拖动中收敛只说明让位到位, 不提交重排; 松手后的收敛才提交
            if (!dragging) self._commitTrackReorderIfPending();
        };
        this._trackAnim.active = true;
        this._trackAnim.raf = requestAnimationFrame(step);
    };

    // 停止循环并清空位移 (取消拖拽/打断长按时调用)
    PianoRoll.prototype._stopTrackAnim = function() {
        if (!this._trackAnim) return;
        if (this._trackAnim.raf) {
            cancelAnimationFrame(this._trackAnim.raf);
            this._trackAnim.raf = null;
        }
        this._trackAnim.off = {};
        this._trackAnim.target = {};
        this._trackAnim.active = false;
        this._trackAnimPendingReorder = null;
        this._trackDragCreateLane = false;
    };

    // 拖动手柄命中 → 行号 + 拖拽类型 (NBS / 歌词 / 音频共用同一套状态机)
    // 返回值 < 0 表示该手柄已失效, 调用方回退到第 0 行
    PianoRoll.prototype._dragRowOfHit = function(hit) {
        var row = -1;
        if (hit.type === 'lyric-drag') {
            this._trackDragKind = 'lyric';
            row = this._rowIndexOfLyric(hit.lane);
        } else if (hit.type === 'audio-drag') {
            this._trackDragKind = 'audio';
            row = this._rowIndexOfAudio(hit.lane);
        } else {
            this._trackDragKind = 'track';
            row = this._rowIndexOfTrack(hit.layer);
        }
        return row >= 0 ? row : 0;
    };

    // 拖动中统一处理 (桌面鼠标 + 触屏共用): 更新落点行 + 跟手/让位偏移动画
    //   _trackDragKind: 'track' 在 NBS 轨道行内排序; 'lyric'/'audio' 可落到任意行 (据此换算插入位置)
    PianoRoll.prototype._updateTrackDrag = function(screenYAbsolute) {
        if (!this._isDraggingTrack || this._draggedTrackLayer < 0) return;
        var cellH = this._cfg.cellH * this._zoomY();
        var dragged = this._draggedTrackLayer;   // 行号
        var isLyric = (this._trackDragKind === 'lyric');
        var isAudio = (this._trackDragKind === 'audio');
        var kindType = isLyric ? 'lyric' : (isAudio ? 'audio' : 'track');
        var layout = this._rowLayout();
        var lastRow = this._rowCount() - 1;
        // 可落点行区间 (歌词/音频行可落到任意行, NBS 轨道只在轨道行内排序)
        var rangeFrom = 0;
        var rangeTo = lastRow;
        if (!isLyric && !isAudio) {
            rangeTo = (this.trackCount > 0) ? this._rowIndexOfTrack(this.trackCount - 1) : -1;
        }
        if (rangeTo < rangeFrom) return;
        var rawTarget = Math.floor((screenYAbsolute - this._cfg.timelineHeight + this.scrollY) / cellH);
        if (!isFinite(rawTarget)) rawTarget = rangeFrom;
        // NBS 轨道拖到所有片段组之外 (最后一条 NBS 轨道下方的空白区) → 新建片段轨道
        this._trackDragCreateLane = false;
        if (!isLyric && !isAudio) {
            var lastTrackRow = (this.trackCount > 0) ? this._rowIndexOfTrack(this.trackCount - 1) : -1;
            if (lastTrackRow >= 0 && rawTarget > lastTrackRow) {
                this._trackDragCreateLane = true;
            }
        }
        var target = rawTarget;
        if (target < rangeFrom) target = rangeFrom;
        if (target > rangeTo) target = rangeTo;
        // NBS 轨道排序时, 落在歌词/音频行的落点吸附到最近的 NBS 轨道行
        if (!isLyric && !isAudio) {
            var up = target, down = target, found = -1;
            while (up >= rangeFrom || down <= rangeTo) {
                var ru = (up >= rangeFrom) ? layout.rows[up] : null;
                if (ru && ru.type === 'track') { found = up; break; }
                var rd = (down <= rangeTo) ? layout.rows[down] : null;
                if (rd && rd.type === 'track') { found = down; break; }
                up--; down++;
                if (up < rangeFrom && down > rangeTo) break;
            }
            if (found >= 0) target = found;
        }
        this._dragTargetLayer = target;

        var off = this._trackAnim.off, tgt = this._trackAnim.target;
        // 被拖轨道: 精确跟随鼠标 (不缓动); 记下松手时将吸附到的位置差
        off[dragged] = screenYAbsolute - this._trackDragGrabY;
        tgt[dragged] = (target - dragged) * cellH;
        // 其余轨道平滑让位:
        //   NBS 轨道只让同类型轨道 (歌词/音频靠 after 定位, 不随行号重排);
        //   歌词/音频是插入式移动, 经过的所有行都要让出空位, 才有上下移动的动画
        var shiftAllTypes = isLyric || isAudio;
        for (var row = rangeFrom; row <= rangeTo; row++) {
            if (row === dragged) continue;
            var item = layout.rows[row];
            if (!item) continue;
            if (!shiftAllTypes && item.type !== kindType) continue;
            if (off[row] === undefined) off[row] = 0;
            if (target > dragged && row > dragged && row <= target) {
                tgt[row] = -cellH;
            } else if (target < dragged && row >= target && row < dragged) {
                tgt[row] = cellH;
            } else {
                tgt[row] = 0;
            }
        }
        this._startTrackAnim();
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 松手: 保持让位轨道不动, 只让被拖轨道缓动吸附到落点, 收敛后再提交重排
    PianoRoll.prototype._settleTrackDrag = function() {
        var from = this._draggedTrackLayer;
        var to = this._dragTargetLayer;
        var cellH = this._cfg.cellH * this._zoomY();
        this._isDraggingTrack = false;
        var createNewLane = !!this._trackDragCreateLane && this._trackDragKind === 'track';
        this._trackDragCreateLane = false;
        if (from >= 0 && to >= 0 && (from !== to || createNewLane)) {
            // 记录本次重排的类型 (行号 + NBS/歌词/音频), 与提交时机无关
            this._trackAnimPendingReorder = { from: from, to: to, kind: this._trackDragKind, createNewLane: createNewLane };
            this._trackAnim.target[from] = createNewLane ? 0 : (to - from) * cellH;
        } else {
            this._trackAnimPendingReorder = null;
            if (from >= 0) this._trackAnim.target[from] = 0;
        }
        this._draggedTrackLayer = -1;
        this._dragTargetLayer = -1;
        this._fullRedrawNeeded = true;
        this._startTrackAnim();
    };

    // 动画收敛: 清空位移并按需提交一次轨道重排
    PianoRoll.prototype._commitTrackReorderIfPending = function() {
        if (this._trackAnim.raf) {
            cancelAnimationFrame(this._trackAnim.raf);
            this._trackAnim.raf = null;
        }
        var pending = this._trackAnimPendingReorder;
        this._trackAnimPendingReorder = null;
        this._trackAnim.off = {};
        this._trackAnim.target = {};
        this._trackAnim.active = false;
        if (pending) {
            // 三类轨道共用同一套「行号 → 目标」换算, 只是提交入口不同:
            //   track → 目标 NBS 轨道层号;  lyric / audio → 插入位置 after
            var layout = this._rowLayout();
            var fromRow = layout.rows[pending.from];
            var toRow = layout.rows[pending.to];
            // 目标行(含)之前有多少条 NBS 轨道 → after (第几条 NBS 轨道下方, -1 = 最上方)
            // 歌词/音频拖动时已在拖动阶段算好插入槽, 优先使用 (行号经过视觉吸附, 反推会有偏差)
            var after = -1;
            if (typeof pending.after === 'number') {
                after = pending.after;
            } else {
                var limit = Math.min(pending.to, layout.rows.length - 1);
                for (var r = 0; r <= limit; r++) {
                    if (layout.rows[r] && layout.rows[r].type === 'track') after++;
                }
            }
            if (pending.kind === 'lyric') {
                if (this.onReorderLyricLane && fromRow && fromRow.lane >= 0) {
                    this.onReorderLyricLane(fromRow.lane, after);
                }
            } else if (pending.kind === 'audio') {
                if (this.onReorderAudioLane && fromRow && fromRow.lane >= 0) {
                    this.onReorderAudioLane(fromRow.lane, after);
                }
            } else if (fromRow && toRow) {
                if (this.onReorderTrack) {
                    if (fromRow.layer >= 0 && toRow.layer >= 0) {
                        this.onReorderTrack(fromRow.layer, toRow.layer, !!pending.createNewLane);
                    }
                } else if (this.onMoveTrack) {
                    // 无拖拽排序回调时退化为逐格移动
                    var dir = (toRow.layer > fromRow.layer) ? 1 : -1;
                    var steps = Math.abs(toRow.layer - fromRow.layer);
                    for (var s = 0; s < steps; s++) {
                        this.onMoveTrack(fromRow.layer + s * dir, dir);
                    }
                }
            }
        }
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 获取动画进度 0..1
    PianoRoll.prototype._getAnimProgress = function(noteId, type) {
        for (var i = 0; i < this._noteAnims.length; i++) {
            var a = this._noteAnims[i];
            if (a.id === noteId && a.type === type) {
                return Math.min(1, (performance.now() - a.startTime) / a.duration);
            }
        }
        return -1;
    };

    // ============ 音符播放高亮动画 ============
    PianoRoll.prototype.highlightPlayingNotes = function(noteArray) {
        if (!noteArray || noteArray.length === 0) return;
        var now = performance.now();
        var map = this._playHighlights;
        for (var i = 0; i < noteArray.length; i++) {
            var n = noteArray[i];
            if (!n || !n.id) continue;
            map.set(n.id, now);
        }
        if (!this._animLoopRunning) {
            this._processPlayHighlights();
            if (this._hasActiveHighlights()) this._startAnimLoop();
        }
    };

    PianoRoll.prototype.clearPlayHighlights = function() {
        this._playHighlights = new Map();
        this.clearTrackHighlights();
    };

    PianoRoll.prototype._processPlayHighlights = function() {
        var now = performance.now();
        var dur = this._animDuration || 1000;
        var map = this._playHighlights;
        if (map && map.size) {
            // Map.forEach 中删除当前项是安全的, 且不分配键数组
            map.forEach(function(start, id) {
                if (now - start >= dur) map.delete(id);
            });
        }
        this._processTrackHighlights();
    };

    PianoRoll.prototype._hasActiveHighlights = function() {
        if (this._playHighlights && this._playHighlights.size > 0) return true;
        for (var k in this._trackHighlights) {
            if (Object.prototype.hasOwnProperty.call(this._trackHighlights, k)) return true;
        }
        return false;
    };

    // ============ 音符触发时轨道高亮 ============
    PianoRoll.prototype.setTrackHighlightEnabled = function(enabled) {
        this.trackHighlightEnabled = !!enabled;
        if (!this.trackHighlightEnabled) this._trackHighlights = {};
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.setTrackHighlightColorEnabled = function(enabled) {
        this.trackHighlightColorEnabled = !!enabled;
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 高亮位置模式: 'pitch' 根据音调(默认) / 'volume' 根据音量
    PianoRoll.prototype.setTrackHighlightPositionMode = function(mode) {
        this.trackHighlightPositionMode = (mode === 'volume') ? 'volume' : 'pitch';
        this._fullRedrawNeeded = true;
        this.render();
    };

    // Minecraft 音符盒音域 F#3(33) ~ F#5(57), 共 24 个半音。
    // 把音符音调映射为音轨信息栏内的横向位置; 超出音域时取最值 (贴左/贴右)。
    PianoRoll.prototype._pitchToPanelX = function(key, pw) {
        var k = Number(key);
        if (!isFinite(k)) return pw * 0.5;
        var span = MINECRAFT_PITCH_MAX - MINECRAFT_PITCH_MIN;
        var frac = (k - MINECRAFT_PITCH_MIN) / span;
        if (frac < 0) frac = 0;
        if (frac > 1) frac = 1;
        return pw * frac;
    };

    PianoRoll.prototype.clearTrackHighlights = function() {
        this._trackHighlights = {};
    };

    // 播放到某个 tick 时调用: 记录该 tick 触发音符所在轨道的高亮。
    // 同一轨道允许多个高亮实例并发叠加 (短时间重复触发时不会互相阻塞, 呈现彩色闪烁效果)。
    // 同一批音符中同一轨道有多个音符时, 保留音量最大者 (决定高亮中心位置与颜色)。
    PianoRoll.prototype.highlightTriggeredTracks = function(noteArray) {
        if (!this.trackHighlightEnabled || !noteArray || noteArray.length === 0) return;
        var now = performance.now();
        var duration = this._animDuration || 600;

        var best = {};
        for (var i = 0; i < noteArray.length; i++) {
            var n = noteArray[i];
            if (!n || n.layer === undefined || n.layer === null || n.layer < 0) continue;
            var vol = (n.velocity === undefined || n.velocity === null) ? 100 : Number(n.velocity);
            if (!isFinite(vol)) vol = 100;
            vol = Math.max(0, Math.min(100, vol));
            var prevBest = best[n.layer];
            if (!prevBest || vol > prevBest.volume) {
                best[n.layer] = { volume: vol, instrument: n.instrument, key: n.key };
            }
        }

        for (var layerKey in best) {
            if (!Object.prototype.hasOwnProperty.call(best, layerKey)) continue;
            var b = best[layerKey];
            var list = this._trackHighlights[layerKey];
            if (!list) {
                list = [];
                this._trackHighlights[layerKey] = list;
            }
            list.push({
                startTime: now,
                duration: duration,
                color: this._getInstrumentColor(b.instrument),
                volume: b.volume,
                key: b.key
            });
            // 并发上限: 密集音符下丢弃最旧实例, 避免叠加过曝与无限增长
            var maxConcurrent = 6;
            if (list.length > maxConcurrent) list.splice(0, list.length - maxConcurrent);
        }
        if (!this.isPlaying && !this._animLoopRunning) this._startAnimLoop();
    };

    PianoRoll.prototype._processTrackHighlights = function() {
        var now = performance.now();
        var keys = Object.keys(this._trackHighlights);
        for (var i = 0; i < keys.length; i++) {
            var list = this._trackHighlights[keys[i]];
            if (!list || !list.length) {
                delete this._trackHighlights[keys[i]];
                continue;
            }
            for (var j = list.length - 1; j >= 0; j--) {
                if (now - list[j].startTime >= list[j].duration) list.splice(j, 1);
            }
            if (!list.length) delete this._trackHighlights[keys[i]];
        }
    };

    // hex 颜色 + 透明度 → rgba 字符串 (用于渐变淡出)
    PianoRoll.prototype._colorWithAlpha = function(color, alpha) {
        var c = String(color || '#4cc2ff').trim();
        if (c.charAt(0) === '#') {
            var hex = c.slice(1);
            if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
            var r = parseInt(hex.slice(0, 2), 16);
            var g = parseInt(hex.slice(2, 4), 16);
            var b = parseInt(hex.slice(4, 6), 16);
            if (isFinite(r) && isFinite(g) && isFinite(b)) {
                return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(3) + ')';
            }
        }
        return c;
    };

    // _ensureGridCache 已移除，改用全量渲染

    // ---- 音轨面板多选 (Ctrl/Shift+点击静音圆钮) ----
    PianoRoll.prototype._isTrackPanelSelected = function(layer) {
        return this.trackPanelSelectedLayers.indexOf(layer) >= 0;
    };

    PianoRoll.prototype._toggleTrackPanelSelect = function(layer) {
        var list = this.trackPanelSelectedLayers;
        var idx = list.indexOf(layer);
        if (idx >= 0) list.splice(idx, 1);
        else list.push(layer);
    };

    // 点击某个轨道开关时实际作用的轨道列表: 多选且点中已选轨道时批量, 否则仅当前轨道
    PianoRoll.prototype._targetTrackLayers = function(layer) {
        var sel = this.trackPanelSelectedLayers || [];
        if (sel.length > 1 && sel.indexOf(layer) >= 0) return sel.slice();
        return [layer];
    };

    // 处理音轨面板点击命中 (鼠标/触摸共用)
    PianoRoll.prototype._handleTrackPanelHit = function(hit, e) {
        if (hit.type === 'addentry') {
            // 「添加」下拉按钮: 展开/收起轨道类型菜单 (NBS 音轨 / 歌词轨道 / 音频轨道)
            this._addEntryToggleAt = performance.now();
            if (this.onAddTrackMenu) this.onAddTrackMenu(e.clientX, e.clientY);
            // 菜单在按下瞬间打开, mouseup 会落在菜单上导致按下态无法复位,
            // 这里主动清掉, 否则按钮会一直停留在缩小/高亮状态
            var self = this;
            setTimeout(function() {
                if (self._trackPanelPressed && self._trackPanelPressed.type === 'addentry') {
                    self._trackPanelPressed = null;
                    self._addEntryReleaseAt = performance.now();
                    self._fullRedrawNeeded = true;
                    self.requestRender();
                }
            }, 0);
            return;
        }
        // ---- 歌词轨道行 ----
        if (hit.type === 'lyric-delete') {
            if (this.onDeleteLyricLane) this.onDeleteLyricLane(hit.lane);
            return;
        }
        if (hit.type === 'lyric-name') {
            // 阻止 mousedown 的默认聚焦行为: 否则刚创建并 focus 的输入框会立刻 blur 提交
            if (e && e.preventDefault) e.preventDefault();
            var lyLayout = this._getLyricLaneButtonLayout(this._cfg.cellH * this._zoomY());
            var lyY = this._rowScreenY(this._lyricRow(hit.lane));
            this._showLyricLaneNameEditor(hit.lane, lyLayout.nameStart, lyY, lyLayout.nameEnd - lyLayout.nameStart);
            return;
        }
        if (hit.type === 'lyric-drag') {
            // 拖动排序: 由 _onMouseDown / _onTouchStart 的长按拖动逻辑处理
            return;
        }
        // ---- 音频轨道行 ----
        if (hit.type === 'audio-delete') {
            if (this.onDeleteAudioLane) this.onDeleteAudioLane(hit.lane);
            return;
        }
        if (hit.type === 'audio-name') {
            if (e && e.preventDefault) e.preventDefault();
            var auLayout = this._getLyricLaneButtonLayout(this._cfg.cellH * this._zoomY());
            var auY = this._rowScreenY(this._rowIndexOfAudio(hit.lane));
            this._showAudioLaneNameEditor(hit.lane, auLayout.nameStart, auY, auLayout.nameEnd - auLayout.nameStart);
            return;
        }
        if (hit.type === 'audio-drag') {
            // 拖动排序: 由 _onMouseDown / _onTouchStart 的长按拖动逻辑处理
            return;
        }
        if (hit.type === 'name') {
            // 阻止 mousedown 默认行为 (导致输入框刚获得焦点就被浏览器移走 → 立即 blur 提交并消失)
            if (e && e.preventDefault) e.preventDefault();
            var layout = this._getTrackButtonLayout(this._cfg.cellH * this._zoomY());
            var nameY = this._layerBaseY(hit.layer);
            this._showTrackNameEditor(hit.layer, layout.nameStart, nameY, layout.nameEnd - layout.nameStart);
            return;
        }
        if (hit.type === 'selectall') {
            // 全选按钮：追加到当前选择，而不是替换
            this.selectNotesInLayer(hit.layer, true);
            if (this.onSelectAllInLayer) this.onSelectAllInLayer(hit.layer);
            return;
        }
        if (hit.type === 'drag') {
            // 拖动手柄: 由 _onMouseDown/_onTouchStart 处理长按拖动, 不在此处理
            return;
        }
        if (hit.type === 'more') {
            // 更多按钮: 显示 M/S/音量/删除 菜单
            this._showTrackMoreMenu(hit.layer, e.clientX, e.clientY);
            return;
        }
        if (hit.type === 'delete') {
            if (this.onDeleteTrack) this.onDeleteTrack(hit.layer);
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }
        var info = this.getTrackInfo(hit.layer);
        var updated = { name: info.name, muted: info.muted, solo: info.solo, volume: info.volume };
        if (hit.type === 'mute') {
            var additive = !!(e && (e.ctrlKey || e.metaKey || e.shiftKey));
            if (additive) {
                // Ctrl/Shift + 点击: 只增选/取消选中轨道, 不立刻切换静音
                this._toggleTrackPanelSelect(hit.layer);
                this._fullRedrawNeeded = true;
                this.render();
                return;
            }
            var targets = this._targetTrackLayers(hit.layer);
            var newMuted = !info.muted;
            if (targets.length > 1) {
                if (this.onTrackMuteToggle) {
                    this.onTrackMuteToggle(targets, newMuted);
                } else {
                    for (var ti = 0; ti < targets.length; ti++) {
                        var tin = this.getTrackInfo(targets[ti]) || {};
                        var tup = { name: tin.name, muted: newMuted, solo: tin.solo, volume: tin.volume };
                        this.setTrackInfo(targets[ti], tup);
                        if (this.onTrackChanged) this.onTrackChanged(targets[ti], tup);
                    }
                }
                this._fullRedrawNeeded = true;
                this.render();
                return;
            }
            // 单选点击: 清除之前的轨道多选
            this.trackPanelSelectedLayers = [];
            updated.muted = newMuted;
        } else if (this.trackPanelSelectedLayers.length) {
            this.trackPanelSelectedLayers = [];
        }
        this.setTrackInfo(hit.layer, updated);
        if (this.onTrackChanged) this.onTrackChanged(hit.layer, updated);
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 右键静音开关: 独奏 (静音其他轨道, 其他按钮同步熄灭)
    // 多选轨道时: 独奏整个选区
    PianoRoll.prototype._toggleTrackSolo = function(layer) {
        var targets = this._targetTrackLayers(layer);
        if (this.onToggleSolo) {
            this.onToggleSolo(targets.length > 1 ? targets : layer);
            return;
        }
        // 兜底: 没有应用层回调时, 按独奏规则切换其他轨道
        var isTarget = {};
        for (var t = 0; t < targets.length; t++) isTarget[targets[t]] = true;
        var targetMuted = false, othersAudible = false;
        for (var n = 0; n < this.trackCount; n++) {
            var ni = this.getTrackInfo(n) || {};
            if (isTarget[n]) { if (ni.muted) targetMuted = true; }
            else if (!ni.muted) othersAudible = true;
        }
        var isolate = targetMuted || othersAudible;
        for (var i = 0; i < this.trackCount; i++) {
            var info = this.getTrackInfo(i) || {};
            var muted = isolate ? !isTarget[i] : false;
            this.setTrackInfo(i, { name: info.name, muted: muted, solo: false, volume: info.volume });
            if (this.onTrackChanged) this.onTrackChanged(i, this.getTrackInfo(i));
        }
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 音轨更多菜单 (M / S / 音量 / 删除)
    PianoRoll.prototype._showTrackMoreMenu = function(layer, clientX, clientY) {
        var self = this;
        var existing = document.getElementById('track-more-menu');
        if (existing) existing.remove();

        var trackInfo = this.getTrackInfo(layer);
        var translate = window.WebNBSI18n && WebNBSI18n.translate ? WebNBSI18n.translate : function(text) { return text; };
        var menu = document.createElement('div');
        menu.id = 'track-more-menu';
        menu.style.cssText = 'position:fixed;z-index:10002;background:rgba(22,33,62,0.98);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:4px;box-shadow:0 8px 32px rgba(0,0,0,0.5);color:#eaeaea;font-size:13px;min-width:120px;';

        function addItem(label, onClick, danger) {
            var item = document.createElement('div');
            item.style.cssText = 'padding:8px 12px;border-radius:4px;cursor:pointer;white-space:nowrap;' + (danger ? 'color:#ff6b6b;' : '');
            item.textContent = label;
            item.addEventListener('mouseenter', function() { item.style.background = 'rgba(255,255,255,0.08)'; });
            item.addEventListener('mouseleave', function() { item.style.background = 'transparent'; });
            item.addEventListener('click', function(ev) {
                ev.stopPropagation();
                onClick();
                menu.remove();
                document.removeEventListener('mousedown', closeHandler, true);
                document.removeEventListener('touchstart', closeHandler, true);
            });
            menu.appendChild(item);
        }

        addItem(translate(trackInfo.muted ? '取消静音' : '静音') + ' (M)', function() {
            var info = self.getTrackInfo(layer);
            var updated = { name: info.name, muted: !info.muted, solo: info.solo, volume: info.volume };
            self.setTrackInfo(layer, updated);
            if (self.onTrackChanged) self.onTrackChanged(layer, updated);
            self._fullRedrawNeeded = true;
            self.render();
        });
        addItem(translate(trackInfo.solo ? '取消独奏' : '独奏') + ' (S)', function() {
            var info = self.getTrackInfo(layer);
            var updated = { name: info.name, muted: info.muted, solo: !info.solo, volume: info.volume };
            self.setTrackInfo(layer, updated);
            if (self.onTrackChanged) self.onTrackChanged(layer, updated);
            self._fullRedrawNeeded = true;
            self.render();
        });
        // 音量旋钮 (与片段模式侧栏一致: 垂直拖动 / 双击复位)
        var volInit = (trackInfo.volume !== undefined ? trackInfo.volume : 100);
        var volRow = document.createElement('div');
        volRow.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 12px;';
        volRow.innerHTML = '<span style="flex:1;">' + translate('音量') + '</span>'
            + '<div class="seg-lane-knob" style="width:24px;height:24px;--seg-v:' + volInit + ';">'
            + '<div class="seg-lane-knob-dial" style="transform:rotate(' + (volInit * 2.7 - 135) + 'deg)"></div></div>'
            + '<span class="seg-lane-knob-val" style="min-width:26px;text-align:right;">' + volInit + '</span>';
        (function() {
            var knobEl = volRow.querySelector('.seg-lane-knob');
            var dialEl = volRow.querySelector('.seg-lane-knob-dial');
            var valEl = volRow.querySelector('.seg-lane-knob-val');
            var cur = volInit;
            var drag = null;
            var applyKnob = function(v) {
                cur = Math.max(0, Math.min(100, Math.round(v)));
                knobEl.style.setProperty('--seg-v', cur);
                knobEl.classList.toggle('zero', cur <= 0);
                dialEl.style.transform = 'rotate(' + (cur * 2.7 - 135) + 'deg)';
                valEl.textContent = cur;
            };
            knobEl.addEventListener('pointerdown', function(ev) {
                ev.preventDefault();
                ev.stopPropagation();
                drag = { y: ev.clientY, v: cur };
                if (self.onVolumeChangeStart) self.onVolumeChangeStart(layer);
                try { knobEl.setPointerCapture(ev.pointerId); } catch (er) {}
            });
            knobEl.addEventListener('pointermove', function(ev) {
                if (!drag) return;
                ev.preventDefault();
                applyKnob(drag.v + (drag.y - ev.clientY) * 0.4);
                self._previewTrackVolume(layer, cur);
            });
            var endDrag = function() {
                if (!drag) return;
                drag = null;
                self._commitTrackVolume(layer, cur);
            };
            knobEl.addEventListener('pointerup', endDrag);
            knobEl.addEventListener('pointercancel', endDrag);
            knobEl.addEventListener('dblclick', function() {
                applyKnob(100);
                self._commitTrackVolume(layer, 100);
            });
        })();
        menu.appendChild(volRow);
        addItem(translate('删除音轨'), function() {
            if (self.onDeleteTrack) self.onDeleteTrack(layer);
            self._fullRedrawNeeded = true;
            self.render();
        }, true);

        document.body.appendChild(menu);
        if (window.WebNBSPositionFlyout) {
            window.WebNBSPositionFlyout(menu, { left: clientX, right: clientX, top: clientY, bottom: clientY });
        }

        // 点击外部关闭
        var closeHandler = function(ev) {
            if (!menu.contains(ev.target)) {
                menu.remove();
                document.removeEventListener('mousedown', closeHandler, true);
                document.removeEventListener('touchstart', closeHandler, true);
            }
        };
        setTimeout(function() {
            document.addEventListener('mousedown', closeHandler, true);
            document.addEventListener('touchstart', closeHandler, true);
        }, 50);
    };

    // 音量旋钮: 拖动时只更新本地显示 (不写回存储, 避免每帧重建轨道), 松手时再提交
    PianoRoll.prototype._previewTrackVolume = function(layer, val) {
        val = Math.max(0, Math.min(100, Math.round(val)));
        var info = this.getTrackInfo(layer);
        if (info.volume === val) return val;
        this.setTrackInfo(layer, { name: info.name, muted: info.muted, solo: info.solo, volume: val });
        this._fullRedrawNeeded = true;
        this.render();
        return val;
    };

    // 提交最终音量 (持久化 + 通知外部)
    PianoRoll.prototype._commitTrackVolume = function(layer, val) {
        val = Math.max(0, Math.min(100, Math.round(val)));
        this._previewTrackVolume(layer, val);
        if (this.onSetTrackVolume) this.onSetTrackVolume(layer, val);
    };

    // 双击音量旋钮 → 复位 100%
    PianoRoll.prototype._tryVolumeKnobDoubleClick = function(e) {
        if (this.segmentsEditMode) return false;
        var rect = this.canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        if (x >= this._currentPanelWidth || y < this._cfg.timelineHeight) return false;
        var hit = this._hitTestTrackPanel(x, y);
        if (!hit || hit.type !== 'volume') return false;
        if (this.onVolumeChangeStart) this.onVolumeChangeStart(hit.layer);
        this._commitTrackVolume(hit.layer, 100);
        return true;
    };

    // 显示音轨名称编辑器 (HTML input 覆盖)
    PianoRoll.prototype._showTrackNameEditor = function(layer, x, y, width) {
        var self = this;
        // 清理之前的编辑器
        if (this._trackNameInput) {
            this._trackNameInput.remove();
            this._trackNameInput = null;
        }
        var trackInfo = this.getTrackInfo(layer);
        var touchUI = !this._isDesktop || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        var input = document.createElement('input');
        input.type = 'text';
        input.value = trackInfo.name || ('Layer ' + (layer + 1));
        // 触屏 16px: 防止 iOS 聚焦输入框时自动放大页面
        var fs = touchUI ? 16 : 11;
        var w = Math.max(60, width || 60);
        input.style.cssText = 'position:fixed;z-index:10000;background:#1a1a2e;color:#d0d0d0;border:1px solid #4ecdc4;'
            + 'border-radius:3px;padding:2px 4px;font-size:' + fs + 'px;font-family:inherit;width:' + w + 'px;'
            + 'box-sizing:border-box;outline:none;-webkit-user-select:text;user-select:text;';
        var rect = this.canvas.getBoundingClientRect();
        input.style.left = (rect.left + x) + 'px';
        input.style.top = (rect.top + y + Math.max(0, (this._cfg.cellH * this._zoomY() - (fs + 8)) / 2)) + 'px';
        document.body.appendChild(input);
        this._trackNameInput = input;
        // 输入框内的按下不应冒泡回画布, 避免再次触发音轨面板命中/失焦
        var stopEvt = function(ev) { ev.stopPropagation(); };
        input.addEventListener('mousedown', stopEvt);
        input.addEventListener('touchstart', stopEvt, { passive: true });
        // 下一帧再聚焦: mousedown/touchstart 的默认行为结束后再获取焦点, 否则会被立刻 blur
        requestAnimationFrame(function() {
            if (self._trackNameInput !== input) return;
            input.focus();
            input.select();
        });

        var committed = false;
        var commit = function() {
            if (committed) return;
            committed = true;
            var newName = input.value.trim();
            if (newName && newName !== trackInfo.name && self.onTrackRename) {
                self.onTrackRename(layer, newName);
            }
            input.remove();
            if (self._trackNameInput === input) self._trackNameInput = null;
        };
        input.addEventListener('blur', commit);
        input.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
            if (e.key === 'Escape') { input.value = trackInfo.name || ''; input.blur(); }
        });
    };


    // 歌词轨道名称编辑浮层 (与 NBS 轨道重命名同一交互)
    PianoRoll.prototype._showLyricLaneNameEditor = function(lane, x, y, width) {
        var self = this;
        if (this._trackNameInput) {
            this._trackNameInput.remove();
            this._trackNameInput = null;
        }
        var info = (this.lyricLanes && this.lyricLanes[lane]) || {};
        var input = document.createElement('input');
        input.type = 'text';
        input.value = info.name || '';
        input.style.cssText = 'position:fixed;z-index:10000;background:#1a1a2e;color:#e6c9d5;border:1px solid #e94560;border-radius:3px;padding:2px 4px;font-size:11px;font-family:inherit;width:' + Math.max(60, width) + 'px;';
        var rect = this.canvas.getBoundingClientRect();
        input.style.left = (rect.left + x) + 'px';
        input.style.top = (rect.top + y) + 'px';
        document.body.appendChild(input);
        this._trackNameInput = input;
        input.focus();
        input.select();

        var commit = function() {
            var newName = input.value.trim();
            if (newName && self.onRenameLyricLane) self.onRenameLyricLane(lane, newName);
            input.remove();
            if (self._trackNameInput === input) self._trackNameInput = null;
        };
        input.addEventListener('blur', commit);
        input.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
            if (e.key === 'Escape') { input.value = info.name || ''; input.blur(); }
        });
    };

    // 音频轨道名称编辑浮层 (与歌词轨道重命名同一交互, 边框青蓝色系)
    PianoRoll.prototype._showAudioLaneNameEditor = function(lane, x, y, width) {
        var self = this;
        if (this._trackNameInput) {
            this._trackNameInput.remove();
            this._trackNameInput = null;
        }
        var info = (this.audioLanes && this.audioLanes[lane]) || {};
        var input = document.createElement('input');
        input.type = 'text';
        input.value = info.name || '';
        input.style.cssText = 'position:fixed;z-index:10000;background:#1a1a2e;color:#bfe3ee;border:1px solid #3d9db8;border-radius:3px;padding:2px 4px;font-size:11px;font-family:inherit;width:' + Math.max(60, width) + 'px;';
        var rect = this.canvas.getBoundingClientRect();
        input.style.left = (rect.left + x) + 'px';
        input.style.top = (rect.top + y) + 'px';
        document.body.appendChild(input);
        this._trackNameInput = input;
        input.focus();
        input.select();

        var commitAudio = function() {
            var newName = input.value.trim();
            if (newName && self.onRenameAudioLane) self.onRenameAudioLane(lane, newName);
            input.remove();
            if (self._trackNameInput === input) self._trackNameInput = null;
        };
        input.addEventListener('blur', commitAudio);
        input.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
            if (e.key === 'Escape') { input.value = info.name || ''; input.blur(); }
        });
    };

    // ============ 鼠标事件 ============
    PianoRoll.prototype._onMouseDown = function(e) {
        // 全局标记: 刚刚有右键菜单/弹窗被关闭, 这次 mousedown 是"关闭残留", 不应触发放置音符
        if (this._suppressNextClick) {
            this._suppressNextClick = false;
            return;
        }
        var rect = this.canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        // 记录鼠标位置 (用于粘贴时定位准星位置)
        this._lastMouseX = x;
        this._lastMouseY = y;
        var pw = this._currentPanelWidth;

        // 右键只走 contextmenu: 不得设置 _mouseDown、不得 seek、不得启停 playback view hold。
        // 之前右键会落入下方进度条/标尺等分支 (这些分支没判断按键), 松手后
        // _onMouseUp 的 _endPlaybackViewHold 把视口平滑拉回播放头 (即"右键误跳转")
        if (e.button === 2) {
            e.preventDefault();
            return;
        }

        // 只读模式下片段编辑模式整体不可用
        if (this.segmentsEditMode && this.isReadOnlyMode()) return;

        // 片段编辑模式: 片段绘画区内的左键交给片段时间线处理
        // (中键保留原平移逻辑, 与 NBS 模式一致)
        if (this.segmentsEditMode && e.button === 0 && this._segAreaContains(y)) {
            this._segMouseDown(e, x, y);
            return;
        }

        // Space+左键: 平移画布 (右键平移的可靠替代, 不受浏览器手势干扰)
        if (e.button === 0 && this._spaceHeld) {
            this._mouseDown = true;
            this._hasMoved = false;
            this._dragStartX = x;
            this._dragStartY = y;
            this._isPanning = true;
            this._panButton = 0;
            this._beginPlaybackViewHold();
            this.canvas.style.cursor = 'grabbing';
            e.preventDefault();
            return;
        }

        // 时间栏分区判定: 'progress' 进度条 / 'ruler' 刻度标尺 / null 编辑区
        var tlZone = this._timelineZoneAt(y);
        // 滑动条: 左右翻页 (拖动滚动视图, 不跳播放头; 顶部/底部布局通用)
        if (tlZone === 'progress') {
            this._isDraggingProgressBar = true;
            this._mouseDown = true;
            this._dragStartX = x;
            this._dragStartY = y;
            // 播放中拖动进度条: 暂停自动翻页, 自由浏览; 松开后回到播放头位置
            this._beginPlaybackViewHold();
            // 点击导航条: 平滑滚动到目标位置 (而非瞬间跳转)
            this._scrollFromSliderX(x, true);
            return;
        }

        // 歌词轨道行: 片段选中/拖动 (必须在网格/标尺分支之前判定)
        var lyricLane = this._lyricLaneAtY(y);
        if (e.button === 0 && lyricLane >= 0 && x >= pw) {
            if (this.isReadOnlyMode()) return;
            var lhit = this._hitLyricClip(x, y);
            if (lhit) {
                this._beginLyricDrag(lhit, x, y);
            } else {
                this._setLyricSelected(null);
            }
            // 点击歌词行时清空音符选中, 避免 Delete 键误删音符
            if (this._clearSelection) this._clearSelection();
            this._mouseDown = true;
            this._lyricLaneClick = true;
            this._pendingPlace = false;
            this._hasMoved = false;
            this._isDraggingNote = false;
            this._isPanning = false;
            this._mouseButton = e.button;
            this._dragStartX = x;
            this._dragStartY = y;
            e.preventDefault();
            return;
        }

        // 音频轨道行: 片段选中/拖动 (必须在网格/标尺分支之前判定)
        var audioLane = this._audioLaneAtY(y);
        if (e.button === 0 && audioLane >= 0 && x >= pw) {
            if (this.isReadOnlyMode()) return;
            var ahit = this._hitAudioClip(x, y);
            if (ahit) {
                this._beginAudioDrag(ahit, x, y);
            } else {
                this._setAudioSelected(null);
            }
            // 点击音频行时清空音符选中, 避免 Delete 键误删音符
            if (this._clearSelection) this._clearSelection();
            this._mouseDown = true;
            this._audioLaneClick = true;
            this._pendingPlace = false;
            this._hasMoved = false;
            this._isDraggingNote = false;
            this._isPanning = false;
            this._mouseButton = e.button;
            this._dragStartX = x;
            this._dragStartY = y;
            e.preventDefault();
            return;
        }

        // 时间轴标尺: 拖动时播放头直接跟随鼠标 (像素级, 不吸附网格)
        if (tlZone === 'ruler' && x >= pw) {
            this._isTimelineDrag = true;
            this._mouseDown = true;
            this._timelineDragStartX = x;
            this._timelineDragMoved = false;
            this._timelineDragFloatTick = null;
            // 时间栏区域不进入编辑区逻辑 (底部模式编辑区从 y=0 开始时尤其必要)
            return;
        }

        // 播放头拖拽: 点击编辑区内播放头红线附近 (6px)
        if (e.button === 0 && y >= this._cfg.timelineHeight && x >= pw) {
            var phTick = (this._smoothedPlayheadTick !== undefined && this._smoothedPlayheadTick !== null)
                ? this._smoothedPlayheadTick : this.playheadTick;
            var phX = this._tickToScreen(phTick);
            if (Math.abs(x - phX) <= 6) {
                this._isDraggingPlayhead = true;
                this._mouseDown = true;
                this._dragStartX = x;
                this._dragStartY = y;
                // 按下即使用鼠标的浮点位置: 播放头像素级跟随鼠标
                var dragFloat = Math.max(0, this._screenToTickFloat(x));
                this._playheadDragFloatTick = dragFloat;
                this.playheadTick = dragFloat;
                this._smoothedPlayheadTick = dragFloat;
                this._smoothedProgressTick = dragFloat;
                this.redrawPlaybackOverlay();
                this._fullRedrawNeeded = true;
                this.requestRender();
                return;
            }
        }

        // 只读模式: 仅保留平移/进度条/标尺/播放头拖动, 其余编辑与轨道面板操作全部跳过
        if (this.isReadOnlyMode()) return;

        // 左侧音轨信息区按钮点击 (桌面端)
        if (!this.segmentsEditMode && x < pw && y >= this._cfg.timelineHeight && e.button === 0) {
            var hit = this._hitTestTrackPanel(x, y);
            if (hit) {
                // 拖动手柄: 桌面端直接进入拖拽模式 (NBS/歌词/音频轨道共用同一状态机)
                if (hit.type === 'drag' || hit.type === 'lyric-drag' || hit.type === 'audio-drag') {
                    var dragRow = this._dragRowOfHit(hit);
                    this._isDraggingTrack = true;
                    this._draggedTrackLayer = dragRow;
                    this._dragTargetLayer = dragRow;
                    this._trackDragGrabY = y;
                    // 清空上一次残留的位移; 若上一次排序动画尚未提交, 先立即提交, 避免丢失
                    if (this._trackAnimPendingReorder) this._commitTrackReorderIfPending();
                    else this._stopTrackAnim();
                    this._mouseDown = true;
                    this._dragStartX = x;
                    this._dragStartY = y;
                    this._fullRedrawNeeded = true;
                    this.render();
                    return;
                }
                // 音量旋钮: 按下即进入垂直拖动 (与片段模式侧栏旋钮手感一致)
                if (hit.type === 'volume') {
                    var vInfo = this.getTrackInfo(hit.layer);
                    this._volumeKnobDrag = {
                        layer: hit.layer,
                        startY: y,
                        startVal: (vInfo.volume !== undefined ? vInfo.volume : 100),
                        lockAccum: 0
                    };
                    if (this.onVolumeChangeStart) this.onVolumeChangeStart(hit.layer);
                    this._mouseDown = true;
                    this._dragStartX = x;
                    this._dragStartY = y;
                    // 鼠标: 锁定并隐藏光标 (同片段模式旋钮); 触屏或无锁定能力时保持原样
                    if (!this._isTouchLike()) this._lockKnobPointer();
                    this.canvas.style.cursor = 'ns-resize';
                    return;
                }
                // 按下视觉反馈 (名称区域除外)
                if (hit.type !== 'name' && hit.type !== 'lyric-name' && hit.type !== 'audio-name') {
                    this._trackPanelPressed = { layer: hit.layer, type: hit.type };
                    this._fullRedrawNeeded = true;
                    this.render();
                }
                this._handleTrackPanelHit(hit, e);
                return;
            }
        }

        // 音轨信息区的右键菜单统一由 _onContextMenu 处理 (右键在函数入口已提前返回)

        this._mouseButton = e.button;
        this._mouseDown = true;
        this._hasMoved = false;
        this._dragStartX = x;
        this._dragStartY = y;
        this._isDraggingNote = false;
        this._pendingPlace = false;
        this._isErasing = false;
        this._erasedNoteIds = {};
        this._isPanning = false;
        // 重置右键平移标记, 防止上次拖出 canvas 未消费导致菜单误判
        this._rightDragMoved = false;

        var clickedNote = this._getNoteAt(x, y);

        if (this.currentTool === 'select' && e.button === 0) {
            if (clickedNote) {
                // 选择工具: 点击音符 = 多选/取消 (等效一直按住 Ctrl), 不清除已有选区
                this._toggleSelection(clickedNote);
                // 仅当该音符仍处于选中状态时才允许拖动 (刚被取消选中的音符不拖动)
                if (this.selectedNotes[clickedNote.id]) {
                    this._snapDragPositions();
                    this._beginDragPreview(x, y, clickedNote.id);
                }
            } else {
                this._isSelecting = true;
                // 存储锚点网格坐标 (mousemove/边缘自动滚动时保持框选起点不变)
                this._selectStartTick = this._screenToTick(x);
                this._selectStartLayer = this._screenToLayer(y);
                this._selectionRect = this._makeSelectionRect(x, y, x, y);
                // 选择工具: 框选默认增量添加 (相当于一直按住 Ctrl), 不清除已有选区
            }
            return;
        }

        if (this.currentTool === 'eraser' && e.button === 0) {
            // 橡皮: 统一清除入口 (区域清除 / 连续清除, 配置来自创作辅助)
            if (this.onNoteDragStart) this.onNoteDragStart();
            this._eraseAt(x, y);
            return;
        }

        if (this.currentTool === 'brush' && e.button === 0) {
            var brushTick = this._screenToTickNearest(x);
            var brushLayer = this._screenToLayer(y);
            var brushKey = this.getSelectedKey();
            // 未通过钢琴键盘选音调时回退为当前层 (与默认工具点击放置一致)
            if (brushKey === null || brushKey === undefined || brushKey < 0) brushKey = brushLayer;
            // 仅编辑区内生效: 排除左侧音轨面板/时间轴上方的空白区域
            if (x >= this._currentPanelWidth && y >= this._cfg.timelineHeight && brushTick >= 0 && brushLayer >= 0 && brushLayer < this.trackCount) {
                // 记录当前格, 供 mousemove 同格去重
                this._lastPaintTick = brushTick;
                this._lastPaintLayer = brushLayer;
                // 统一放置入口: 按配置走普通放置/延音放置 (内部走 onNoteAdded / onNoteGroupAdded)
                this._placeBrushNote(brushTick, brushLayer, brushKey, true);
            }
            return;
        }

        // 选轨模式: 点击选择音轨行 (演奏模式 / 歌曲压缩的通用选轨)
        if ((this.currentTool === 'performance' || this._trackSelectMode) && e.button === 0) {
            var perfLayer = this._screenToLayer(y);
            if (perfLayer >= 0 && perfLayer < this.trackCount) {
                var selList = this._trackSelectMode ? this.compressionSelectedLayers : this.performanceSelectedLayers;
                var idx = selList.indexOf(perfLayer);
                if (idx >= 0) {
                    selList.splice(idx, 1);
                } else {
                    selList.push(perfLayer);
                }
                this._highlightLayer = selList.length > 0 ? selList[selList.length - 1] : -1;
                this.render();
                if (this._trackSelectMode) {
                    if (this.onTrackSelectChanged) this.onTrackSelectChanged(selList.slice());
                } else if (this.onPerformanceLayersChanged) {
                    this.onPerformanceLayersChanged(this.performanceSelectedLayers);
                }
            }
            return;
        }

        if (e.button === 0) {
            if (clickedNote) {
                if (e.shiftKey || e.ctrlKey || e.metaKey) {
                    this._toggleSelection(clickedNote);
                } else if (this.selectedNotes[clickedNote.id] && Object.keys(this.selectedNotes).length > 1) {
                    // 点击已选中的多选音符，保持选择不变
                } else if (!this.selectedNotes[clickedNote.id]) {
                    this._selectNote(clickedNote, false);
                }
                this._snapDragPositions();
                this._beginDragPreview(x, y, clickedNote.id);
                // 左键点击已有音符时给出声音反馈
                if (this.onNotePreview) {
                    this.onNotePreview(clickedNote.instrument, clickedNote.key);
                }
                this._fullRedrawNeeded = true;
                this.render();
            } else {
                var hadSelection = Object.keys(this.selectedNotes).length > 0;
                this._isSelecting = true;
                // 存储锚点网格坐标, 避免滚动时选择框偏移
                this._selectStartTick = this._screenToTick(x);
                this._selectStartLayer = this._screenToLayer(y);
                this._selectionRect = this._makeSelectionRect(x, y, x, y);
                // 已有选中音符时, 本次点击是"取消选择", 不应在松手时放置新音符
                this._pendingPlace = !e.shiftKey && !e.ctrlKey && !e.metaKey && !hadSelection;
                if (!e.shiftKey && !e.ctrlKey && !e.metaKey) this._clearSelection();
                if (hadSelection) {
                    this._fullRedrawNeeded = true;
                    this.render();
                }
            }
        } else if (e.button === 1) {
            // 中键: 命中音符 = 开始扫除手势; 空白处 = 平移画布
            if (this._middleEraseStart(x, y)) {
                e.preventDefault();
                return;
            }
            this._isPanning = true;
            this._panButton = e.button;
            this._rightDragMoved = false;
            this._beginPlaybackViewHold();
            this.canvas.style.cursor = 'grabbing';
            e.preventDefault();
        }
    };

    PianoRoll.prototype._onContextMenu = function(e) {
        // 只读模式不弹编辑菜单
        if (this.isReadOnlyMode()) { e.preventDefault(); return; }
        // 右键只弹应用内上下文菜单: 不再参与平移, 也不改动 _mouseDown / 播放头
        e.preventDefault();
        e.stopPropagation();

        if (this._rightDragMoved) {
            this._rightDragMoved = false;
            return;
        }

        var rect = this.canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        var pw = this._currentPanelWidth;

        // 时间栏 (进度条/刻度区) 右键: 区间与播放跟随菜单
        var tlRect = this._timelineRect();
        if (y >= tlRect.top && y <= tlRect.bottom) {
            var tlTick = this._screenToTick(x);
            if (this.onTimelineContextMenu) this.onTimelineContextMenu(e.clientX, e.clientY, Math.max(0, Math.round(tlTick)));
            return;
        }

        if (!this.segmentsEditMode && x < pw && y >= this._cfg.timelineHeight) {
            // 右键静音开关 = 独奏 (静音其他轨道), 与 FL Studio 一致
            var switchHit = this._hitTestTrackPanel(x, y);
            if (switchHit && switchHit.type === 'mute') {
                this._toggleTrackSolo(switchHit.layer);
                return;
            }
            var layerHit = this._screenToLayer(y);
            if (layerHit >= 0 && layerHit < this.trackCount) {
                this._handleTrackContextMenu(e, layerHit);
                return;
            }
        }

        // 歌词轨道行: 右键歌词块 → 歌词块菜单; 右键轨道空白/名称区 → 轨道菜单
        var lyricLaneHit = this._lyricLaneAtY(y);
        if (lyricLaneHit >= 0) {
            var lyricHit = (x >= pw) ? this._hitLyricClip(x, y) : null;
            if (lyricHit) {
                this._setLyricSelected(lyricHit.clip.id);
                if (this.onLyricClipContextMenu) this.onLyricClipContextMenu(lyricHit.clip.id, e.clientX, e.clientY);
            } else if (this.onLyricLaneContextMenu) {
                // x < pw 时没有可换算的 tick, 传 -1 表示"按播放头位置"
                var laneTick = (x >= pw) ? this._screenToTick(x) : -1;
                this.onLyricLaneContextMenu(lyricLaneHit, laneTick, e.clientX, e.clientY);
            }
            return;
        }

        // 音频轨道行: 右键音频块 → 音频块菜单; 右键轨道空白 → 音频轨道菜单
        var audioLaneHit = this._audioLaneAtY(y);
        if (audioLaneHit >= 0) {
            var audioHitCm = (x >= pw) ? this._hitAudioClip(x, y) : null;
            if (audioHitCm) {
                this._setAudioSelected(audioHitCm.clip.id);
                if (this.onAudioClipContextMenu) this.onAudioClipContextMenu(audioHitCm.clip.id, e.clientX, e.clientY);
            } else if (this.onAudioLaneContextMenu) {
                var audioLaneTick = (x >= pw) ? this._screenToTick(x) : -1;
                this.onAudioLaneContextMenu(audioLaneHit, audioLaneTick, e.clientX, e.clientY);
            }
            return;
        }

        var ids = [];
        var clickedNote = this._getNoteAt(x, y);
        if (clickedNote) {
            if (!this.selectedNotes[clickedNote.id]) {
                this._selectNote(clickedNote, false);
            }
            ids = this.getSelectedNoteIds();
        }
        // 记录画布内坐标: 右键菜单里的「粘贴」需要用它换算目标格子
        this._lastMouseX = x;
        this._lastMouseY = y;
        if (this.onContextMenu) {
            this.onContextMenu(x, y, ids, false);
        }
    };

    PianoRoll.prototype._onMouseMove = function(e) {
        // Space 按住时显示 grab 光标 (提示可平移)
        if (this._spaceHeld && !this._isPanning) {
            this.canvas.style.cursor = 'grab';
        } else if (this.currentTool === 'eraser') {
            this.canvas.style.cursor = 'crosshair';
        } else if (this.currentTool === 'brush') {
            this.canvas.style.cursor = 'crosshair';
        } else if (this.currentTool === 'select') {
            this.canvas.style.cursor = 'default';
        } else {
            this.canvas.style.cursor = 'crosshair';
        }

        var rect = this.canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        // 音量旋钮拖动: 垂直位移换算音量 (向上增大), 0.4%/px 与片段模式侧栏一致
        if (this._volumeKnobDrag) {
            var vd = this._volumeKnobDrag;
            if (document.pointerLockElement === this.canvas) {
                // 指针锁定后 clientY 冻结, 改用相对位移累计 (向上增大)
                vd.lockAccum = (vd.lockAccum || 0) - (e.movementY || 0);
                vd.lastVal = this._previewTrackVolume(vd.layer, vd.startVal + vd.lockAccum * 0.4);
            } else {
                vd.lastVal = this._previewTrackVolume(vd.layer, vd.startVal + (vd.startY - y) * 0.4);
            }
            return;
        }
        // 片段编辑模式: 片段区内的移动, 或片段拖拽进行中 (允许拖出区域继续), 交给片段时间线。
        // 必须排除时间栏与正在进行的其它拖拽 (进度条/标尺/播放头/平移),
        // 否则片段拖拽逻辑会吞掉这些交互 (底部进度条拖不动的根因)。
        if (this.segmentsEditMode && (this._segPointerActive || this._segAreaContains(y))
                && !this._isDraggingProgressBar && !this._isTimelineDrag
                && !this._isDraggingPlayhead && !this._isPanning) {
            this._segMouseMove(e, x, y);
            return;
        }
        // 记录鼠标位置 (用于粘贴时定位)
        this._lastMouseX = x;
        this._lastMouseY = y;
        this._updateTrackPanelTooltip(x, y);

        // 悬停在音轨名称区域时改变光标为文本样式, 提示可点击重命名
        var pw = this._currentPanelWidth;
        var panelHit = null;
        if (!this.segmentsEditMode && pw > 0 && x < pw && y >= this._cfg.timelineHeight) {
            panelHit = this._hitTestTrackPanel(x, y);
            if (panelHit && panelHit.type === 'name') {
                this.canvas.style.cursor = 'text';
            } else if (panelHit && panelHit.type === 'drag') {
                this.canvas.style.cursor = 'grab';
            }
        }

        // 音轨信息栏按钮悬浮高亮 (hover 状态变化时重绘; 移出面板区域自动清除)
        var newHover = null;
        if (panelHit && panelHit.type !== 'name' && panelHit.type !== 'drag') {
            newHover = { layer: panelHit.layer, type: panelHit.type };
        }
        var oh = this._trackPanelHover;
        if ((oh && (!newHover || oh.layer !== newHover.layer || oh.type !== newHover.type))
            || (!oh && newHover)) {
            this._trackPanelHover = newHover;
            this._fullRedrawNeeded = true;
            this.requestRender();
        }

        // 延音放置: 悬停预览 (画笔/默认工具延音模式下显示整组放置位置, 不落库)
        if (this.currentTool === 'brush' || this.currentTool === 'default') {
            this._updateSustainPreview(x, y);
        }

        // 歌词轨道行: 悬停高亮 + 光标 (端点 ew-resize / 片段体 grab)
        var lyricHoverLane = this._lyricLaneAtY(y);
        if (lyricHoverLane >= 0 && x >= pw) {
            var lh = this._hitLyricClip(x, y);
            var newLyricHover = lh ? { id: lh.clip.id, zone: lh.zone } : null;
            var olh = this._lyricHover;
            if ((olh && (!newLyricHover || olh.id !== newLyricHover.id || olh.zone !== newLyricHover.zone))
                || (!olh && newLyricHover)) {
                this._lyricHover = newLyricHover;
                this._fullRedrawNeeded = true;
                this.requestRender();
            }
            if (!this._mouseDown) {
                if (lh && lh.zone !== 'move') this.canvas.style.cursor = 'ew-resize';
                else this.canvas.style.cursor = lh ? 'grab' : 'pointer';
            }
        } else if (this._lyricHover) {
            this._lyricHover = null;
            this._fullRedrawNeeded = true;
            this.requestRender();
        }

        // 音频轨道行: 悬停高亮 + 光标 (端点 ew-resize / 片段体 grab)
        var audioHoverLane = this._audioLaneAtY(y);
        if (audioHoverLane >= 0 && x >= pw) {
            var ahh = this._hitAudioClip(x, y);
            var newAudioHover = ahh ? { id: ahh.clip.id, zone: ahh.zone } : null;
            var oah = this._audioHover;
            if ((oah && (!newAudioHover || oah.id !== newAudioHover.id || oah.zone !== newAudioHover.zone))
                || (!oah && newAudioHover)) {
                this._audioHover = newAudioHover;
                this._fullRedrawNeeded = true;
                this.requestRender();
            }
            if (!this._mouseDown) {
                if (ahh && ahh.zone !== 'move') this.canvas.style.cursor = 'ew-resize';
                else this.canvas.style.cursor = ahh ? 'grab' : 'pointer';
            }
        } else if (this._audioHover) {
            this._audioHover = null;
            this._fullRedrawNeeded = true;
            this.requestRender();
        }

        if (!this._mouseDown) return;

        // 中键扫除: 一格一格删除划过的音符
        if (this._mouseButton === 1 && this._isErasing) {
            this._middleEraseAt(x, y);
            return;
        }

        // 歌词片段拖拽: 移动 / 改起点 / 改时长
        if (this._lyricDrag) {
            this._applyLyricDrag(x, y);
            return;
        }
        // 歌词轨道空白处按下 (未命中片段): 不做其他拖拽, 避免误触画笔/橡皮/框选
        if (this._lyricLaneClick) return;

        // 音频块拖拽: 移动 / 改起点 / 改时长
        if (this._audioDrag) {
            this._applyAudioDrag(x, y);
            return;
        }
        // 音频轨道空白处按下 (未命中片段): 不做其他拖拽, 避免误触画笔/橡皮/框选
        if (this._audioLaneClick) return;

        // 顶部滑动条拖拽 (左右翻页滚动视图)
        if (this._isDraggingProgressBar) {
            // 拖动导航条: 直接跟手 (不做缓动动画)
            this._scrollFromSliderX(x, false);
            return;
        }

        // 时间轴标尺拖拽: 播放头像素级跟随鼠标
        if (this._isTimelineDrag) {
            // 未超过拖动阈值时不改变播放头, 交给 mouseup 处理"点击跳转"
            if (!this._timelineDragMoved) {
                if (Math.abs(x - this._timelineDragStartX) <= this._dragThreshold) return;
                this._timelineDragMoved = true;
            }
            var tfTick = Math.max(0, this._screenToTickFloat(x));
            this._timelineDragFloatTick = tfTick;
            this.playheadTick = tfTick;
            this._smoothedPlayheadTick = tfTick;
            this._smoothedProgressTick = tfTick;
            this.redrawPlaybackOverlay();
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }

        // 播放头拖拽: 播放头像素级跟随鼠标
        if (this._isDraggingPlayhead) {
            var pfTick = Math.max(0, this._screenToTickFloat(x));
            this._playheadDragFloatTick = pfTick;
            this.playheadTick = pfTick;
            this._smoothedPlayheadTick = pfTick;
            this._smoothedProgressTick = pfTick;
            this.redrawPlaybackOverlay();
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }

        if (this._isDraggingTrack) {
            this._updateTrackDrag(y);
            return;
        }

        if (Math.abs(x - this._dragStartX) > this._dragThreshold || Math.abs(y - this._dragStartY) > this._dragThreshold) {
            this._hasMoved = true;
            if (this._pendingPlace) this._pendingPlace = false;
        }

        if (this._isPanning) {
            var dx = x - this._dragStartX;
            var dy = y - this._dragStartY;
            this.scrollX = Math.max(0, this.scrollX - dx);
            if (this.segmentsEditMode) {
                // 片段模式纵向滚动使用独立的 _segScrollY (与 NBS 的 scrollY 隔离)
                this._segScrollY = Math.max(0, (this._segScrollY || 0) - dy);
                this._segClampScroll();
            } else {
                this.scrollY = Math.max(0, this.scrollY - dy);
            }
            this._dragStartX = x;
            this._dragStartY = y;
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }

        if (this._mouseButton === 0) {
            if (this.currentTool === 'eraser') {
                this._eraseAt(x, y);
            } else if (this.currentTool === 'brush') {
                var brushTick = this._screenToTickNearest(x);
                var brushLayer = this._screenToLayer(y);
                var brushKey = this.getSelectedKey();
                // 未通过钢琴键盘选音调时回退为当前层 (与 mousedown / 触控画笔逻辑一致,
                // 否则未选音调时按住拖动一笔也画不出来)
                if (brushKey === null || brushKey === undefined || brushKey < 0) brushKey = brushLayer;
                if (x >= this._currentPanelWidth && y >= this._cfg.timelineHeight && brushTick >= 0 && brushLayer >= 0 && brushLayer < this.trackCount) {
                    // 同格去重 (与触控 _paintStroke 一致, 避免同格重复放置)
                    if (this._lastPaintTick === brushTick && this._lastPaintLayer === brushLayer) return;
                    this._lastPaintTick = brushTick;
                    this._lastPaintLayer = brushLayer;
                    // 拖动绘制: undo 已在 mousedown 时记录一次, 这里只放置+持久化 (统一入口, 支持延音模式)
                    this._placeBrushNote(brushTick, brushLayer, brushKey, false);
                }
            } else if (this.currentTool === 'select' && this._isSelecting && this._selectionRect) {
                // 选择框: 锚点固定为网格坐标, 当前角跟随鼠标 (网格坐标)
                this._selectionRect = this._selectionRectTo(x, y);
                this._updateEdgeAutoScroll(x, y, true);
                this._fullRedrawNeeded = true;
                this.requestRender();
            } else if (this._isSelecting) {
                this._selectionRect = this._selectionRectTo(x, y);
                if (this._hasMoved) {
                    this._selectByRect(this._selectionRect.tick1, this._selectionRect.layer1, this._selectionRect.tick2, this._selectionRect.layer2, e.shiftKey || e.ctrlKey || e.metaKey);
                }
                this._updateEdgeAutoScroll(x, y, e.shiftKey || e.ctrlKey || e.metaKey);
                this._fullRedrawNeeded = true;
                this.requestRender();
            } else if (this._hasMoved && Object.keys(this.selectedNotes).length > 0) {
                this._isDraggingNote = true;
                this._updateDragPreview(x, y);
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._fullRedrawNeeded = true;
                this.requestRender();
            }
        }
    };

    PianoRoll.prototype._onMouseUp = function(e) {
        // 音量旋钮拖动收口: 提交最终音量并清理状态 (含解除指针锁定)
        if (this._volumeKnobDrag) {
            this._finishKnobDrag();
            return;
        }
        // 右键释放不参与拖动收口 (右键只走 contextmenu): 不改 _mouseDown,
        // 不 seek, 也不结束/开始 playback view hold
        if (e.button === 2) {
            this._rightDragMoved = false;
            return;
        }
        if (!this._mouseDown) return;
        this._mouseDown = false;
        // 中键扫除收口: 一次手势只记一次撤销, 释放时清空扫除状态
        if (this._isErasing) {
            this._isErasing = false;
            this._erasedNoteIds = {};
            this._fullRedrawNeeded = true;
            this.requestRender();
        }
        // 释放 mousedown 时设置的指针捕获 (未捕获时会抛错, 静默忽略)
        try {
            if (this.canvas.releasePointerCapture && e.pointerId !== undefined) {
                this.canvas.releasePointerCapture(e.pointerId);
            }
        } catch (err) {}
        // 音轨信息栏按钮按下状态复位 (点击动画结束)
        if (this._trackPanelPressed) {
            if (this._trackPanelPressed.type === 'addentry') {
                this._addEntryReleaseAt = performance.now();
            }
            this._trackPanelPressed = null;
            this._fullRedrawNeeded = true;
            this.render();
        }
        // 轨道拖拽排序 (NBS / 歌词共用): 先播放归位动画, 收敛后再提交重排
        if (this._isDraggingTrack) {
            this._settleTrackDrag();
            return;
        }
        // 若本次不是音符拖动, 清理拖动预览状态
        if (!this._isDraggingNote) this._dragPreview = null;
        var rect = this.canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;

        // 片段编辑模式: 先收口片段拖拽 / 框选
        if (this.segmentsEditMode && this._segPointerActive) {
            this._segMouseUp(e, x, y);
            return;
        }

        // 歌词轨道按下收口 (空白处点击/片段拖拽结束)
        if (this._lyricLaneClick) {
            this._lyricLaneClick = false;
            this._endLyricDrag();
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }

        // 音频轨道按下收口 (空白处点击/音频块拖拽结束)
        if (this._audioLaneClick) {
            this._audioLaneClick = false;
            this._endAudioDrag();
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }

        // 播放头拖拽结束: 吸附到最近整数 tick 并同步状态栏
        if (this._isDraggingPlayhead) {
            this._isDraggingPlayhead = false;
            var pFloat = (this._playheadDragFloatTick != null) ? this._playheadDragFloatTick : this.currentTick;
            this._playheadDragFloatTick = null;
            var pSnap = Math.max(0, Math.round(pFloat));
            this.seekToTick(pSnap, true);
            if (this.onTimelineSeek) this.onTimelineSeek(pSnap, true);
            return;
        }

        // 时间轴标尺拖拽结束
        if (this._isTimelineDrag) {
            this._isTimelineDrag = false;
            if (!this._timelineDragMoved) {
                // 轻点: 跳转到点击位置 (带平滑动画)
                var rupTick = this._screenToTickNearest(this._timelineDragStartX);
                if (rupTick >= 0) {
                    this.seekToTick(rupTick, false);
                    if (this.onTimelineSeek) this.onTimelineSeek(rupTick, false);
                }
            } else {
                // 拖动结束: 吸附到最近整数 tick
                var tFloat = (this._timelineDragFloatTick != null)
                    ? this._timelineDragFloatTick
                    : this._screenToTickFloat(this._timelineDragStartX);
                var tSnap = Math.max(0, Math.round(tFloat));
                this.seekToTick(tSnap, true);
                if (this.onTimelineSeek) this.onTimelineSeek(tSnap, true);
            }
            this._timelineDragFloatTick = null;
            return;
        }

        // 顶部进度条拖拽结束
        if (this._isDraggingProgressBar) {
            this._isDraggingProgressBar = false;
            this._endPlaybackViewHold();
            return;
        }

        // 选择工具框选结束
        if (this.currentTool === 'select' && this._isSelecting && this._selectionRect) {
            this._stopEdgeAutoScroll();
            // 选择工具: 框选默认增量添加 (相当于一直按住 Ctrl)
            this._selectByRect(this._selectionRect.tick1, this._selectionRect.layer1, this._selectionRect.tick2, this._selectionRect.layer2, true);
            this._isSelecting = false;
            this._selectionRect = null;
            this._selectStartTick = 0;
            this._selectStartLayer = 0;
            this.render();
            return;
        }

        if (this._isSelecting) {
            this._stopEdgeAutoScroll();
            this._isSelecting = false;
            var hadRect = this._selectionRect && (this._selectionRect.tick1 !== this._selectionRect.tick2 || this._selectionRect.layer1 !== this._selectionRect.layer2);
            this._selectionRect = null;
            if (hadRect) {
                this._fullRedrawNeeded = true;
                this.render();
            }
        } else if (this._isDraggingNote && Object.keys(this.selectedNotes).length > 0) {
            this._stopEdgeAutoScroll();
            this._finalizeDragMove();
            this._isDraggingNote = false;
            this._fullRedrawNeeded = true;
            this.render();
        }

        // 桌面端：左键单击空白处放置音符
        if (this._mouseButton === 0 && this._pendingPlace && !this._hasMoved) {
            this._pendingPlace = false;
            this._placeNoteAt(x, y);
        }

        if (this._isPanning) {
            this._isPanning = false;
            this._panButton = -1;
            this._endPlaybackViewHold();
            this.canvas.style.cursor = 'crosshair';
        }
    };

    // 选中音符 + 鼠标悬浮其上时, 滚轮微调音调
    // 默认步长 1 半音; 按住 Alt 临时切换到 1 个八度
    PianoRoll.prototype._tryWheelPitchAdjust = function(ax, ay, dy, altKey) {
        if (!dy) return false;
        var hover = this._getNoteAt(ax, ay);
        if (!hover || !this.selectedNotes[hover.id]) return false;
        var step = altKey ? 12 : 1;
        var dir = dy < 0 ? 1 : -1;
        var ids = Object.keys(this.selectedNotes);
        var changed = false;
        var now = performance.now();
        // 同一次滚轮手势只记录一次撤销点 (间隔 > 700ms 视为新手势)
        if (!this._wheelPitchUndoAt || now - this._wheelPitchUndoAt > 700) {
            if (this.onNoteDragStart) this.onNoteDragStart();
            this._wheelPitchUndoAt = now;
        }
        for (var i = 0; i < ids.length; i++) {
            var idx = this._findNoteById(ids[i]);
            if (idx < 0) continue;
            var n = this.notes[idx];
            var cur = (typeof n.key === 'number' && n.key >= 0) ? n.key : n.layer;
            var next = Math.max(0, Math.min(87, cur + dir * step));
            if (next !== cur) {
                n.key = next;
                changed = true;
            }
        }
        if (changed) {
            if (this.onNotesChanged) this.onNotesChanged(this.getSelectedNotes());
            // 试听悬浮音符的新音高
            if (this.onNotePreview) {
                var hi = this._findNoteById(hover.id);
                if (hi >= 0) this.onNotePreview(this.notes[hi].instrument, this.notes[hi].key);
            }
            // 首次使用滚轮调音时, 顶部居中提示 Alt 八度快捷操作
            var tipSeen = false;
            try { tipSeen = localStorage.getItem('noteblock.wheel_octave_tip_seen') === '1'; } catch (e) {}
            if (!tipSeen) {
                try { localStorage.setItem('noteblock.wheel_octave_tip_seen', '1'); } catch (e) {}
                if (window.WebNBS && window.WebNBS.showCenterPoptip) {
                    window.WebNBS.showCenterPoptip(altKey ? '按住 Alt 已切换为八度步长' : '按住 Alt，即可偏移八度');
                }
            }
        }
        this._fullRedrawNeeded = true;
        this.requestRender();
        return true;
    };

    PianoRoll.prototype._onWheel = function(e) {
        e.preventDefault();
        // 下拉菜单随按钮位置移动会错位: 滚轮改变滚动/缩放时先收起
        if (this._addEntryMenuOpen && window.WebNBS && typeof window.WebNBS.hideAddTrackMenu === 'function') {
            window.WebNBS.hideAddTrackMenu();
        }
        // 归一化滚动量: deltaMode 1=行 / 2=页, 换算成像素
        // (触控板与鼠标的单位差异曾导致缩放"看起来没反应")
        var dy = e.deltaY || 0;
        var dx = e.deltaX || 0;
        if (e.deltaMode === 1) { dy *= 16; dx *= 16; }
        else if (e.deltaMode === 2) { dy *= 100; dx *= 100; }
        // 空滚动事件 (部分设备会发出 delta 全为 0 的事件): 直接忽略
        if (!dy && !dx) return;
        // 音轨信息栏音量旋钮: 滚轮微调 (±2)
        if (!this.segmentsEditMode && !this.isReadOnlyMode()) {
            var wHit = this._hitTestTrackPanel(e.offsetX, e.offsetY);
            if (wHit && wHit.type === 'volume') {
                var wInfo = this.getTrackInfo(wHit.layer);
                var wVal = (wInfo.volume !== undefined ? wInfo.volume : 100) + (dy > 0 ? -2 : 2);
                if (this.onVolumeChangeStart) this.onVolumeChangeStart(wHit.layer);
                this._commitTrackVolume(wHit.layer, wVal);
                return;
            }
        }
        var factor = Math.max(0.2, Math.min(5, 1 - dy * 0.0025));
        // 缩放锚点: 优先鼠标位置, 缺失时退回编辑区中心
        var ax = isFinite(e.offsetX) ? e.offsetX : (this._currentPanelWidth + (this.displayWidth - this._currentPanelWidth) / 2);
        var ay = isFinite(e.offsetY) ? e.offsetY : (this.displayHeight / 2);

        // 选中音符 + 悬浮其上: 滚轮调整音调 (Alt = 八度), 优先于滚动/缩放
        if (!this.isReadOnlyMode() && !e.ctrlKey && !e.metaKey && !e.shiftKey
            && this._tryWheelPitchAdjust(ax, ay, dy, !!e.altKey)) {
            return;
        }

        // 片段编辑模式: Ctrl 横向缩放 (锚点=播放指示器) / Alt 纵向缩放 (轨道高度) / 普通滚轮纵向滚动
        if (this.segmentsEditMode) {
            if (e.altKey) { this.zoomSegmentLanes(factor); return; }
            if (e.ctrlKey || e.metaKey) { this.zoomSegment(factor); return; }
            if (e.shiftKey) {
                this.scrollX = Math.max(0, this.scrollX + dy);
                this._clampScrollX();
            } else {
                this._setSegmentScrollY((this._segScrollY || 0) + dy);
            }
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }
        // NBS 模式: Ctrl+滚轮 = 整体缩放 (横向分轴缩放已删除, 两模式缩放完全独立)
        if (e.ctrlKey || e.metaKey) { this.setZoomAxis('x', factor, ax, ay); return; }
        if (e.shiftKey) {
            this.scrollX = Math.max(0, this.scrollX + dy);
        } else {
            this.scrollX = Math.max(0, this.scrollX + dx);
            this.scrollY = Math.max(0, this.scrollY + dy);
        }
        this._clampScrollX();
        // 滚动时选择框自动跟随网格 (存储的是网格坐标, _drawSelectionRect 会根据 scrollX/Y 自动转换)
        // 不需要重新计算, 否则屏幕坐标->网格坐标转换会因 scroll 变化而产生偏移
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // ============ 触摸事件 ============
    // 状态:
    //   'none' / 'tap' / 'longpress-anim' / 'select'(拖拽音符) / 'drag-select'(选区) / 'pan'(平移) / 'zoom'
    // 行为:
    //   - 按下音符, 600ms内未移动 → 放大动画, 保持最后一帧
    //   - 长按动画已播放, 松开 → 弹出右键菜单, 并淡出
    //   - 长按动画已播放, 中途移动 > 10px → 取消动画, 转为拖拽/选区/平移
    //   - 按下音符, 600ms内移动 > 10px → 取消长按, 转为拖拽音符
    //   - 按下空白, 600ms内移动 > 10px → 取消长按, 单指平移
    //   - 按下空白, 600ms未移动 → 进入选区模式 (保持, 手指移动即扩展选区)
    //   - 按下空白, 未移动且未长按, 快速松开 → 放置音符

    // 触控画笔/橡皮: 在指定屏幕坐标放置/删除音符 (手指滑过即连续绘制, 与桌面端按住绘画一致)
    // isStart=true 时首次按下, 走 onNoteAdded 标准流程记录一次 undo (与桌面 mousedown 行为一致)
    PianoRoll.prototype._paintStroke = function(x, y, isStart) {
        // 触控画笔/橡皮只应在编辑区内生效 (排除左侧音轨面板/时间轴区域)
        if (x < this._currentPanelWidth || y < this._cfg.timelineHeight) return;
        if (this.currentTool === 'eraser') {
            // 橡皮: 统一清除入口 (区域清除/连续清除)
            if (isStart && this.onNoteDragStart) this.onNoteDragStart();
            this._eraseAt(x, y);
            return;
        }
        var brushTick = this._screenToTickNearest(x);
        var brushLayer = this._screenToLayer(y);
        var brushKey = this.getSelectedKey();
        // 未通过钢琴键盘选音调时回退为当前层 (与默认工具触控放置一致, 避免画笔按下无任何反应)
        if (brushKey === null || brushKey === undefined || brushKey < 0) brushKey = brushLayer;
        if (brushTick < 0 || brushLayer < 0 || brushLayer >= this.trackCount) return;
        // 停留在同一格时不重复放置 (touchmove 同一格会停留多帧)
        if (!isStart && this._lastPaintTick === brushTick && this._lastPaintLayer === brushLayer) return;
        this._lastPaintTick = brushTick;
        this._lastPaintLayer = brushLayer;
        // 统一放置入口: 普通放置 / 延音放置 (isStart 走 onNoteAdded / onNoteGroupAdded 记录一次 undo)
        this._placeBrushNote(brushTick, brushLayer, brushKey, isStart);
    };

    PianoRoll.prototype._onTouchStart = function(e) {
        // 全局标记: 刚关闭弹窗, 这次 touchstart 不应触发任何交互
        // 但进度条/时间轴拖动不受此限制 (不是"放置音符"操作)
        var isProgressBarArea = false;
        if (e.touches && e.touches.length === 1) {
            var rect0 = this.canvas.getBoundingClientRect();
            var ty0 = e.touches[0].clientY - rect0.top;
            // 时间栏区域 (顶部/底部布局通用) 通过统一分区判定
            if (this._timelineZoneAt(ty0) !== null) {
                isProgressBarArea = true;
            }
        }
        if (this._suppressNextClick && !isProgressBarArea) {
            this._suppressNextClick = false;
            return;
        }
        e.preventDefault();

        if (e.touches.length === 2) {
            this._cancelLongPress();
            this._cancelSegLongPress();
            this._cancelTimelineLongPress();
            this._fadeOutAnimation();
            // 双指落下: 取消单指片段拖动/长按, 只做缩放, 避免误移动片段
            if (this._segPointerActive) {
                this._segDrag = null;
                this._segLyricDrag = null;
                this._segMarquee = null;
                this._segSeekDrag = false;
                this._segPointerActive = false;
                this._mouseDown = false;
            }
            this._touchMode = 'zoom';
            this._touchMoved = false;
            var t1 = e.touches[0], t2 = e.touches[1];
            var dx = t1.clientX - t2.clientX, dy = t1.clientY - t2.clientY;
            var dist = Math.sqrt(dx * dx + dy * dy);
            this._pinchDist = dist;
            // 自由缩放基线: 两指间距过小时只记录基线不缩放, 避免除数极小导致缩放爆走
            this._pinchLastDist = dist;
            this._pinchLastDX = Math.abs(dx);
            this._pinchLastDY = Math.abs(dy);
            var rect = this.canvas.getBoundingClientRect();
            this._pinchMidX = (t1.clientX + t2.clientX) / 2 - rect.left;
            this._pinchMidY = (t1.clientY + t2.clientY) / 2 - rect.top;
            this._lastTouchX = this._pinchMidX;
            this._lastTouchY = this._pinchMidY;
            return;
        }

        // 只读模式: 单指仅平移/拖动时间栏, 不放置或修改音符
        if (e.touches.length === 1 && this.isReadOnlyMode()) {
            var roTouch = e.touches[0];
            var roRect = this.canvas.getBoundingClientRect();
            var roX = roTouch.clientX - roRect.left;
            var roY = roTouch.clientY - roRect.top;
            this._touchStartX = roX;
            this._touchStartY = roY;
            this._lastTouchX = roX;
            this._lastTouchY = roY;
            this._touchMoved = false;
            var roZone = this._timelineZoneAt(roY);
            if (roZone === 'progress') {
                this._isDraggingProgressBar = true;
                this._touchMode = 'progress-drag';
                this._scrollFromSliderX(roX, true);
            } else if (roZone === 'ruler') {
                this._isTimelineDrag = true;
                this._touchMode = 'timeline-drag';
                this._timelineDragStartX = roX;
                this._timelineDragMoved = false;
                this._timelineDragFloatTick = null;
            } else {
                this._touchMode = 'pan';
            }
            return;
        }

        if (e.touches.length === 1) {
            var touch = e.touches[0];
            var rect = this.canvas.getBoundingClientRect();
            var x = touch.clientX - rect.left;
            var y = touch.clientY - rect.top;
            // 片段编辑模式: 片段绘画区交给片段时间线
            if (this.segmentsEditMode && this._segAreaContains(y)) {
                var segHitTouch = this._segHitTest(x, y);
                this._touchStartX = x;
                this._touchStartY = y;
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._touchMoved = false;
                this._segBlankAxis = null;
                if (segHitTouch) {
                    // 片段块 / 歌词块统一交给 _segMouseDown 分派
                    this._segMouseDown({
                        button: 0, ctrlKey: false, metaKey: false, shiftKey: false,
                        preventDefault: function() {}
                    }, x, y);
                    // 触屏长按片段 (约 450ms): 进入全屏钢琴卷帘页面 (歌词块不进入)
                    if (segHitTouch.seg) this._startSegLongPress(segHitTouch.seg, x, y);
                } else {
                    // 空白处: 先不 seek, 交给 touchmove 按主轴判定
                    // 「垂直滑动 = 上下滚动轨道视图」/「水平滑动 = 拖动播放头」,
                    // 未滑动就抬手才 seek (触屏需要靠滑动滚动视图)
                    this._touchMode = 'seg-blank';
                }
                return;
            }
            // 同步 _lastMouseX/Y, 使粘贴功能可以使用最后触摸位置
            this._lastMouseX = x;
            this._lastMouseY = y;
            var pw = this._currentPanelWidth;

            // 时间栏分区判定: 'progress' 进度条 / 'ruler' 刻度标尺 / null 编辑区
            var tlZone = this._timelineZoneAt(y);
            // 滑动条: 左右翻页 (拖动滚动视图, 不跳播放头), 顶部/底部布局通用
            if (tlZone === 'progress') {
                this._isDraggingProgressBar = true;
                this._touchMode = 'progress-drag';
                this._touchStartX = x;
                this._touchStartY = y;
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._scrollFromSliderX(x, true);
                return;
            }

            // 歌词轨道行: 触摸选中/拖动 (必须在时间轴标尺分支之前判定)
            var lyricTouchLane = this._lyricLaneAtY(y);
            if (lyricTouchLane >= 0 && x >= pw) {
                this._touchStartX = x;
                this._touchStartY = y;
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._touchMoved = false;
                this._dragStartX = x;
                this._dragStartY = y;
                var tLhit = this._hitLyricClip(x, y);
                if (tLhit) {
                    this._beginLyricDrag(tLhit, x, y);
                    this._touchMode = 'lyric-drag';
                } else {
                    this._setLyricSelected(null);
                    if (this._clearSelection) this._clearSelection();
                    this._lyricTapTick = this._screenToTickNearest(x);
                    this._lyricTapLane = lyricTouchLane;
                    // 手机端: 长按空白处直接新建片段 (无需双击)
                    this._startLyricLongPress(this._lyricTapTick, this._lyricTapLane, touch.clientX, touch.clientY);
                    this._touchMode = 'lyric-blank';
                }
                return;
            }

            // 音频轨道行: 触摸选中/拖动 (必须在时间轴标尺分支之前判定)
            var audioTouchLane = this._audioLaneAtY(y);
            if (audioTouchLane >= 0 && x >= pw) {
                this._touchStartX = x;
                this._touchStartY = y;
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._touchMoved = false;
                this._dragStartX = x;
                this._dragStartY = y;
                var tAhit = this._hitAudioClip(x, y);
                if (tAhit) {
                    this._beginAudioDrag(tAhit, x, y);
                    this._touchMode = 'audio-drag';
                    // 手机端: 长按音频块直接打开右键菜单 (无需双击)
                    this._startAudioClipLongPress(tAhit.clip.id, touch.clientX, touch.clientY);
                } else {
                    this._setAudioSelected(null);
                    if (this._clearSelection) this._clearSelection();
                    this._touchMode = 'audio-blank';
                }
                return;
            }

            // 时间轴标尺: 拖动时播放头直接跟随手指 (像素级, 不吸附网格)
            if (tlZone === 'ruler' && x >= pw) {
                this._isTimelineDrag = true;
                this._touchMode = 'timeline-drag';
                this._touchStartX = x;
                this._touchStartY = y;
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._timelineDragStartX = x;
                this._timelineDragMoved = false;
                this._timelineDragFloatTick = null;
                // 触屏长按时间栏 = 打开时间栏右键菜单 (与桌面右键等价)
                this._startTimelineLongPress(x, y, touch.clientX, touch.clientY);
                return;
            }

            // 播放头拖拽: 触摸编辑区内播放头红线附近 (移动端增大触控宽度到16px)
            if (y >= this._cfg.timelineHeight && x >= pw) {
                var tphTick = (this._smoothedPlayheadTick !== undefined && this._smoothedPlayheadTick !== null)
                    ? this._smoothedPlayheadTick : this.playheadTick;
                var tphX = this._tickToScreen(tphTick);
                if (Math.abs(x - tphX) <= 16) {
                    this._isDraggingPlayhead = true;
                    this._touchMode = 'playhead-drag';
                    this._touchStartX = x;
                    this._touchStartY = y;
                    this._lastTouchX = x;
                    this._lastTouchY = y;
                    var pdragTick = Math.max(0, this._screenToTickFloat(x));
                    this._playheadDragFloatTick = pdragTick;
                    this.playheadTick = pdragTick;
                    this._smoothedPlayheadTick = pdragTick;
                    this._smoothedProgressTick = pdragTick;
                    this.redrawPlaybackOverlay();
                    return;
                }
            }

            // 检查是否点击了左侧音轨信息区的按钮
            if (!this.segmentsEditMode && x < pw && y >= this._cfg.timelineHeight) {
                var hitResult = this._hitTestTrackPanel(x, y);
                if (hitResult) {
                    // 音量旋钮: 按下即进入垂直拖动 (无需长按), 与桌面/片段模式手感一致
                    if (hitResult.type === 'volume') {
                        var tvInfo = this.getTrackInfo(hitResult.layer);
                        this._volumeKnobDrag = {
                            layer: hitResult.layer,
                            startY: touch.clientY,
                            startVal: (tvInfo.volume !== undefined ? tvInfo.volume : 100),
                            touch: true
                        };
                        if (this.onVolumeChangeStart) this.onVolumeChangeStart(hitResult.layer);
                        this._touchMode = 'volume-knob';
                        this._touchStartX = x;
                        this._touchStartY = y;
                        this._lastTouchX = x;
                        this._lastTouchY = y;
                        return;
                    }
                    // 拖动手柄: 长按后进入拖拽模式 (NBS/歌词/音频轨道同一套流程)
                    if (hitResult.type === 'drag' || hitResult.type === 'lyric-drag' || hitResult.type === 'audio-drag') {
                        var touchDragRow = this._dragRowOfHit(hitResult);
                        this._touchMode = 'track-drag-pending';
                        this._touchStartX = x;
                        this._touchStartY = y;
                        this._lastTouchX = x;
                        this._lastTouchY = y;
                        this._draggedTrackLayer = touchDragRow;
                        this._dragTargetLayer = touchDragRow;
                        this._trackDragStartY = y;
                        // 长按 250ms 后进入拖拽模式
                        var dragSelf = this;
                        this._trackDragTimer = setTimeout(function() {
                            dragSelf._touchMode = 'track-drag';
                            dragSelf._isDraggingTrack = true;
                            dragSelf._trackDragGrabY = dragSelf._lastTouchY;
                            // 清空上一次残留的位移; 若上一次排序动画尚未提交, 先立即提交, 避免丢失
                            if (dragSelf._trackAnimPendingReorder) dragSelf._commitTrackReorderIfPending();
                            else dragSelf._stopTrackAnim();
                            dragSelf.render();
                        }, 250);
                        return;
                    }
                    // 记录点击的按钮, 等待 touchend 时触发, 避免误触
                    this._pendingTrackButton = hitResult;
                    this._pendingTrackClientX = touch.clientX;
                    this._pendingTrackClientY = touch.clientY;
                    this._touchStartX = x;
                    this._touchStartY = y;
                    this._touchMode = 'track-btn';
                    return;
                }
            }

            // 选轨模式: 点击选择音轨行 (演奏模式 / 歌曲压缩的通用选轨)
            if (this.currentTool === 'performance' || this._trackSelectMode) {
                var perfLayer = this._screenToLayer(y);
                if (perfLayer >= 0 && perfLayer < this.trackCount) {
                    var selList = this._trackSelectMode ? this.compressionSelectedLayers : this.performanceSelectedLayers;
                    var idx = selList.indexOf(perfLayer);
                    if (idx >= 0) {
                        selList.splice(idx, 1);
                    } else {
                        selList.push(perfLayer);
                    }
                    this._highlightLayer = selList.length > 0 ? selList[selList.length - 1] : -1;
                    this.render();
                    if (this._trackSelectMode) {
                        if (this.onTrackSelectChanged) this.onTrackSelectChanged(selList.slice());
                    } else if (this.onPerformanceLayersChanged) {
                        this.onPerformanceLayersChanged(this.performanceSelectedLayers);
                    }
                }
                return;
            }

            // 触控画笔/橡皮: 手指按下滑过即放置/删除 (与桌面端按住绘画一致),
            // 不进入长按/平移/画布 pan —— "滑动即绘制"。仅编辑区内生效。
            if ((this.currentTool === 'brush' || this.currentTool === 'eraser') && x >= pw && y >= this._cfg.timelineHeight) {
                this._touchStartX = x;
                this._touchStartY = y;
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._touchMoved = false;
                this._dragStartX = x;
                this._dragStartY = y;
                this._lastPaintTick = -1;
                this._lastPaintLayer = -1;
                this._touchMode = 'paint';
                // 按下即画/擦 (首次按下走标准流程, 记录一次 undo)
                this._paintStroke(x, y, true);
                return;
            }

            this._touchStartTime = Date.now();
            this._touchStartX = x;
            this._touchStartY = y;
            this._lastTouchX = x;
            this._lastTouchY = y;
            this._touchMoved = false;
            this._dragStartX = x;
            this._dragStartY = y;
            this._longPressFired = false;
            this._isDraggingNote = false;
            this._pendingTrackButton = null;

            var clickedNote = this._getNoteAt(x, y);
            this._touchedNote = clickedNote || null;

            if (clickedNote) {
                if (this.currentTool === 'select') {
                    // 触控选择工具: 点击音符 = 多选/取消 (等效一直按住 Ctrl), 不清除已有选区
                    this._toggleSelection(clickedNote);
                    // 仅当该音符仍处于选中状态时才允许拖动 (刚被取消选中的音符不拖动)
                    if (this.selectedNotes[clickedNote.id]) this._beginDragPreview(x, y, clickedNote.id);
                } else {
                    // 如果点击的已是选中音符且有多选，保持选择不变
                    if (this.selectedNotes[clickedNote.id] && Object.keys(this.selectedNotes).length > 1) {
                        // 保持多选，不清除
                    } else {
                        this._selectNote(clickedNote, false);
                    }
                    // 触摸按下音符时记录拖动预览锚点 (移动时音符跟随手指, 不跳格)
                    this._beginDragPreview(x, y, clickedNote.id);
                }
            } else if (this.currentTool === 'select') {
                // 触控选择工具: 空白处按下立即开始框选 (等同桌面端选择工具,
                // additive 不清除已有选区), 选框直接跟手, 无需先长按
                this._isSelecting = true;
                this._selectStartTick = this._screenToTick(x);
                this._selectStartLayer = this._screenToLayer(y);
                this._selectionRect = this._makeSelectionRect(x, y, x, y);
            } else {
                // 移动端: 点击空白处不清除选区, 只能通过取消选择按钮清除
            }

            // 选择工具下按在空白处 → 直接进入框选模式 (drag-select); 其余仍是 tap
            this._touchMode = (this.currentTool === 'select' && !clickedNote) ? 'drag-select' : 'tap';
            // 框选模式不需要长按菜单, 不启动长按定时器, 避免 600ms 后误触发长按动画打断框选
            if (this._touchMode !== 'drag-select') this._startLongPressTimer(clickedNote);
        }
    };

    PianoRoll.prototype._onTouchMove = function(e) {
        e.preventDefault();

        if (e.touches.length === 2 && this._touchMode === 'zoom') {
            var t1 = e.touches[0], t2 = e.touches[1];
            var dx = t1.clientX - t2.clientX, dy = t1.clientY - t2.clientY;
            var dist = Math.sqrt(dx * dx + dy * dy);
            var rect = this.canvas.getBoundingClientRect();
            var cx = (t1.clientX + t2.clientX) / 2 - rect.left;
            var cy = (t1.clientY + t2.clientY) / 2 - rect.top;
            var dxAbs = Math.abs(dx), dyAbs = Math.abs(dy);
            // 自由缩放: 两轴各自按手指间距比例缩放, 不锁定主轴、不做轴向判定。
            // 间距过小时先只更新基线, 等两指分开后再按真实比例缩放, 避免缩放爆走。
            if (this.segmentsEditMode) {
                if (dxAbs >= 8 && this._pinchLastDX >= 8) {
                    var fx = dxAbs / this._pinchLastDX;
                    if (Math.abs(fx - 1) > 0.002) this.zoomSegment(fx, cx);
                }
                this._pinchLastDX = dxAbs;
                if (dyAbs >= 8 && this._pinchLastDY >= 8) {
                    var fy = dyAbs / this._pinchLastDY;
                    if (Math.abs(fy - 1) > 0.002) this.zoomSegmentLanes(fy, cy);
                }
                this._pinchLastDY = dyAbs;
            } else {
                // NBS 模式: 只允许整体缩放, 音符始终保持正方形; 缩放比例 = 两指间距比例
                if (dist >= 12 && this._pinchLastDist >= 12) {
                    var f = dist / this._pinchLastDist;
                    if (Math.abs(f - 1) > 0.002) this._pinchZoomUniform(f, cx, cy);
                }
                this._pinchLastDist = dist;
            }
            this._pinchDist = dist;
            var panX = this._lastTouchX - cx, panY = this._lastTouchY - cy;
            if (Math.abs(panX) > 1 || Math.abs(panY) > 1) {
                this._touchMoved = true;
                this.scrollX = Math.max(0, this.scrollX + panX);
                if (this.segmentsEditMode) {
                    this._setSegmentScrollY(Math.max(0, (this._segScrollY || 0) + panY));
                } else {
                    this.scrollY = Math.max(0, this.scrollY + panY);
                }
            }
            this._lastTouchX = cx;
            this._lastTouchY = cy;
            this._fullRedrawNeeded = true;
            this.requestRender();
            return;
        }

        if (e.touches.length === 1) {
            var touch = e.touches[0];
            var rect = this.canvas.getBoundingClientRect();
            var x = touch.clientX - rect.left;
            var y = touch.clientY - rect.top;
            // 长按已打开全屏窗口: 剩余手指移动不再参与画布操作
            if (this._touchMode === 'seg-open') {
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }
            // 音量旋钮拖动: 垂直位移换算音量
            if (this._touchMode === 'volume-knob' && this._volumeKnobDrag) {
                var vk = this._volumeKnobDrag;
                vk.lastVal = this._previewTrackVolume(vk.layer, vk.startVal + (vk.startY - touch.clientY) * 0.4);
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }
            // 片段模式空白区: 按主轴决定滚动视图 / 拖动播放头
            if (this._touchMode === 'seg-blank') {
                var sbDx = x - this._touchStartX;
                var sbDy = y - this._touchStartY;
                if (!this._segBlankAxis) {
                    if (Math.abs(sbDy) > 12 && Math.abs(sbDy) > Math.abs(sbDx) * 1.2) {
                        this._segBlankAxis = 'scroll';
                        this._touchMoved = true;
                    } else if (Math.abs(sbDx) > 10) {
                        this._segBlankAxis = 'seek';
                        this._touchMoved = true;
                    }
                }
                if (this._segBlankAxis === 'scroll') {
                    var sbPan = this._lastTouchY - y;
                    if (sbPan) {
                        this._setSegmentScrollY((this._segScrollY || 0) + sbPan);
                        this._fullRedrawNeeded = true;
                        this.requestRender();
                    }
                    this._lastTouchX = x;
                    this._lastTouchY = y;
                    return;
                }
                if (this._segBlankAxis === 'seek') {
                    this._segSeekToX(x);
                    this._lastTouchX = x;
                    this._lastTouchY = y;
                    this._fullRedrawNeeded = true;
                    this.requestRender();
                    return;
                }
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }

            // 片段编辑模式: 拖动/框选 (进度条/标尺拖动时不走片段逻辑; 允许拖出区域继续)
            if (this.segmentsEditMode && this._segPointerActive && !this._isDraggingProgressBar) {
                // 长按期间移动超过阈值即取消长按, 后续仍按普通拖动处理
                if (this._segLongPressTimer &&
                    (Math.abs(x - this._segLongPressX) > 10 || Math.abs(y - this._segLongPressY) > 10)) {
                    this._cancelSegLongPress();
                }
                // 触屏: 单指垂直滑动 = 上下滚动轨道视图 (片段本身还没被拖动时才转义)。
                // 否则手指落在片段上时永远只能拖片段, 无法滚动视图。
                var segD = this._segDrag;
                if (segD && !segD.moved && !this._segBlankAxis) {
                    var segDx = x - this._touchStartX;
                    var segDy = y - this._touchStartY;
                    if (Math.abs(segDy) > 14 && Math.abs(segDy) > Math.abs(segDx) * 1.5) {
                        this._segDrag = null;
                        this._segSeekDrag = false;
                        this._segMarquee = null;
                        this._segPointerActive = false;
                        this._mouseDown = false;
                        this._segmentPreview = null;
                        this._segBlankAxis = 'scroll';
                        this._touchMode = 'seg-blank';
                        this._touchMoved = true;
                        this._lastTouchX = x;
                        this._lastTouchY = y;
                        this._fullRedrawNeeded = true;
                        this.requestRender();
                        return;
                    }
                }
                this._segMouseMove({}, x, y);
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }
            var dx = Math.abs(x - this._touchStartX);
            var dy = Math.abs(y - this._touchStartY);

            // 歌词临时轨道: 触摸拖动 (移动/换轨 / 改起点 / 改时长)
            if (this._touchMode === 'lyric-drag' && this._lyricDrag) {
                if (dx > 4 || dy > 4) this._touchMoved = true;
                this._applyLyricDrag(x, y);
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }
            if (this._touchMode === 'lyric-blank') {
                if (dx > 6 || dy > 6) { this._touchMoved = true; this._cancelLyricLongPress(); }
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }

            // 音频临时轨道: 触摸拖动 (移动/换轨 / 改起点 / 改时长)
            if (this._touchMode === 'audio-drag' && this._audioDrag) {
                if (dx > 4 || dy > 4) {
                    this._touchMoved = true;
                    this._cancelAudioLongPress();
                }
                this._applyAudioDrag(x, y);
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }
            if (this._touchMode === 'audio-blank') {
                if (dx > 6 || dy > 6) this._touchMoved = true;
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }

            if (this._touchMode === 'playhead-drag' && this._isDraggingPlayhead) {
                var tdragTick = Math.max(0, this._screenToTickFloat(x));
                this._playheadDragFloatTick = tdragTick;
                this.playheadTick = tdragTick;
                this._smoothedPlayheadTick = tdragTick;
                this._smoothedProgressTick = tdragTick;
                this.redrawPlaybackOverlay();
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }

            // 时间轴标尺拖拽: 播放头像素级跟随手指
            if (this._touchMode === 'timeline-drag' && this._isTimelineDrag) {
                // 未超过阈值: 不移动播放头, 交给 touchend 判定轻点跳转
                if (!this._timelineDragMoved) {
                    if (Math.abs(x - this._timelineDragStartX) <= 10 && Math.abs(y - this._touchStartY) <= 10) {
                        this._lastTouchX = x;
                        this._lastTouchY = y;
                        return;
                    }
                    this._timelineDragMoved = true;
                    // 已开始拖动 = 不是长按, 取消时间栏菜单计时
                    this._cancelTimelineLongPress();
                }
                var tdragFloat = Math.max(0, this._screenToTickFloat(x));
                this._timelineDragFloatTick = tdragFloat;
                this.playheadTick = tdragFloat;
                this._smoothedPlayheadTick = tdragFloat;
                this._smoothedProgressTick = tdragFloat;
                this.redrawPlaybackOverlay();
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._fullRedrawNeeded = true;
                this.requestRender();
                return;
            }

            // 顶部滑动条拖拽 (左右翻页滚动视图)
            if (this._touchMode === 'progress-drag' && this._isDraggingProgressBar) {
                this._scrollFromSliderX(x, false);
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._fullRedrawNeeded = true;
                this.requestRender();
                return;
            }

            // 轨道拖拽排序 - 等待长按
            if (this._touchMode === 'track-drag-pending') {
                // 移动超过阈值则取消长按, 转为平移
                if (dy > 10 || dx > 10) {
                    if (this._trackDragTimer) {
                        clearTimeout(this._trackDragTimer);
                        this._trackDragTimer = null;
                    }
                    this._touchMode = 'pan';
                    this._draggedTrackLayer = -1;
                    this._stopTrackAnim();
                }
                return;
            }

            if (this._touchMode === 'track-drag' && this._isDraggingTrack) {
                this._updateTrackDrag(y);
                this._lastTouchX = x;
                this._lastTouchY = y;
                return;
            }

            // 音轨按钮点击中途移动判定
            if (this._touchMode === 'track-btn') {
                if (dx > 8 || dy > 8) {
                    this._pendingTrackButton = null;
                    this._touchMode = 'pan';
                } else {
                    return;
                }
            }

            // 触控画笔/橡皮: 滑过即连续放置/删除 (不做移动阈值判定, 保持"滑动即绘制")
            if (this._touchMode === 'paint') {
                this._paintStroke(x, y, false);
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._fullRedrawNeeded = true;
                this.requestRender();
                return;
            }

            if (!this._touchMoved && (dx > 10 || dy > 10)) {
                this._touchMoved = true;
            }

            // 已在长按动画态, 且用户开始移动 → 隐藏动画, 进入选择框/拖拽模式
            if (this._touchMode === 'longpress-anim' && this._touchMoved) {
                this._fadeOutAnimation();
                this._cancelLongPress();
                if (this._touchedNote) {
                    // 长按音符后移动 → 拖拽音符
                    this._snapDragPositions();
                    this._touchMode = 'select';
                    this._isDraggingNote = true;
                } else {
                    // 长按空白后移动 → 选区模式 (additive=true, 不清除已选)
                    this._touchMode = 'drag-select';
                    this._isSelecting = true;
                    this._selectStartTick = this._screenToTick(this._dragStartX);
                    this._selectStartLayer = this._screenToLayer(this._dragStartY);
                    this._selectionRect = this._makeSelectionRect(this._dragStartX, this._dragStartY, x, y);
                }
            }

            // 未达到长按触发, 已移动: 取消长按, 进入拖拽/平移
            if (this._touchMoved && !this._longPressFired && this._touchMode === 'tap') {
                this._cancelLongPress();
                if (this._touchedNote) {
                    this._snapDragPositions();
                    this._touchMode = 'select';
                    this._isDraggingNote = true;
                } else {
                    this._touchMode = 'pan';
                }
            }

            if (this._touchMode === 'select' && this._isDraggingNote) {
                // 音符跟随手指实时预览, 并吸附到最近格 (显示目标格描边)
                this._updateDragPreview(x, y);
                this._lastTouchX = x;
                this._lastTouchY = y;
                this._fullRedrawNeeded = true;
                this.requestRender();
            } else if (this._touchMode === 'pan') {
                var pDx = this._lastTouchX - x;
                var pDy = this._lastTouchY - y;
                if (Math.abs(pDx) > 0 || Math.abs(pDy) > 0) {
                    this.scrollX = Math.max(0, this.scrollX + pDx);
                    // 片段模式的纵向视图用独立变量 _segScrollY, 这里必须分流,
                    // 否则片段模式下单指上下滑动没有任何效果
                    if (this.segmentsEditMode) {
                        this._setSegmentScrollY((this._segScrollY || 0) + pDy);
                    } else {
                        this.scrollY = Math.max(0, this.scrollY + pDy);
                    }
                    this._lastTouchX = x;
                    this._lastTouchY = y;
                    this._fullRedrawNeeded = true;
                    this.requestRender();
                }
            } else if (this._touchMode === 'drag-select') {
                this._selectionRect = this._selectionRectTo(x, y);
                this._selectByRect(this._selectionRect.tick1, this._selectionRect.layer1, this._selectionRect.tick2, this._selectionRect.layer2, true);
                this._updateEdgeAutoScroll(x, y, true);
                this._fullRedrawNeeded = true;
                this.requestRender();
            }
        }
    };

    PianoRoll.prototype._onTouchEnd = function(e) {
        // 音量旋钮拖动收口: 松手时提交最终音量
        if (this._volumeKnobDrag) {
            this._touchMode = 'none';
            this._finishKnobDrag();
            return;
        }
        // 片段模式空白区: 未滑动就抬手 → seek 到按下位置
        if (this._touchMode === 'seg-blank') {
            if (!this._touchMoved && !this._segBlankAxis) {
                this._segSeekToX(this._touchStartX);
            }
            this._touchMode = 'none';
            this._segBlankAxis = null;
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }
        this._cancelTimelineLongPress();
        // 片段编辑模式: 提交拖动 / 结束框选
        if (this.segmentsEditMode && this._segPointerActive) {
            this._cancelSegLongPress();
            this._segMouseUp({}, this._lastTouchX || 0, this._lastTouchY || 0);
            this._mouseDown = false;
            this._touchMode = 'none';
            return;
        }
        // 长按已打开全屏窗口: 本次抬手不再触发任何点击/拖动
        if (this._touchMode === 'seg-open') {
            this._touchMode = 'none';
            this._touchMoved = true;
            this._suppressNextClick = true;
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }
        // 若本次不是音符拖动, 清理拖动预览状态
        if (this._touchMode !== 'select' || !this._isDraggingNote) this._dragPreview = null;

        if (this._touchMode === 'playhead-drag') {
            this._isDraggingPlayhead = false;
            this._touchMode = 'none';
            var tpFloat = (this._playheadDragFloatTick != null) ? this._playheadDragFloatTick : this.currentTick;
            this._playheadDragFloatTick = null;
            var tpSnap = Math.max(0, Math.round(tpFloat));
            this.seekToTick(tpSnap, true);
            if (this.onTimelineSeek) this.onTimelineSeek(tpSnap, true);
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        // 歌词临时轨道: 触摸结束 (轻点=编辑/新建, 拖动=提交)
        if (this._touchMode === 'lyric-drag' || this._touchMode === 'lyric-blank') {
            this._cancelLyricLongPress();
            var wasLyricDrag = this._touchMode === 'lyric-drag';
            var lyricDragId = this._lyricDrag ? this._lyricDrag.id : null;
            var lyricTapTick = this._lyricTapTick;
            var lyricTapLane = this._lyricTapLane;
            var movedLyric = this._touchMoved;
            this._touchMode = 'none';
            this._lyricTapTick = null;
            var ct = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0] : null;
            var ccx = ct ? ct.clientX : 0;
            var ccy = ct ? ct.clientY : 0;
            if (wasLyricDrag) {
                if (!movedLyric && lyricDragId !== null) {
                    this._lyricDrag = null;
                    if (this.onLyricClipEdit) this.onLyricClipEdit(lyricDragId, ccx, ccy);
                } else {
                    this._endLyricDrag();
                }
            } else if (!movedLyric && lyricTapTick !== null && lyricTapTick >= 0) {
                if (this.onLyricClipCreate) this.onLyricClipCreate(lyricTapTick, lyricTapLane, ccx, ccy);
            }
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        // 音频临时轨道: 触摸结束 (轻点=选中, 拖动=提交)
        if (this._touchMode === 'audio-drag' || this._touchMode === 'audio-blank') {
            this._cancelAudioLongPress();
            var wasAudioDrag = this._touchMode === 'audio-drag';
            var audioDragId = this._audioDrag ? this._audioDrag.id : null;
            var movedAudio = this._touchMoved;
            this._touchMode = 'none';
            if (wasAudioDrag) {
                if (!movedAudio && audioDragId !== null) {
                    // 轻点: 仅保持选中 (拖拽开始时已选中), 不提交
                    this._audioDrag = null;
                } else {
                    this._endAudioDrag();
                }
            }
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        // 时间轴标尺拖拽结束
        if (this._touchMode === 'timeline-drag') {
            this._isTimelineDrag = false;
            this._touchMode = 'none';
            if (!this._timelineDragMoved) {
                // 轻点: 跳转到点击位置 (带平滑动画)
                var tuptick = this._screenToTickNearest(this._timelineDragStartX);
                if (tuptick >= 0) {
                    this.seekToTick(tuptick, false);
                    if (this.onTimelineSeek) this.onTimelineSeek(tuptick, false);
                }
            } else {
                // 拖动结束: 吸附到最近整数 tick
                var tfl = (this._timelineDragFloatTick != null)
                    ? this._timelineDragFloatTick
                    : this._screenToTickFloat(this._timelineDragStartX);
                var tsnap = Math.max(0, Math.round(tfl));
                this.seekToTick(tsnap, true);
                if (this.onTimelineSeek) this.onTimelineSeek(tsnap, true);
            }
            this._timelineDragFloatTick = null;
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        // 顶部进度条拖拽结束
        if (this._touchMode === 'progress-drag') {
            this._isDraggingProgressBar = false;
            this._touchMode = 'none';
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        if (this._touchMode === 'track-drag-pending') {
            if (this._trackDragTimer) {
                clearTimeout(this._trackDragTimer);
                this._trackDragTimer = null;
            }
            this._touchMode = 'none';
            this._draggedTrackLayer = -1;
            this._dragTargetLayer = -1;
            this._stopTrackAnim();
            return;
        }

        if (this._touchMode === 'track-drag' && this._isDraggingTrack) {
            this._touchMode = 'none';
            this._settleTrackDrag();  // 归位动画收敛后再提交重排
            return;
        }

        if (this._touchMode === 'track-btn') {
            var btn = this._pendingTrackButton;
            this._pendingTrackButton = null;
            this._touchMode = 'none';
            if (btn) {
                var synthE = {
                    clientX: this._pendingTrackClientX || 0,
                    clientY: this._pendingTrackClientY || 0
                };
                this._handleTrackPanelHit(btn, synthE);
            }
            return;
        }

        if (this._touchMode === 'zoom') {
            this._touchMode = 'none';
            this._pinchDist = 0;
            this._pinchLastDist = 0;
            this._pinchLastDX = 0;
            this._pinchLastDY = 0;
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        // 触控画笔/橡皮: 手指抬起结束绘制
        if (this._touchMode === 'paint') {
            this._touchMode = 'none';
            this._lastPaintTick = -1;
            this._lastPaintLayer = -1;
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        if (this._touchMode === 'select' && this._isDraggingNote) {
            if (Object.keys(this.selectedNotes).length > 0) {
                this._finalizeDragMove();
            }
            this._touchMode = 'none';
            this._isDraggingNote = false;
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        if (this._touchMode === 'pan') {
            this._touchMode = 'none';
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        if (this._touchMode === 'drag-select') {
            this._stopEdgeAutoScroll();
            if (this._selectionRect) {
                this._selectByRect(
                    this._selectionRect.tick1, this._selectionRect.layer1,
                    this._selectionRect.tick2, this._selectionRect.layer2, true
                );
            }
            this._touchMode = 'none';
            this._isSelecting = false;
            this._selectionRect = null;
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }

        // 长按动画模式: 按住期间没有移动就松开 → 弹出菜单
        if (this._touchMode === 'longpress-anim') {
            this._cancelLongPress();
            var hasSelectionAtEnd = Object.keys(this.selectedNotes).length > 0;
            if (this._longPressIsOnNote || hasSelectionAtEnd) {
                // 长按音符 或 有已选音符 → 淡出动画 + 弹出音符右键菜单
                this._showContextMenu();
                this._fadeOutAnimation();
            } else {
                // 长按空白且无已选音符 → 淡出动画 + 弹出普通右键菜单
                this._fadeOutAnimation();
                if (this.onContextMenu) {
                    this.onContextMenu(this._touchStartX, this._touchStartY, [], true);
                }
            }
            this._touchMode = 'none';
            return;
        }

        this._cancelLongPress();
        this._touchMode = 'none';

        if (!this._touchMoved && !this._longPressFired) {
            if (this.currentTool === 'performance') {
                // 演奏模式不在 touchend 放置音符, 已在 touchstart 处理选择
            } else if (this._touchedNote) {
                if (this.currentTool === 'select') {
                    // 选择工具: 选择状态已在 touchstart 通过 _toggleSelection 处理 (多选/取消),
                    // 这里不再调用 _selectNote(false), 否则会把已选的多音符清空成只剩这一个
                } else {
                    this._selectNote(this._touchedNote, false);
                }
                this._touchedNote = null;
                this._fullRedrawNeeded = true;
                this.render();
            } else {
                var tick2 = this._screenToTick(this._touchStartX);
                var layer2 = this._screenToLayer(this._touchStartY);
                if (tick2 >= 0 && layer2 >= 0 && layer2 < this.trackCount && this.onNoteAdded) {
                    var useKey = this._selectedKey !== undefined && this._selectedKey >= 0
                        ? this._selectedKey : layer2;
                    this.onNoteAdded({
                        tick: tick2, layer: layer2,
                        instrument: this.currentInstrument,
                        key: useKey, velocity: 100, pan: 50, pitch: 0
                    });
                    // addNote 已调用 render(), 无需重复
                }
            }
        }

        this._touchedNote = null;
    };

    // 左侧音轨信息区点击命中检测 (名称 / 全选 / 拖动 / 更多 / 添加音轨)
    // 桌面端: M / S / ✕ / 音量 直接在面板上显示
    PianoRoll.prototype._hitTestTrackPanel = function(x, y) {
        // 片段模式没有 NBS 音轨信息栏 (左边界是片段侧边板), 不参与命中
        if (this.segmentsEditMode) return null;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        if (pw <= 0) return null;
        // 指针在编辑区 (面板右侧) 时直接返回: 最小缩放下一屏有 200+ 行,
        // 逐行命中检测会让每次滚轮事件多花约 10ms
        if (x > pw) return null;
        var cellH = cfg.cellH * this._zoomY();
        var layerStart = Math.floor(this.scrollY / cellH);
        var layerEnd = Math.ceil((this.scrollY + this.displayHeight - cfg.timelineHeight) / cellH);
        var layout = this._getTrackButtonLayout(cellH);
        var btnSize = layout.btnSize;

        for (var layer = Math.max(0, layerStart); layer <= Math.min(this.trackCount - 1, layerEnd); layer++) {
            var noteY = this._rowY(this._trackRowOrEdge(layer));
            if (y >= noteY && y < noteY + cellH) {
                var btnCenterY = noteY + cellH / 2;
                var btnY1 = btnCenterY - btnSize / 2;
                var btnY2 = btnCenterY + btnSize / 2;
                if (y >= btnY1 && y <= btnY2) {
                    if (layout.isDesktop) {
                        // 桌面端: 从右到左检测 delete → selectall → 静音开关
                        if (x >= layout.deleteX && x <= layout.deleteX + layout.deleteW) {
                            return { layer: layer, type: 'delete' };
                        }
                        if (x >= layout.selX && x <= layout.selX + layout.selW) {
                            return { layer: layer, type: 'selectall' };
                        }
                        if (x >= layout.muteX && x <= layout.muteX + layout.muteW) {
                            return { layer: layer, type: 'mute' };
                        }
                        // 音量区域
                        if (x >= layout.volStart && x <= layout.volEnd) {
                            return { layer: layer, type: 'volume' };
                        }
                        // 拖动手柄
                        if (x >= layout.dragX && x <= layout.dragX + layout.dragW) {
                            return { layer: layer, type: 'drag' };
                        }
                    } else {
                        // 移动端: 更多按钮 (⋮)
                        if (x >= layout.moreX && x <= layout.moreX + layout.moreW) {
                            return { layer: layer, type: 'more' };
                        }
                        // 拖动手柄 (长按拖动调整顺序)
                        if (x >= layout.dragX && x <= layout.dragX + layout.dragW) {
                            return { layer: layer, type: 'drag' };
                        }
                        // 全选按钮 (拥挤时隐藏)
                        if (layout.selX >= 0 && x >= layout.selX && x <= layout.selX + layout.selW) {
                            return { layer: layer, type: 'selectall' };
                        }
                    }
                }
                // 名称区域
                if (x >= layout.nameStart && x <= layout.nameEnd) {
                    return { layer: layer, type: 'name' };
                }
                return null;
            }
        }

        // ---- 歌词轨道行命中 (名称 / 删除 / 拖动) ----
        var lyricCount = this._lyricLaneCount();
        if (lyricCount > 0) {
            var lyLayout = this._getLyricLaneButtonLayout(cellH);
            for (var ll = 0; ll < lyricCount; ll++) {
                var lyY = this._rowScreenY(this._lyricRow(ll));
                if (y < lyY || y >= lyY + cellH) continue;
                var lyMid = lyY + cellH / 2;
                var lyBtnTop = lyMid - lyLayout.btnSize / 2;
                var lyBtnBottom = lyMid + lyLayout.btnSize / 2;
                if (y >= lyBtnTop && y <= lyBtnBottom) {
                    if (x >= lyLayout.deleteX && x <= lyLayout.deleteX + lyLayout.deleteW) {
                        return { layer: -(100 + ll), lane: ll, type: 'lyric-delete' };
                    }
                    if (x >= lyLayout.dragX && x <= lyLayout.dragX + lyLayout.dragW) {
                        return { layer: -(100 + ll), lane: ll, type: 'lyric-drag' };
                    }
                }
                if (x >= lyLayout.nameStart && x <= lyLayout.nameEnd) {
                    return { layer: -(100 + ll), lane: ll, type: 'lyric-name' };
                }
                return null;
            }
        }

        // ---- 音频轨道行命中 (名称 / 删除 / 拖动; 布局与歌词行共用) ----
        var audioCount = this._audioLaneCount();
        if (audioCount > 0) {
            var auLayout = this._getLyricLaneButtonLayout(cellH);
            for (var al = 0; al < audioCount; al++) {
                var auRowY = this._rowScreenY(this._rowIndexOfAudio(al));
                if (y < auRowY || y >= auRowY + cellH) continue;
                var auMid = auRowY + cellH / 2;
                var auBtnTop = auMid - auLayout.btnSize / 2;
                var auBtnBottom = auMid + auLayout.btnSize / 2;
                if (y >= auBtnTop && y <= auBtnBottom) {
                    if (x >= auLayout.deleteX && x <= auLayout.deleteX + auLayout.deleteW) {
                        return { layer: -(200 + al), lane: al, type: 'audio-delete' };
                    }
                    if (x >= auLayout.dragX && x <= auLayout.dragX + auLayout.dragW) {
                        return { layer: -(200 + al), lane: al, type: 'audio-drag' };
                    }
                }
                if (x >= auLayout.nameStart && x <= auLayout.nameEnd) {
                    return { layer: -(200 + al), lane: al, type: 'audio-name' };
                }
                return null;
            }
        }

        // 「添加」按钮 (弹出轨道类型菜单: NBS 音轨 / 歌词轨道 / 音频轨道)
        if (this._addEntryBtnRect) {
            var r = this._addEntryBtnRect;
            if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
                return { layer: -3, type: 'addentry' };
            }
        }
        return null;
    };

    // 轨道右键菜单
    PianoRoll.prototype._handleTrackContextMenu = function(e, layer) {
        e.preventDefault();
        var self = this;

        // Create a context menu
        var menu = document.createElement('div');
        menu.className = 'track-context-menu';
        menu.style.cssText = 'position:fixed;z-index:10000;background:rgba(22,33,62,0.98);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:4px 0;min-width:180px;box-shadow:0 8px 32px rgba(0,0,0,0.5);color:#eaeaea;font-size:13px;';

        var trackInfo = this.getTrackInfo(layer);

        // 重命名轨道
        var renameItem = document.createElement('div');
        renameItem.className = 'track-menu-item';
        renameItem.innerHTML = '<i class="fa-solid fa-pen-to-square"></i><span>' + translate('重命名轨道') + '</span>';
        renameItem.addEventListener('click', function() {
            menu.remove();
            var layout = self._getTrackButtonLayout(self._cfg.cellH * self.zoom);
            var nameY = self._layerBaseY(layer);
            self._showTrackNameEditor(layer, layout.nameStart, nameY, layout.nameEnd - layout.nameStart);
        });
        menu.appendChild(renameItem);

        var divider0 = document.createElement('div');
        divider0.className = 'track-menu-divider';
        menu.appendChild(divider0);

        // 移动轨道 - 上移
        var moveUp = document.createElement('div');
        moveUp.className = 'track-menu-item';
        var translate = window.WebNBSI18n && WebNBSI18n.translate ? WebNBSI18n.translate : function(text) { return text; };
        moveUp.innerHTML = '<i class="fa-solid fa-arrow-up"></i><span>' + translate('上移轨道') + '</span>';
        moveUp.addEventListener('click', function() { menu.remove(); if (self.onMoveTrack) self.onMoveTrack(layer, -1); });
        menu.appendChild(moveUp);

        // 移动轨道 - 下移
        var moveDown = document.createElement('div');
        moveDown.className = 'track-menu-item';
        moveDown.innerHTML = '<i class="fa-solid fa-arrow-down"></i><span>' + translate('下移轨道') + '</span>';
        moveDown.addEventListener('click', function() { menu.remove(); if (self.onMoveTrack) self.onMoveTrack(layer, 1); });
        menu.appendChild(moveDown);

        var divider = document.createElement('div');
        divider.className = 'track-menu-divider';
        menu.appendChild(divider);

        // 删除轨道
        var deleteTrack = document.createElement('div');
        deleteTrack.className = 'track-menu-item track-menu-danger';
        deleteTrack.innerHTML = '<i class="fa-solid fa-trash"></i><span>' + translate('删除轨道') + '</span>';
        deleteTrack.addEventListener('click', function() { menu.remove(); if (self.onDeleteTrack) self.onDeleteTrack(layer); });
        menu.appendChild(deleteTrack);

        var divider2 = document.createElement('div');
        divider2.className = 'track-menu-divider';
        menu.appendChild(divider2);

        // 音量滑块
        var volItem = document.createElement('div');
        volItem.className = 'track-menu-item';
        volItem.style.cssText = 'flex-direction:column;align-items:stretch;padding:8px 12px;';
        volItem.innerHTML = '<span style="font-size:12px;color:#888;">' + translate('音量:') + ' <span id="track-vol-label">' + (trackInfo ? trackInfo.volume : 100) + '</span></span>';
        var slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.value = trackInfo ? trackInfo.volume : 100;
        slider.style.cssText = 'width:100%;margin-top:4px;';
        slider.addEventListener('input', function() {
            document.getElementById('track-vol-label').textContent = slider.value;
            if (self.onSetTrackVolume) self.onSetTrackVolume(layer, parseInt(slider.value));
        });
        slider.addEventListener('mousedown', function() {
            if (self.onVolumeChangeStart) self.onVolumeChangeStart(layer);
        });
        volItem.appendChild(slider);
        menu.appendChild(volItem);

        document.body.appendChild(menu);
        if (window.WebNBSPositionFlyout) {
            window.WebNBSPositionFlyout(menu, { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY });
        }

        setTimeout(function() {
            document.addEventListener('click', function closeMenu() {
                menu.remove();
                document.removeEventListener('click', closeMenu);
            });
        }, 10);
    };

    // 桌面端：在指定坐标放置音符
    PianoRoll.prototype._placeNoteAt = function(x, y) {
        var tick = this._screenToTick(x);
        var layer = this._screenToLayer(y);
        if (tick < 0 || layer < 0 || layer >= this.trackCount) return;
        var bcfg = this._getBrushConfig();
        if (bcfg && bcfg.mode === 'sustain') {
            // 延音放置: 默认工具点击同样触发 (内部按配置处理覆盖/缩小/跳过, 走 onNoteGroupAdded)
            var sustainKey = this._selectionTemplate()
                ? this._selectionTemplate().key : this.getSelectedKey();
            this._placeBrushNote(tick, layer, sustainKey, true);
            return;
        }
        var noteAt = this._getNoteAt(x, y);
        if (noteAt) return; // 已有音符则不再放置
        if (!this.onNoteAdded) return;
        // 只选中一个音符时以它为模板: 乐器与音高跟着它走
        var tpl = this._selectionTemplate();
        var pianoKey = tpl ? tpl.key : this.getSelectedKey();
        var useKey = (pianoKey !== null && pianoKey !== undefined && pianoKey >= 0)
            ? pianoKey : layer;
        this.onNoteAdded({
            tick: tick, layer: layer,
            instrument: tpl ? tpl.instrument : this.currentInstrument,
            key: useKey, velocity: this._getPlaceVelocity(), pan: 50, pitch: 0
        });
    };

    // 只选定一个音符时返回它, 用作后续放置的乐器与音高模板
    PianoRoll.prototype._selectionTemplate = function() {
        if (this.segmentsEditMode) return null;
        var ids = Object.keys(this.selectedNotes || {});
        if (ids.length !== 1) return null;
        var notes = this.notes || [];
        for (var i = 0; i < notes.length; i++) {
            if (String(notes[i].id) === ids[0]) return notes[i];
        }
        return null;
    };

    // ============ 创作辅助: 配置注入 ============
    PianoRoll.prototype.setAssistConfig = function(cfg) {
        this.assistConfig = cfg || null;
        this._hoverSustainCells = null;
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype._getBrushConfig = function() {
        return (this.assistConfig && this.assistConfig.brush) ? this.assistConfig.brush : null;
    };

    PianoRoll.prototype._getEraserConfig = function() {
        return (this.assistConfig && this.assistConfig.eraser) ? this.assistConfig.eraser : null;
    };

    // 普通放置的音符音量 (默认 100)
    PianoRoll.prototype._getPlaceVelocity = function() {
        var bcfg = this._getBrushConfig();
        if (!bcfg || !bcfg.normal) return 100;
        return clampInt(bcfg.normal.velocity, 1, 100, 100);
    };

    // 当前格是否有音符 (触控/鼠标放置时的障碍判定)
    PianoRoll.prototype._noteAtCell = function(tick, layer) {
        for (var i = 0; i < this.notes.length; i++) {
            if (this.notes[i].tick === tick && this.notes[i].layer === layer) return true;
        }
        return false;
    };

    // 统一放置入口: 根据配置走 普通放置 / 延音放置
    // isStart=true 表示一笔手势的首次调用 (走 onNoteAdded/onNoteGroupAdded 记录一次撤销)
    PianoRoll.prototype._placeBrushNote = function(tick, layer, key, isStart) {
        var bcfg = this._getBrushConfig();
        if (bcfg && bcfg.mode === 'sustain') {
            this._placeSustainAt(tick, layer, isStart);
            return;
        }
        // 只选中一个音符时, 画笔也跟它的乐器与音高
        var tpl = this._selectionTemplate();
        var note = {
            tick: tick, layer: layer,
            instrument: tpl ? tpl.instrument : this.currentInstrument,
            key: tpl ? tpl.key : key,
            velocity: this._getPlaceVelocity(), pan: 50, pitch: 0
        };
        if (isStart) {
            if (this.onNoteAdded) {
                this.onNoteAdded(note);
            } else {
                this._removeNoteAtPos(tick, layer);
                this.addNote(note);
                if (this.onNotesChanged) this.onNotesChanged([]);
            }
        } else {
            this._removeNoteAtPos(tick, layer);
            this.addNote(note);
            if (this.onNotesChanged) this.onNotesChanged([]);
        }
    };

    // ============ 延音放置 (伪延音) ============
    // 按音色包络取「距起音 elapsedMs 毫秒」处的音量。
    // 音色映射与 MIDI 导入一致 (getSustainProfileForInstrument), 按绝对时间取包络。
    PianoRoll.prototype._timbreSustainVelocity = function(instrument, startVel, elapsedMs) {
        var C = window.NBSClient;
        if (!C || !C.getSustainProfileForInstrument || !C.sf2SustainGainAt) return startVel;
        var prof = C.getSustainProfileForInstrument(instrument);
        var gain = C.sf2SustainGainAt(prof, Math.max(0, elapsedMs || 0));
        return clampInt(Math.round(startVel * Math.max(0, Math.min(1, gain))), 1, 100, startVel);
    };

    // volumeMode: off 无淡出 / custom 自定义曲线 / timbre 使用音色数据
    PianoRoll.prototype._sustainVelocities = function(count, startVel, fade, minVel, easeType, instrument, volumeMode) {
        var vels = [startVel];
        var mode = (volumeMode === 'off' || volumeMode === 'custom' || volumeMode === 'timbre')
            ? volumeMode : (fade ? 'custom' : 'off');
        var easeFns = {
            linear: function(p) { return p; },
            easeIn: function(p) { return p * p; },
            easeOut: function(p) { return 1 - (1 - p) * (1 - p); },
            quadIn: function(p) { return p * p * p; },
            quadOut: function(p) { return 1 - Math.pow(1 - p, 3); }
        };
        var ease = easeFns[easeType] || easeFns.linear;
        // 1 tick 的毫秒数 (NBS tempo 单位: tick/秒)
        var tempo = (window.WebNBS && window.WebNBS.state && Number(window.WebNBS.state.tempo)) || 20;
        var msPerTick = 1000 / Math.max(1, tempo);
        for (var i = 1; i <= count; i++) {
            var p = i / count;
            if (mode === 'timbre') {
                vels.push(this._timbreSustainVelocity(instrument, startVel, i * msPerTick));
            } else if (mode === 'custom') {
                var v = Math.round(startVel - (startVel - minVel) * ease(p));
                vels.push(clampInt(v, 1, 100, 100));
            } else {
                vels.push(startVel);
            }
        }
        return vels;
    };

    // 延音质量换算成重复步长 (tick): 最大质量 = 1 (紧贴), 中/低按歌曲速度留空
    PianoRoll.prototype._sustainStep = function(quality) {
        if (quality !== 'medium' && quality !== 'low') return 1;
        var tempo = (window.WebNBS && window.WebNBS.state && Number(window.WebNBS.state.tempo)) || 20;
        if (window.WebNBS && typeof window.WebNBS.sustainGapTicks === 'function') {
            return 1 + window.WebNBS.sustainGapTicks(quality, tempo);
        }
        return 1;
    };

    // 计算延音组布局: 返回 {startTick, layer, count, mode, step} 或 null (整组放弃)
    // 长度 N 覆盖整段 (含主音符): 触发点在 start + i*step, i = 0..count,
    // 主音符是第 0 项, 因此 count = floor((N-1)/step), 中/低质量自然形成 X O X O 序列
    PianoRoll.prototype._sustainPlan = function(tick, layer) {
        var bcfg = this._getBrushConfig() || {};
        var st = bcfg.sustain || {};
        var N = clampInt(st.length, 0, 64, 5);
        var mode = (st.overlap === 'shrink' || st.overlap === 'skip') ? st.overlap : 'overwrite';
        var gap = clampInt(st.gap, 0, 64, 0);
        var step = this._sustainStep(st.quality);
        var count = N > 0 ? Math.floor((N - 1) / step) : 0;
        // 禁止覆盖: 首音符格被占用 → 整组不放置
        if (mode === 'skip' && this._noteAtCell(tick, layer)) return null;
        // 缩小长度: 遇到障碍提前收尾 (组内最大 tick <= 障碍tick - 留空K - 1)
        if (mode === 'shrink') {
            var obstacle = null;
            for (var i = 0; i <= N; i++) {
                if (this._noteAtCell(tick + i, layer)) { obstacle = i; break; }
            }
            if (obstacle !== null) {
                var maxOffset = obstacle - 1 - gap;
                if (maxOffset < 0) return null;
                count = Math.min(count, Math.floor(maxOffset / step));
            }
        }
        // 曲长上限截断
        var cap = count;
        if (this.totalTicks && this.totalTicks > 0) {
            var remain = Math.floor(this.totalTicks - tick - 1);
            if (remain < 0) remain = 0;
            cap = Math.min(count, Math.floor(remain / step));
        }
        count = Math.max(0, cap);
        return { startTick: tick, layer: layer, count: count, mode: mode, step: step };
    };

    // 生成延音组音符数组 (主音符为第 0 项 + count 个重复音符)
    PianoRoll.prototype._computeSustainGroup = function(tick, layer, key) {
        var plan = this._sustainPlan(tick, layer);
        if (!plan) return null;
        var bcfg = this._getBrushConfig() || {};
        var st = bcfg.sustain || {};
        var startVel = this._getPlaceVelocity();
        var fade = !!st.fade;
        var minVel = clampInt(st.minVel, 1, 100, 10);
        var easeType = st.ease || 'linear';
        var vels = this._sustainVelocities(plan.count, startVel, fade, minVel, easeType,
            this.currentInstrument, st.volumeMode);
        var group = [];
        for (var i = 0; i <= plan.count; i++) {
            var cellTick = plan.startTick + i * plan.step;
            // skip 模式: 已有音符的格子跳过 (不放置, 不替换)
            if (plan.mode === 'skip' && this._noteAtCell(cellTick, plan.layer)) continue;
            group.push({
                tick: cellTick, layer: plan.layer,
                instrument: this.currentInstrument,
                key: key,
                velocity: vels[i], pan: 50, pitch: 0
            });
        }
        return group;
    };

    // 执行一组放置:
    // - isStart=true 且存在 onNoteGroupAdded: 交给 main 处理 (一次 pushUndo + addNote)
    // - 否则 (滑动续笔/无回调): 直接批量写入, 一次渲染
    PianoRoll.prototype._executePlaceGroup = function(group, isStart) {
        if (isStart && this.onNoteGroupAdded) {
            this.onNoteGroupAdded(group);
            return;
        }
        for (var i = 0; i < group.length; i++) {
            var n = group[i];
            this._removeNoteAtPos(n.tick, n.layer);
            this.addNote(n);
        }
        if (this.onNotesChanged) this.onNotesChanged([]);
    };

    // 在指定格放置一组延音 (key 来自当前选中音高, 回退为层号)
    PianoRoll.prototype._placeSustainAt = function(tick, layer, isStart) {
        var key = this.getSelectedKey();
        if (key === null || key === undefined || key < 0) key = layer;
        var group = this._computeSustainGroup(tick, layer, key);
        if (!group || group.length === 0) return;
        this._executePlaceGroup(group, isStart);
        // 试听提示音: 仅首音符触发; 走 onNoteGroupAdded 时由放置动画统一发声, 避免双重播放
        if (isStart && !this.onNoteGroupAdded && this.onNotePreview) {
            this.onNotePreview(group[0].instrument, group[0].key);
        }
    };

    // 悬停预览: 计算与放置完全一致的位置集合 (不落库)
    PianoRoll.prototype._computeSustainPreview = function(tick, layer) {
        var plan = this._sustainPlan(tick, layer);
        if (!plan) return null;
        var bcfg = this._getBrushConfig() || {};
        var st = bcfg.sustain || {};
        var startVel = this._getPlaceVelocity();
        var vels = this._sustainVelocities(plan.count, startVel, !!st.fade, clampInt(st.minVel, 1, 100, 10), st.ease || 'linear',
            this.currentInstrument, st.volumeMode);
        var cells = [];
        for (var i = 0; i <= plan.count; i++) {
            var cellTick = plan.startTick + i * plan.step;
            // skip 模式: 预览也跳过已占用格子
            if (plan.mode === 'skip' && this._noteAtCell(cellTick, plan.layer)) continue;
            cells.push({ tick: cellTick, layer: plan.layer, velocity: vels[i] });
        }
        return cells;
    };

    PianoRoll.prototype._updateSustainPreview = function(x, y) {
        var bcfg = this._getBrushConfig();
        var want = bcfg && bcfg.mode === 'sustain' && bcfg.sustain && bcfg.sustain.preview !== false;
        var prev = null;
        if (want && (this.currentTool === 'brush' || this.currentTool === 'default')) {
            var lx = this._screenToTick(x);
            var ly = this._screenToLayer(y);
            if (x >= this._currentPanelWidth && y >= this._cfg.timelineHeight && lx >= 0 && ly >= 0 && ly < this.trackCount) {
                prev = this._computeSustainPreview(lx, ly);
            }
        }
        var changed = (prev === null) !== (this._hoverSustainCells === null);
        if (!changed && prev !== null && this._hoverSustainCells !== null) {
            if (prev.length !== this._hoverSustainCells.length) changed = true;
            else {
                for (var i = 0; i < prev.length; i++) {
                    if (prev[i].tick !== this._hoverSustainCells[i].tick || prev[i].layer !== this._hoverSustainCells[i].layer) {
                        changed = true; break;
                    }
                }
            }
        }
        if (changed) {
            this._hoverSustainCells = prev;
            this._fullRedrawNeeded = true;
            this.requestRender();
        }
    };

    // 绘制延音放置预览 (半透明块, 叠加音量透明度映射)
    PianoRoll.prototype._drawSustainPreview = function() {
        if (!this._hoverSustainCells || this._hoverSustainCells.length === 0) return;
        if (this.currentTool !== 'brush' && this.currentTool !== 'default') return;
        if (!this._getBrushConfig() || this._getBrushConfig().mode !== 'sustain') return;
        var ctx = this.ctx;
        var cfg = this._cfg;
        var w = this.displayWidth, h = this.displayHeight;
        var cellW = cfg.cellW * this._zoomX(), cellH = cfg.cellH * this._zoomY();
        var pw = this._currentPanelWidth;
        for (var i = 0; i < this._hoverSustainCells.length; i++) {
            var c = this._hoverSustainCells[i];
            var sx = this._tickToScreen(c.tick);
            var sy = this._layerToScreen(c.layer);
            if (sx + cellW < pw || sx > w || sy + cellH < cfg.timelineHeight || sy > h) continue;
            var alpha = 0.35 * this._velocityToOpacity(c.velocity);
            ctx.fillStyle = 'rgba(120, 200, 255,' + alpha.toFixed(3) + ')';
            ctx.fillRect(sx + 1, sy + 1, Math.max(1, cellW - 2), Math.max(1, cellH - 2));
        }
    };

    // ============ 橡皮: 区域清除 / 连续清除 ============
    // 在指定屏幕坐标执行一次清除 (区域清除 = 以该格为中心; 连续清除 = 从命中音符级联扩散)
    // 中键扫除握手: 命中音符时接管中键并记一次撤销, 返回 false 则退回中键平移
    //
    // 只在 NBS 视图的编辑区生效; 片段模式、只读模式与时间栏/轨道栏上中键仍是平移。
    PianoRoll.prototype._middleEraseStart = function(x, y) {
        if (this.segmentsEditMode || this.isReadOnlyMode()) return false;
        if (x < this._currentPanelWidth || y < this._cfg.timelineHeight) return false;
        if (!this._getNoteAt(x, y)) return false;
        if (this.onNoteDragStart) this.onNoteDragStart();
        this._isErasing = true;
        this._erasedNoteIds = {};
        this._middleEraseAt(x, y);
        return true;
    };

    // 中键扫过的单个格子: 有音符就删除, 同一手势内不重复删除同一音符
    PianoRoll.prototype._middleEraseAt = function(x, y) {
        if (x < this._currentPanelWidth || y < this._cfg.timelineHeight) return;
        var hit = this._getNoteAt(x, y);
        if (!hit || this._erasedNoteIds[hit.id]) return;
        this._erasedNoteIds[hit.id] = true;
        this.removeNotesByIds([hit.id]);
        if (this.onNotesChanged) this.onNotesChanged([]);
    };

    PianoRoll.prototype._eraseAt = function(x, y) {
        if (x < this._currentPanelWidth || y < this._cfg.timelineHeight) return;
        var ecfg = this._getEraserConfig();
        var mode = ecfg ? ecfg.mode : 'single';
        if (mode === 'single') {
            var hit = this._getNoteAt(x, y);
            if (!hit) return;
            this.removeNotesByIds([hit.id]);
            if (this.onNotesChanged) this.onNotesChanged([]);
            return;
        }
        if (mode === 'chain') {
            var hit = this._getNoteAt(x, y);
            if (!hit) return;
            this.removeNotesByIds(this._collectChainNotes(hit));
            if (this.onNotesChanged) this.onNotesChanged([]);
            return;
        }
        // 区域清除
        var cx = this._screenToTick(x);
        var cy = this._screenToLayer(y);
        if (cy < 0 || cy >= this.trackCount) return;
        var R = clampInt(ecfg && ecfg.area ? ecfg.area.radius : 3, 0, 32, 3);
        var shape = ecfg && ecfg.area && ecfg.area.shape === 'square' ? 'square' : 'circle';
        var ids = [];
        for (var i = 0; i < this.notes.length; i++) {
            var n = this.notes[i];
            var dx = n.tick - cx, dy = n.layer - cy;
            var inRange = shape === 'square'
                ? (Math.abs(dx) <= R && Math.abs(dy) <= R)
                : (dx * dx + dy * dy <= R * R);
            if (inRange) ids.push(n.id);
        }
        if (ids.length > 0) {
            this.removeNotesByIds(ids);
            if (this.onNotesChanged) this.onNotesChanged([]);
        }
    };

    // 连续清除: 从命中音符 8 方向 BFS, 只扩散到满足同类判定的音符
    PianoRoll.prototype._collectChainNotes = function(start) {
        var ecfg = this._getEraserConfig() || {};
        var chain = ecfg.chain || {};
        var sim = chain.sim || {};
        var limit = clampInt(chain.limit, 1, 1024, 64);
        var wantInst = !!sim.instrument, wantKey = !!sim.key, wantVel = !!sim.velocity;
        var anyAttr = wantInst || wantKey || wantVel;
        // 建立 (tick_layer) → note 索引, 便于 O(1) 邻居查找
        var cellMap = {};
        for (var i = 0; i < this.notes.length; i++) {
            cellMap[this.notes[i].tick + '_' + this.notes[i].layer] = this.notes[i];
        }
        var ids = [start.id];
        var visited = {};
        visited[start.id] = true;
        var queue = [start];
        var dirs = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
        while (queue.length > 0 && ids.length < limit) {
            var cur = queue.shift();
            for (var d = 0; d < dirs.length; d++) {
                var nt = cur.tick + dirs[d][0];
                var nl = cur.layer + dirs[d][1];
                if (nt < 0 || nl < 0 || nl >= this.trackCount) continue;
                var nb = cellMap[nt + '_' + nl];
                if (!nb || visited[nb.id]) continue;
                if (anyAttr) {
                    if (wantInst && nb.instrument !== start.instrument) continue;
                    if (wantKey && nb.key !== start.key) continue;
                    if (wantVel && nb.velocity !== start.velocity) continue;
                }
                visited[nb.id] = true;
                ids.push(nb.id);
                queue.push(nb);
                if (ids.length >= limit) return ids;
            }
        }
        return ids;
    };

    // ============ 查找浮层: 当前命中高亮 ============
    PianoRoll.prototype.setFindHighlight = function(noteId) {
        this._findHighlightId = (noteId === null || noteId === undefined) ? null : noteId;
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype._drawFindHighlight = function() {
        var id = this._findHighlightId;
        if (id === null || id === undefined) return;
        var note = null;
        for (var i = 0; i < this.notes.length; i++) {
            if (this.notes[i].id === id) { note = this.notes[i]; break; }
        }
        if (!note) return;
        var cfg = this._cfg, pw = this._currentPanelWidth;
        var w = this.displayWidth, h = this.displayHeight;
        var cellW = cfg.cellW * this._zoomX(), cellH = cfg.cellH * this._zoomY();
        var x = this._tickToScreen(note.tick);
        var y = this._layerToScreen(note.layer);
        if (x + cellW < pw || x > w || y + cellH < cfg.timelineHeight || y > h) return;
        var ctx = this.ctx;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 214, 70, 0.25)';
        ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
        ctx.strokeStyle = 'rgba(255, 214, 70, 0.95)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH - 2);
        ctx.restore();
    };

    // ============ 公开方法 ============
    // 设置当前选中的音调 (来自钢琴键盘)
    PianoRoll.prototype.setSelectedKey = function(key) {
        this._selectedKey = key;
    };

    PianoRoll.prototype.getSelectedKey = function() {
        return this._selectedKey;
    };

    // 'note_<序号>' 形式的 id 取出序号; 其它形式 (如 NBS 的 note_<tick>_<layer>) 返回 -1
    //
    // 设计目的: 十万级 id 逐个跑正则会白白耗掉几十毫秒, 改为逐字符解析并提前拒绝.
    //
    // 约定: 前缀不是 'note_' 或后缀含非数字一律返回 -1, 调用方据此跳过.
    function noteIdNumber(id) {
        if (typeof id !== 'string') return -1;
        var len = id.length;
        if (len < 6) return -1;
        if (id.charCodeAt(0) !== 110 || id.charCodeAt(1) !== 111
            || id.charCodeAt(2) !== 116 || id.charCodeAt(3) !== 101
            || id.charCodeAt(4) !== 95) return -1;
        var num = 0;
        for (var i = 5; i < len; i++) {
            var d = id.charCodeAt(i) - 48;
            if (d < 0 || d > 9) return -1;
            num = num * 10 + d;
        }
        return num;
    }

    PianoRoll.prototype.setNotes = function(notes) {
        this._segKeyDirty = true;
        var src = notes || [];
        // 底层防重叠: 同一 (tick, layer) 只保留第一个音符, 从根源杜绝"一个格子多个音符"
        // tick 分桶 + layer 集合: 十万级下用字符串拼接键会额外产生十万个临时字符串
        var seenByTick = new Map();
        var cleaned = [];
        var maxIdNum = -1;
        var missingId = 0;
        for (var i = 0; i < src.length; i++) {
            var n = src[i];
            if (!n) continue;
            var bucket = seenByTick.get(n.tick);
            if (bucket === undefined) {
                bucket = new Set();
                seenByTick.set(n.tick, bucket);
            }
            if (bucket.has(n.layer)) continue;
            bucket.add(n.layer);
            cleaned.push(n);
            if (n.id) {
                var num = noteIdNumber(n.id);
                if (num > maxIdNum) maxIdNum = num;
            } else {
                missingId++;
            }
        }
        // 缺 id 的音符统一从最大序号之后连续分配: 单遍收集序号, 不再逐个全表查重 (O(n²))
        if (missingId > 0) {
            var next = maxIdNum + 1;
            for (var j = 0; j < cleaned.length; j++) {
                if (!cleaned[j].id) cleaned[j].id = 'note_' + (next++);
            }
            maxIdNum = next - 1;
        }
        this.notes = cleaned;
        // 计数器基于现有 id 最大序号, 不能简单用 length+1 (删除音符留下 id 空洞时会撞上旧 id)
        this._noteIdCounter = maxIdNum + 1;
        this.selectedNotes = {};
        this._playHighlights = new Map();
        this._markNoteIndexDirty();
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.addNote = function(noteData) {
        var tick = noteData.tick || 0;
        var layer = noteData.layer || 0;
        // 完全不允许同一个格子出现多个音符：先删除该位置现有的音符
        for (var i = this.notes.length - 1; i >= 0; i--) {
            if (this.notes[i].tick === tick && this.notes[i].layer === layer) {
                this.notes.splice(i, 1);
            }
        }
        var note = {
            id: this._nextId(),
            tick: tick,
            layer: layer,
            instrument: noteData.instrument !== undefined ? noteData.instrument : this.currentInstrument,
            key: noteData.key !== undefined ? noteData.key : layer,
            velocity: noteData.velocity || 100,
            pan: isFinite(noteData.pan) ? noteData.pan : 50,
            pitch: noteData.pitch || 0
        };
        this.notes.push(note);
        this._markNoteIndexDirty();
        this._fullRedrawNeeded = true;
        this.render();
        return note;
    };

    PianoRoll.prototype.removeNote = function(noteId) {
        for (var i = this.notes.length - 1; i >= 0; i--) {
            if (this.notes[i].id === noteId) { this.notes.splice(i, 1); break; }
        }
        delete this.selectedNotes[noteId];
        this._markNoteIndexDirty();
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 删除指定轨道的所有音符
    PianoRoll.prototype.removeNotesInLayer = function(layer) {
        var removed = false;
        for (var i = this.notes.length - 1; i >= 0; i--) {
            if (this.notes[i].layer === layer) {
                delete this.selectedNotes[this.notes[i].id];
                this.notes.splice(i, 1);
                removed = true;
            }
        }
        if (removed) {
            this._markNoteIndexDirty();
            this._fullRedrawNeeded = true;
            this.render();
        }
    };

    PianoRoll.prototype.removeNotesByIds = function(noteIds) {
        if (!noteIds || noteIds.length === 0) {
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }
        var idsMap = {};
        for (var i = 0; i < noteIds.length; i++) idsMap[noteIds[i]] = true;
        // 找出被删的 note 列表，传入动画
        var removedNotes = [];
        for (var j = 0; j < this.notes.length; j++) {
            if (idsMap[this.notes[j].id]) {
                removedNotes.push(this.notes[j]);
            }
        }
        // 先播放删除动画（仅当 note 数量较少，避免动画队列过重）
        if (removedNotes.length <= 30) {
            for (var ri = 0; ri < removedNotes.length; ri++) {
                this._addDeleteAnimation(removedNotes[ri]);
            }
        }
        // 立即从主列表删除
        var newNotes = [];
        for (var kj = 0; kj < this.notes.length; kj++) {
            if (!idsMap[this.notes[kj].id]) newNotes.push(this.notes[kj]);
        }
        this.notes = newNotes;
        for (var ki = 0; ki < noteIds.length; ki++) delete this.selectedNotes[noteIds[ki]];
        this._markNoteIndexDirty();
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.updateNote = function(noteId, updates) {
        var idx = this._findNoteById(noteId);
        if (idx < 0) return;
        var keys = Object.keys(updates);
        for (var k = 0; k < keys.length; k++) this.notes[idx][keys[k]] = updates[keys[k]];
        // tick 变化需要重建索引
        if (updates.tick !== undefined) this._markNoteIndexDirty();
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.getNotes = function() { return this.notes; };

    PianoRoll.prototype.getSelectedNotes = function() {
        var result = [];
        for (var i = 0; i < this.notes.length; i++) {
            if (this.selectedNotes[this.notes[i].id]) result.push(this.notes[i]);
        }
        return result;
    };

    PianoRoll.prototype.getSelectedNoteIds = function() { return Object.keys(this.selectedNotes); };

    PianoRoll.prototype.selectAll = function() {
        this.selectedNotes = {};
        for (var i = 0; i < this.notes.length; i++) this.selectedNotes[this.notes[i].id] = true;
        this._fullRedrawNeeded = true;
        this.render();
        if (this.onSelectionChanged) this.onSelectionChanged(this.getSelectedNotes());
    };

    PianoRoll.prototype.selectNotesInLayer = function(layer, additive) {
        if (!additive) this.selectedNotes = {};
        for (var i = 0; i < this.notes.length; i++) {
            if (this.notes[i].layer === layer) this.selectedNotes[this.notes[i].id] = true;
        }
        this._fullRedrawNeeded = true;
        this.render();
        if (this.onSelectionChanged) this.onSelectionChanged(this.getSelectedNotes());
    };

    PianoRoll.prototype.selectNotes = function(noteIds) {
        this.selectedNotes = {};
        for (var i = 0; i < noteIds.length; i++) this.selectedNotes[noteIds[i]] = true;
        this._fullRedrawNeeded = true;
        this.render();
        if (this.onSelectionChanged) this.onSelectionChanged(this.getSelectedNotes());
    };

    // 条件选择: 按音色筛选当前选区
    // ignoreInstruments: 要忽略(取消选择)的音色索引数组
    // 若当前无选择, 则先全选再筛选 (等价于"全部音符中筛选")
    PianoRoll.prototype.filterSelectionByInstrument = function(ignoreInstruments) {
        var ignoreSet = {};
        for (var i = 0; i < ignoreInstruments.length; i++) ignoreSet[ignoreInstruments[i]] = true;

        // 无选择时先全选
        if (Object.keys(this.selectedNotes).length === 0) {
            this.selectedNotes = {};
            for (var j = 0; j < this.notes.length; j++) this.selectedNotes[this.notes[j].id] = true;
        }

        // 移除忽略音色的音符
        for (var k = 0; k < this.notes.length; k++) {
            var note = this.notes[k];
            if (ignoreSet[note.instrument]) {
                delete this.selectedNotes[note.id];
            }
        }

        this._fullRedrawNeeded = true;
        this.render();
        if (this.onSelectionChanged) this.onSelectionChanged(this.getSelectedNotes());
    };

    PianoRoll.prototype.deleteSelected = function() {
        var ids = Object.keys(this.selectedNotes);
        this.removeNotesByIds(ids);
        if (this.onNotesChanged) this.onNotesChanged([]);
    };

    PianoRoll.prototype.copySelected = function() {
        var selected = this.getSelectedNotes();
        this.clipboard = selected.map(function(n) {
            return { tick: n.tick, layer: n.layer, instrument: n.instrument, key: n.key, velocity: n.velocity, pan: n.pan, pitch: n.pitch };
        });
    };

    PianoRoll.prototype.hasClipboard = function() { return this.clipboard.length > 0; };

    PianoRoll.prototype.paste = function(offsetTick, offsetLayer) {
        // 注意: 不能用 || 默认值, offset 为 0 时会被错误替换为 1, 导致粘贴位置偏移一格
        offsetTick = (typeof offsetTick === 'number') ? offsetTick : 1;
        offsetLayer = (typeof offsetLayer === 'number') ? offsetLayer : 0;
        var newNotes = [];
        var minNewTick = Infinity, maxNewTick = -Infinity;
        var minNewLayer = Infinity, maxNewLayer = -Infinity;
        // 收集所有新音符的目标位置, 用于检测冲突
        var newPositions = {};
        for (var i = 0; i < this.clipboard.length; i++) {
            var src = this.clipboard[i];
            // clamp layer 到 [0, trackCount-1], 防止粘贴到屏幕外
            var newLayer = Math.max(0, Math.min(this.trackCount - 1, src.layer + offsetLayer));
            var newTick = Math.max(0, src.tick + offsetTick);
            var note = {
                id: this._nextId(),
                tick: newTick,
                layer: newLayer,
                instrument: src.instrument,
                // 保留原音符 key (音调), 不随 layer 变化
                key: (typeof src.key === 'number') ? src.key : newLayer,
                velocity: src.velocity, pan: src.pan, pitch: src.pitch
            };
            this.notes.push(note);
            newNotes.push(note);
            newPositions[newTick + '_' + newLayer] = note.id;
            if (newTick < minNewTick) minNewTick = newTick;
            if (newTick > maxNewTick) maxNewTick = newTick;
            if (newLayer < minNewLayer) minNewLayer = newLayer;
            if (newLayer > maxNewLayer) maxNewLayer = newLayer;
        }
        // 底层防重叠: 删除被新音符覆盖的旧音符 (同一 tick+layer 位置, 且不是新粘贴的)
        var toRemove = [];
        for (var j = this.notes.length - 1; j >= 0; j--) {
            var oldNote = this.notes[j];
            if (newPositions[oldNote.tick + '_' + oldNote.layer] === oldNote.id) continue; // 跳过新音符
            if (newPositions[oldNote.tick + '_' + oldNote.layer]) {
                toRemove.push(oldNote.id);
            }
        }
        if (toRemove.length > 0) {
            this.removeNotesByIds(toRemove);
        }
        this.selectedNotes = {};
        for (var k = 0; k < newNotes.length; k++) this.selectedNotes[newNotes[k].id] = true;
        // 关键: 初始化 _dragNoteStart, 使粘贴的音符可以立即被拖动
        this._snapDragPositions();
        // 粘贴后不自动翻页 (保持当前视图), 仅标记索引脏和重绘
        this._markNoteIndexDirty();
        this._fullRedrawNeeded = true;
        this.render();
        return newNotes;
    };

    // 滚动 canvas 使给定网格范围可见 (如果已在屏幕内则不滚动)
    PianoRoll.prototype._scrollToRange = function(minTick, maxTick, minLayer, maxLayer) {
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var visibleMinTick = Math.floor(this.scrollX / (cfg.cellW * this._zoomX()));
        var visibleMaxTick = Math.floor((this.scrollX + (this.displayWidth - pw)) / (cfg.cellW * this._zoomX()));
        var visibleMinLayer = Math.floor(this.scrollY / (cfg.cellH * this._zoomY()));
        var visibleMaxLayer = Math.floor((this.scrollY + (this.displayHeight - cfg.timelineHeight)) / (cfg.cellH * this._zoomY()));
        var needScroll = false;
        var targetScrollX = this.scrollX;
        var targetScrollY = this.scrollY;
        if (maxTick > visibleMaxTick) {
            targetScrollX = (maxTick + 2) * cfg.cellW * this._zoomX() - (this.displayWidth - pw);
            needScroll = true;
        } else if (minTick < visibleMinTick) {
            targetScrollX = (minTick - 1) * cfg.cellW * this._zoomX();
            needScroll = true;
        }
        if (maxLayer > visibleMaxLayer) {
            targetScrollY = (maxLayer + 1) * cfg.cellH * this._zoomY() - (this.displayHeight - cfg.timelineHeight);
            needScroll = true;
        } else if (minLayer < visibleMinLayer) {
            targetScrollY = (minLayer - 1) * cfg.cellH * this._zoomY();
            needScroll = true;
        }
        if (needScroll) {
            this.scrollX = Math.max(0, targetScrollX);
            this.scrollY = Math.max(0, targetScrollY);
        }
    };

    // ============ 边缘自动滚动 (选择/拖拽时) ============
    // 当鼠标/手指进入屏幕边缘的一定范围内时, 持续滚动 canvas
    // 越靠近边缘速度越快, 但限制最大速度; 缓慢靠近则缓慢翻页
    PianoRoll.prototype._startEdgeAutoScroll = function(screenX, screenY) {
        var EDGE = 80; // 触发边缘自动滚动的边沿范围 (px), 扩大范围让用户更容易触发
        var MAX_SPEED = 24; // 最大滚动速度 (px/帧), 限制合理范围避免滑太快
        var MIN_SPEED = 1;  // 最小滚动速度 (px/帧), 进入边沿即开始缓慢翻页
        var pw = this._currentPanelWidth;
        // 片段模式的编辑区从片段区顶部开始 (时间栏在顶部/底部两种布局都适用)
        var th = this.segmentsEditMode ? this.getSegmentAreaTop() : this._cfg.timelineHeight;
        var editW = this.displayWidth - pw;
        var editH = this._editAreaBottom() - th;
        var dx = 0, dy = 0;
        // 纵向只在编辑区域内检测
        if (screenY > th) {
            var relX = screenX - pw;
            var relY = screenY - th;
            // 左边缘: 编辑区内按距离比例调速 (负方向);
            // 鼠标越过左边界 (relX <= 0, 已进入音轨面板覆盖区) 时全速向左翻页——
            // 否则快速拖动会直接跳过边缘触发窗口, 导致"靠近左边缘不向左翻页"
            if (relX <= 0) {
                dx = -MAX_SPEED;
            } else if (relX < EDGE) {
                var ratioX = 1 - relX / EDGE; // 0~1, 越靠近边缘越接近 1
                dx = -(MIN_SPEED + (MAX_SPEED - MIN_SPEED) * ratioX);
            } else if (relX > editW - EDGE) {
                var ratioX2 = 1 - (editW - relX) / EDGE;
                dx = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * ratioX2;
            }
            // 上边缘
            if (relY < EDGE) {
                var ratioY = 1 - relY / EDGE;
                dy = -(MIN_SPEED + (MAX_SPEED - MIN_SPEED) * ratioY);
            } else if (relY > editH - EDGE) {
                var ratioY2 = 1 - (editH - relY) / EDGE;
                dy = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * ratioY2;
            }
        }
        if (dx !== 0 || dy !== 0) {
            if (!this._edgeScrollRAF) {
                var self = this;
                this._edgeScrollDx = dx;
                this._edgeScrollDy = dy;
                this._edgeScrollRAF = requestAnimationFrame(function loop() {
                    var maxSx = self._getMaxScrollX();
                    self.scrollX = Math.max(0, Math.min(maxSx, self.scrollX + (self._edgeScrollDx || 0)));
                    if (self.segmentsEditMode) {
                        // 片段模式纵向滚动使用独立 _segScrollY
                        if (self._edgeScrollDy) {
                            self._segScrollY = (self._segScrollY || 0) + self._edgeScrollDy;
                            self._segClampScroll();
                        }
                    } else {
                        self.scrollY = Math.max(0, self.scrollY + (self._edgeScrollDy || 0));
                    }
                    // 滚动后重新计算选择框: 锚点固定为网格/像素坐标, 当前角跟随鼠标
                    if (self._edgeCurrentX != null) {
                        if (self._segMarquee) {
                            self._segApplyMarquee(self._edgeCurrentX, self._edgeCurrentY);
                        } else if (self._isSelecting && self._selectionRect) {
                            self._selectionRect = self._selectionRectTo(self._edgeCurrentX, self._edgeCurrentY);
                            self._selectByRect(self._selectionRect.tick1, self._selectionRect.layer1, self._selectionRect.tick2, self._selectionRect.layer2, self._edgeAdditive || false);
                        }
                    }
                    self._fullRedrawNeeded = true;
                    self.render();
                    if (self._edgeScrollRAF) {
                        self._edgeScrollRAF = requestAnimationFrame(loop);
                    }
                });
            }
            this._edgeScrollDx = dx;
            this._edgeScrollDy = dy;
        } else {
            // 在非边缘区域, 更新方向但不停止 RAF (保持平滑)
            this._edgeScrollDx = 0;
            this._edgeScrollDy = 0;
        }
    };

    PianoRoll.prototype._updateEdgeAutoScroll = function(screenX, screenY, additive) {
        this._edgeCurrentX = screenX;
        this._edgeCurrentY = screenY;
        this._edgeAdditive = !!additive;
        this._startEdgeAutoScroll(screenX, screenY);
    };

    PianoRoll.prototype._stopEdgeAutoScroll = function() {
        if (this._edgeScrollRAF) {
            cancelAnimationFrame(this._edgeScrollRAF);
            this._edgeScrollRAF = null;
        }
        this._edgeScrollDx = 0;
        this._edgeScrollDy = 0;
        this._edgeCurrentX = null;
        this._edgeCurrentY = null;
    };

    // ============ 音量透明度 / 背景图片 / 网格透明度 ============
    PianoRoll.prototype.setVolumeOpacityEnabled = function(enabled) {
        this.volumeOpacityEnabled = !!enabled;
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 根据音量计算不透明度 (0-100 → 1.0 ~ 0.2)
    PianoRoll.prototype._velocityToOpacity = function(velocity) {
        if (!this.volumeOpacityEnabled) return 1.0;
        var v = Math.max(0, Math.min(100, velocity || 0));
        // 0 → 0.2 (80%透明), 100 → 1.0 (不透明)
        return 0.2 + (v / 100) * 0.8;
    };

    // 设置面板透明度 (0-1, 1=完全不透明; 用于透出网页背景图片)
    PianoRoll.prototype.setPanelAlpha = function(alpha) {
        this.panelAlpha = Math.max(0, Math.min(1, alpha));
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 设置左侧音轨信息栏透明度 (独立于面板透明度)
    PianoRoll.prototype.setTrackPanelAlpha = function(alpha) {
        this.trackPanelAlpha = Math.max(0, Math.min(1, alpha));
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 设置网格透明度 (0=不透明, 1=完全透明)
    PianoRoll.prototype.setGridOpacity = function(opacity) {
        this.gridOpacity = Math.max(0, Math.min(1, opacity));
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.duplicateSelected = function() {
        var selected = this.getSelectedNotes();
        if (selected.length === 0) return [];
        this.clipboard = selected.map(function(n) {
            return { tick: n.tick, layer: n.layer, instrument: n.instrument, key: n.key, velocity: n.velocity, pan: n.pan, pitch: n.pitch };
        });
        return this.paste(1, 0);
    };

    PianoRoll.prototype.setInstrument = function(instrument) { this.currentInstrument = instrument; };

    // ============ 自定义音色颜色解析 (缓存) ============
    // 自定音色 (instrument >= 20) 使用其设置颜色的纯色方块图标/底色
    PianoRoll.prototype.refreshCustomInstrumentCache = function() {
        this._customColorMap = null;
        this._noteTileCache = null;   // 自定义音色颜色变了, 已烘焙的贴图必须重建
        this._fullRedrawNeeded = true;
        if (this.render) this.render();
    };

    PianoRoll.prototype._ensureCustomColorMap = function() {
        if (this._customColorMap) return this._customColorMap;
        var map = {};
        if (window.CustomInstruments && typeof CustomInstruments.list === 'function') {
            var list = CustomInstruments.list();
            for (var i = 0; i < list.length; i++) {
                if (list[i] && typeof list[i].instrument === 'number') {
                    map[list[i].instrument] = list[i].color || '#4aa3ff';
                }
            }
        }
        this._customColorMap = map;
        return map;
    };

    // 获取乐器颜色: 自定义音色用用户设置色, 其余用内置色板
    PianoRoll.prototype._getInstrumentColor = function(instrument) {
        if (typeof instrument === 'number' && instrument >= 20) {
            var map = this._ensureCustomColorMap();
            if (map[instrument]) return map[instrument];
        }
        return INSTRUMENT_COLORS[instrument % INSTRUMENT_COLORS.length];
    };

    // 横/纵缩放系数: zoom 为统一基准, zoomX/zoomY 为额外的分轴系数 (默认 1)
    PianoRoll.prototype._zoomX = function() {
        // 片段模式使用独立的横向缩放, 不受 NBS 模式缩放影响
        // NBS 模式已删除横向分轴缩放 (zoomX 恒为 1), 仅整体缩放
        if (this.segmentsEditMode) return (this._segZoomX || 1);
        return this.zoom;
    };
    PianoRoll.prototype._zoomY = function() { return this.zoom * (this.zoomY || 1); };

    PianoRoll.prototype.setZoom = function(zoom, anchorX, anchorY) {
        var newZoom = Math.max(0.15, Math.min(4, zoom));
        // 双指缩放时保持锚点(手指中心)对应的世界坐标不变
        if (anchorX !== undefined && anchorY !== undefined) {
            var cellW = this._cfg.cellW;
            var cellH = this._cfg.cellH;
            var worldX = (anchorX - this._editOriginX() + this.scrollX) / (cellW * this._zoomX());
            var worldY = (anchorY - this._editOriginY() + this.scrollY) / (cellH * this._zoomY());
            this.zoom = newZoom;
            this.zoomX = 1;
            this.zoomY = 1;
            this.scrollX = worldX * cellW * this._zoomX() - anchorX + this._editOriginX();
            this.scrollY = worldY * cellH * this._zoomY() - anchorY + this._editOriginY();
            this._clampScrollX();
            this.scrollY = Math.max(0, this.scrollY);
        } else {
            this.zoom = newZoom;
            this.zoomX = 1;
            this.zoomY = 1;
            this._clampScrollX();
        }
        this._fullRedrawNeeded = true;
        this.requestRender();
    };

    // 分轴缩放: axis = 'x' 横向 / 'y' 纵向
    // 片段模式的横向缩放统一走 zoomSegment (以播放指示器为锚点), 这里的 anchorX 仅 NBS 模式使用
    PianoRoll.prototype.setZoomAxis = function(axis, factor, anchorX, anchorY) {
        if (!isFinite(factor) || factor <= 0.05) return;
        var cellW = this._cfg.cellW;
        var cellH = this._cfg.cellH;
        if (axis === 'y') {
            var cy = (anchorY !== undefined) ? anchorY : (this.displayHeight / 2);
            var wy = (cy - this._editOriginY() + this.scrollY) / Math.max(0.0001, cellH * this._zoomY());
            this.zoomY = Math.max(0.25, Math.min(4, (this.zoomY || 1) * factor));
            this.scrollY = wy * cellH * this._zoomY() - cy + this._editOriginY();
            this.scrollY = Math.max(0, this.scrollY);
        } else if (this.segmentsEditMode) {
            this.zoomSegment(factor);
            return;
        } else {
            // NBS 模式: 横向缩放已删除, Ctrl+滚轮等同普通滚轮 (整体缩放, 保持鼠标锚点)
            var cx = (anchorX !== undefined) ? anchorX : (this._currentPanelWidth + (this.displayWidth - this._currentPanelWidth) / 2);
            var wx2 = (cx - this._editOriginX() + this.scrollX) / Math.max(0.0001, cellW * this._zoomX());
            this.zoom = Math.max(0.15, Math.min(4, (this.zoom || 1) * factor));
            this.scrollX = wx2 * cellW * this._zoomX() - cx + this._editOriginX();
            this._clampScrollX();
        }
        this._fullRedrawNeeded = true;
        // 用 RAF 合并高频滚轮事件: 同步 render 会在连续滚轮时阻塞主线程, 表现为"缩放卡顿/没反应"
        this.requestRender();
    };

    // 双指整体缩放 (NBS 模式): 两指间距比例直接作用于统一缩放, 音符恒为正方形。
    // 以两指中点为锚点, 横纵两个方向按同一比例变化, 缩放幅度与手指位移一比一。
    // 契约: 片段模式转交 zoomSegment (分轴缩放), 缩放范围夹在 0.15..4。
    PianoRoll.prototype._pinchZoomUniform = function(factor, anchorX, anchorY) {
        if (!isFinite(factor) || factor <= 0.05) return;
        if (this.segmentsEditMode) { this.zoomSegment(factor, anchorX); return; }
        var cellW = this._cfg.cellW;
        var cellH = this._cfg.cellH;
        var cx = (anchorX !== undefined) ? anchorX
            : (this._currentPanelWidth + (this.displayWidth - this._currentPanelWidth) / 2);
        var cy = (anchorY !== undefined) ? anchorY : (this.displayHeight / 2);
        var oldZoom = this.zoom || 1;
        var newZoom = Math.max(0.15, Math.min(4, oldZoom * factor));
        if (Math.abs(newZoom - oldZoom) < 1e-9) return;
        var oldCellY = cellH * this._zoomY();
        var wx = (cx - this._editOriginX() + this.scrollX) / Math.max(0.0001, cellW * oldZoom);
        var wy = (cy - this._editOriginY() + this.scrollY) / Math.max(0.0001, oldCellY);
        this.zoom = newZoom;
        // NBS 模式不允许纵向分轴缩放: 复位 zoomY 保证音符始终是正方形
        this.zoomY = 1;
        this.scrollX = wx * cellW * newZoom - cx + this._editOriginX();
        this.scrollY = Math.max(0, wy * cellH * newZoom - cy + this._editOriginY());
        this._clampScrollX();
        this._fullRedrawNeeded = true;
        this.requestRender();
    };


    // 片段缩放的持久化: 高频滚轮下节流写 localStorage (同步写入是缩放卡顿的主要来源之一)
    PianoRoll.prototype._persistSegmentZoom = function() {
        if (this._segZoomSaveTimer) clearTimeout(this._segZoomSaveTimer);
        var self = this;
        this._segZoomSaveTimer = setTimeout(function() {
            self._segZoomSaveTimer = null;
            try { localStorage.setItem('segment_zoom_x', String(self._segZoomX)); } catch (e) {}
        }, 250);
    };

    // 片段模式最大横向缩放: 100px 最多显示 8 tick (即每 tick 不超过 12.5px)
    // 再放大就失去编辑意义, 还会让缩略图/网格失真
    PianoRoll.prototype._segMaxZoomX = function() {
        var cellW = Math.max(1, this._cfg ? this._cfg.cellW : 32);
        return Math.max(0.05, 12.5 / cellW);
    };

    // 连续缩放窗口期: 期间只拉伸整段概览图, 停手约 120ms 后补一帧高清重绘。
    // 概览图每帧只需一次 drawImage, 所以缩放全程保持 60FPS; 停手后很快换成 1:1 切片。
    PianoRoll.prototype._markZooming = function() {
        this._zoomEndAt = performance.now() + 120;
        if (this._zoomEndTimer) return;
        var self = this;
        this._zoomEndTimer = setTimeout(function() {
            self._zoomEndTimer = null;
            // 仍在连续缩放中: 重新排一次, 避免滚轮中途触发一次全量重绘
            if (performance.now() < (self._zoomEndAt || 0)) { self._markZooming(); return; }
            self._zoomEndAt = 0;
            self._fullRedrawNeeded = true;
            self.requestRender();
        }, 130);
    };
    PianoRoll.prototype._isZooming = function() {
        return !!(this._zoomEndAt && performance.now() < this._zoomEndAt);
    };

    // ============ 片段模式缩放 (唯一入口) ============
    // 默认以播放指示器所在 tick 为锚点: 缩放前后该 tick 的屏幕位置保持不变。
    // 播放中取插值后的播放头 tick, 所以指示器移动时缩放也不会跳变。
    // 双指缩放传入 anchorX 时改用该屏幕位置为锚点, 让内容跟着手指走。
    PianoRoll.prototype.zoomSegment = function(factor, anchorX) {
        if (!this.segmentsEditMode) return false;
        if (!isFinite(factor) || factor <= 0.05) return false;
        var cur = this._segZoomX || 1;
        var next = Math.max(this._segMinZoomX(), Math.min(this._segMaxZoomX(), cur * factor));
        if (Math.abs(next - cur) < 1e-9) return false;  // 已到上下限
        var cellW = this._cfg.cellW;
        var originX = this._editOriginX();
        var w = this.displayWidth;
        var visW = Math.max(1, w - originX);

        var anchor, xBefore;
        if (anchorX !== undefined && anchorX !== null && isFinite(anchorX)) {
            // 双指中点锚点: 手指下的 tick 保持不动
            xBefore = anchorX;
            anchor = (xBefore - originX + this.scrollX) / Math.max(0.0001, cellW * cur);
        } else {
            // 锚点 = 播放指示器; 没有播放头时退化为视口中心对应的 tick
            anchor = this._getDisplayTick();
            if (anchor === null || anchor === undefined || !isFinite(anchor)) {
                anchor = (this.scrollX + visW / 2) / Math.max(0.0001, cellW * cur);
            }
            // 锚点在缩放前的屏幕位置; 已经滚出可视区时先把它放到视口中心
            xBefore = anchor * cellW * cur - this.scrollX + originX;
            if (xBefore < originX || xBefore > w) xBefore = originX + visW / 2;
        }
        anchor = Math.max(0, anchor);

        this._segZoomX = next;
        this.scrollX = anchor * cellW * next + originX - xBefore;
        this._clampScrollX();
        this._keepPlayheadVisible();
        this._persistSegmentZoom();
        this._markZooming();
        this._fullRedrawNeeded = true;
        this.requestRender();
        return true;
    };

    // 缩放后保证播放头仍在可视区 (居中跟随时由 render 自动跟随, 无需处理)
    PianoRoll.prototype._keepPlayheadVisible = function() {
        if (!this.isPlaying) return;
        var fs = this._followState();
        if (fs.centered) return;
        var t = this._getDisplayTick();
        if (t === null || t === undefined || !isFinite(t)) return;
        var cellW = this._cfg.cellW * this._zoomX();
        var originX = this._editOriginX();
        var x = t * cellW - this.scrollX + originX;
        if (x < originX || x > this.displayWidth) {
            this.scrollX = Math.max(0, t * cellW);
        }
        this._clampScrollX();
    };

    // 片段模式轨道高度缩放 (Alt+滚轮), 与横向缩放分离
    PianoRoll.prototype.zoomSegmentLanes = function(factor, anchorY) {
        if (!isFinite(factor) || factor <= 0.05) return;
        this._segScaleLaneHeights(factor, anchorY);
    };

    // 片段模式最小横向缩放: 恰好显示全曲 (不允许比全曲更小)
    PianoRoll.prototype._segMinZoomX = function() {
        var visW = Math.max(1, this.displayWidth - this.getSegmentPanelWidth());
        var total = Math.max(1, this.totalTicks || 1);
        var cellW = Math.max(1, this._cfg ? this._cfg.cellW : 32);
        // 恰好显示全曲所需的缩放。必须夹在 [极小值, 最大缩放] 内:
        // 极短歌曲时 fit 会大于最大缩放, 若不夹住会把 zoom 顶到异常大
        var fit = visW / total / cellW;
        return Math.max(0.12 / cellW, Math.min(this._segMaxZoomX(), fit));
    };

    // 片段模式默认横向缩放: 约 176 tick 占满可视宽度
    PianoRoll.prototype.initSegmentZoomDefault = function(useSaved) {
        var cellW = Math.max(1, this._cfg ? this._cfg.cellW : 32);
        var maxZ = this._segMaxZoomX();
        if (useSaved) {
            try {
                var saved = parseFloat(localStorage.getItem('segment_zoom_x'));
                if (isFinite(saved) && saved > 0) {
                    this._segZoomX = Math.max(this._segMinZoomX(), Math.min(maxZ, saved));
                    this._segZoomInit = true;
                    this._clampScrollX();
                    return;
                }
            } catch (er) {}
        }
        var visW = Math.max(1, this.displayWidth - this.getSegmentPanelWidth());
        var def = (visW / 176) / cellW;
        this._segZoomX = Math.max(this._segMinZoomX(), Math.min(maxZ, def));
        this._segZoomInit = true;
        this._clampScrollX();
        try { localStorage.setItem('segment_zoom_x', String(this._segZoomX)); } catch (e2) {}
    };

    // 重置片段模式的分轴缩放
    PianoRoll.prototype.resetZoomAxis = function() {
        if (this.segmentsEditMode) {
            this.initSegmentZoomDefault(false);
            this.scrollX = 0;
            this._segScrollY = 0;
        } else {
            this.zoomX = 1;
            this.zoomY = 1;
        }
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.getZoom = function() { return this.zoom; };

    PianoRoll.prototype.scrollToTick = function(tick) {
        var centerX = this.displayWidth / 2;
        this.scrollX = tick * this._cfg.cellW * this._zoomX() + this._editOriginX() - centerX;
        this.scrollX = Math.max(0, this.scrollX);
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype.getCurrentTickScreenX = function(tick) {
        return tick * this._cfg.cellW * this._zoomX() - this.scrollX + this._editOriginX();
    };

    // 兼容入口: 与 setNotes 走同一套去重与 id 分配, 避免两份实现各自演化
    PianoRoll.prototype.setNotesData = function(notes) {
        this.setNotes(notes);
    };

    // 设置音轨信息
    PianoRoll.prototype.setTrackInfo = function(layer, info) {
        this.trackInfo[layer] = info;
        this._staticLayerDirty = true;  // 静音/独奏变化影响蒙版层
    };

    PianoRoll.prototype.getTrackInfo = function(layer) {
        return this.trackInfo[layer] || { name: 'Layer ' + (layer + 1), muted: false, solo: false, volume: 100 };
    };

    // ============ 面板宽度 / 折叠动画 ============
    // 根据最长音轨名称计算所需面板宽度
    PianoRoll.prototype._calculatePanelWidth = function() {
        var ctx = this.ctx;
        if (!ctx) return this._cfg.sidePanelWidth;
        ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
        var longestW = 0;
        for (var layer = 0; layer < this.trackCount; layer++) {
            var info = this.getTrackInfo(layer);
            var name = info.name || ('Layer ' + (layer + 1));
            var w = ctx.measureText(name).width;
            if (w > longestW) longestW = w;
        }
        var minW = this._isDesktop ? 220 : 134;
        var maxW = this._isDesktop ? 320 : 250;
        return Math.max(minW, Math.min(maxW, Math.ceil(longestW) + 120));
    };

    // 更新面板宽度 (音轨变化时调用)
    PianoRoll.prototype.updatePanelWidth = function() {
        if (this._panelAnimating) return;
        // 片段模式不绘制音轨信息栏, 宽度必须固定为侧边板宽度
        // (不写 _panelTargetWidth: 它保存的是 NBS 音轨栏的折叠状态, 退出时要还原)
        if (this.segmentsEditMode) {
            this._currentPanelWidth = this.getSegmentPanelWidth();
            return;
        }
        var newWidth = this._calculatePanelWidth();
        if (this._panelTargetWidth > 0) {
            this._currentPanelWidth = newWidth;
            this._panelTargetWidth = newWidth;
        }
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 设置面板折叠/展开 (带动画)
    PianoRoll.prototype.setPanelCollapsed = function(collapsed) {
        // 片段模式没有可折叠的 NBS 音轨栏, 直接忽略 (避免宽度被改成 0 导致绘画原点错位)
        if (this.segmentsEditMode) return;
        // 折叠时清理残留的音轨名称编辑输入框
        if (collapsed && this._trackNameInput) {
            this._trackNameInput.remove();
            this._trackNameInput = null;
        }
        this._panelTargetWidth = collapsed ? 0 : this._calculatePanelWidth();
        if (!this._panelAnimating) {
            this._panelAnimating = true;
            this._panelAnimStart = Date.now();
            this._panelAnimStartWidth = this._currentPanelWidth;
            this._animatePanel();
        }
    };

    // 面板宽度动画 (easeOutCubic, 250ms)
    PianoRoll.prototype._animatePanel = function() {
        // 动画途中进入片段模式: 立即终止, 避免继续改写左边界宽度
        if (this.segmentsEditMode) {
            this._panelAnimating = false;
            this._currentPanelWidth = this.getSegmentPanelWidth();
            this._fullRedrawNeeded = true;
            this.render();
            return;
        }
        var elapsed = (Date.now() - this._panelAnimStart) / 250; // 250ms
        if (elapsed >= 1) {
            this._currentPanelWidth = this._panelTargetWidth;
            this._panelAnimating = false;
        } else {
            // easeOutCubic
            var t = 1 - Math.pow(1 - elapsed, 3);
            var startW = this._panelAnimStartWidth || 134;
            this._currentPanelWidth = startW + (this._panelTargetWidth - startW) * t;
            var self = this;
            requestAnimationFrame(function() { self._animatePanel(); });
        }
        this._fullRedrawNeeded = true;
        this.render();
    };

    // ============ 渲染 ============

    // 请求全量重绘
    PianoRoll.prototype.requestFullRedraw = function() {
        this._fullRedrawNeeded = true;
        this.render();
    };

    PianoRoll.prototype._drawPulseIndicator = function() {
        if (!this._lpActive) return;
        var ctx = this.ctx;
        var sx = this._dragStartX, sy = this._dragStartY;
        if (!sx) return;
        // 360ms 内扩散到最大并保持; 缓入缓出 (三次), 快速且柔和
        var elapsed = performance.now() - (this._lpAnimStart || 0);
        var dur = this._lpAnimDuration || 360;
        var t = Math.min(1, elapsed / dur);
        var eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease-in-out cubic
        var baseR = 34, maxR = 78; // 最终半径 78px, 远大于手指触点 (约 20-40px), 保证不被手指挡住
        var r = baseR + (maxR - baseR) * eased;
        ctx.save();
        // 外圈: 灰白色粗环
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#ececf1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.stroke();
        // 内圈: 增加层次感, 更亮
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        // 半透明灰白填充, 随扩散逐渐显现
        ctx.globalAlpha = 0.15 * (0.5 + 0.5 * eased);
        ctx.fillStyle = '#ececf1';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    };

    PianoRoll.prototype._drawSelectionRect = function() {
        if (!this._isSelecting || !this._selectionRect) return;
        var ctx = this.ctx;
        var rect = this._selectionRect;
        // 尚未拖出第一格时不绘制, 避免单击空白时闪出一格红框
        if (rect.tick1 === rect.tick2 && rect.layer1 === rect.layer2) return;
        // 完全由网格坐标换算屏幕坐标: 选择框始终锚定在网格上, 滚动/翻页后不会漂移
        // (选择矩形只保存 tick/layer, 不再依赖屏幕坐标)
        var x1 = this._tickToScreen(rect.tick1);
        var y1 = this._layerToScreen(rect.layer1);
        var x2 = this._tickToScreen(rect.tick2 + 1);
        var y2 = this._layerToScreen(rect.layer2) + this._cfg.cellH * this._zoomY();
        var sx = Math.min(x1, x2);
        var sy = Math.min(y1, y2);
        var sw = Math.abs(x2 - x1);
        var sh = Math.abs(y2 - y1);
        if (sw <= 2 && sh <= 2) return;
        ctx.fillStyle = this._cfg.selectionColor;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = this._cfg.selectionBorder;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx, sy, sw, sh);
    };

    // RAF 节流的 render: 一帧内多次调用只绘制一次
    // rAF 在窗口失焦/被覆盖时可能被降频甚至暂停, 若长时间没有真正绘制则同步补一帧,
    // 保证滚轮缩放等交互不会"没反应" (这是切窗口后卡顿/失灵的兜底)
    PianoRoll.prototype.requestRender = function() {
        if (this._renderRAF) return;
        var now = performance.now();
        if (now - (this._lastRenderAt || 0) > 120) {
            this.render();
            return;
        }
        var self = this;
        this._renderRAF = requestAnimationFrame(function() {
            self._renderRAF = null;
            self.render();
        });
    };

    // 重建音符空间索引 (按 tick 分桶) + 层→乐器颜色缓存
    PianoRoll.prototype._rebuildNoteIndex = function() {
        this._notesByTick = {};
        this._layerInstrument = {};  // layer -> instrument (用于面板颜色, 避免每帧遍历所有音符)
        for (var i = 0; i < this.notes.length; i++) {
            var t = this.notes[i].tick;
            if (!this._notesByTick[t]) this._notesByTick[t] = [];
            this._notesByTick[t].push(i);
            // 记录每层第一个音符的乐器 (用于面板颜色显示)
            if (this._layerInstrument[this.notes[i].layer] === undefined) {
                this._layerInstrument[this.notes[i].layer] = this.notes[i].instrument;
            }
        }
        this._noteIndexDirty = false;
    };

    // 标记索引为脏 (在 addNote/removeNote/paste/moveNote 时调用)
    PianoRoll.prototype._markNoteIndexDirty = function() {
        this._noteIndexDirty = true;
        this._miniMapDirty = true;   // 音符变化 -> 时间栏缩略 map 需重建
    };

    PianoRoll.prototype.render = function() {
        // 先按上一帧的真实间隔自调优渲染比例 (可能重建后备缓冲区)
        this._trackFrameCost();
        var ctx = this.ctx;
        var w = this.displayWidth;
        var h = this.displayHeight;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var cellW = cfg.cellW * this._zoomX();
        var cellH = cfg.cellH * this._zoomY();

        // 片段编辑模式: 独立的多轨剪辑时间线 (不使用钢琴卷帘渲染)
        if (this.segmentsEditMode) {
            this._processNoteAnims();
            // 自动翻页: 与 NBS 共用「平滑翻页」设置, 片段模式此前完全没有翻页
            this._applyPlaybackAutoScroll();
            this._renderSegmentEditor();
            // 片段模式没有主画布播放头分支, overlay 必须保持可见并同步刷新
            if (this._overlayCanvas) {
                this._setOverlayHidden(false);
                this.redrawPlaybackOverlay();
            }
            this._lastRenderAt = performance.now();
            return;
        }
        if (!this._animLoopRunning) {
            this._processNoteAnims();
            this._processPlayHighlights();
        }
        // 如果还有活着的动画且动画循环未运行, 启动刷新
        if ((this._noteAnims.length > 0 || this._hasActiveHighlights()) && !this._animLoopRunning) {
            this._startAnimLoop();
        }

        var displayTick = this._getDisplayTick();

        // 播放自动翻页 (NBS 与片段模式共用同一套设置)
        this._applyPlaybackAutoScroll();

        // ======== 直接渲染 (离屏缓存方案已移除: scrollX/Y 变化时每帧重建适得其反) ========

        // 清除上一帧内容: 画布透明, 必须清空否则滑动时旧帧像素残留产生残影
        ctx.clearRect(0, 0, w, h);

        // 背景:
        // - 无背景图 (body 无 bg-active): 画布绘制默认双色背景, 与重构前观感一致 (网格默认可见)
        // - 有背景图 (body.bg-active): 画布保持透明, 由容器半透明 + 网格材质透出网页背景图片
        if (!document.body.classList.contains('bg-active')) {
            // 两色区域不重叠: 先铺时间栏横条与左侧音轨栏, 再铺编辑区 (去掉全屏重复覆盖)
            ctx.fillStyle = '#1a1a2e';
            ctx.fillRect(0, 0, w, cfg.timelineHeight);
            ctx.fillRect(0, cfg.timelineHeight, pw, h - cfg.timelineHeight);
            ctx.fillStyle = '#16162a';
            ctx.fillRect(pw, cfg.timelineHeight, w - pw, h - cfg.timelineHeight);
        }

        // 网格 (交替行底色 + 网格线, 受网格透明度控制)
        this._drawGrid();

        // 静音轨道叠加半透明黑色蒙版
        this._drawMutedOverlays();

        // ======== 动态层 (直接绘制到主 canvas) ========

        // 选轨模式: 高亮选中的音轨行 (演奏模式 / 通用选轨)
        var _selListForCanvas = this._trackSelectMode ? this.compressionSelectedLayers
            : (this.currentTool === 'performance' ? this.performanceSelectedLayers : null);
        if (_selListForCanvas) {
            for (var li = 0; li < _selListForCanvas.length; li++) {
                var selLayer = _selListForCanvas[li];
                var layerY = this._layerToScreen(selLayer);
                if (layerY + cellH > this._cfg.timelineHeight && layerY < h) {
                    ctx.fillStyle = 'rgba(76, 194, 255, 0.08)';
                    ctx.fillRect(pw, layerY, w - pw, cellH);
                }
            }
        }

        // 音符
        this._drawNotes();

        // 歌词块 (歌词轨道行, 追加在 NBS 轨道下方, 行高与 NBS 轨道一致)
        this._drawLyricRows(ctx, w, pw);

        // 音频块 (音频轨道行, 机制同歌词轨道, 青蓝系配色)
        this._drawAudioRows(ctx, w, pw);

        // 动画中的音符 (删除/放置效果)
        this._drawAnimatedNotes();

        // 延音放置预览 (半透明块, 显示整组将放置的位置, 叠加音量透明度)
        this._drawSustainPreview();

        // 查找浮层: 当前命中音符高亮
        this._drawFindHighlight();

        // 进度条 + 时间轴: 在音符之后绘制, 覆盖溢出到顶部区域的音符
        // (背景模式时时间轴半透明, 音符透过可见; 非背景模式时时间轴不透明, 完全覆盖音符)
        this._drawProgressBar();
        this._drawTimeline();

        // 左侧音轨信息区: 始终在音符之上绘制, 覆盖音符
        // (信息栏透明时, 音符透过半透明背景可见并逐渐滑出屏幕; 不透明时音符被完全遮挡)
        this._drawTrackPanel();

        // 播放中: 播放头与进度标记直接画进主画布, 并隐藏 overlay (少一层全屏合成)
        // 非播放: 恢复 overlay 显隐并沿用原有重绘路径
        if (this._overlayCanvas) {
            if (this.isPlaying) {
                this._setOverlayHidden(true);
                this._drawPlayhead();
                this._drawProgressPlayheadMark(ctx, displayTick, this.totalTicks);
            } else {
                this._setOverlayHidden(false);
                this.redrawPlaybackOverlay();
            }
        } else {
            this._drawPlayhead();
        }

        // 长按时的扩散脉冲指示 (大灰白环, 见 _drawPulseIndicator)
        this._drawPulseIndicator();

        // 框选矩形 (屏幕坐标起终点, 跟手不吸附网格)
        this._drawSelectionRect();


        this._lastRenderAt = performance.now();
        // 按钮高亮还在缓动中: 继续下一帧
        if (this._btnGlowDirty && !this._reduceMotion) {
            this._btnGlowDirty = false;
            this.requestRender();
        }
    };

    // 绘制播放头指示器 (canvas内, 跟随滚动)
    PianoRoll.prototype._drawPlayhead = function() {
        if (this.playheadTick === null || this.playheadTick === undefined) return;
        var ctx = this.ctx;
        var w = this.displayWidth;
        var h = this.displayHeight;
        var cfg = this._cfg;
        var pw = this._editOriginX();

        var displayTick = this._getDisplayTick();

        // 居中跟随锁定成功时钉在左 1/3, 其余情况随 rAF 平滑移动 (见 _playheadDrawX)
        var x = this._playheadDrawX(displayTick);

        if (x < pw || x > w) return;

        this._drawPlayheadLine(ctx, x);
    };

    // ============ 顶部滑动条 (左右翻页/滚动视图) ============
    PianoRoll.prototype._drawProgressBar = function() {
        var ctx = this.ctx;
        var w = this.displayWidth;
        var cfg = this._cfg;
        var pb = this._progressBarRect();
        if (!(pb.height > 0)) return;
        var barY = pb.top;
        var barHeight = pb.height;
        var pw = this._currentPanelWidth;

        // 使用插值后的 tick 计算播放头位置 (仅作标记显示)
        var displayTick = this._getDisplayTick();

        // 轨道背景: 背景模式下使用 panelAlpha (半透明, 音符可透过)
        var pbAlpha = document.body.classList.contains('bg-active') ? this.panelAlpha : 0.35;
        ctx.fillStyle = 'rgba(0, 0, 0, ' + pbAlpha + ')';
        ctx.fillRect(0, barY, w, barHeight);

        // ===== 音符缩略 map (时间栏预览视图) =====
        // 除显式 dirty 外, 只要歌曲总长或画布宽度变化也必须重建,
        // 避免打开工程时按旧范围绘制导致缩略图范围错误
        var mmW = Math.floor(this.displayWidth);
        var mmH = this._cfg ? Math.floor(this._cfg.progressBarHeight) : 28;
        if (this._miniMapDirty === undefined) this._miniMapDirty = true;
        if (this._miniMapDirty || this._miniMapTicks !== this.totalTicks
                || this._miniMapW !== mmW || this._miniMapH !== mmH) {
            // 十万级缩略图重建要遍历全部音符; 推迟到空闲帧, 打开工程的首次绘制不再为它停顿
            // 期间进度条只画底色, 缩略图下一帧补上 (deferred 标记负责去重, 不重复排队)
            if (!this._miniMapDeferred) {
                this._miniMapDeferred = true;
                var mmSelf = this;
                var mmRun = function() {
                    mmSelf._miniMapDeferred = false;
                    mmSelf._rebuildMiniMap();
                    mmSelf.requestRender();
                };
                if (window.requestIdleCallback) window.requestIdleCallback(mmRun, { timeout: 400 });
                else setTimeout(mmRun, 60);
            }
        } else if (this._miniMapCanvas) {
            ctx.save();
            ctx.globalAlpha = 0.95;
            ctx.drawImage(this._miniMapCanvas, 0, barY, w, barHeight);
            ctx.restore();
        }

        // 区间 (region): 在进度条上绘制半透明色带 + 左右边界
        if (this.regionStart >= 0 && this.regionEnd > this.regionStart && this.totalTicks > 0) {
            var rw = Math.max(1, this.totalTicks);
            var rx0 = (this.regionStart / rw) * w;
            var rx1 = (this.regionEnd / rw) * w;
            ctx.save();
            ctx.fillStyle = 'rgba(78, 205, 196, 0.20)';
            ctx.fillRect(rx0, barY, Math.max(2, rx1 - rx0), barHeight);
            ctx.strokeStyle = 'rgba(78, 205, 196, 0.95)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.round(rx0) + 0.5, barY);
            ctx.lineTo(Math.round(rx0) + 0.5, barY + barHeight);
            ctx.moveTo(Math.round(rx1) + 0.5, barY);
            ctx.lineTo(Math.round(rx1) + 0.5, barY + barHeight);
            ctx.stroke();
            ctx.restore();
        }

        // 滚动窗口 (thumb): 表示当前可视区域在全部内容中的位置
        var maxScroll = this._getMaxScrollX();
        var contentWidth = Math.max(1, this.totalTicks * (cfg.cellW * this._zoomX()));
        var visibleWidth = Math.max(1, w - pw);
        var ratio = maxScroll > 0 ? Math.min(1, this.scrollX / maxScroll) : 0;
        var thumbW = Math.max(30, Math.min(w, (visibleWidth / contentWidth) * w));
        var thumbX = ratio * (w - thumbW);

        // 滚动窗口填充 (降低不透明度, 让下方音符缩略 map 可见)
        ctx.fillStyle = 'rgba(78, 205, 196, 0.16)';
        ctx.fillRect(thumbX, barY, thumbW, barHeight);
        // 高亮线: 顶部模式在上沿, 底部模式镜像到下沿
        ctx.fillStyle = 'rgba(78, 205, 196, 0.85)';
        ctx.fillRect(thumbX, this.timelineAtBottom ? (barY + barHeight - 2) : barY, thumbW, 2);

        // Tick marks (刻度线仅作背景装饰; 底部模式镜像到上沿)
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 0.5;
        var tickStep = Math.max(1, Math.floor(this.totalTicks / 16));
        if (this.totalTicks > 0) {
            for (var t = 0; t <= this.totalTicks; t += tickStep) {
                var tx = (t / this.totalTicks) * w;
                ctx.beginPath();
                if (this.timelineAtBottom) {
                    ctx.moveTo(tx, barY);
                    ctx.lineTo(tx, barY + 4);
                } else {
                    ctx.moveTo(tx, barY + barHeight - 4);
                    ctx.lineTo(tx, barY + barHeight);
                }
                ctx.stroke();
            }
        }

        // 播放头标记 (细红线, 仅显示, 不可拖动)
        this._drawProgressPlayheadMark(ctx, displayTick, this.totalTicks);
    };

    // 仅重绘时间栏的进度条区域 (轻量, 可在播放循环高频调用)
    PianoRoll.prototype._redrawProgressBarOnly = function() {
        if (!this.ctx) return;
        var pb2 = this._progressBarRect();
        // 清除进度条区域并重绘背景色, 再绘制进度条
        this.ctx.fillStyle = 'rgba(26, 26, 46, ' + this.panelAlpha + ')';
        this.ctx.fillRect(0, pb2.top, this.displayWidth, pb2.height);
        this._drawProgressBar();
    };

    // 设置区间 (时间栏右键菜单创建); start/end 会按 tick 排序并夹在歌曲范围内
    PianoRoll.prototype.setRegion = function(start, end) {
        var a = Math.max(0, Math.min(this.totalTicks, Math.round(Math.min(start, end))));
        var b = Math.max(0, Math.min(this.totalTicks, Math.round(Math.max(start, end))));
        if (b - a < 1) {
            this.clearRegion();
            return;
        }
        this.regionStart = a;
        this.regionEnd = b;
        this._redrawProgressBarOnly();
    };

    PianoRoll.prototype.clearRegion = function() {
        this.regionStart = -1;
        this.regionEnd = -1;
        this._redrawProgressBarOnly();
    };

    PianoRoll.prototype.hasRegion = function() {
        return this.regionStart >= 0 && this.regionEnd > this.regionStart;
    };

    PianoRoll.prototype.seekToTick = function(tick, immediate) {
        this.currentTick = Math.max(0, Math.min(this.totalTicks, tick));
        // 同步播放头位置, 避免 main.js 播放循环用旧值覆盖
        this.playheadTick = this.currentTick;
        this._smoothedProgressTick = this.currentTick;
        // 清除播放插值基准, 避免非播放状态下 _getDisplayTick 加上 frac 偏移
        this._lastTickTime = 0;
        // 清除所有音符动画, 防止点击时间轴时动画重播
        this._noteAnims = [];
        this._playHighlights = new Map();
        this._animLoopRunning = false;
        if (this._animLoopRAF) {
            cancelAnimationFrame(this._animLoopRAF);
            this._animLoopRAF = null;
        }
        // 注意: 不在此处 scrollToPlayhead, 避免进度条拖拽/时间栏点击时意外翻页
        // 程序化 seek (如 main.js seekToTick) 自行负责滚动到播放头
        this._fullRedrawNeeded = true;
        // 拖动中 (immediate): 播放头直接跟手, 不做补间
        if (immediate) {
            if (this._playheadAnimRAF) {
                cancelAnimationFrame(this._playheadAnimRAF);
                this._playheadAnimRAF = null;
            }
            this._smoothedPlayheadTick = this.currentTick;
            this.render();
            this.redrawPlaybackOverlay();
        } else {
            this.render();
            // 点击跳转: 平滑移动到新位置
            this.animatePlayheadTo(this.currentTick);
        }
    };

    // ============ 播放跟随 (NBS / 片段共用) ============
    // 三层模型:
    //   state.followProgress : 是否「固定播放头居中跟随」
    //                          false = 播放头自由移动, 但视图仍自动翻页, 不冻结
    //   state.followMode     : 跟随方式 — page 按页 / tick 按刻 / frame 按帧
    //   smoothScrollEnabled  : 派生值, 只表示「播放头固定居中」= 开启跟随 且 非按页
    // 按页 = 书本翻页: 播放头在页内连续移动, 越过右边界时整页翻动, 播放头不固定
    // 按刻 = 播放头固定视口左 1/3, scrollX 量化到整 tick (一格一跳)
    // 按帧 = 播放头固定视口左 1/3, scrollX 连续逐帧平滑
    // 关闭跟随 = 不自动翻页: 保持用户当前视图, 只有播放头越出可视区时才滚动回可见范围
    PianoRoll.prototype._followState = function() {
        var st = (window.WebNBS && window.WebNBS.state) || {};
        var enabled = st.followProgress !== false;
        var mode = st.followMode;
        if (mode !== 'page' && mode !== 'tick' && mode !== 'frame') mode = 'frame';
        return { enabled: enabled, mode: mode, centered: enabled && mode !== 'page' };
    };

    // 居中跟随目标 scrollX: 播放头固定在可视区左 1/3
    PianoRoll.prototype._followScrollTarget = function(tick, w, pw, cellW, mode) {
        var visible = w - pw;
        var playheadX = pw + visible / 3;
        // 按刻量化到整 tick, 按帧连续
        var t = (mode === 'tick') ? Math.floor(tick) : tick;
        var target = t * cellW + pw - playheadX;
        return Math.max(0, Math.min(target, this._getMaxScrollX()));
    };

    // 按页跟随目标 scrollX: 以可视内容宽度为一页做页对齐
    // 播放头屏幕位置 = (tick*cellW) % pageW + pw, 始终落在 [pw, w) 内;
    // 跨页时 scrollX 整体跳一页, 即书本翻页
    PianoRoll.prototype._pageScrollTarget = function(tick, w, pw, cellW) {
        var pageW = Math.max(1, w - pw);
        var x = tick * cellW;
        var target = pageW * Math.floor(x / pageW);
        return Math.max(0, Math.min(target, this._getMaxScrollX()));
    };

    // 每帧调用: 按跟随开关 + 跟随方式决定 scrollX
    PianoRoll.prototype._applyPlaybackAutoScroll = function() {
        if (!this.isPlaying) return;
        // 播放中用户正在拖动查看 (平移/进度条): 暂停自动翻页, 由用户自由浏览
        if (this._playbackViewHold || this._playbackReturnRAF) return;
        var w = this.displayWidth;
        var pw = this._editOriginX();
        var cellW = this._cfg.cellW * this._zoomX();
        if (!(w > 0) || !(cellW > 0)) return;
        var fs = this._followState();
        var tick = this._getDisplayTick();
        if (tick === null || tick === undefined || !isFinite(tick)) return;
        // 关闭跟随: 视图不锁定, 允许用户在播放中自由翻页;
        // 只有播放头越过可视区边界时才翻一次, 把它带回可视范围
        if (!fs.enabled) {
            var screenX = tick * cellW - this.scrollX + pw;
            if (screenX < pw || screenX > w) {
                this.scrollX = this._pageScrollTarget(tick, w, pw, cellW);
                this._fullRedrawNeeded = true;
            }
            return;
        }
        // 开启跟随: 居中跟随 (按刻/按帧) 固定播放头; 按页走书本翻页
        var target = fs.centered
            ? this._followScrollTarget(tick, w, pw, cellW, fs.mode)
            : this._pageScrollTarget(tick, w, pw, cellW);
        if (Math.abs(target - this.scrollX) > 0.01) {
            this.scrollX = target;
            this._fullRedrawNeeded = true;
        }
    };

    // 播放中松手回位的目标 scrollX (与 _applyPlaybackAutoScroll 同一套规则)
    PianoRoll.prototype._playbackScrollTarget = function() {
        var w = this.displayWidth;
        var pw = this._editOriginX();
        var cellW = this._cfg.cellW * this._zoomX();
        if (!(w > 0) || !(cellW > 0)) return this.scrollX;
        var fs = this._followState();
        if (!fs.enabled) return this.scrollX;  // 关闭跟随: 保留用户手动翻到的位置
        var tick = this._getDisplayTick();
        if (tick === null || tick === undefined || !isFinite(tick)) return this.scrollX;
        return fs.centered
            ? this._followScrollTarget(tick, w, pw, cellW, fs.mode)
            : this._pageScrollTarget(tick, w, pw, cellW);
    };

    // 开始"播放中拖动查看": 挂起自动翻页, 直到松手
    PianoRoll.prototype._beginPlaybackViewHold = function() {
        if (!this.isPlaying) return;
        if (this._playbackReturnRAF) {
            cancelAnimationFrame(this._playbackReturnRAF);
            this._playbackReturnRAF = null;
        }
        this._playbackViewHold = true;
    };

    // 松手: 播放中则平滑回到播放头位置; 未播放则仅清除挂起标记
    PianoRoll.prototype._endPlaybackViewHold = function() {
        if (this._playbackReturnRAF) {
            cancelAnimationFrame(this._playbackReturnRAF);
            this._playbackReturnRAF = null;
        }
        this._playbackViewHold = false;
        if (!this.isPlaying) return;
        // 关闭跟随时用户手动翻页的位置就是要看的位置, 不做回位
        if (!this._followState().enabled) return;
        var self = this;
        var from = this.scrollX;
        var start = performance.now();
        var DUR = 240;
        this._playbackReturnRAF = requestAnimationFrame(function step() {
            self._playbackReturnRAF = null;
            // 播放已停止或用户再次按住: 交回控制权
            if (!self.isPlaying || self._playbackViewHold) return;
            var t = Math.min(1, (performance.now() - start) / DUR);
            var target = self._playbackScrollTarget();
            var maxSx = self._getMaxScrollX();
            if (target > maxSx) target = maxSx;
            var eased = 1 - Math.pow(1 - t, 3);
            self.scrollX = from + (target - from) * eased;
            self._fullRedrawNeeded = true;
            self.render();
            if (t < 1) self._playbackReturnRAF = requestAnimationFrame(step);
        });
    };

    // 非播放状态下滚动使播放头可见 (仅当播放头在可视区域外时滚动)
    PianoRoll.prototype._scrollToPlayhead = function() {
        if (this.playheadTick === null || this.playheadTick === undefined) return;
        var cellW = this._cfg.cellW * this._zoomX();
        var pw = this._editOriginX();
        var w = this.displayWidth;
        // 计算播放头在屏幕上的 x 位置
        var playheadX = this.playheadTick * cellW - this.scrollX + pw;
        // 如果播放头不在可视区域内, 滚动到居中
        if (playheadX < pw || playheadX > w) {
            this.scrollX = this.playheadTick * cellW - (w - pw) / 2;
            if (this.scrollX < 0) this.scrollX = 0;
            var maxScroll = this._getMaxScrollX();
            if (this.scrollX > maxScroll) this.scrollX = maxScroll;
        }
    };

    // ============ 时间轴 ============
    PianoRoll.prototype._drawTimeline = function() {
        var ctx = this.ctx;
        var w = this.displayWidth;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var rb = this._rulerRect();
        var rulerTop = rb.top;
        var rulerBottom = rb.bottom;
        // 时间栏与编辑区的分界线 (顶部布局在时间栏底边, 底部布局在时间栏顶边)
        var th = this.timelineAtBottom ? this._timelineRect().top : this._cfg.timelineHeight;

        // 背景 (标尺区域): 片段模式使用中性灰, 与片段视图统一
        var rulerBg = this.segmentsEditMode
            ? 'rgba(20, 23, 27, ' + this.panelAlpha + ')'
            : 'rgba(18, 18, 42, ' + this.panelAlpha + ')';
        ctx.fillStyle = rulerBg;
        ctx.fillRect(0, rulerTop, w, Math.max(1, rb.height));

        // 标尺与进度条的分界线
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, th - 0.5);
        ctx.lineTo(w, th - 0.5);
        ctx.stroke();

        // 左侧音轨区上方 (到标尺底边为止; 歌词轨道自己绘制左侧标签)
        ctx.fillStyle = this.segmentsEditMode
            ? 'rgba(16, 19, 23, ' + this.panelAlpha + ')'
            : 'rgba(14, 14, 34, ' + this.panelAlpha + ')';
        ctx.fillRect(0, rulerTop, pw, Math.max(1, rb.height));

        // 刻度: 按像素密度自适应稀疏化 (极小时不再逐 tick 绘制, 避免糊成一片)
        // 三级刻度: 主刻度(带数字) / 中刻度(中等长度线) / 次刻度(短小线)
        // 类似刻度尺: 主刻度对应"大格", 中刻度对应"中格", 次刻度对应"小格"
        var cellW = cfg.cellW * this._zoomX();
        var tickStart = Math.floor(this.scrollX / cellW);
        var tickEnd = Math.ceil((this.scrollX + w - pw) / cellW);

        // 主刻度步长: 保证相邻标签间距不小于 ~80px, 优先选取"音乐友好"的值
        // (NBS 标准 4 tick = 1 拍, 故步长倾向于 4 的倍数: 4/8/16/32...)
        var MUSICAL_STEPS = [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096];
        var majorStep = MUSICAL_STEPS[MUSICAL_STEPS.length - 1];
        for (var si = 0; si < MUSICAL_STEPS.length; si++) {
            if (MUSICAL_STEPS[si] * cellW >= 80) { majorStep = MUSICAL_STEPS[si]; break; }
        }
        // 极大缩放 (每 tick 像素很多) 时允许更小的主刻度
        if (cellW >= 80) majorStep = 4;
        if (cellW >= 160) majorStep = 2;
        if (cellW >= 320) majorStep = 1;

        // 中刻度: 主刻度的 1/4 (主=16 时中=4, 主=32 时中=8)
        var midStep = Math.max(1, Math.floor(majorStep / 4));
        // 次刻度: 中刻度的 1/4, 但像素间距不小于 6px
        var minorStep = Math.max(1, Math.floor(midStep / 4));
        while (minorStep > 1 && minorStep * cellW < 6) minorStep = Math.max(1, Math.floor(minorStep / 2));

        // 次刻度 (最短小线, 最淡): 同一层级共用一个 path, 避免逐刻度 beginPath/stroke
        ctx.strokeStyle = 'rgba(255,255,255,0.07)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (var mt = Math.ceil(tickStart / minorStep) * minorStep; mt <= tickEnd; mt += minorStep) {
            if (mt % midStep === 0) continue;
            var mx = this._tickToScreen(mt);
            if (mx < pw || mx > w) continue;
            ctx.moveTo(mx, rulerBottom - 6);
            ctx.lineTo(mx, rulerBottom - 3);
        }
        ctx.stroke();

        // 中刻度 (中等长度线, 中等亮度): 同样合并为一条 path
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (var mt2 = Math.ceil(tickStart / midStep) * midStep; mt2 <= tickEnd; mt2 += midStep) {
            if (mt2 % majorStep === 0) continue;
            var mx2 = this._tickToScreen(mt2);
            if (mx2 < pw || mx2 > w) continue;
            ctx.moveTo(mx2, rulerBottom - 9);
            ctx.lineTo(mx2, rulerBottom - 3);
        }
        ctx.stroke();

        // 主刻度 + 标签 (最长线, 最亮)
        for (var tk = Math.floor(tickStart / majorStep) * majorStep; tk <= tickEnd; tk += majorStep) {
            var x = this._tickToScreen(tk);
            if (x < pw || x > w) continue;
            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x, rulerTop);
            ctx.lineTo(x, rulerBottom - 3);
            ctx.stroke();

            ctx.fillStyle = this.segmentsEditMode ? SEG_THEME.textDim : '#aaa';
            ctx.font = 'bold 9px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(tk.toString(), x, rulerTop + 2);
        }

        // 歌词块由独立歌词轨道行呈现 (不再在标尺上重复绘制)
        // 片段编辑使用独立的多轨视图 (_renderSegmentEditor), 这里不再绘制旧片段轨道
    };

    // ============ 歌词轨道行绘制 ============
    // 歌词轨道行追加在所有 NBS 轨道之后, 行高与 NBS 轨道一致;
    // 行内绘制「可调整长度的歌词块」(起始 tick + 长度), 视觉与 NBS 音符保持同一套语言。
    PianoRoll.prototype._drawLyricRows = function(ctx, w, pw) {
        if (this.segmentsEditMode) return;
        var laneCount = this._lyricLaneCount();
        if (laneCount <= 0) return;
        var self = this;
        var cellWpx = this._cfg.cellW * this._zoomX();
        var cellH = this._cfg.cellH * this._zoomY();
        var h = this.displayHeight;
        var top = this._editOriginY();

        // 歌词行不画自己的背景: 与 NBS 轨道完全共用网格的行底色 (仅绘制歌词块本身)

        // 单个歌词块绘制 (与音符同语言: 圆角块 + 内描边 + 文字)
        //   scale / yOff / wFrac 用于拖动预览的「放大 + 像素级跟随鼠标」效果
        var drawClip = function(clip, x0px, scale, yOff, wFrac) {
            var wpx = Math.max(3, cellWpx * self._lyricClipDuration(clip) + (wFrac || 0));
            var x1px = x0px + wpx;
            if (x1px < pw || x0px > w) return;
            var laneIdx = Math.max(0, Math.min(laneCount - 1, clip.lane || 0));
            var rect = self._lyricRowRect(laneIdx);
            var clipTop = rect.top + (yOff || 0), clipH = rect.h;
            var selected = (clip.id === self.lyricSelectedId)
                || (self.lyricSelectedIds && self.lyricSelectedIds.indexOf(clip.id) >= 0);
            var hovered = !!(self._lyricHover && self._lyricHover.id === clip.id);
            var hoverZone = hovered ? self._lyricHover.zone : null;
            // 拖动中的片段不显示悬停态
            if (self._lyricDrag && self._lyricDrag.id === clip.id) { hovered = false; hoverZone = null; }

            ctx.save();
            if (scale && scale !== 1) {
                var cx = x0px + wpx / 2, cy = clipTop + clipH / 2;
                ctx.translate(cx, cy);
                ctx.scale(scale, scale);
                ctx.translate(-cx, -cy);
                // 拖动阴影, 强化「被拿起」的感觉
                ctx.shadowColor = 'rgba(0,0,0,0.55)';
                ctx.shadowBlur = 10;
                ctx.shadowOffsetY = 3;
            }

            // 块底色 (未选中深砖红, 选中/悬停提亮)
            var base = selected ? '#c2503f' : (hovered ? '#a94a3b' : '#8f3d31');
            ctx.fillStyle = base;
            self._roundRect(ctx, x0px + 1, clipTop, Math.max(2, wpx - 2), clipH, 3);
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            // 选中: accent 边框
            if (selected) {
                ctx.strokeStyle = '#e94560';
                ctx.lineWidth = 1.5;
                self._roundRect(ctx, x0px + 1, clipTop, Math.max(2, wpx - 2), clipH, 3);
                ctx.stroke();
            } else {
                ctx.strokeStyle = 'rgba(0,0,0,0.35)';
                ctx.lineWidth = 1;
                self._roundRect(ctx, x0px + 0.5, clipTop + 0.5, Math.max(2, wpx - 2), clipH, 3);
                ctx.stroke();
            }

            // 左右端点手柄: 悬停该端点时高亮, 提示可拖动改变长度
            var edgeW = Math.min(7, cellH / 3);
            if (wpx > edgeW * 2.2) {
                var drawHandle = function(hx, hot) {
                    ctx.fillStyle = hot ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.35)';
                    ctx.fillRect(hx, clipTop + 2, 2, clipH - 4);
                };
                drawHandle(x0px + 3, hoverZone === 'left' && x0px >= pw);
                drawHandle(x1px - 5, hoverZone === 'right' && x1px <= w);
            }

            // 文字: 跟随视口裁剪 —— 块左侧被裁掉时贴住可见区左边缘, 右侧按可见宽度省略
            var label = String(clip.text || '');
            var textLeft = Math.max(x0px + 6, pw + 2);
            var textRight = Math.min(x1px, w - 2);
            var visibleW = textRight - textLeft;
            if (visibleW > 18 && label) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(textLeft, clipTop, visibleW, clipH);
                ctx.clip();
                ctx.font = (self._isDesktop ? '11px' : '10px') + ' "Segoe UI", sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#fff';
                var maxW = visibleW - 2;
                var drawn = label;
                if (ctx.measureText(drawn).width > maxW) {
                    while (drawn.length > 1 && ctx.measureText(drawn + '…').width > maxW) drawn = drawn.slice(0, -1);
                    drawn += '…';
                }
                ctx.fillText(drawn, textLeft, clipTop + clipH / 2 + 0.5);
                ctx.restore();
            }
            ctx.restore();
        };

        // 块统一裁剪到轨道内容区 (不覆盖左侧信息栏)
        ctx.save();
        ctx.beginPath();
        ctx.rect(pw, top, Math.max(0, w - pw), h - top);
        ctx.clip();

        var dragId = this._lyricDrag ? this._lyricDrag.id : null;
        var dragState = this._lyricDrag;
        var dragMode = dragState ? dragState.mode : null;
        var dragPxF = dragState ? (dragState.pxFrac || 0) : 0;
        for (var i = 0; i < (this.lyricTicks || []).length; i++) {
            var clip = this.lyricTicks[i];
            if (dragId && clip.id === dragId) continue;
            drawClip(clip, this._tickToScreen(clip.tick), 1, 0);
        }
        if (dragId && dragState) {
            var dclip = this._findLyricById(dragId);
            if (dclip) {
                var previewClip = {
                    id: dclip.id,
                    text: dclip.text,
                    lane: dclip.lane,
                    tick: dclip.tick,
                    duration: dclip.duration
                };
                var dx0 = this._tickToScreen(dclip.tick);
                var targetX = null, targetLane = dclip.lane || 0, targetW = 0;
                if (dragMode === 'move') {
                    previewClip.lane = dragState.targetLane;
                    var previewX = this._tickToScreen(dragState.previewTick);
                    var previewYOff = (dragState.previewLane - dragState.targetLane) * cellH;
                    drawClip(previewClip, previewX, 1.15, previewYOff);
                    targetX = this._tickToScreen(dragState.targetTick);
                    targetLane = dragState.targetLane;
                    targetW = cellWpx * this._lyricClipDuration(dclip);
                } else if (dragMode === 'right') {
                    drawClip(previewClip, dx0, 1, 0, dragPxF);
                    targetX = dx0;
                    targetW = cellWpx * dragState.targetDuration;
                } else if (dragMode === 'left') {
                    drawClip(previewClip, dx0 + dragPxF, 1, 0, -dragPxF);
                    targetX = this._tickToScreen(dragState.targetTick);
                    targetW = cellWpx * dragState.targetDuration;
                }
                if (targetX != null && targetW > 1) {
                    var targetRect = this._lyricRowRect(targetLane);
                    ctx.save();
                    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
                    ctx.lineWidth = 1.5;
                    if (ctx.setLineDash) ctx.setLineDash([4, 3]);
                    ctx.strokeRect(targetX + 1, targetRect.top + 1, Math.max(2, targetW - 2), targetRect.h - 2);
                    ctx.restore();
                }
            }
        }
        ctx.restore();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    };

    // ============ 音频轨道块绘制 (中性青灰系, 区别歌词块) ============
    // 与 _drawLyricRows 同一套机制: 只画块本身, 行底色由网格统一提供。
    // 波形: buffer 可用时按 clip 窗口聚合峰值柱画在块内中部 (半透明白); 失败静默降级。
    PianoRoll.prototype._drawAudioRows = function(ctx, w, pw) {
        if (this.segmentsEditMode) return;
        if (this._audioLaneCount() <= 0) return;
        if (!(this.audioClips || []).length) return;
        var self = this;
        var cellWpx = this._cfg.cellW * this._zoomX();
        var cellH = this._cfg.cellH * this._zoomY();
        var h = this.displayHeight;
        var top = this._editOriginY();

        // 单个音频块绘制 (与歌词块同语言: 圆角块 + 内描边 + 文字 + 波形)
        var drawClip = function(clip) {
            var dur = self._audioClipDuration(clip);
            var wpx = Math.max(3, cellWpx * dur);
            var x0px = self._tickToScreen(clip.tick);
            var x1px = x0px + wpx;
            if (x1px < pw || x0px > w) return;
            var laneIdx = Math.max(0, Math.min(self._audioLaneCount() - 1, clip.lane || 0));
            var rect = self._audioRowRect(laneIdx);
            var clipTop = rect.top, clipH = rect.h;
            var selected = (clip.id === self.audioSelectedId);
            var hovered = !!(self._audioHover && self._audioHover.id === clip.id);
            var hoverZone = hovered ? self._audioHover.zone : null;
            // 拖动中的片段不显示悬停态
            if (self._audioDrag && self._audioDrag.id === clip.id) { hovered = false; hoverZone = null; }
            var missing = !!clip.missing;

            ctx.save();

            // 块底色 (极淡青灰底衬: 仅用于标示块范围, 让波形成为视觉主体)
            var base = missing
                ? 'rgba(86,122,132,0.10)'
                : (hovered ? 'rgba(104,146,156,0.30)' : 'rgba(86,122,132,0.18)');
            ctx.fillStyle = base;
            self._roundRect(ctx, x0px + 1, clipTop, Math.max(2, wpx - 2), clipH, 3);
            ctx.fill();

            // 选中: 亮边框; 缺失: 虚线边框
            if (selected) {
                ctx.strokeStyle = '#cfe8ee';
                ctx.lineWidth = 1.5;
                self._roundRect(ctx, x0px + 1, clipTop, Math.max(2, wpx - 2), clipH, 3);
                ctx.stroke();
            } else {
                ctx.strokeStyle = 'rgba(140,180,190,0.42)';
                ctx.lineWidth = 1;
                self._roundRect(ctx, x0px + 0.5, clipTop + 0.5, Math.max(2, wpx - 2), clipH, 3);
                ctx.stroke();
            }
            if (missing && ctx.setLineDash) {
                ctx.setLineDash([4, 3]);
                ctx.strokeStyle = 'rgba(236,246,248,0.55)';
                ctx.lineWidth = 1;
                self._roundRect(ctx, x0px + 2.5, clipTop + 1.5, Math.max(2, wpx - 5), clipH - 3, 3);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            // 左边框亮线
            if (wpx > 4) {
                ctx.fillStyle = 'rgba(236,246,248,0.35)';
                ctx.fillRect(x0px + 2, clipTop + 2, 1.5, Math.max(1, clipH - 4));
            }

            // 波形: 居中窄带 (约块高一半), 上下留白, 视觉上更细
            self._drawClipWaveform(ctx, clip, x0px, wpx, clipTop + clipH * 0.24, Math.max(2, clipH * 0.52));

            // 左右端点手柄: 悬停该端点时高亮, 提示可拖动改变长度/起点
            var edgeW = Math.min(7, cellH / 3);
            if (wpx > edgeW * 2.2) {
                var drawHandle = function(hx, hot) {
                    ctx.fillStyle = hot ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.35)';
                    ctx.fillRect(hx, clipTop + 2, 2, clipH - 4);
                };
                drawHandle(x0px + 3, hoverZone === 'left' && x0px >= pw);
                drawHandle(x1px - 5, hoverZone === 'right' && x1px <= w);
            }

            // 文字: 🔊 前缀 + 名称 (跟随视口裁剪, 超宽省略); missing 时提示「缺失音频」
            var label = missing
                ? ((window.WebNBSI18n && WebNBSI18n.translate) ? WebNBSI18n.translate('缺失音频') : '缺失音频')
                : ('\uD83D\uDD0A ' + String(clip.name || ''));
            var textLeft = Math.max(x0px + 6, pw + 2);
            var textRight = Math.min(x1px, w - 2);
            var visibleW = textRight - textLeft;
            if (visibleW > 18 && label) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(textLeft, clipTop, visibleW, clipH);
                ctx.clip();
                ctx.font = (self._isDesktop ? '11px' : '10px') + ' "Segoe UI", sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = 'rgba(236,246,248,0.92)';
                // 波形现在更亮, 文字加一层深色阴影保证可读性
                ctx.shadowColor = 'rgba(0,0,0,0.55)';
                ctx.shadowBlur = 2;
                var maxW = visibleW - 2;
                var drawn = label;
                // 截断结果按「block id + 可见宽 + 名称长度」缓存, 避免每帧逐字符 measureText
                var lcache = self._audioLabelCache || (self._audioLabelCache = {});
                var lkey = clip.id + '|' + Math.round(visibleW) + '|' + label.length;
                if (lcache[lkey] !== undefined) {
                    drawn = lcache[lkey];
                } else {
                    if (ctx.measureText(drawn).width > maxW) {
                        while (drawn.length > 1 && ctx.measureText(drawn + '…').width > maxW) drawn = drawn.slice(0, -1);
                        drawn += '…';
                    }
                    if (Object.keys(lcache).length > 200) self._audioLabelCache = {};
                    self._audioLabelCache[lkey] = drawn;
                }
                ctx.fillText(drawn, textLeft, clipTop + clipH / 2 + 0.5);
                ctx.restore();
            }
            ctx.restore();
        };

        // 块统一裁剪到轨道内容区 (不覆盖左侧信息栏)
        ctx.save();
        ctx.beginPath();
        ctx.rect(pw, top, Math.max(0, w - pw), h - top);
        ctx.clip();
        for (var i = 0; i < this.audioClips.length; i++) {
            drawClip(this.audioClips[i]);
        }
        ctx.restore();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    };

    // ============ 左侧音轨信息区 ============
    // 按钮布局计算 (draw 和 hit-test 共用)
    PianoRoll.prototype._getTrackButtonLayout = function(cellH) {
        var pw = this._currentPanelWidth;
        // 触控端按钮放大到 ≥16px, 保证手指能稳定点中 (桌面保持紧凑样式)
        var btnSize = this._isDesktop
            ? Math.min(14, cellH * 0.55)
            : Math.max(16, Math.min(22, cellH * 0.66));

        if (this._isDesktop && pw >= 220) {
            var rightMargin = 4;
            var btnGap = 1;
            var btnW = 16;
            var btnH = Math.min(20, cellH * 0.7);
            var dragW = 14;
            // 音量区: 旋钮 + 数值, 宽度固定并紧贴 M 按钮左侧 (含 2px 间隙)
            var volAreaW = 48;

            var x = pw - rightMargin;
            var dragX = x - dragW; x -= dragW + btnGap;
            var deleteX = x - btnW; x -= btnW + btnGap;
            var selectX = x - btnW; x -= btnW + btnGap;
            // 静音/独奏合并为一个圆形开关: 左键静音, 右键独奏
            var muteX = x - btnW;
            var volEnd = muteX - 2;
            // 名称区至少保留 44px, 避免窄面板下音量区把名称挤没
            var volStart = Math.max(8 + 44, volEnd - volAreaW);

            var nameStart = 8;
            var nameEnd = volStart - 4;

            return {
                btnSize: btnH,
                isDesktop: true,
                nameStart: nameStart,
                nameEnd: nameEnd,
                volStart: volStart, volEnd: volEnd,
                muteX: muteX, muteW: btnW,
                selX: selectX, selW: btnW,
                deleteX: deleteX, deleteW: btnW,
                dragX: dragX, dragW: dragW,
                moreX: -1, moreW: 0,
                crowded: false
            };
        }

        var gap = 3;
        var smallW = btnSize;
        var selW = smallW;
        var moreW = smallW;

        // 从右到左排列: 更多(⋮) → 拖动手柄 → 全选
        // M/S/音量/删除 收起在"更多"菜单中, 避免小屏幕按钮溢出
        var x = pw - 2;
        var moreX = x - moreW; x -= moreW + gap;
        var dragX = x - smallW; x -= smallW + gap;  // 拖动手柄
        var selX = x - selW; x -= selW + gap;

        // 动态拥挤度检测: 名称区域至少需要 30px 才不拥挤
        var nameEnd = x;
        var nameStart = 6;
        var nameSpace = nameEnd - nameStart;
        var crowded = nameSpace < 30;

        // 仍然拥挤时隐藏全选按钮, 保留更多和拖动手柄
        if (crowded) {
            x = pw - 2;
            moreX = x - moreW; x -= moreW + gap;
            dragX = x - smallW; x -= smallW + gap;
            selX = -1; selW = 0;  // 标记隐藏
            nameEnd = x;
        }

        return {
            btnSize: btnSize,
            isDesktop: false,
            moreX: moreX, moreW: moreW,
            dragX: dragX, dragW: smallW,
            selX: selX, selW: selW,
            nameStart: nameStart,
            nameEnd: nameEnd,
            crowded: crowded
        };
    };

    // 轨道拖动手柄图标 (NBS 轨道与歌词轨道共用同一套绘制, 避免两处样式漂移):
    // 桌面端: 淡色 6 点 grip dots; 移动端: 浅底 + ≡ 三横线
    PianoRoll.prototype._drawTrackDragHandle = function(x, w, h, cy, isDesktop) {
        var ctx = this.ctx;
        var cx = x + w / 2;
        var gripInk = 'rgba(255, 255, 255, 0.26)';
        if (isDesktop) {
            // 多排点 grip dots 图标, 代表防滑/可拖拽; 收敛为背景级淡色, 不与按钮抢注意力
            var dH = h * 0.65;
            var colGap = 5;
            var rowGap = dH / 2;
            ctx.fillStyle = gripInk;
            for (var dr = 0; dr < 3; dr++) {
                for (var dc = 0; dc < 2; dc++) {
                    var dx = cx + (dc - 0.5) * colGap;
                    var dy = cy + (dr - 1) * rowGap;
                    ctx.beginPath();
                    ctx.arc(dx, dy, 1.3, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        } else {
            // ≡ 图标, 长按拖动调整顺序
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(x, cy - h / 2, h, h);
            ctx.strokeStyle = gripInk;
            ctx.lineWidth = 1.2;
            ctx.lineCap = 'round';
            var s = h * 0.25;
            ctx.beginPath();
            ctx.moveTo(cx - s, cy - s * 0.7);
            ctx.lineTo(cx + s, cy - s * 0.7);
            ctx.moveTo(cx - s, cy);
            ctx.lineTo(cx + s, cy);
            ctx.moveTo(cx - s, cy + s * 0.7);
            ctx.lineTo(cx + s, cy + s * 0.7);
            ctx.stroke();
        }
    };

    // 歌词轨道行的按钮布局 (只有 删除 + 拖动柄, 没有 M/S/音量/全选)
    // 按钮尺寸与 NBS 轨道行保持一致 (桌面 btnH, 移动 btnSize)
    PianoRoll.prototype._getLyricLaneButtonLayout = function(cellH) {
        var pw = this._currentPanelWidth;
        var btnH = this._isDesktop ? Math.min(20, cellH * 0.7) : Math.min(14, cellH * 0.55);
        var btnW = 16;
        var dragW = this._isDesktop ? 14 : Math.min(14, cellH * 0.55);
        var rightMargin = this._isDesktop ? 4 : 2;
        var gap = this._isDesktop ? 1 : 3;
        var x = pw - rightMargin;
        var dragX = x - dragW; x -= dragW + gap;
        var deleteX = x - btnW; x -= btnW + gap;
        return {
            btnSize: btnH,
            dragX: dragX, dragW: dragW,
            deleteX: deleteX, deleteW: btnW,
            nameStart: 6,
            nameEnd: Math.max(42, x - 2)
        };
    };

    // 音轨信息栏按钮交互状态: 0=正常, 1=悬浮, 2=按下
    PianoRoll.prototype._trackBtnState = function(layer, type) {
        var p = this._trackPanelPressed;
        if (p && p.layer === layer && p.type === type) return 2;
        var h = this._trackPanelHover;
        if (h && h.layer === layer && h.type === type) return 1;
        return 0;
    };

    // 按钮高亮缓动 (0..1): 悬浮约 0.62, 按下 1, 松开回落
    PianoRoll.prototype._btnGlow = function(layer, type) {
        var key = layer + ':' + type;
        var st = this._trackBtnState(layer, type);
        var target = st === 2 ? 1 : (st === 1 ? 0.62 : 0);
        var cur = this._btnGlowMap[key];
        if (cur === undefined) cur = target;
        if (this._reduceMotion) {
            cur = target;
        } else if (Math.abs(target - cur) > 0.012) {
            cur += (target - cur) * 0.28;
            this._btnGlowDirty = true;
        } else {
            cur = target;
        }
        if (cur < 0.001) {
            delete this._btnGlowMap[key];
            return 0;
        }
        this._btnGlowMap[key] = cur;
        return cur;
    };

    // 触屏设备 (无悬浮能力): 不启用指针锁定
    PianoRoll.prototype._isTouchLike = function() {
        return !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    };

    // 指针锁定: 隐藏光标并锁定到画布, 与片段模式侧栏旋钮一致
    PianoRoll.prototype._lockKnobPointer = function() {
        if (!this.canvas || typeof this.canvas.requestPointerLock !== 'function') return;
        this._knobPointerLocked = true;
        document.body.classList.add('knob-pointer-locked');
        document.body.style.cursor = 'none';
        try {
            var p = this.canvas.requestPointerLock();
            if (p && typeof p.catch === 'function') p.catch(function() {});
        } catch (e) {}
        var self = this;
        if (!this._knobLockChangeBound) {
            this._knobLockChangeBound = function() {
                // Esc 或浏览器解除锁定时收口, 避免光标恢复后继续用旧基准拖动
                if (document.pointerLockElement !== self.canvas && self._volumeKnobDrag) {
                    self._finishKnobDrag();
                }
                if (document.pointerLockElement !== self.canvas) {
                    document.body.classList.remove('knob-pointer-locked');
                    document.body.style.cursor = '';
                    self._knobPointerLocked = false;
                }
            };
            document.addEventListener('pointerlockchange', this._knobLockChangeBound);
            // 锁定失败 (权限/环境不支持): 恢复光标, 退回普通拖动
            this._knobLockErrorBound = function() {
                document.body.classList.remove('knob-pointer-locked');
                document.body.style.cursor = '';
                self._knobPointerLocked = false;
            };
            document.addEventListener('pointerlockerror', this._knobLockErrorBound);
        }
    };

    PianoRoll.prototype._unlockKnobPointer = function() {
        document.body.classList.remove('knob-pointer-locked');
        document.body.style.cursor = '';
        this._knobPointerLocked = false;
        if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
            try { document.exitPointerLock(); } catch (e) {}
        }
    };

    // 结束旋钮拖动并提交最终音量 (mouseup / 指针解锁共用)
    PianoRoll.prototype._finishKnobDrag = function() {
        if (!this._volumeKnobDrag) return;
        var vd = this._volumeKnobDrag;
        this._volumeKnobDrag = null;
        this._mouseDown = false;
        this._unlockKnobPointer();
        this.canvas.style.cursor = '';
        var vInfo = this.getTrackInfo(vd.layer);
        var vFinal = (vd.lastVal !== undefined) ? vd.lastVal
            : (vInfo.volume !== undefined ? vInfo.volume : 100);
        this._commitTrackVolume(vd.layer, vFinal);
    };

    // 音量旋钮 (canvas 版, 视觉与片段模式侧栏 .seg-lane-knob 一致):
    // 270° 弧 + 中心圆盘 + 指针; x 为左边界, cy 为垂直中心, d 为直径
    PianoRoll.prototype._drawVolumeKnob = function(x, cy, d, val, muted, hover) {
        var ctx = this.ctx;
        var r = Math.max(5, d / 2);
        var cx = x + r;
        var start = Math.PI * 0.75;          // 左下 (对应 CSS conic 225deg)
        var sweep = Math.PI * 1.5;           // 顺时针 270°
        var ratio = Math.max(0, Math.min(1, (val || 0) / 100));
        // 轨道弧
        ctx.beginPath();
        ctx.arc(cx, cy, r - 1, start, start + sweep);
        ctx.strokeStyle = muted ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.stroke();
        // 数值弧
        if (ratio > 0) {
            ctx.beginPath();
            ctx.arc(cx, cy, r - 1, start, start + sweep * ratio);
            ctx.strokeStyle = muted ? 'rgba(255,255,255,0.25)'
                : (val <= 0 ? '#e94560' : (hover ? '#8ff0e8' : '#4ecdc4'));
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.stroke();
        }
        // 中心圆盘
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2.5, r - 3.6), 0, Math.PI * 2);
        ctx.fillStyle = '#22272d';
        ctx.fill();
        // 指针
        var ang = start + sweep * ratio;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * (r * 0.35), cy + Math.sin(ang) * (r * 0.35));
        ctx.lineTo(cx + Math.cos(ang) * (r - 2.4), cy + Math.sin(ang) * (r - 2.4));
        ctx.strokeStyle = muted ? 'rgba(255,255,255,0.35)' : '#eaf7ff';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.lineCap = 'butt';
    };

    PianoRoll.prototype._drawTrackPanel = function() {
        if (this._currentPanelWidth <= 0) return;  // 面板折叠时不绘制

        var ctx = this.ctx;
        var h = this.displayHeight;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;

        // 背景 (使用独立的音轨信息栏透明度, 不受面板透明度影响)
        ctx.fillStyle = 'rgba(18, 18, 42, ' + this.trackPanelAlpha + ')';
        ctx.fillRect(0, cfg.timelineHeight, pw, h - cfg.timelineHeight);

        // 右侧分隔线
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pw - 0.5, cfg.timelineHeight);
        ctx.lineTo(pw - 0.5, h);
        ctx.stroke();

        // 每行音轨信息
        var cellH = cfg.cellH * this._zoomY();
        var layerStart = Math.floor(this.scrollY / cellH);
        var layerEnd = Math.ceil((this.scrollY + h - cfg.timelineHeight) / cellH);
        var layout = this._getTrackButtonLayout(cellH);
        var btnSize = layout.btnSize;
        // 极小行高 (缩放到最小时约 5px): 文字与按钮不可读, 逐行绘制控件每帧要数百次
        // fillText/arc, 是播放时 CPU 卡顿的主因; 此时只画行底色、颜色条与分隔线
        var compactPanel = cellH < 12;

        // 片段轨道归属: 强制仅在音轨信息栏用小圆点标注
        var annColors = this._getAnnColorMap();
        var showAnnInPanel = true;

        // 先让上一帧残留的高亮值向目标收敛 (移出按钮后也能淡出)
        if (!compactPanel) {
            for (var _gk in this._btnGlowMap) {
                if (!this._btnGlowMap.hasOwnProperty(_gk)) continue;
                var _gp = _gk.split(':');
                this._btnGlow(parseInt(_gp[0], 10), _gp[1]);
            }
        }

        // 按钮悬浮/按下高亮辅助 (平滑缓动, 覆盖在按钮底色上, 不遮挡文字/图标)
        var self = this;
        var btnOverlay = function(btnLayer, btnType, bx, by, bw, bh) {
            var g = self._btnGlow(btnLayer, btnType);
            if (g > 0.01) {
                ctx.fillStyle = 'rgba(255,255,255,' + (0.28 * g).toFixed(3) + ')';
                ctx.fillRect(bx, by, bw, bh);
            }
        };

        for (var layer = Math.max(0, layerStart); layer <= Math.min(this.trackCount - 1, layerEnd); layer++) {
            var y = this._layerToScreen(layer);
            if (y + cellH < cfg.timelineHeight || y > h) continue;

            var trackInfo = this.getTrackInfo(layer);
            var color = INSTRUMENT_COLORS[0]; // 默认颜色

            // 使用缓存的层→乐器映射 (避免每帧遍历所有音符)
            if (this._noteIndexDirty) this._rebuildNoteIndex();
            var inst = this._layerInstrument[layer];
            if (inst !== undefined) {
                color = this._getInstrumentColor(inst);
            }

            // 行背景
            if (trackInfo.muted) {
                ctx.fillStyle = 'rgba(255,255,255,0.02)';
            } else {
                ctx.fillStyle = (this._trackRowOrEdge(layer) % 2 === 0) ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.01)';
            }
            ctx.fillRect(0, y, pw, cellH);

            // 片段轨道分组分割线: 不同片段归属的 NBS 轨道之间画一条横线
            if (this._isLaneGroupStart(layer)) {
                ctx.fillStyle = 'rgba(255,255,255,0.42)';
                ctx.fillRect(0, y, pw, 2);
                ctx.fillStyle = 'rgba(0,0,0,0.5)';
                ctx.fillRect(0, y + 2, pw, 1);
            }

            // 轨道多选高亮: 与下方开关批量操作对应的选中行
            if (this._isTrackPanelSelected(layer)) {
                ctx.fillStyle = 'rgba(76, 194, 255, 0.16)';
                ctx.fillRect(0, y, pw, cellH);
                ctx.fillStyle = '#4cc2ff';
                ctx.fillRect(0, y, 3, cellH);
            }

            // 音符触发时轨道高亮: 播放中被触发的轨道显示横向光带
            // - 同一轨道可同时存在多个高亮实例 (密集音符叠加显示, 形成彩色闪烁)
            // - 跟随音色颜色: 取触发音符的音色色; 否则统一用强调色
            // - 跟随音量: 光带中心位于从左(0%)到右(100%)的音量位置, 左右仅透明度淡出
            // 静音轨道不显示播放特效 (避免误以为仍在发声)
            var thList = (compactPanel || trackInfo.muted) ? null : this._trackHighlights[layer];
            if (thList && thList.length) {
                var thNow = performance.now();
                for (var thi = 0; thi < thList.length; thi++) {
                    var th = thList[thi];
                    var thProg = (thNow - th.startTime) / th.duration;
                    if (thProg >= 1) continue;
                    // 单实例透明度按并发数分摊, 避免多层叠加过曝成白色
                    var thAlpha = (1 - thProg) * 0.55 / Math.min(3, Math.sqrt(thList.length));
                    var thColor = this.trackHighlightColorEnabled ? (th.color || '#4cc2ff') : '#4cc2ff';
                    // 中心位置: 按音量 或 按音调 (Minecraft 音域 F#3-F#5 线性映射)
                    var thCx = (this.trackHighlightPositionMode === 'pitch')
                        ? this._pitchToPanelX(th.key, pw)
                        : pw * (th.volume / 100);
                    var thR = Math.max(20, pw * 0.45);
                    var thGrad = ctx.createLinearGradient(thCx - thR, 0, thCx + thR, 0);
                    thGrad.addColorStop(0, this._colorWithAlpha(thColor, 0));
                    thGrad.addColorStop(0.5, this._colorWithAlpha(thColor, thAlpha));
                    thGrad.addColorStop(1, this._colorWithAlpha(thColor, 0));
                    ctx.fillStyle = thGrad;
                    ctx.fillRect(0, y, pw, cellH);
                }
            }

            // 选轨模式: 高亮选中的音轨 (演奏模式 / 通用选轨)
            var _selListForPanel = this._trackSelectMode ? this.compressionSelectedLayers
                : (this.currentTool === 'performance' ? this.performanceSelectedLayers : null);
            if (_selListForPanel && _selListForPanel.indexOf(layer) >= 0) {
                ctx.fillStyle = 'rgba(76, 194, 255, 0.15)';
                ctx.fillRect(0, y, pw, cellH);
                // 左侧高亮条
                ctx.fillStyle = '#4cc2ff';
                ctx.fillRect(0, y, 3, cellH);
            }

            // 左侧颜色条
            ctx.fillStyle = color;
            ctx.globalAlpha = trackInfo.muted ? 0.3 : 0.7;
            ctx.fillRect(0, y, 3, cellH);
            ctx.globalAlpha = 1;

            if (compactPanel) {
                // 紧凑模式: 只保留分隔线, 跳过名称/音量/按钮等逐行控件
                ctx.strokeStyle = 'rgba(255,255,255,0.04)';
                ctx.lineWidth = 0.5;
                ctx.beginPath();
                ctx.moveTo(0, y + cellH - 0.5);
                ctx.lineTo(pw, y + cellH - 0.5);
                ctx.stroke();
                continue;
            }

            // 音轨名称（单行显示）: 静音时仍保持白色
            var textY = y + cellH / 2;
            ctx.fillStyle = '#d0d0d0';
            ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';

            var nameLeft = layout.nameStart;
            // 标注片段轨道信息: 名称前加所属片段轨道颜色的圆点
            var annColor = annColors[layer];
            if (showAnnInPanel && annColor) {
                var dotR = 3.5;
                ctx.beginPath();
                ctx.arc(nameLeft + dotR, textY, dotR, 0, Math.PI * 2);
                ctx.fillStyle = annColor;
                ctx.fill();
                nameLeft += dotR * 2 + 5;
                ctx.fillStyle = '#d0d0d0';
            }

            var maxTextW = layout.nameEnd - nameLeft;
            var displayName = trackInfo.name || ('Layer ' + (layer + 1));
            // 截断结果按「名称|可用宽度|字体」缓存, 避免每帧对每个可见行逐字符 measureText
            var nameCache = this._trackNameCache || (this._trackNameCache = {});
            var nameKey = displayName + '|' + maxTextW + '|' + ctx.font;
            if (nameCache[nameKey] !== undefined) {
                displayName = nameCache[nameKey];
            } else {
                if (ctx.measureText(displayName).width > maxTextW) {
                    while (displayName.length > 1 && ctx.measureText(displayName + '..').width > maxTextW) {
                        displayName = displayName.slice(0, -1);
                    }
                    displayName += '..';
                }
                // 上限约 512 条, 超出后整体清空 (与音频块标签缓存策略一致)
                if (Object.keys(nameCache).length >= 512) {
                    nameCache = this._trackNameCache = {};
                }
                nameCache[nameKey] = displayName;
            }
            ctx.fillText(displayName, nameLeft, textY);

            if (layout.isDesktop) {
                // 桌面端：音量旋钮 (270° 弧 + 指针 + 数值), 按下垂直拖动/滚轮微调/双击复位
                var volW = layout.volEnd - layout.volStart;
                var volY = textY - btnSize / 2;
                var volH = btnSize;
                var volVal = (trackInfo.volume !== undefined ? trackInfo.volume : 100);
                ctx.fillStyle = 'rgba(255,255,255,0.04)';
                ctx.fillRect(layout.volStart, volY, volW, volH);
                btnOverlay(layer, 'volume', layout.volStart, volY, volW, volH);
                // 旋钮贴左, 直径不超过行高; 数值只占用旋钮右侧的剩余空间, 与 M 按钮互不侵占
                var knobD = Math.max(8, Math.min(volH - 2, 18));
                var knobX = layout.volStart + 1;
                this._drawVolumeKnob(knobX, textY, knobD, volVal,
                    !!trackInfo.muted, this._trackBtnState(layer, 'volume') > 0);
                var numLeft = knobX + knobD + 3;
                var numRight = layout.volEnd - 1;
                if (numRight - numLeft >= 12) {
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(numLeft, volY, numRight - numLeft, volH);
                    ctx.clip();
                    ctx.fillStyle = trackInfo.muted ? '#666' : (volVal === 0 ? '#e94560' : '#9fe9e2');
                    ctx.font = 'bold 9px "Segoe UI", sans-serif';
                    ctx.textAlign = 'right';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(volVal + '%', numRight, textY);
                    ctx.restore();
                }

                // 静音开关: 单个圆形按钮 (左键静音 / 右键独奏)
                var swR = Math.max(4, Math.min(layout.muteW, btnSize) / 2 - 1.5);
                var swCx = layout.muteX + layout.muteW / 2;
                ctx.beginPath();
                ctx.arc(swCx, textY, swR, 0, Math.PI * 2);
                if (trackInfo.muted) {
                    ctx.fillStyle = 'rgba(255,255,255,0.06)';
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(233,69,96,0.75)';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                } else {
                    ctx.fillStyle = '#3ecf72';
                    ctx.fill();
                }
                // 独奏状态: 外圈高亮
                if (trackInfo.solo) {
                    ctx.beginPath();
                    ctx.arc(swCx, textY, swR + 2, 0, Math.PI * 2);
                    ctx.strokeStyle = '#e9c445';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                }
                // 悬停/按下: 圆形光晕 (缓动)
                var muteGlow = this._btnGlow(layer, 'mute');
                if (muteGlow > 0.01) {
                    ctx.beginPath();
                    ctx.arc(swCx, textY, swR + 2 + 2.5 * muteGlow, 0, Math.PI * 2);
                    ctx.fillStyle = 'rgba(255,255,255,' + (0.18 * muteGlow).toFixed(3) + ')';
                    ctx.fill();
                }

                // Select all notes in this track (additive selection).
                // 文字必须居中, 否则 A / ✕ 会偏到按钮右半边
                ctx.textAlign = 'center';
                ctx.fillStyle = 'rgba(78,205,196,0.15)';
                ctx.fillRect(layout.selX, textY - btnSize / 2, layout.selW, btnSize);
                ctx.strokeStyle = 'rgba(78,205,196,0.55)';
                ctx.lineWidth = 0.5;
                ctx.strokeRect(layout.selX, textY - btnSize / 2, layout.selW, btnSize);
                ctx.fillStyle = '#4ecdc4';
                ctx.font = 'bold ' + Math.max(8, Math.min(11, btnSize * 0.62)) + 'px "Segoe UI", sans-serif';
                ctx.fillText('A', layout.selX + layout.selW / 2, textY);

                // 删除按钮 (✕)
                ctx.fillStyle = 'rgba(255,255,255,0.06)';
                ctx.fillRect(layout.deleteX, textY - btnSize / 2, layout.deleteW, btnSize);
                btnOverlay(layer, 'delete', layout.deleteX, textY - btnSize / 2, layout.deleteW, btnSize);
                ctx.strokeStyle = 'rgba(233,69,96,0.5)';
                ctx.lineWidth = 0.5;
                ctx.strokeRect(layout.deleteX, textY - btnSize / 2, layout.deleteW, btnSize);
                ctx.fillStyle = '#e94560';
                ctx.font = 'bold ' + Math.max(8, Math.min(12, btnSize * 0.65)) + 'px "Segoe UI", sans-serif';
                ctx.fillText('✕', layout.deleteX + layout.deleteW / 2, textY);

                // 拖动手柄 (共用 grip dots 绘制)
                this._drawTrackDragHandle(layout.dragX, layout.dragW, btnSize, textY, true);
            } else {
                // 全选 按钮 (图标: 双勾 ✓✓)
                if (layout.selX >= 0) {
                    ctx.fillStyle = 'rgba(78,205,196,0.15)';
                    ctx.fillRect(layout.selX, textY - btnSize/2, layout.selW, btnSize);
                    btnOverlay(layer, 'selectall', layout.selX, textY - btnSize/2, layout.selW, btnSize);
                    ctx.strokeStyle = '#4ecdc4';
                    ctx.lineWidth = 1.5;
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    var cx = layout.selX + layout.selW / 2;
                    var cy = textY;
                    var s = btnSize * 0.3;
                    ctx.beginPath();
                    ctx.moveTo(cx - s * 1.2, cy);
                    ctx.lineTo(cx - s * 0.5, cy + s * 0.7);
                    ctx.lineTo(cx + s * 0.2, cy - s * 0.8);
                    ctx.moveTo(cx + s * 0.3, cy);
                    ctx.lineTo(cx + s, cy + s * 0.7);
                    ctx.lineTo(cx + s * 1.7, cy - s * 0.8);
                    ctx.stroke();
                }

                // 拖动手柄 (共用 ≡ 绘制, 长按拖动调整顺序)
                this._drawTrackDragHandle(layout.dragX, btnSize, btnSize, textY, false);

                // 更多按钮 (⋮): 点击展开 M/S/音量/删除 菜单
                ctx.fillStyle = 'rgba(255,255,255,0.08)';
                ctx.fillRect(layout.moreX, textY - btnSize/2, btnSize, btnSize);
                btnOverlay(layer, 'more', layout.moreX, textY - btnSize/2, btnSize, btnSize);
                ctx.fillStyle = '#aaa';
                ctx.font = 'bold ' + Math.max(8, btnSize) + 'px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('⋮', layout.moreX + btnSize/2, textY + 1);
            }

            // 行分隔线
            ctx.strokeStyle = 'rgba(255,255,255,0.04)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(0, y + cellH - 0.5);
            ctx.lineTo(pw, y + cellH - 0.5);
            ctx.stroke();
        }

        // ---- 歌词轨道行 (额外轨道) ----
        // 与 NBS 轨道行同高、同底色、同分隔线, 但没有 独奏/静音/音量, 只保留 名称 / 删除 / 拖动排序
        var lyricCount = this._lyricLaneCount();
        if (lyricCount > 0) {
            var lyLayout = this._getLyricLaneButtonLayout(cellH);
            var lyricWord = (window.WebNBSI18n && WebNBSI18n.translate) ? WebNBSI18n.translate('歌词') : '歌词';
            for (var ll = 0; ll < lyricCount; ll++) {
                var lyRow = this._lyricRow(ll);
                var lyY = this._lyricRowScreenY(ll);   // 含轨道排序动画偏移
                if (lyY + cellH < cfg.timelineHeight || lyY > h) continue;
                var lyInfo = this.lyricLanes[ll] || {};

                // 行背景: 与 NBS 轨道行完全相同的奇偶底色 (不额外加歌词色)
                ctx.fillStyle = (lyRow % 2 === 0)
                    ? 'rgba(255, 255, 255, 0.03)'
                    : 'rgba(255, 255, 255, 0.01)';
                ctx.fillRect(0, lyY, pw, cellH);

                var lyTextY = lyY + cellH / 2;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                // 音符符号 + 轨道名 (中性配色, 与 NBS 轨道行一致)
                ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
                ctx.font = 'bold 11px "Segoe UI", sans-serif';
                ctx.fillText('\u266A', lyLayout.nameStart, lyTextY);
                var lyName = lyInfo.name || (lyricWord + ' ' + (ll + 1));
                var lyMaxW = Math.max(24, lyLayout.nameEnd - lyLayout.nameStart - 12);
                ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
                if (ctx.measureText(lyName).width > lyMaxW) {
                    while (lyName.length > 1 && ctx.measureText(lyName + '..').width > lyMaxW) {
                        lyName = lyName.slice(0, -1);
                    }
                    lyName += '..';
                }
                ctx.fillStyle = '#d0d0d0';
                ctx.fillText(lyName, lyLayout.nameStart + 12, lyTextY);

                // 删除按钮 (✕)
                ctx.fillStyle = 'rgba(255,255,255,0.06)';
                ctx.fillRect(lyLayout.deleteX, lyTextY - lyLayout.btnSize / 2, lyLayout.deleteW, lyLayout.btnSize);
                btnOverlay(-(100 + ll), 'lyric-delete', lyLayout.deleteX, lyTextY - lyLayout.btnSize / 2, lyLayout.deleteW, lyLayout.btnSize);
                ctx.strokeStyle = 'rgba(233,69,96,0.5)';
                ctx.lineWidth = 0.5;
                ctx.strokeRect(lyLayout.deleteX, lyTextY - lyLayout.btnSize / 2, lyLayout.deleteW, lyLayout.btnSize);
                ctx.fillStyle = '#e94560';
                ctx.font = 'bold ' + Math.max(8, Math.min(12, lyLayout.btnSize * 0.65)) + 'px "Segoe UI", sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('✕', lyLayout.deleteX + lyLayout.deleteW / 2, lyTextY);

                // 拖动手柄 (与 NBS 轨道行共用同一套绘制)
                this._drawTrackDragHandle(lyLayout.dragX, lyLayout.dragW, lyLayout.btnSize, lyTextY, this._isDesktop);

                // 行分隔线 (与 NBS 轨道行一致)
                ctx.strokeStyle = 'rgba(255,255,255,0.04)';
                ctx.lineWidth = 0.5;
                ctx.beginPath();
                ctx.moveTo(0, lyY + cellH - 0.5);
                ctx.lineTo(pw, lyY + cellH - 0.5);
                ctx.stroke();
            }
        }

        // ---- 音频轨道行 (额外轨道) ----
        // 与歌词轨道行同布局 (名称 / 删除 / 拖动排序), 符号 🔊 + 青蓝色点缀
        var audioLaneTotal = this._audioLaneCount();
        if (audioLaneTotal > 0) {
            var auLayout2 = this._getLyricLaneButtonLayout(cellH);
            var audioWord = (window.WebNBSI18n && WebNBSI18n.translate) ? WebNBSI18n.translate('音频') : '音频';
            for (var av = 0; av < audioLaneTotal; av++) {
                var auRowIdx = this._rowIndexOfAudio(av);
                var auY2 = this._audioRowScreenY(av);   // 含轨道排序动画偏移
                if (auY2 + cellH < cfg.timelineHeight || auY2 > h) continue;
                var auInfo = this.audioLanes[av] || {};

                // 行背景: 与 NBS/歌词轨道行相同的奇偶底色
                ctx.fillStyle = (auRowIdx % 2 === 0)
                    ? 'rgba(255, 255, 255, 0.03)'
                    : 'rgba(255, 255, 255, 0.01)';
                ctx.fillRect(0, auY2, pw, cellH);

                // 选中音频块所在轨道高亮 (青蓝)
                if (this.audioSelectedId != null) {
                    var selAudio = this._findAudioById(this.audioSelectedId);
                    if (selAudio && (selAudio.lane || 0) === av) {
                        ctx.fillStyle = 'rgba(61, 157, 184, 0.14)';
                        ctx.fillRect(0, auY2, pw, cellH);
                    }
                }

                var auTextY = auY2 + cellH / 2;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                // 🔊 符号 + 轨道名 (青蓝色点缀; 静音态灰显)
                ctx.fillStyle = 'rgba(109, 200, 220, 0.55)';
                ctx.font = 'bold 10px "Segoe UI", sans-serif';
                ctx.fillText('\uD83D\uDD0A', auLayout2.nameStart, auTextY);
                var auName = auInfo.name || (audioWord + ' ' + (av + 1));
                var auMaxW = Math.max(24, auLayout2.nameEnd - auLayout2.nameStart - 14);
                ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
                if (ctx.measureText(auName).width > auMaxW) {
                    while (auName.length > 1 && ctx.measureText(auName + '..').width > auMaxW) {
                        auName = auName.slice(0, -1);
                    }
                    auName += '..';
                }
                ctx.fillStyle = auInfo.muted ? 'rgba(255, 255, 255, 0.32)' : '#d0d0d0';
                ctx.fillText(auName, auLayout2.nameStart + 14, auTextY);
                if (auInfo.muted) {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
                    ctx.font = 'bold 9px "Segoe UI", sans-serif';
                    ctx.textAlign = 'left';
                    ctx.fillText('M', auLayout2.nameStart + 14 + ctx.measureText(auName).width + 6, auTextY);
                    ctx.textAlign = 'left';
                }

                // 删除按钮 (✕)
                ctx.fillStyle = 'rgba(255,255,255,0.06)';
                ctx.fillRect(auLayout2.deleteX, auTextY - auLayout2.btnSize / 2, auLayout2.deleteW, auLayout2.btnSize);
                btnOverlay(-(200 + av), 'audio-delete', auLayout2.deleteX, auTextY - auLayout2.btnSize / 2, auLayout2.deleteW, auLayout2.btnSize);
                ctx.strokeStyle = 'rgba(233,69,96,0.5)';
                ctx.lineWidth = 0.5;
                ctx.strokeRect(auLayout2.deleteX, auTextY - auLayout2.btnSize / 2, auLayout2.deleteW, auLayout2.btnSize);
                ctx.fillStyle = '#e94560';
                ctx.font = 'bold ' + Math.max(8, Math.min(12, auLayout2.btnSize * 0.65)) + 'px "Segoe UI", sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('✕', auLayout2.deleteX + auLayout2.deleteW / 2, auTextY);

                // 拖动手柄 (与 NBS/歌词轨道行共用同一套绘制)
                this._drawTrackDragHandle(auLayout2.dragX, auLayout2.dragW, auLayout2.btnSize, auTextY, this._isDesktop);

                // 行分隔线 (与 NBS 轨道行一致)
                ctx.strokeStyle = 'rgba(255,255,255,0.04)';
                ctx.lineWidth = 0.5;
                ctx.beginPath();
                ctx.moveTo(0, auY2 + cellH - 0.5);
                ctx.lineTo(pw, auY2 + cellH - 0.5);
                ctx.stroke();
            }
        }

        // 「添加」下拉按钮 (弹出菜单选择轨道类型: NBS 音轨 / 歌词轨道 / 音频轨道)
        // 设计为下拉框: 左侧文字 + 右侧 chevron; 展开时与 HTML 下拉层拼合 (相接侧直角)
        var addTrackY = this._rowCount() * cellH - this.scrollY + cfg.timelineHeight;
        var addBtnH = 24;
        this._addEntryBtnRect = null;
        if (addTrackY + addBtnH < h && this.trackCount > 0) {
            // 宽度固定 (面板足够宽时恒为 148), 避免面板微调时按钮忽宽忽窄
            var addBtnW = Math.min(148, Math.max(60, pw - 16));
            var addBtnX = Math.max(4, Math.round((pw - addBtnW) / 2));
            var btnY = Math.round(addTrackY + 5);
            this._addEntryBtnRect = { x: addBtnX, y: btnY, w: addBtnW, h: addBtnH };

            var addOpenDir = this._addEntryMenuOpen || null;
            var addBtnState = this._trackBtnState(-3, 'addentry');
            // 交互动画: 按下轻微缩小 / 松手回弹; 展开时 chevron 平滑翻转
            // 菜单展开期间保持原尺寸, 否则按钮与下拉层宽度在视觉上对不齐
            var scaleTarget = (addBtnState === 2 && !addOpenDir) ? 0.94 : 1;
            var curScale = (this._addEntryScale === undefined) ? 1 : this._addEntryScale;
            if (this._reduceMotion) {
                curScale = scaleTarget;
                this._addEntryScale = curScale;
            } else if (Math.abs(scaleTarget - curScale) > 0.003) {
                curScale += (scaleTarget - curScale) * 0.3;
                this._addEntryScale = curScale;
                this.requestRender();
            } else {
                this._addEntryScale = scaleTarget;
                curScale = scaleTarget;
            }
            var angTarget = addOpenDir ? Math.PI : 0;
            var curAng = this._addEntryChevAngle || 0;
            if (this._reduceMotion) {
                curAng = angTarget;
                this._addEntryChevAngle = curAng;
            } else if (Math.abs(angTarget - curAng) > 0.02) {
                curAng += (angTarget - curAng) * 0.3;
                this._addEntryChevAngle = curAng;
                this.requestRender();
            } else {
                this._addEntryChevAngle = angTarget;
                curAng = angTarget;
            }
            ctx.save();
            ctx.translate(addBtnX + addBtnW / 2, btnY + addBtnH / 2);
            ctx.scale(curScale, curScale);
            ctx.translate(-(addBtnX + addBtnW / 2), -(btnY + addBtnH / 2));
            var addRadius = Math.min(6, addBtnH / 2);
            var addTl = (addOpenDir === 'up') ? 0 : addRadius;
            var addTr = (addOpenDir === 'up') ? 0 : addRadius;
            var addBr = (addOpenDir === 'down') ? 0 : addRadius;
            var addBl = (addOpenDir === 'down') ? 0 : addRadius;
            var addFillAlpha = addOpenDir ? 0.22 : (addBtnState === 2 ? 0.26 : (addBtnState === 1 ? 0.18 : 0.12));
            var addStrokeAlpha = addOpenDir ? 0.62 : (addBtnState ? 0.56 : 0.4);

            // 填充 + 描边 (展开时与菜单相接的一侧为直角, 且不描该边)
            this._roundRectCorners(ctx, addBtnX, btnY, addBtnW, addBtnH, addTl, addTr, addBr, addBl);
            ctx.fillStyle = 'rgba(78, 205, 196, ' + addFillAlpha + ')';
            ctx.fill();
            ctx.strokeStyle = 'rgba(78, 205, 196, ' + addStrokeAlpha + ')';
            ctx.lineWidth = 1;
            if (addOpenDir === 'down') {
                // 只画 上/左/右 三边, 底边留给 HTML 下拉层
                ctx.beginPath();
                ctx.moveTo(addBtnX + 0.5, btnY + addBtnH);
                ctx.lineTo(addBtnX + 0.5, btnY + addTl);
                ctx.arcTo(addBtnX + 0.5, btnY + 0.5, addBtnX + 0.5 + addTl, btnY + 0.5, addTl);
                ctx.lineTo(addBtnX + addBtnW - addTr, btnY + 0.5);
                ctx.arcTo(addBtnX + addBtnW - 0.5, btnY + 0.5, addBtnX + addBtnW - 0.5, btnY + 0.5 + addTr, addTr);
                ctx.lineTo(addBtnX + addBtnW - 0.5, btnY + addBtnH);
                ctx.stroke();
            } else if (addOpenDir === 'up') {
                // 只画 下/左/右 三边, 顶边留给 HTML 下拉层
                ctx.beginPath();
                ctx.moveTo(addBtnX + 0.5, btnY);
                ctx.lineTo(addBtnX + 0.5, btnY + addBtnH - addBl);
                ctx.arcTo(addBtnX + 0.5, btnY + addBtnH - 0.5, addBtnX + 0.5 + addBl, btnY + addBtnH - 0.5, addBl);
                ctx.lineTo(addBtnX + addBtnW - addBr, btnY + addBtnH - 0.5);
                ctx.arcTo(addBtnX + addBtnW - 0.5, btnY + addBtnH - 0.5, addBtnX + addBtnW - 0.5, btnY + addBtnH - addBr - 0.5, addBr);
                ctx.lineTo(addBtnX + addBtnW - 0.5, btnY);
                ctx.stroke();
            } else {
                ctx.stroke();
            }

            // 文字 + chevron (展开时箭头朝向收起方向)
            var addEntryLabel = '+ ' + ((window.WebNBSI18n && WebNBSI18n.translate) ? WebNBSI18n.translate('添加') : '添加');
            ctx.font = 'bold 11px "Segoe UI", "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            var addTextW = ctx.measureText(addEntryLabel).width;
            var addArrowGap = 7;
            var addArrowW = 8;
            var addContentW = addTextW + addArrowGap + addArrowW;
            var addStartX = addBtnX + Math.max(8, (addBtnW - addContentW) / 2);
            var addMidY = btnY + addBtnH / 2 + 0.5;
            ctx.fillStyle = addOpenDir ? '#8ff0e8' : (addBtnState ? '#7fe3dc' : '#4ecdc4');
            ctx.fillText(addEntryLabel, addStartX, addMidY);

            var chevX = addStartX + addTextW + addArrowGap + addArrowW / 2;
            ctx.save();
            ctx.translate(chevX, addMidY);
            ctx.rotate(curAng);
            ctx.beginPath();
            ctx.moveTo(-4, -2);
            ctx.lineTo(0, 2);
            ctx.lineTo(4, -2);
            ctx.strokeStyle = ctx.fillStyle;
            ctx.lineWidth = 1.6;
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();
            // 结束按下缩放变换
            ctx.restore();
        }

        // 拖拽排序视觉指示 (NBS 轨道与歌词轨道共用)
        if (this._isDraggingTrack && this._draggedTrackLayer >= 0) {
            // 高亮被拖拽的轨道 (跟随其动画偏移, 与移动中的行内容贴合)
            var dragY = this._rowScreenY(this._draggedTrackLayer);
            ctx.fillStyle = 'rgba(78,205,196,0.2)';
            ctx.fillRect(0, dragY, pw, cellH);
            ctx.strokeStyle = '#4ecdc4';
            ctx.lineWidth = 2;
            ctx.strokeRect(0.5, dragY + 0.5, pw - 1, cellH - 1);

            // 落点提示: 目标行用不含动画偏移的基准坐标画虚线框 (标记轨道将落下的位置)
            if (this._dragTargetLayer >= 0 && this._dragTargetLayer !== this._draggedTrackLayer) {
                var w = this.displayWidth;
                var targetY = this._rowY(this._dragTargetLayer);
                ctx.save();
                ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
                ctx.fillRect(pw, targetY, w - pw, cellH);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 4]);
                ctx.strokeRect(pw + 0.5, targetY + 0.5, w - pw - 1, cellH - 1);
                ctx.setLineDash([]);
                ctx.restore();
            }
        }
    };

    // ============ 网格 ============
    PianoRoll.prototype._drawGrid = function() {
        var ctx = this.ctx;
        var w = this.displayWidth;
        var h = this.displayHeight;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var cellW = cfg.cellW * this._zoomX();
        var cellH = cfg.cellH * this._zoomY();
        // 网格透明度 (0-1, 1=完全透明; 背景图片模式下可调低, 不影响音符)
        var gridAlpha = 1 - this.gridOpacity;

        var tickStart = Math.floor(this.scrollX / cellW);
        var tickEnd = Math.ceil((this.scrollX + w - pw) / cellW);

        // 计算有音轨的行范围 (垂直线只在此范围内绘制)
        // 考虑 scrollY: 音轨区域在屏幕上的实际位置 (含歌词轨道行)
        var trackAreaTop = cfg.timelineHeight;
        var trackAreaBottom = cfg.timelineHeight + this._rowCount() * cellH - this.scrollY;
        if (trackAreaTop < cfg.timelineHeight) trackAreaTop = cfg.timelineHeight;
        if (trackAreaBottom > h) trackAreaBottom = h;
        if (trackAreaBottom < trackAreaTop) trackAreaBottom = trackAreaTop;

        // 水平线 (layer 方向) - 先绘制, 用于行范围计算
        var layerStart = Math.floor(this.scrollY / cellH);
        var layerEnd = Math.ceil((this.scrollY + h - cfg.timelineHeight) / cellH);

        // 行交替背景: 一行暗一行亮 (在垂直线之前绘制作为底色)
        //   与 NBS 轨道共用同一套行底色; 拖拽排序时行跟随动画偏移 (含歌词轨道)
        //   相邻同奇偶且同标注色的行先合并成一段, 同奇偶的所有段再共用一条 path 一次 fill
        var bgRowMin = Math.max(0, layerStart);
        var bgRowMax = Math.min(this._rowCount() - 1, layerEnd);
        // 音符面板不再绘制片段归属底色 (只在音轨信息栏用小圆点标注)
        var annEnabledBg = false;
        // 拖拽排序存在行偏移/重叠时退回逐行绘制, 保持原有叠放顺序
        var batchBg = !(this._trackAnim && this._trackAnim.active);
        var bgRuns = [[], []];   // 奇偶 -> [top, bottom, ...]
        var annRuns = [];        // [{ top, bottom, color }]
        var runActive = false;
        var runTop = 0, runBottom = 0, runParity = 0, runAnn = null;
        var fillRowBg = function(parity, top, bottom, ann) {
            // 偶数层 (0, 2, 4...) 较亮, 奇数层较暗; 应用网格透明度
            ctx.fillStyle = (parity === 0)
                ? 'rgba(255, 255, 255, ' + (0.025 * gridAlpha) + ')'
                : 'rgba(0, 0, 0, ' + (0.10 * gridAlpha) + ')';
            ctx.fillRect(pw, top, w - pw, bottom - top);
            // 标注片段轨道信息 (仅音符面板): 行底色改为所属片段轨道颜色
            if (ann) {
                ctx.save();
                ctx.globalAlpha = 0.14 * gridAlpha;
                ctx.fillStyle = ann;
                ctx.fillRect(pw, top, w - pw, bottom - top);
                ctx.restore();
            }
        };
        var flushRowBg = function() {
            if (!runActive) return;
            if (batchBg) {
                bgRuns[runParity].push(runTop, runBottom);
                if (runAnn) annRuns.push({ top: runTop, bottom: runBottom, color: runAnn });
            } else {
                fillRowBg(runParity, runTop, runBottom, runAnn);
            }
            runActive = false;
        };
        for (var layerBg = bgRowMin; layerBg <= bgRowMax; layerBg++) {
            var yTop = this._rowScreenY(layerBg);
            if (yTop + cellH < cfg.timelineHeight || yTop > h) continue;
            var parityBg = layerBg % 2;
            var annCol = annEnabledBg ? this._segmentLaneColorForLayer(layerBg) : null;
            // 轨道排序动画可能拉开行间距, 只有真正首尾相接才合并 (保持叠放顺序)
            if (runActive && parityBg === runParity && annCol === runAnn
                && Math.abs(yTop - runBottom) < 0.01) {
                runBottom = yTop + cellH;
                continue;
            }
            flushRowBg();
            runActive = true;
            runTop = yTop;
            runBottom = yTop + cellH;
            runParity = parityBg;
            runAnn = annCol;
        }
        flushRowBg();
        if (batchBg) {
            // 偶数/奇数行各一条 path, 每帧最多两次 fill (替代逐行 fillRect)
            var fillParityRuns = function(parity, style) {
                var runs = bgRuns[parity];
                if (!runs.length) return;
                ctx.fillStyle = style;
                ctx.beginPath();
                for (var ri = 0; ri < runs.length; ri += 2) {
                    ctx.rect(pw, runs[ri], w - pw, runs[ri + 1] - runs[ri]);
                }
                ctx.fill();
            };
            fillParityRuns(0, 'rgba(255, 255, 255, ' + (0.025 * gridAlpha) + ')');
            fillParityRuns(1, 'rgba(0, 0, 0, ' + (0.10 * gridAlpha) + ')');
            // 片段标注色叠加 (仅音符面板): 在行底色之后绘制
            for (var ai = 0; ai < annRuns.length; ai++) {
                ctx.save();
                ctx.globalAlpha = 0.14 * gridAlpha;
                ctx.fillStyle = annRuns[ai].color;
                ctx.fillRect(pw, annRuns[ai].top, w - pw, annRuns[ai].bottom - annRuns[ai].top);
                ctx.restore();
            }
        }

        // 垂直线 (tick 方向) - 仅在有音轨的行范围内绘制
        // 三级粗细: 小节线 (4 拍 × 4 tick = 16 tick) 3px / 节拍线 (4 tick) 2px / tick 分割线 1px
        if (this._rowCount() > 0 && trackAreaBottom > trackAreaTop) {
            var drawTickLines = function(mod, lineWidth, alpha) {
                ctx.lineWidth = lineWidth;
                ctx.strokeStyle = 'rgba(255, 255, 255, ' + (alpha * gridAlpha) + ')';
                ctx.beginPath();
                for (var t = tickStart; t <= tickEnd; t++) {
                    if (t % mod !== 0) continue;
                    var tx = Math.round(this._tickToScreen(t));
                    if (tx < pw || tx > w) continue;
                    ctx.moveTo(tx, trackAreaTop);
                    ctx.lineTo(tx, trackAreaBottom);
                }
                ctx.stroke();
            }.bind(this);
            // 小节线 (16 tick)
            drawTickLines(16, 3, 0.16);
            // 节拍线 (4 tick), 排除小节线
            ctx.save();
            ctx.beginPath();
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.10 * gridAlpha) + ')';
            for (var bt = tickStart; bt <= tickEnd; bt++) {
                if (bt % 4 !== 0 || bt % 16 === 0) continue;
                var bx = Math.round(this._tickToScreen(bt));
                if (bx < pw || bx > w) continue;
                ctx.moveTo(bx, trackAreaTop);
                ctx.lineTo(bx, trackAreaBottom);
            }
            ctx.stroke();
            ctx.restore();
            // 每 tick 分割线 (排除 4 的倍数)
            ctx.save();
            ctx.beginPath();
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.04 * gridAlpha) + ')';
            for (var st = tickStart; st <= tickEnd; st++) {
                if (st % 4 === 0) continue;
                var sx = Math.round(this._tickToScreen(st)) + 0.5;
                if (sx < pw || sx > w) continue;
                ctx.moveTo(sx, trackAreaTop);
                ctx.lineTo(sx, trackAreaBottom);
            }
            ctx.stroke();
            ctx.restore();
        }

        // 水平线 (layer 方向) - 按 octave/non-octave 分组 (含歌词行, 跟随排序动画偏移)
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.1 * gridAlpha) + ')';
        ctx.beginPath();
        for (var layer = Math.max(0, layerStart); layer <= Math.min(this._rowCount() - 1, layerEnd); layer++) {
            if (layer % 12 !== 0) continue;
            var yo = this._rowScreenY(layer);
            if (yo < cfg.timelineHeight || yo > h) continue;
            ctx.moveTo(pw, yo);
            ctx.lineTo(w, yo);
        }
        ctx.stroke();

        ctx.lineWidth = 0.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.03 * gridAlpha) + ')';
        ctx.beginPath();
        for (var layer2 = Math.max(0, layerStart); layer2 <= Math.min(this._rowCount() - 1, layerEnd); layer2++) {
            if (layer2 % 12 === 0) continue;
            var y2 = this._rowScreenY(layer2);
            if (y2 < cfg.timelineHeight || y2 > h) continue;
            ctx.moveTo(pw, y2);
            ctx.lineTo(w, y2);
        }
        ctx.stroke();
    };

    // ============ 音符渲染 ============
    // 音符贴图签名: 列出所有会改变音符外观的输入
    //
    // 设计目的: 贴图把「底色 + 纹理 + 图标 + 文字 + 边框」固化成一张小位图, 一屏上万
    // 音符时每音符只剩一次 drawImage, 而不是 save/restore + 两次 drawImage + 文字 + 描边。
    //
    // 约定: 任何外观输入变化都必须体现在签名里, 签名不同即整表作废并重建。
    PianoRoll.prototype._noteTileSignature = function(cellW, cellH) {
        var flat = !!(window.WebNBS && window.WebNBS.shared && window.WebNBS.shared.flatNotationEnabled);
        return [
            this._renderScale, cellW, cellH, Math.max(0, Math.min(16, this.notePadding || 0)),
            noteDisplayCfg.texture,
            noteDisplayCfg.iconSize, noteDisplayCfg.iconPos,
            noteDisplayCfg.pitchSize, noteDisplayCfg.pitchPos, noteDisplayCfg.pitchColor,
            noteDisplayCfg.blockSize, noteDisplayCfg.blockPos, noteDisplayCfg.blockColor,
            noteDisplayCfg.indexSize, noteDisplayCfg.indexPos, noteDisplayCfg.indexColor,
            noteDisplayCfg.markOutOfRange, octaveLabelEnabled, flat,
            noteClicksEnabled, noteBlockEnabled
        ].join('|');
    };

    // 创建一张音符贴图: 局部坐标 (0,0) 即音符块主体左上角
    //
    // 设计目的: 贴图按设备像素渲染, 再以 CSS 尺寸贴回主画布, 保证高 DPR 下依旧清晰;
    // 四周留 1px 余量, 让 1px 描边有一半落在画布内, 与原逐音符描边完全一致。
    //
    // 约定: 只画静态外观; 选中框、播放高亮、音量透明度和缩放由调用方叠加。
    PianoRoll.prototype._createNoteTile = function(instrument, pitchKey, drawW, cellH) {
        var dpr = this._renderScale > 0 ? this._renderScale : 1;
        var bw = Math.max(0, drawW - 2);
        var bh = Math.max(0, cellH - 2);
        var margin = 1;
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.ceil((bw + margin * 2) * dpr));
        cv.height = Math.max(1, Math.ceil((bh + margin * 2) * dpr));
        var tc = cv.getContext('2d');
        tc.setTransform(dpr, 0, 0, dpr, margin * dpr, margin * dpr);
        tc.shadowColor = 'rgba(0,0,0,0)';
        tc.shadowBlur = 0;

        // 底色 (乐器颜色)
        tc.fillStyle = this._getInstrumentColor(instrument);
        tc.fillRect(0, 0, bw, bh);

        // 方块纹理
        if (this._noteBlockImg && this._noteBlockImg.complete && this._noteBlockImg.naturalWidth > 0) {
            tc.globalAlpha = 0.4;
            tc.imageSmoothingEnabled = false;
            tc.drawImage(this._noteBlockImg, 0, 0,
                this._noteBlockImg.naturalWidth, this._noteBlockImg.naturalHeight,
                0, 0, bw, bh);
            tc.globalAlpha = 1;
        }

        // 乐器图标 (自定义音色/图标缺失时用纯色方块)
        var instImg = this._instrumentImages[instrument];
        if (bw > 14) {
            var iconSize = noteIconSize(noteDisplayCfg.iconSize, bw);
            var iconF = noteCornerFlags(noteDisplayCfg.iconPos);
            var ix = iconF[0] ? (bw - iconSize - 2) : 2;
            var iy = iconF[1] ? (bh - iconSize - 2) : 2;
            tc.imageSmoothingEnabled = false;
            if (typeof tc.imageSmoothingQuality === 'string') tc.imageSmoothingQuality = 'low';
            if ((typeof instrument === 'number' && instrument >= 20) || !(instImg && instImg.complete && instImg.naturalWidth > 0)) {
                tc.fillStyle = this._getInstrumentColor(instrument);
                tc.fillRect(ix, iy, iconSize, iconSize);
            } else {
                tc.drawImage(instImg, 0, 0, instImg.naturalWidth, instImg.naturalHeight, ix, iy, iconSize, iconSize);
            }
        }

        // 音高标签 (超出 Minecraft 标准音域时标红)
        if (bw > 12) {
            var pitchLabel = pitchClassLabel(pitchKey);
            var labelSize = noteTextSize(noteDisplayCfg.pitchSize, bw);
            var pitchF = noteCornerFlags(noteDisplayCfg.pitchPos);
            var pitchX = pitchF[0] ? (bw - 2) : 2;
            var pitchY = pitchF[1] ? (bh - 2) : 2;
            var outOfRange = pitchKey < MINECRAFT_PITCH_MIN || pitchKey > MINECRAFT_PITCH_MAX;
            var markRange = outOfRange && noteDisplayCfg.markOutOfRange !== false;
            tc.font = 'bold ' + labelSize + 'px "Segoe UI", sans-serif';
            tc.textAlign = pitchF[0] ? 'right' : 'left';
            tc.textBaseline = pitchF[1] ? 'bottom' : 'top';
            if (markRange) {
                tc.strokeStyle = 'rgba(0,0,0,0.8)';
                tc.lineWidth = 2;
                tc.strokeText(pitchLabel, pitchX, pitchY);
            }
            tc.fillStyle = markRange ? '#ff5555' : (noteDisplayCfg.pitchColor || '#ffffff');
            tc.fillText(pitchLabel, pitchX, pitchY);
        }

        // 方块名 (独立开关)
        if (noteBlockEnabled && bw > 18) {
            var blkName = NOTE_BLOCK_NAMES[instrument] || '';
            if (blkName) {
                var blkSize = noteTextSize(noteDisplayCfg.blockSize, bw);
                var blkF = noteCornerFlags(noteDisplayCfg.blockPos);
                var blkX = blkF[0] ? (bw - 2) : 2;
                var blkY = blkF[1] ? (bh - 2) : 2;
                tc.font = blkSize + 'px "Segoe UI", sans-serif';
                tc.textAlign = blkF[0] ? 'right' : 'left';
                tc.textBaseline = blkF[1] ? 'bottom' : 'top';
                tc.fillStyle = noteDisplayCfg.blockColor || 'rgba(255,255,255,0.92)';
                tc.fillText(blkName, blkX, blkY);
            }
        }

        // 音符序号 (独立开关)
        if (noteClicksEnabled && bw > 16) {
            var clkSize = noteTextSize(noteDisplayCfg.indexSize, bw);
            var idF = noteCornerFlags(noteDisplayCfg.indexPos);
            var idxX = idF[0] ? (bw - 2) : 2;
            var idxY = idF[1] ? (bh - 2) : 2;
            tc.font = clkSize + 'px "Segoe UI", sans-serif';
            tc.textAlign = idF[0] ? 'right' : 'left';
            tc.textBaseline = idF[1] ? 'bottom' : 'top';
            tc.fillStyle = noteDisplayCfg.indexColor || 'rgba(255,255,255,0.92)';
            tc.fillText('' + noteBlockClicks(pitchKey), idxX, idxY);
        }

        // 黑色边框
        tc.strokeStyle = 'rgba(0,0,0,0.5)';
        tc.lineWidth = 1;
        tc.strokeRect(0, 0, bw, bh);

        return cv;
    };

    // ============ 极小缩放像素级快速绘制 ============
    // 把 '#rgb' / '#rrggbb' 解析为不透明像素值 (0xAABBGGRR, 小端 RGBA 字节序)
    function fastColorU32(hex, fallback) {
        var s = String(hex || '').trim();
        if (s.charAt(0) === '#') {
            var hh = s.slice(1);
            if (hh.length === 3) {
                hh = hh.charAt(0) + hh.charAt(0) + hh.charAt(1) + hh.charAt(1)
                    + hh.charAt(2) + hh.charAt(2);
            }
            if (hh.length >= 6) {
                var r = parseInt(hh.slice(0, 2), 16);
                var g = parseInt(hh.slice(2, 4), 16);
                var b = parseInt(hh.slice(4, 6), 16);
                if (isFinite(r) && isFinite(g) && isFinite(b)) {
                    return (0xFF000000 | (b << 16) | (g << 8) | r) >>> 0;
                }
            }
        }
        return fallback >>> 0;
    }

    // 往像素缓冲画一个音符块: 1px 深色边框 + 内部乐器色 (对应贴图的纯色块外观)
    // 不透明时直接覆盖; 半透明 (音量透明度) 时与已有像素做 src-over 混合
    function fastPaintNote(buf, W, H, x0, y0, nw, nh, color, border, alpha) {
        if (nw < 1 || nh < 1) return;
        var x1 = x0 + nw;
        var y1 = y0 + nh;
        var cx0 = x0 < 0 ? 0 : x0;
        var cx1 = x1 > W ? W : x1;
        var cy0 = y0 < 0 ? 0 : y0;
        var cy1 = y1 > H ? H : y1;
        if (cx0 >= cx1 || cy0 >= cy1) return;

        if (alpha >= 0.999) {
            for (var y = cy0; y < cy1; y++) {
                var row = y * W;
                var edgeRow = (y === y0 || y === y1 - 1);
                var ix0 = cx0 > x0 ? cx0 : x0 + 1;
                var ix1 = cx1 < x1 ? cx1 : x1 - 1;
                if (edgeRow || ix0 >= ix1) {
                    for (var x = cx0; x < cx1; x++) buf[row + x] = border;
                } else {
                    if (cx0 === x0) buf[row + x0] = border;
                    for (var xi = ix0; xi < ix1; xi++) buf[row + xi] = color;
                    if (cx1 === x1) buf[row + x1 - 1] = border;
                }
            }
            return;
        }

        // 半透明: 预乘 alpha 后与缓冲像素混合 (缓冲内像素本身即预乘存储)
        var a = Math.round(alpha * 255);
        var inv = 255 - a;
        var sr = Math.round((color & 255) * alpha);
        var sg = Math.round(((color >> 8) & 255) * alpha);
        var sb = Math.round(((color >> 16) & 255) * alpha);
        var br = Math.round((border & 255) * alpha);
        var bg = Math.round(((border >> 8) & 255) * alpha);
        var bb = Math.round(((border >> 16) & 255) * alpha);
        for (var ay = cy0; ay < cy1; ay++) {
            var arow = ay * W;
            var aEdgeRow = (ay === y0 || ay === y1 - 1);
            var aix0 = cx0 > x0 ? cx0 : x0 + 1;
            var aix1 = cx1 < x1 ? cx1 : x1 - 1;
            for (var ax = cx0; ax < cx1; ax++) {
                var idx = arow + ax;
                var isBorder = aEdgeRow || ax < aix0 || ax >= aix1;
                var psr = isBorder ? br : sr;
                var psg = isBorder ? bg : sg;
                var psb = isBorder ? bb : sb;
                var dst = buf[idx];
                if (dst === 0) {
                    buf[idx] = ((a << 24) | (psb << 16) | (psg << 8) | psr) >>> 0;
                    continue;
                }
                var da = dst >>> 24;
                var na = a + ((da * inv) / 255 | 0);
                if (na > 255) na = 255;
                var nr = psr + (((dst & 255) * inv) / 255 | 0);
                var ng = psg + ((((dst >> 8) & 255) * inv) / 255 | 0);
                var nb = psb + ((((dst >> 16) & 255) * inv) / 255 | 0);
                if (nr > 255) nr = 255;
                if (ng > 255) ng = 255;
                if (nb > 255) nb = 255;
                buf[idx] = ((na << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
            }
        }
    }

    PianoRoll.prototype._drawNotes = function() {
        var ctx = this.ctx;
        var w = this.displayWidth;
        var h = this.displayHeight;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var originX = this._editOriginX();
        var cellW = cfg.cellW * this._zoomX();
        var cellH = cfg.cellH * this._zoomY();
        // 音符间隔 (左右内边距, 单位 px; 0-16)
        var notePad = Math.max(0, Math.min(16, this.notePadding || 0));
        var drawW = Math.max(2, cellW - notePad * 2);
        var now = performance.now();

        // 拖动预览状态: 选中音符跟随鼠标渲染 (浮点平滑) + 目标格描边 (吸附格)
        // 注意: 只要正在拖动就渲染预览 (即使尚未跨格, 音符也应平滑跟随鼠标)
        var dragActive = !!(this._dragPreview && this._isDraggingNote);
        var dragDeltaTick = 0, dragDeltaLayer = 0;
        if (dragActive) {
            dragDeltaTick = this._dragPreview.previewTick - this._dragPreview.baseTick;
            dragDeltaLayer = this._dragPreview.previewLayer - this._dragPreview.baseLayer;
        }

        // 检查哪些音符正在动画中 (无动画时完全不建表)
        var animIds = null;
        if (this._noteAnims.length) {
            animIds = {};
            for (var ai = 0; ai < this._noteAnims.length; ai++) {
                animIds[this._noteAnims[ai].id] = true;
            }
        }

        var animNoteSet = null;
        var animScale = 1;
        if (this._isAnimating || this._animHoldAtEnd) {
            animScale = this._getAnimationScale();
            if (this._animNoteIds) {
                animNoteSet = {};
                for (var an = 0; an < this._animNoteIds.length; an++) {
                    animNoteSet[this._animNoteIds[an]] = true;
                }
            }
        }

        // DOM 状态每帧只读一次 (旧实现逐音符读取 classList)
        var topClip = document.body.classList.contains('bg-active') ? 0 : cfg.timelineHeight;
        // 信息栏透明时, 音符渲染范围延伸到屏幕左边缘
        var leftClip = this.trackPanelAlpha < 0.999 ? 0 : pw;

        if (this._noteIndexDirty) this._rebuildNoteIndex();
        var tickStart = Math.max(0, Math.floor((this.scrollX - pw + leftClip) / cellW));
        var tickEnd = Math.ceil((this.scrollX + w - pw) / cellW);

        // 音符贴图缓存: 签名失效即整体重建; 单帧新建数量设上限, 缩放过程中不爆帧
        // 尺寸量化到整像素, 连续缩放 (双指) 时不会每个亚像素变化都重建整表
        var tileW = Math.max(2, Math.round(drawW));
        var tileH = Math.max(2, Math.round(cellH));
        var tileSig = this._noteTileSignature(tileW, tileH);
        var tiles = this._noteTileCache;
        if (!tiles || tileSig !== this._noteTileSig) {
            tiles = this._noteTileCache = new Map();
            this._noteTileSig = tileSig;
            this._tileBuildPasses = 0;
        }
        // 单帧贴图预算: 建一张贴图要新开离屏 canvas 并烘焙文字/图标, 数十张就够卡住一帧.
        // 打开十万级工程首次进入普通缩放时, 需要几十到上百张; 分多帧补齐, 缺贴图的音符
        // 先按矢量绘制兜底, 画面始终正确, 只是清晰度逐帧到位.
        var tileBudget = 24;
        var tileMissed = false;
        var hasText = Math.max(0, tileW - 2) > 12;
        // 贴图按设备像素 1:1 贴回主画布: 位置吸附到设备像素网格, 尺寸取贴图自身设备尺寸换算,
        // 关闭插值; 否则浮点 drawW/scrollX 会让每个音符被重采样一次, 烘焙好的文字标签发糊
        var tileDpr = this._renderScale > 0 ? this._renderScale : 1;
        var invTileDpr = tileDpr > 0 ? 1 / tileDpr : 1;
        var prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;

        // 层 → 屏幕 Y 的帧内缓存 (避免逐音符重建行布局签名)
        var frameStamp = ++this._frameSeq;
        var trackCount = this.trackCount | 0;
        var layerYs = this._layerYCache;
        var layerStamps = this._layerYStamp;
        if (!layerYs || !layerStamps || layerYs.length < trackCount) {
            var cap = trackCount + 8;
            layerYs = this._layerYCache = new Float64Array(cap);
            layerStamps = this._layerYStamp = new Int32Array(cap);
        }

        // 极小缩放 (音符 ≤ 8px、无文字与图标) 且可见音符很多时, 逐音符 drawImage 的提交开销
        // 会成为 CPU 瓶颈 (此时 GPU 反而闲置): 改为写入 1× 像素缓冲再整帧贴回, 一帧只需一次
        // putImageData + drawImage。可见音符少或正在拖动/动画时仍走贴图路径, 保持原有外观。
        var usePixelFast = !hasText && tileW <= 8 && !dragActive && !animIds && !animNoteSet;
        var fastBuf = null, fastImg = null, fastW = 0, fastH = 0, fastCtxOff = null;
        if (usePixelFast) {
            var visNoteCount = 0;
            for (var vt = tickStart; vt <= tickEnd; vt++) {
                var vbk = this._notesByTick[vt];
                if (vbk) {
                    visNoteCount += vbk.length;
                    if (visNoteCount >= 1500) break;
                }
            }
            if (visNoteCount < 1500) usePixelFast = false;
        }
        if (usePixelFast) {
            fastW = Math.max(1, Math.round(w));
            fastH = Math.max(1, Math.round(h));
            if (!this._noteFastCanvas) this._noteFastCanvas = document.createElement('canvas');
            if (this._noteFastW !== fastW || this._noteFastH !== fastH || !this._noteFastBuf) {
                this._noteFastCanvas.width = fastW;
                this._noteFastCanvas.height = fastH;
                this._noteFastCtx = this._noteFastCanvas.getContext('2d');
                this._noteFastImage = this._noteFastCtx.createImageData(fastW, fastH);
                this._noteFastBuf = new Uint32Array(this._noteFastImage.data.buffer);
                this._noteFastW = fastW;
                this._noteFastH = fastH;
                this._noteFastDirty = null;
            }
            fastBuf = this._noteFastBuf;
            fastImg = this._noteFastImage;
            fastCtxOff = this._noteFastCtx;
            // 只清上一帧真正画过的区域, 避免每帧清空并上传整张画布 (4K 下约 33MB)
            var prevDirty = this._noteFastDirty;
            if (prevDirty) {
                for (var py = prevDirty.y0; py < prevDirty.y1; py++) {
                    fastBuf.fill(0, py * fastW + prevDirty.x0, py * fastW + prevDirty.x1);
                }
            }
        }
        var fastColors = usePixelFast ? {} : null;
        var fastHiRects = null;
        var fastDirtyX0 = fastW, fastDirtyY0 = fastH, fastDirtyX1 = 0, fastDirtyY1 = 0;

        var selRects = null;
        // 贴图绘制依赖全局透明度, 进入时归位避免继承上一层的残留状态
        ctx.globalAlpha = 1;

        for (var tick = tickStart; tick <= tickEnd; tick++) {
            var bucket = this._notesByTick[tick];
            if (!bucket) continue;
            for (var bi = 0; bi < bucket.length; bi++) {
                var note = this.notes[bucket[bi]];
                if (!note) continue;
                if (animIds && animIds[note.id]) continue;

                var isSelected = !!this.selectedNotes[note.id];

                // 拖动预览: 选中音符按浮点预览位置渲染
                var drawTick = note.tick, drawLayer = note.layer;
                if (dragActive && isSelected) {
                    var dragStart = this._dragNoteStart[note.id];
                    if (dragStart) {
                        drawTick = Math.max(0, dragStart.tick + dragDeltaTick);
                        drawLayer = Math.max(0, Math.min(this.trackCount - 1, dragStart.layer + dragDeltaLayer));
                    }
                }

                var nx = drawTick * cellW - this.scrollX + originX;
                var ny;
                if (drawLayer >= 0 && drawLayer < trackCount && (drawLayer | 0) === drawLayer) {
                    if (layerStamps[drawLayer] !== frameStamp) {
                        layerYs[drawLayer] = this._layerToScreen(drawLayer);
                        layerStamps[drawLayer] = frameStamp;
                    }
                    ny = layerYs[drawLayer];
                } else {
                    ny = this._layerToScreen(drawLayer);
                }

                if (nx + cellW < leftClip || nx > w || ny + cellH < topClip || ny > h) continue;

                var drawX = nx + notePad;
                var inst = (typeof note.instrument === 'number') ? note.instrument : 0;
                var pitchKey = (typeof note.key === 'number' && note.key >= 0) ? note.key : note.layer;

                var highlightAlpha = 0;
                var hlStart = this._playHighlights.get(note.id);
                if (hlStart !== undefined) {
                    var progress = Math.min(1, Math.max(0, (now - hlStart) / (this._animDuration || 1000)));
                    highlightAlpha = (1 - progress) * 0.72;
                }

                // 像素级快速路径: 直接写入像素缓冲, 每音符零 Canvas 调用
                if (usePixelFast) {
                    var fpx = Math.round(drawX);
                    var fpy = Math.round(ny);
                    var fc = fastColors[inst];
                    if (!fc) {
                        var bodyU32 = fastColorU32(this._getInstrumentColor(inst), 0xFFFFCC00);
                        var fbr = bodyU32 & 255;
                        var fbg = (bodyU32 >> 8) & 255;
                        var fbb = (bodyU32 >> 16) & 255;
                        fc = fastColors[inst] = {
                            color: bodyU32,
                            border: (0xFF000000 | ((fbb >> 1) << 16) | ((fbg >> 1) << 8) | (fbr >> 1)) >>> 0
                        };
                    }
                    var fAlpha = this.volumeOpacityEnabled ? this._velocityToOpacity(note.velocity) : 1;
                    fastPaintNote(fastBuf, fastW, fastH, fpx, fpy, tileW, tileH,
                        fc.color, fc.border, fAlpha);
                    // 记录本帧实际绘制范围, 帧末只上传这一块
                    if (fpx < fastDirtyX0) fastDirtyX0 = fpx;
                    if (fpy < fastDirtyY0) fastDirtyY0 = fpy;
                    if (fpx + tileW > fastDirtyX1) fastDirtyX1 = fpx + tileW;
                    if (fpy + tileH > fastDirtyY1) fastDirtyY1 = fpy + tileH;
                    if (highlightAlpha > 0) {
                        if (!fastHiRects) fastHiRects = [];
                        fastHiRects.push(fpx + 1, fpy + 1,
                            Math.max(0, tileW - 2), Math.max(0, tileH - 2), highlightAlpha);
                    }
                    if (isSelected) {
                        if (!selRects) selRects = [];
                        selRects.push(drawX, ny, drawW, cellH);
                    }
                    continue;
                }

                // 压缩动画中的音符会缩放, 数量极少, 走逐音符矢量路径
                if (animNoteSet && animNoteSet[note.id]) {
                    this._drawNoteBlock(ctx, drawX, ny, drawW, cellH,
                        this._getInstrumentColor(inst), isSelected, pitchClassLabel(pitchKey),
                        note, animScale, highlightAlpha);
                    continue;
                }

                // 低倍缩放下文字/图标都不画, 贴图只取决于乐器, 缓存规模与音符数无关
                var tileKey = hasText ? (inst * 1000 + pitchKey + 1) : -(inst + 1);
                var tile = tiles.get(tileKey);
                if (!tile && tileBudget > 0) {
                    tile = this._createNoteTile(inst, pitchKey, tileW, tileH);
                    tileBudget--;
                    tiles.set(tileKey, tile);
                    if (tiles.size > 768) {
                        tiles.clear();
                        tiles.set(tileKey, tile);
                    }
                }

                if (!tile) {
                    // 贴图预算用完 (缩放/DPI 刚变化): 本帧退回矢量绘制, 保证画面正确
                    tileMissed = true;
                    this._drawNoteBlock(ctx, drawX, ny, drawW, cellH,
                        this._getInstrumentColor(inst), isSelected, pitchClassLabel(pitchKey),
                        note, 1, highlightAlpha);
                    continue;
                }

                var velAlpha = this.volumeOpacityEnabled ? this._velocityToOpacity(note.velocity) : 1;
                // 贴图 1:1 贴回: 目标位置吸附到设备像素, 目标尺寸 = 贴图设备宽高 / DPR
                var snapX = Math.round(drawX * tileDpr) * invTileDpr;
                var snapY = Math.round(ny * tileDpr) * invTileDpr;
                var tileCssW = tile.width * invTileDpr;
                var tileCssH = tile.height * invTileDpr;
                if (velAlpha < 1) ctx.globalAlpha = velAlpha;
                ctx.drawImage(tile, snapX, snapY, tileCssW, tileCssH);
                if (velAlpha < 1) ctx.globalAlpha = 1;

                if (highlightAlpha > 0) {
                    ctx.globalAlpha = highlightAlpha;
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(drawX + 1, ny + 1, Math.max(0, drawW - 2), Math.max(0, cellH - 2));
                    ctx.globalAlpha = 1;
                }

                if (isSelected) {
                    if (!selRects) selRects = [];
                    selRects.push(drawX, ny, drawW, cellH);
                }
            }
        }

        // 像素快速路径: 只把本帧画过的区域贴回主画布, 再叠播放高亮
        if (usePixelFast) {
            var dx0 = Math.max(0, fastDirtyX0);
            var dy0 = Math.max(0, fastDirtyY0);
            var dx1 = Math.min(fastW, fastDirtyX1);
            var dy1 = Math.min(fastH, fastDirtyY1);
            if (dx1 > dx0 && dy1 > dy0) {
                var dw = dx1 - dx0;
                var dh = dy1 - dy0;
                fastCtxOff.putImageData(fastImg, 0, 0, dx0, dy0, dw, dh);
                ctx.drawImage(this._noteFastCanvas, dx0, dy0, dw, dh, dx0, dy0, dw, dh);
                this._noteFastDirty = { x0: dx0, y0: dy0, x1: dx1, y1: dy1 };
            } else {
                this._noteFastDirty = null;
            }
            if (fastHiRects) {
                ctx.fillStyle = '#ffffff';
                for (var hi = 0; hi < fastHiRects.length; hi += 5) {
                    ctx.globalAlpha = fastHiRects[hi + 4];
                    ctx.fillRect(fastHiRects[hi], fastHiRects[hi + 1],
                        fastHiRects[hi + 2], fastHiRects[hi + 3]);
                }
                ctx.globalAlpha = 1;
            }
        }

        ctx.imageSmoothingEnabled = prevSmooth;

        // 本帧贴图预算耗尽: 排下一帧继续烘焙, 让清晰度逐帧补齐而不是一帧建完卡住
        // 连续补建轮数设上限, 防止贴图表反复被清空时无限续帧 (届时矢量兜底已够看)
        if (tileMissed && tileBudget === 0) {
            var tilePasses = (this._tileBuildPasses || 0) + 1;
            this._tileBuildPasses = tilePasses;
            if (tilePasses <= 48) this.requestRender();
        } else {
            this._tileBuildPasses = 0;
        }

        // 选中框统一描边 (一次样式设置代替逐音符 save/restore)
        if (selRects) {
            ctx.save();
            ctx.strokeStyle = cfg.selectionBorder;
            ctx.lineWidth = 2;
            for (var si = 0; si < selRects.length; si += 4) {
                ctx.strokeRect(selRects[si], selRects[si + 1], selRects[si + 2], selRects[si + 3]);
            }
            ctx.restore();
        }

        // 拖动预览: 描边显示所有选中音符的吸附目标格 (松手后会落在的格子)
        if (dragActive) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 2;
            if (ctx.setLineDash) ctx.setLineDash([4, 3]);
            var pv2 = this._dragPreview;
            var tDeltaTick = pv2.targetTick - pv2.baseTick;
            var tDeltaLayer = pv2.targetLayer - pv2.baseLayer;
            var dragIds = Object.keys(this.selectedNotes);
            for (var di = 0; di < dragIds.length; di++) {
                var ds = this._dragNoteStart[dragIds[di]];
                if (!ds) continue;
                var dt = Math.max(0, ds.tick + tDeltaTick);
                var dl = Math.max(0, Math.min(this.trackCount - 1, ds.layer + tDeltaLayer));
                var tx = dt * cellW - this.scrollX + originX;
                var ty = this._layerToScreen(dl);
                if (tx + cellW < leftClip || tx > w || ty + cellH < topClip || ty > h) continue;
                ctx.strokeRect(tx + 1, ty + 1, cellW - 2, cellH - 2);
            }
            ctx.restore();
        }
    };

    // 绘制动画中的音符 (放置/删除效果) - 使用 ease-out 缓动保证丝滑
    PianoRoll.prototype._drawAnimatedNotes = function() {
        var ctx = this.ctx;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var cellW = cfg.cellW * this._zoomX();
        var cellH = cfg.cellH * this._zoomY();

        // 缓动函数：cubic ease-out -> 1 - (1-t)^3
        function easeOutCubic(t) {
            return 1 - Math.pow(1 - t, 3);
        }
        // 弹性回弹：用于放置动画末段轻微软回弹
        function easeOutBack(t) {
            var c1 = 1.70158;
            var c3 = c1 + 1;
            return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        }

        for (var i = 0; i < this._noteAnims.length; i++) {
            var anim = this._noteAnims[i];
            var rawProgress = Math.min(1, Math.max(0, (performance.now() - anim.startTime) / anim.duration));
            var nx = this._tickToScreen(anim.tick);
            var ny = this._layerToScreen(anim.layer);

            // 信息栏透明时, 动画音符同样延伸到屏幕左边缘
            var animLeftClip = this.trackPanelAlpha < 0.999 ? 0 : pw;
            // 垂直裁剪: 背景模式时延伸到画布顶部, 非背景模式时裁剪到时间栏
            var animTopClip = document.body.classList.contains('bg-active') ? 0 : cfg.timelineHeight;
            if (nx + cellW < animLeftClip || ny + cellH < animTopClip) continue;

            if (anim.type === 'delete-flash') {
                var dfEased = easeOutCubic(rawProgress);
                var dfAlpha = (1.0 - dfEased) * 0.6;
                ctx.save();
                ctx.globalAlpha = dfAlpha;
                ctx.fillStyle = '#e94560';
                ctx.fillRect(nx, ny, cellW, cellH);
                ctx.restore();
                continue;
            }

            var color = this._getInstrumentColor(anim.instrument);
            var animKey = (typeof anim.key === 'number' && anim.key >= 0) ? anim.key : anim.layer;
            var pitchLabel = pitchClassLabel(animKey);

            if (anim.type === 'place') {
                // 放置: 0.3 -> 1.08 (ease-out-back 末段轻微回弹) -> 1.0
                // 用两段：先放大到 1.08, 再回落到 1.0
                var pEased = easeOutBack(rawProgress);
                var pScale = 0.3 + 0.78 * pEased;
                // 末段补正
                if (rawProgress > 0.75) {
                    pScale = 1.0 - 0.05 * (1 - easeOutCubic((rawProgress - 0.75) / 0.25));
                }
                var pAlpha = easeOutCubic(rawProgress);
                this._drawNoteBlockAnim(ctx, nx, ny, cellW, cellH, color, pitchLabel, anim, pScale, pAlpha, false, animKey);
            } else if (anim.type === 'delete') {
                // 删除: 1.0 -> 1.25 (ease-out) + alpha 1.0 -> 0 (ease-in)
                var dEased = easeOutCubic(rawProgress);
                var dScale = 1.0 + 0.25 * dEased;
                var dAlpha = 1.0 - dEased;
                this._drawNoteBlockAnim(ctx, nx, ny, cellW, cellH, color, pitchLabel, anim, dScale, dAlpha, true, animKey);
            }
        }
    };

    // 绘制动画中的音符块
    PianoRoll.prototype._drawNoteBlockAnim = function(ctx, x, y, w, h, color, pitchLabel, anim, scale, alpha, isDelete, pitchKey) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.globalAlpha = alpha;
        var cx = x + w / 2, cy = y + h / 2;
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        ctx.translate(-cx, -cy);

        var pad = 1;
        var bx = x + pad, by = y + pad;
        var bw = w - pad * 2, bh = h - pad * 2;

        // 底色
        ctx.fillStyle = color;
        ctx.fillRect(bx, by, bw, bh);

        // 纹理 (简化绘制, 避免 multiply 在低端设备上过于昂贵)
        if (this._noteBlockImg && this._noteBlockImg.complete && this._noteBlockImg.naturalWidth > 0) {
            ctx.globalAlpha = alpha * 0.4;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(this._noteBlockImg, 0, 0,
                this._noteBlockImg.naturalWidth, this._noteBlockImg.naturalHeight,
                bx, by, bw, bh);
        }

        // 音高标签左上角
        ctx.globalAlpha = alpha;
        if (bw > 12) {
            var labelSize = Math.max(7, Math.min(bw * 0.35, 11));
            // 超出 Minecraft 标准音域 (33-57) 时, 文字显示为红色 (移除 shadow, 改用深色描边模拟可读性)
            var outOfRange = (typeof pitchKey === 'number') && (pitchKey < MINECRAFT_PITCH_MIN || pitchKey > MINECRAFT_PITCH_MAX);
            ctx.font = 'bold ' + labelSize + 'px "Segoe UI", sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            if (outOfRange) {
                // 深色描边代替 shadow (性能远优于 shadowBlur)
                ctx.strokeStyle = 'rgba(0,0,0,0.8)';
                ctx.lineWidth = 2;
                ctx.strokeText(pitchLabel, bx + 2, by + 2);
                ctx.fillStyle = '#ff5555';
            } else {
                ctx.fillStyle = '#ffffff';
            }
            ctx.fillText(pitchLabel, bx + 2, by + 2);
        }

        // 边框
        if (isDelete) {
            ctx.strokeStyle = 'rgba(233,69,96,' + alpha + ')';
            ctx.lineWidth = 2;
        } else {
            ctx.strokeStyle = 'rgba(0,0,0,' + (alpha * 0.5) + ')';
            ctx.lineWidth = 1;
        }
        ctx.strokeRect(bx, by, bw, bh);

        ctx.restore();
    };

    // 静音/独奏轨道叠加半透明黑色蒙版
    PianoRoll.prototype._drawMutedOverlays = function() {
        var ctx = this.ctx;
        var w = this.displayWidth;
        var h = this.displayHeight;
        var cfg = this._cfg;
        var pw = this._currentPanelWidth;
        var cellH = cfg.cellH * this._zoomY();

        var layerStart = Math.floor(this.scrollY / cellH);
        var layerEnd = Math.ceil((this.scrollY + h - cfg.timelineHeight) / cellH);

        // Check if any track is soloed
        var hasSolo = false;
        for (var layer = 0; layer < this.trackCount; layer++) {
            var ti = this.getTrackInfo(layer);
            if (ti && ti.solo) { hasSolo = true; break; }
        }

        for (var layer = Math.max(0, layerStart); layer <= Math.min(this.trackCount - 1, layerEnd); layer++) {
            var trackInfo = this.getTrackInfo(layer);
            if (!trackInfo) continue;

            var shouldMute = false;
            if (hasSolo) {
                // Solo mode: mute all non-soloed tracks
                shouldMute = !trackInfo.solo;
            } else {
                // Normal mode: mute only muted tracks
                shouldMute = trackInfo.muted;
            }

            if (!shouldMute) continue;

            var y = this._layerToScreen(layer);
            if (y + cellH < cfg.timelineHeight || y > h) continue;

            ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
            ctx.fillRect(pw, y, w - pw, cellH);
        }
    };

    // 绘制 2D 音符盒 (填充整个网格单元)
    PianoRoll.prototype._drawNoteBlock = function(ctx, x, y, w, h, color, isSelected, pitchLabel, note, scale, highlightAlpha) {
        var cfg = this._cfg;
        var cx = x + w / 2, cy = y + h / 2;

        ctx.save();
        // 音符块整体不绘制任何阴影 (底色/纹理/图标), 避免继承外部绘制状态
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        if (scale !== 1) {
            ctx.translate(cx, cy);
            ctx.scale(scale, scale);
            ctx.translate(-cx, -cy);
        }

        // 音量透明度 (音符不受背景透明度影响, 仅由音量决定)
        var velAlpha = this._velocityToOpacity(note.velocity);
        if (velAlpha < 1) ctx.globalAlpha = velAlpha;

        // 音符盒填充整个网格单元 (留1px边距防止重叠)
        var pad = 1;
        var bx = x + pad, by = y + pad;
        var bw = w - pad * 2, bh = h - pad * 2;

        // 底色 (乐器颜色)
        ctx.fillStyle = color;
        ctx.fillRect(bx, by, bw, bh);

        // 叠加 note block sprite 纹理 (仅一次绘制, 避免 multiply 操作在低端设备上过于昂贵)
        if (this._noteBlockImg && this._noteBlockImg.complete && this._noteBlockImg.naturalWidth > 0) {
            ctx.save();
            ctx.globalAlpha = 0.4;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(this._noteBlockImg, 0, 0,
                this._noteBlockImg.naturalWidth, this._noteBlockImg.naturalHeight,
                bx, by, bw, bh);
            ctx.restore();
        }

        // 乐器图标: 就近采样缩放 (不插值), 并显式清除阴影避免继承外部绘制状态
        var instImg = this._instrumentImages[note.instrument];
        if (bw > 14) {
            var iconSize = noteIconSize(noteDisplayCfg.iconSize, bw);
            var iconF = noteCornerFlags(noteDisplayCfg.iconPos);
            var ix = iconF[0] ? (bx + bw - iconSize - 2) : (bx + 2);
            var iy = iconF[1] ? (by + bh - iconSize - 2) : (by + 2);
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0)';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
            ctx.imageSmoothingEnabled = false;
            if (typeof ctx.imageSmoothingQuality === 'string') ctx.imageSmoothingQuality = 'low';
            if ((typeof note.instrument === 'number' && note.instrument >= 20) || !(instImg && instImg.complete && instImg.naturalWidth > 0)) {
                // 自定义音色 / 图标缺失: 纯色方块
                ctx.fillStyle = this._getInstrumentColor(note.instrument);
                ctx.fillRect(ix, iy, iconSize, iconSize);
            } else {
                ctx.drawImage(instImg, 0, 0, instImg.naturalWidth, instImg.naturalHeight, ix, iy, iconSize, iconSize);
            }
            ctx.restore();
        }

        // 音高标签 (位置/字号/颜色可配置)
        if (bw > 12) {
            var labelSize = noteTextSize(noteDisplayCfg.pitchSize, bw);
            var pitchF = noteCornerFlags(noteDisplayCfg.pitchPos);
            var pitchX = pitchF[0] ? (bx + bw - 2) : (bx + 2);
            var pitchY = pitchF[1] ? (by + bh - 2) : (by + 2);
            // 超出 Minecraft 标准音域 (33-57) 时标红 (可在设置中关闭)
            var pitchKeyNum = (typeof note.key === 'number') ? note.key : note.layer;
            var outOfRange = pitchKeyNum < MINECRAFT_PITCH_MIN || pitchKeyNum > MINECRAFT_PITCH_MAX;
            var markRange = outOfRange && noteDisplayCfg.markOutOfRange !== false;
            ctx.font = 'bold ' + labelSize + 'px "Segoe UI", sans-serif';
            ctx.textAlign = pitchF[0] ? 'right' : 'left';
            ctx.textBaseline = pitchF[1] ? 'bottom' : 'top';
            if (markRange) {
                ctx.strokeStyle = 'rgba(0,0,0,0.8)';
                ctx.lineWidth = 2;
                ctx.strokeText(pitchLabel, pitchX, pitchY);
            }
            ctx.fillStyle = markRange ? '#ff5555' : (noteDisplayCfg.pitchColor || '#ffffff');
            ctx.fillText(pitchLabel, pitchX, pitchY);
        }

        // 方块名 — 独立开关, 字号/颜色/位置可配置
        if (noteBlockEnabled && bw > 18) {
            var blkName = NOTE_BLOCK_NAMES[note.instrument] || '';
            if (blkName) {
                var blkSize = noteTextSize(noteDisplayCfg.blockSize, bw);
                var blkF = noteCornerFlags(noteDisplayCfg.blockPos);
                var blkX = blkF[0] ? (bx + bw - 2) : (bx + 2);
                var blkY = blkF[1] ? (by + bh - 2) : (by + 2);
                ctx.font = blkSize + 'px "Segoe UI", sans-serif';
                ctx.textAlign = blkF[0] ? 'right' : 'left';
                ctx.textBaseline = blkF[1] ? 'bottom' : 'top';
                ctx.fillStyle = noteDisplayCfg.blockColor || 'rgba(255,255,255,0.92)';
                ctx.fillText(blkName, blkX, blkY);
            }
        }

        // 音符序号 (原「点击次数」) — 独立开关, 字号/颜色/位置可配置
        if (noteClicksEnabled && bw > 16) {
            var clickText = '' + noteBlockClicks(pitchKeyNum);
            var clkSize = noteTextSize(noteDisplayCfg.indexSize, bw);
            var idF = noteCornerFlags(noteDisplayCfg.indexPos);
            var idxX = idF[0] ? (bx + bw - 2) : (bx + 2);
            var idxY = idF[1] ? (by + bh - 2) : (by + 2);
            ctx.font = clkSize + 'px "Segoe UI", sans-serif';
            ctx.textAlign = idF[0] ? 'right' : 'left';
            ctx.textBaseline = idF[1] ? 'bottom' : 'top';
            ctx.fillStyle = noteDisplayCfg.indexColor || 'rgba(255,255,255,0.92)';
            ctx.fillText(clickText, idxX, idxY);
        }

        // 播放高亮：白色叠加, 快速淡入淡出
        // 注意: 「高亮跟随音色颜色」只作用于左侧音轨信息栏的光带, 音符本身保持原有白色
        if (highlightAlpha > 0) {
            ctx.save();
            ctx.globalAlpha = highlightAlpha;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(bx, by, bw, bh);
            ctx.restore();
        }

        // 黑色边框
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bw, bh);

        // 选中高亮
        if (isSelected) {
            ctx.strokeStyle = cfg.selectionBorder;
            ctx.lineWidth = 2;
            ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
        }

        ctx.restore();
    };

    // 绘制圆角矩形路径
    PianoRoll.prototype._roundRect = function(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
    };

    // 四角独立圆角的矩形路径 (下拉按钮展开时, 与菜单相接的一侧变直角)
    PianoRoll.prototype._roundRectCorners = function(ctx, x, y, w, h, tl, tr, br, bl) {
        var m = Math.min(w, h) / 2;
        tl = Math.max(0, Math.min(tl, m));
        tr = Math.max(0, Math.min(tr, m));
        br = Math.max(0, Math.min(br, m));
        bl = Math.max(0, Math.min(bl, m));
        ctx.beginPath();
        ctx.moveTo(x + tl, y);
        ctx.lineTo(x + w - tr, y);
        if (tr) ctx.arcTo(x + w, y, x + w, y + tr, tr);
        ctx.lineTo(x + w, y + h - br);
        if (br) ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
        ctx.lineTo(x + bl, y + h);
        if (bl) ctx.arcTo(x, y + h, x, y + h - bl, bl);
        ctx.lineTo(x, y + tl);
        if (tl) ctx.arcTo(x, y, x + tl, y, tl);
        ctx.closePath();
    };

    // 「添加」下拉按钮的屏幕矩形 (CSS px), 供 HTML 下拉层精确贴合
    PianoRoll.prototype.getAddEntryAnchorRect = function() {
        if (!this.canvas || !this._addEntryBtnRect) return null;
        var cr = this.canvas.getBoundingClientRect();
        var b = this._addEntryBtnRect;
        return {
            left: cr.left + b.x,
            top: cr.top + b.y,
            width: b.w,
            height: b.h,
            bottom: cr.top + b.y + b.h,
            right: cr.left + b.x + b.w
        };
    };

    // 「添加」下拉按钮是否处于展开状态 (供外部关闭/重绘判断)
    PianoRoll.prototype.isAddEntryMenuOpen = function() {
        return !!this._addEntryMenuOpen;
    };

    // 框选音符
    PianoRoll.prototype._selectNotesInRect = function(rect) {
        this.selectedNotes = {};
        if (!rect) return [];
        var sx = Math.min(rect.x1, rect.x2), ex = Math.max(rect.x1, rect.x2);
        var sy = Math.min(rect.y1, rect.y2), ey = Math.max(rect.y1, rect.y2);
        var cfg = this._cfg;
        var cellW = cfg.cellW * this._zoomX(), cellH = cfg.cellH * this._zoomY();
        for (var i = 0; i < this.notes.length; i++) {
            var note = this.notes[i];
            var nx = this._tickToScreen(note.tick), ny = this._layerBaseY(note.layer);
            if (nx + cellW >= sx && nx <= ex && ny + cellH >= sy && ny <= ey) {
                this.selectedNotes[note.id] = true;
            }
        }
        return Object.keys(this.selectedNotes);
    };

    // 切换音调标签八度数字显示 (主界面设置项同步)
    PianoRoll.prototype.setOctaveLabelSetting = function(enabled) {
        octaveLabelEnabled = !!enabled;
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 切换音符上额外信息显示 (点击次数 / 方块名, 两个独立开关, 主界面设置项同步)
    PianoRoll.prototype.setNoteExtraEnabled = function(clicksEnabled, blockEnabled) {
        noteClicksEnabled = !!clicksEnabled;
        noteBlockEnabled = !!blockEnabled;
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 应用音符显示配置 (图标/文字尺寸、位置、颜色) 并持久化
    PianoRoll.prototype.setNoteDisplayConfig = function(partial) {
        if (!partial) return;
        var textureChanged = partial.texture !== undefined && partial.texture !== noteDisplayCfg.texture;
        for (var k in noteDisplayCfg) {
            if (partial[k] !== undefined && partial[k] !== null) noteDisplayCfg[k] = partial[k];
        }
        if (textureChanged) this._applyNoteTexture(noteDisplayCfg.texture);
        this._noteTileCache = null;   // 外观设置变化, 贴图整体失效
        try {
            localStorage.setItem('noteblock.note_display', JSON.stringify(noteDisplayCfg));
        } catch (e) {}
        this._fullRedrawNeeded = true;
        this.render();
    };

    // 切换音符块纹理贴图 (只换引用, 贴图已在构造时预加载)
    PianoRoll.prototype._applyNoteTexture = function(name) {
        var imgs = this._noteBlockImgs;
        this._noteBlockImg = (imgs && imgs[name]) || null;
    };

    // 供设置界面读取当前配置 (副本)
    PianoRoll.prototype.getNoteDisplayConfig = function() {
        var out = {};
        for (var k in noteDisplayCfg) out[k] = noteDisplayCfg[k];
        return out;
    };

    // 导出
    window.PianoRoll = PianoRoll;
    window.NOTE_COLORS = INSTRUMENT_COLORS;
    window.PITCH_LABELS = PITCH_LABELS;
})();
