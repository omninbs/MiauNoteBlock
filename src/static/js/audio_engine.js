/**
 * MiauNoteBlock 音频引擎 - 基于 Minecraft Java 版音符盒播放逻辑
 * 参考 Note Block Studio 源码 (dat_instrument, dat_pitch, audio_sound_add)
 */

// NBS 乐器 -> Minecraft 音符盒声音 -> OGG 文件名
// 参考 NoteBlockStudio dat_instrument.gml
var NBS_INSTRUMENT_TO_SOUND = {
    0:  'harp',              // Harp/Piano -> minecraft:block.note_block.harp
    1:  'dbass',             // Double Bass -> minecraft:block.note_block.bass
    2:  'bdrum',             // Bass Drum -> minecraft:block.note_block.basedrum
    3:  'sdrum',             // Snare Drum -> minecraft:block.note_block.snare
    4:  'click',             // Click/Hi-hat -> minecraft:block.note_block.hat
    5:  'guitar',            // Guitar -> minecraft:block.note_block.guitar
    6:  'flute',             // Flute -> minecraft:block.note_block.flute
    7:  'bell',              // Bell/Glockenspiel -> minecraft:block.note_block.bell
    8:  'icechime',          // Chime/Ice -> minecraft:block.note_block.chime
    9:  'xylobone',          // Xylophone -> minecraft:block.note_block.xylophone
    10: 'iron_xylophone',    // Iron Xylophone -> minecraft:block.note_block.iron_xylophone
    11: 'cow_bell',          // Cow Bell -> minecraft:block.note_block.cow_bell
    12: 'didgeridoo',        // Didgeridoo -> minecraft:block.note_block.didgeridoo
    13: 'bit',               // Bit/Square -> minecraft:block.note_block.bit
    14: 'banjo',             // Banjo -> minecraft:block.note_block.banjo
    15: 'pling',             // Pling/Electric Piano -> minecraft:block.note_block.pling
    16: 'copper',            // Copper Horn -> minecraft:block.note_block.copper
    17: 'copper_exposed',    // Exposed Copper Horn -> minecraft:block.note_block.copper_exposed
    18: 'copper_weathered',  // Weathered Copper Horn -> minecraft:block.note_block.copper_weathered
    19: 'copper_oxidized'    // Oxidized Copper Horn -> minecraft:block.note_block.copper_oxidized
};

// 音效缓冲区缓存
var audioBuffers = {};
var audioContext = null;
var masterGain = null;
var masterCompressor = null;
// 输出保护: 所有路径(直连/风格链/效果链)最后都经过限幅 + 软削波, 防止大量音符叠加溢出削波炸音
var outputLimiter = null;
var softClipNode = null;
var _MASTER_BASE_GAIN = 0.9;
var _headroomLastAt = 0;
var dryGain = null;          // 干声 (无混响)
var wetGain = null;          // 湿声 (含混响)
var convolverNode = null;    // Convolver 混响节点
var isAudioReady = false;

// 主电平表: masterGain 之后的旁路 tap (只分析, 不改变原播放链路)
var masterAnalyser = null;   // AnalyserNode
var _analyserSink = null;    // 0 增益 sink, 保证 analyser 被音频图拉取且不产生重复声音
var _analyserBuf = null;     // 复用时域采样缓冲, 避免每帧分配
var _smoothedMasterLevel = 0;
// 按音符层记录的发音活动: layer -> { t: 起始时间, gain, until: 预计结束时间 }
var _layerLevels = {};

// 轨道中用于标识音符层的字段可能有多组别名, 依次兜底
var _LANE_LAYER_FIELDS = ['layerKeys', 'layerKey', 'layerChannels'];

// 活动音源节点列表 (用于 stopAll 立即停止所有声音)
var _activeSources = [];
// 可裁剪的一次性音符声部计数 (O(1) 维护, 避免每次发声都全量扫描)
var _cappedVoices = 0;
// 自定义音色注册表: instrument 编号(>=20) -> { buffer, baseKey, gain }
// 供 自定义音色系统 注册用户音频采样; 播放时按 baseKey 变速到目标 key
var _customInstruments = {};

// 音符起音监听列表: 每个真正发声的音符回调一次 (供外部 UI 闪烁提示)
var _noteStartedListeners = [];
// 全局乐器收听闸门: null 表示全部可听, 数字表示只放该乐器
var _instrumentFilter = null;

// 通知所有监听者一个音符已开始发声; 遍历副本, 单个监听者异常不影响音频
function notifyNoteStarted(instrument, key) {
    if (!_noteStartedListeners.length) return;
    var list = _noteStartedListeners.slice();
    for (var i = 0; i < list.length; i++) {
        try { list[i](instrument, key); } catch (e) {}
    }
}

// 是否启用音效增强 (混响 + 暖声)。关闭后回到最原始的直连。
// 用户可在设置弹窗里切换。
var audioEnhanceEnabled = true;

// 实时播放整体风格 (整体风格效果预设, 见 audio_render.js):
// 'dry' = 原声(无效果); 其它值 = 风格 ID, 通过 AudioRender.buildChain 装配效果链
var liveStyle = 'dry';
var _styleChainInput = null;   // 当前风格链的输入节点 (用于断开)
var _styleChainOutput = null;  // 当前风格链的输出节点

// 增强模式专用节点
var _enhanceCompressor = null;
var _enhanceWetGain = null;
var _enhanceDryGain = null;

/**
 * 获取音色样本的二进制数据 (ArrayBuffer)
 *
 * 优先读取 window.SOUNDS_BASE64（由 build_local.js 生成的内嵌 base64 表），
 * 供 file:// 协议下直接双击 index.html 打开时使用（file:// 下 fetch 本地文件会被浏览器拦截）。
 * 未找到内嵌表时回退到 fetch（HTTP 服务器托管模式）。
 *
 * @param {string} name 音色名 (如 'harp')
 * @returns {Promise<ArrayBuffer>}
 */
function getSoundArrayBuffer(name) {
    if (window.SOUNDS_BASE64 && typeof window.SOUNDS_BASE64[name] === 'string' && window.SOUNDS_BASE64[name].length > 0) {
        try {
            return Promise.resolve(base64ToUint8Array(window.SOUNDS_BASE64[name]).buffer);
        } catch (e) {
            console.warn('解码内嵌音色失败 [' + name + ']:', e.message);
        }
    }
    return fetch(window.STATIC_BASE + '/sounds/' + name + '.ogg').then(function(response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.arrayBuffer();
    });
}

/**
 * base64 字符串 -> Uint8Array (纯 ASCII，无 atob 前缀开销)
 */
function base64ToUint8Array(b64) {
    var binary = atob(b64);
    var len = binary.length;
    var out = new Uint8Array(len);
    for (var i = 0; i < len; i++) out[i] = binary.charCodeAt(i);
    return out;
}
var _enhanceReverb = null;

// 乐器音量归一化：根据音符盒实际音量调整
// 参考：Note Block Studio 根据音色做的整体响度补偿
var INSTRUMENT_GAIN = {
    'harp':             0.70,
    'dbass':            0.85,
    'bdrum':            0.80,
    'sdrum':            0.80,
    'click':            0.70,
    'guitar':           0.75,
    'flute':            0.70,
    'bell':             0.65,
    'icechime':         0.65,
    'xylobone':         0.70,
    'iron_xylophone':   0.70,
    'cow_bell':         0.70,
    'didgeridoo':       0.85,
    'bit':              0.70,
    'banjo':            0.70,
    'pling':            0.70,
    'copper':           0.75,
    'copper_exposed':   0.75,
    'copper_weathered': 0.75,
    'copper_oxidized':  0.75
};

/**
 * 初始化音频系统
 */
function initAudioEngine() {
    if (audioContext) return;

    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        console.log('AudioContext 已创建, 采样率:', audioContext.sampleRate);

        // 主音量 + 动态压缩器：防止多个音符叠加导致削波炸音
        masterCompressor = audioContext.createDynamicsCompressor();
        masterCompressor.threshold.value = -20;    // 超过 -20dB 开始压缩
        masterCompressor.knee.value = 20;          // 平滑膝部
        masterCompressor.ratio.value = 6;          // 6:1 压缩比
        masterCompressor.attack.value = 0.005;     // 5ms 快速启动
        masterCompressor.release.value = 0.18;     // 180ms 释放

        masterGain = audioContext.createGain();
        masterGain.gain.value = _MASTER_BASE_GAIN;

        // 输出限幅器: 峰值快速压缩, 平时完全透明, 只在大量声部叠加可能溢出时拉低峰值
        outputLimiter = audioContext.createDynamicsCompressor();
        outputLimiter.threshold.value = -3;
        outputLimiter.knee.value = 0;
        outputLimiter.ratio.value = 20;
        outputLimiter.attack.value = 0.002;
        outputLimiter.release.value = 0.12;

        // 软削波兜底: 0.75 以下线性, 之上平滑饱和到 ~0.96, 避免硬削波的刺耳炸音
        softClipNode = audioContext.createWaveShaper();
        softClipNode.curve = makeSoftClipCurve(2048);
        softClipNode.oversample = 'none';
        outputLimiter.connect(softClipNode);
        softClipNode.connect(audioContext.destination);

        // 干湿分离节点: 干声 = 原始音色, 湿声 = 通过混响
        dryGain = audioContext.createGain();
        wetGain = audioContext.createGain();
        dryGain.gain.value = 1.0;
        wetGain.gain.value = 0.18;     // 混响比例较小, 避免"浴室感"

        // 简易混响 (算法生成 IR, 不依赖外部资源)
        // IR 延迟到首次真正需要混响时生成: 默认 NBS 模式走纯干声, 这条链根本不用,
        // 初始化时算 2.4 秒双声道噪声要几十毫秒, 正好落在起播那一下
        convolverNode = audioContext.createConvolver();

        // 路由: masterGain -> [dryGain -> compressor, wetGain -> convolver -> compressor] -> limiter -> 输出
        masterGain.connect(dryGain);
        dryGain.connect(masterCompressor);

        masterGain.connect(convolverNode);
        convolverNode.connect(wetGain);
        wetGain.connect(masterCompressor);

        masterCompressor.connect(outputLimiter);

        // 归一化实时路由: 与默认增强模式(纯干声)一致
        rebuildLiveRouting();

    } catch (e) {
        console.error('无法创建 AudioContext:', e);
        return;
    }

    // 预加载所有声音
    preloadAllSounds();
    // 预加载长音频流式播放模块 (异步, 不阻塞初始化)
    try { ensureClipStreamWorklet(); } catch (e) {}
}

// 软削波曲线: |x|<=0.75 完全线性, 0.75~1 平滑饱和到 ~0.96
function makeSoftClipCurve(n) {
    var curve = new Float32Array(n);
    for (var i = 0; i < n; i++) {
        var x = (i / (n - 1)) * 2 - 1;
        var a = Math.abs(x);
        var y;
        if (a <= 0.75) {
            y = x;
        } else {
            y = 0.75 + 0.22 * Math.tanh(((a - 0.75) / 0.25) * 2);
            if (x < 0) y = -y;
        }
        curve[i] = y;
    }
    return curve;
}

// 最终输出节点: 未初始化限幅器时兜底回 destination
function getOutputDestination() {
    return outputLimiter || (audioContext ? audioContext.destination : null);
}

/**
 * 算法生成简易混响 IR (脉冲响应)
 * 模仿中等大小房间/礼堂的衰减
 * @param {number} durationSec - 衰减时间(秒)
 * @param {number} decay - 衰减曲线 (越大越暗)
 */
function createReverbIR(durationSec, decay) {
    var sr = audioContext.sampleRate;
    var len = Math.floor(sr * durationSec);
    var ir = audioContext.createBuffer(2, len, sr);
    for (var ch = 0; ch < 2; ch++) {
        var data = ir.getChannelData(ch);
        for (var i = 0; i < len; i++) {
            // 随机噪声 + 指数衰减
            var t = i / len;
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
        }
    }
    return ir;
}

/**
 * 切换音效优化开关
 * 研究NoteBlockStudio源码发现：NBS 完全不使用混响或效果处理，纯干声播放。
 * 音质好的原因是：高质量OGG样本 + 精确音高公式 + 每音符独立emitter自然重叠。
 *
 * @param {boolean} enabled - true=NBS风格(纯干声, 匹配NoteBlockStudio), false=原始效果链(混响+压缩)
 */
function setAudioEnhance(enabled) {
    audioEnhanceEnabled = !!enabled;
    rebuildLiveRouting();
}

function isAudioEnhanceEnabled() {
    return audioEnhanceEnabled;
}

// 断开并清理当前风格链 (audio_render.js 装配的实时效果链)
function disconnectStyleChain() {
    if (_styleChainInput) { try { _styleChainInput.disconnect(); } catch(e) {} }
    if (_styleChainOutput) { try { _styleChainOutput.disconnect(); } catch(e) {} }
    _styleChainInput = null;
    _styleChainOutput = null;
}

// 在 masterGain 后挂载电平分析 tap。
// 使用 0 增益 sink 连到 destination: analyser 会随音频图被拉取, 又不会输出第二路声音。
function ensureAnalyserTap() {
    if (!audioContext || !masterGain) return;
    try {
        if (!masterAnalyser) {
            masterAnalyser = audioContext.createAnalyser();
            masterAnalyser.fftSize = 256;
            masterAnalyser.smoothingTimeConstant = 0.75;
            _analyserBuf = new Uint8Array(masterAnalyser.fftSize);
        }
        masterGain.connect(masterAnalyser);
        if (!_analyserSink) {
            _analyserSink = audioContext.createGain();
            _analyserSink.gain.value = 0;
            masterAnalyser.connect(_analyserSink);
            _analyserSink.connect(audioContext.destination);
        }
    } catch (e) {
        console.warn('电平分析节点挂载失败:', e);
    }
}

// 重建 masterGain -> 输出 的实时路由
// 优先级: 整体风格链 > 原声(按增强开关: NBS 直连 / 混响压缩链)
function rebuildLiveRouting() {
    if (!masterGain || !audioContext) return;
    var dest = getOutputDestination();
    try { masterGain.disconnect(); } catch(e) {}
    disconnectStyleChain();
    if (liveStyle !== 'dry' && window.AudioRender && AudioRender.buildChain) {
        var chain = AudioRender.buildChain(audioContext, liveStyle, dest);
        _styleChainInput = chain.input;
        _styleChainOutput = chain._output || null;
        masterGain.connect(_styleChainInput);
        ensureAnalyserTap();
        return;
    }
    if (audioEnhanceEnabled) {
        // NBS 风格：纯干声，无混响无压缩，经输出保护(限幅)直出
        masterGain.connect(dest);
    } else {
        // 原始模式：混响 + 压缩器效果链
        if (dryGain && masterCompressor && convolverNode && wetGain) {
            // 首次进入混响模式时才生成 IR, 避免每次启动都付这笔固定开销
            if (!convolverNode.buffer) convolverNode.buffer = createReverbIR(2.4, 2.5);
            masterGain.connect(dryGain);
            dryGain.connect(masterCompressor);
            masterGain.connect(convolverNode);
            convolverNode.connect(wetGain);
            wetGain.connect(masterCompressor);
            masterCompressor.connect(dest);
        } else {
            masterGain.connect(dest);
        }
    }
    // rebuild 时 masterGain.disconnect 会连旁路 tap 一起断开, 这里重新接上
    ensureAnalyserTap();
}

/**
 * 主输出电平 (0..1, RMS 归一化)。无音频上下文或静音时返回 0。
 * 只读旁路 analyser, 不参与声音链路。
 */
function getMasterLevel() {
    if (!audioContext || !masterAnalyser) {
        _smoothedMasterLevel = 0;
        return 0;
    }
    try {
        if (!_analyserBuf || _analyserBuf.length !== masterAnalyser.fftSize) {
            _analyserBuf = new Uint8Array(masterAnalyser.fftSize);
        }
        masterAnalyser.getByteTimeDomainData(_analyserBuf);
        var sum = 0;
        for (var i = 0; i < _analyserBuf.length; i++) {
            var x = (_analyserBuf[i] - 128) / 128;
            sum += x * x;
        }
        var rms = Math.sqrt(sum / _analyserBuf.length);
        var level = Math.min(1, rms * 2.4);   // 提高到接近可视范围, 同时做上限保护
        // time-domain 不受 smoothingTimeConstant 影响, 这里做时间平滑避免抖动
        _smoothedMasterLevel = _smoothedMasterLevel * 0.72 + level * 0.28;
        if (_smoothedMasterLevel < 0.002) _smoothedMasterLevel = 0;
        return _smoothedMasterLevel;
    } catch (e) {
        return 0;
    }
}

// 收集一条片段轨道对应的音符层 (兼容 layerKeys / layerKey / layerChannels / channel)
function collectLaneLayers(lane, layerChannelMap) {
    var keys = [];
    var seen = {};
    function add(k) {
        if (k === undefined || k === null) return;
        var s = String(k);
        if (seen[s]) return;
        seen[s] = true;
        keys.push(s);
    }
    if (lane) {
        for (var f = 0; f < _LANE_LAYER_FIELDS.length; f++) {
            var field = _LANE_LAYER_FIELDS[f];
            var value = lane[field];
            if (Array.isArray(value)) {
                for (var i = 0; i < value.length; i++) add(value[i]);
            } else if (value && typeof value === 'object') {
                for (var k in value) add(k);
            } else if (value !== undefined && value !== null) {
                add(value);
            }
        }
        if (lane.channel !== undefined && lane.channel !== null && layerChannelMap && typeof layerChannelMap === 'object') {
            for (var lk in layerChannelMap) {
                if (String(layerChannelMap[lk]) === String(lane.channel)) add(lk);
            }
        }
    }
    return keys;
}

// 记录一次音符发音, 供按轨道估算电平
function _recordLayerActivity(layer, gain, now, duration) {
    if (layer === undefined || layer === null) return;
    var key = String(layer);
    var g = Math.max(0, Math.min(1, gain || 0));
    var rec = _layerLevels[key];
    if (rec && rec.gain > g && now < rec.until) {
        // 同一层同时有多个音符: 保留更大的力度, 但延长结束时间
        rec.until = Math.max(rec.until, now + Math.max(0.08, duration || 0.3));
        return;
    }
    _layerLevels[key] = {
        t: now,
        gain: g,
        until: now + Math.max(0.08, duration || 0.3)
    };
}

/**
 * 按片段轨道返回实时电平数组 (与 laneList 索引一一对应, 0..1)。
 * 精确分轨需要每轨独立 analyser; 这里用「该轨道音符层的发音活动」估算。
 *
 * laneLayerRanges (可选): 片段缝合时建立的权威映射 —— 下标 = 片段轨道, 值为该轨道
 * 覆盖的全局 layer 号数组。它和 _recordLayerActivity 记录的 n.layer 完全一致,
 * 因此播放时一定能命中。没有它时退回 lane 自带的 layerKeys/channel (多次缝合后
 * 可能与当前全局层号不同步, 表现为某些轨道电平永远是 0)。
 */
function getTrackLevels(laneList, laneLayerRanges) {
    var master = getMasterLevel();
    if (!laneList || !laneList.length) return [];
    var now = audioContext ? audioContext.currentTime : 0;
    var anySolo = false;
    for (var s = 0; s < laneList.length; s++) {
        if (laneList[s] && laneList[s].solo) { anySolo = true; break; }
    }
    var stateRef = window.WebNBS && window.WebNBS.state ? window.WebNBS.state : null;
    var layerChannelMap = stateRef ? stateRef.layerChannelMap : null;
    var result = [];
    for (var i = 0; i < laneList.length; i++) {
        var lane = laneList[i];
        if (!lane || lane.muted || (anySolo && !lane.solo)) {
            result.push(0);
            continue;
        }
        var layers = null;
        var ranges = laneLayerRanges && laneLayerRanges[i];
        if (ranges && ranges.length) {
            layers = [];
            for (var ri = 0; ri < ranges.length; ri++) layers.push(String(ranges[ri]));
        } else {
            layers = collectLaneLayers(lane, layerChannelMap);
        }
        if (!layers.length) {
            // 无分轨信息: 用主电平估算, 略微压低避免与真实分轨混淆
            result.push(Math.min(1, master * 0.9));
            continue;
        }
        var factor = 0;
        for (var j = 0; j < layers.length; j++) {
            var rec = _layerLevels[layers[j]];
            if (!rec) continue;
            if (now - rec.until > 2) {
                delete _layerLevels[layers[j]];
                continue;
            }
            var f;
            if (now <= rec.until) {
                var age = now - rec.t;
                f = age < 0.02 ? Math.max(0, age / 0.02) : 1;
            } else {
                // 音符结束后 0.22s 内衰减到 0
                f = Math.max(0, 1 - (now - rec.until) / 0.22);
            }
            if (f > 0) factor = Math.max(factor, f * Math.max(0.5, Math.min(1, rec.gain * 1.6)));
        }
        // 不再整体乘 master: 单轨轻奏时主电平本身就很小, 直接相乘会让电平条几乎不动。
        // 改为以该轨发音强度为主, 主电平只做轻微的整体起伏调制。
        result.push(Math.max(0, Math.min(1, factor * (0.58 + 0.42 * master))));
    }
    return result;
}

// 切换实时播放整体风格 (与离线导出使用同一套效果链/预设表)
function setLiveStyle(styleId) {
    var valid = styleId && styleId !== 'dry' && window.AudioRender && window.AudioRender.STYLES[styleId];
    liveStyle = valid ? styleId : 'dry';
    rebuildLiveRouting();
}

function getLiveStyle() {
    return liveStyle;
}

/**
 * 根据 NBS key 计算 Minecraft 音符盒音高 (playsound pitch)
 * 参考: NoteBlockStudio play_sound.gml
 *
 * NBS 实时播放公式 (play_sound.gml):
 *   keyshift = key + (ins.key + pit/100 - 78)   // ins.key 默认 45, pit 默认 0
 *   pitch = 0.5 * 2^(keyshift / 12)
 * 即: keyshift = key - 33 (当 ins.key=45, pit=0 时)
 *
 * 注意: NBS 实时播放不做八度折叠，超出范围的音符按实际音高播放
 * (dat_pitch.gml 中的折叠仅用于 /playsound 命令导出)
 */
function getMinecraftPitch(key) {
    // 匹配 NBS play_sound.gml: keyshift = key + 45 + 0 - 78 = key - 33
    var keyshift = key - 33;
    return 0.5 * Math.pow(2, keyshift / 12);
}

/**
 * 根据 NBS key 计算 Web Audio API 用的播放速率
 * MC 音符盒 sounds.json 中的 pitch 直接对应 playbackRate
 */
function getPlaybackRate(key) {
    return getMinecraftPitch(key);
}

/**
 * 预加载所有音色文件
 */
function preloadAllSounds() {
    if (!audioContext) return;

    var soundNames = Object.values(NBS_INSTRUMENT_TO_SOUND);
    var uniqueNames = [];
    for (var i = 0; i < soundNames.length; i++) {
        if (uniqueNames.indexOf(soundNames[i]) === -1) {
            uniqueNames.push(soundNames[i]);
        }
    }

    var loaded = 0;
    var total = uniqueNames.length;

    uniqueNames.forEach(function(name) {
        getSoundArrayBuffer(name)
            .then(function(arrayBuffer) {
                return audioContext.decodeAudioData(arrayBuffer);
            })
            .then(function(buffer) {
                audioBuffers[name] = buffer;
                loaded++;
                console.log('已加载音色 [' + loaded + '/' + total + ']: ' + name);
                if (loaded >= total) {
                    isAudioReady = true;
                    console.log('全部音色加载完成, 音频引擎就绪');
                }
            })
            .catch(function(err) {
                console.warn('加载音色失败 [' + name + ']:', err.message);
                loaded++;
            });
    });
}

/**
 * 在用户交互后恢复 AudioContext (浏览器自动播放策略要求)
 */
function resumeAudioContext() {
    if (!audioContext) return;
    if (audioContext.state === 'suspended' || audioContext.state === 'interrupted') {
        audioContext.resume().catch(function(err) {
            console.warn('AudioContext resume 失败:', err);
        });
    }
}

/**
 * 解码音频文件数据为 AudioBuffer (音频轨道导入用)
 * @param {ArrayBuffer} arrayBuffer - 音频文件二进制数据
 * @returns {Promise<AudioBuffer>}
 */
function decodeAudio(arrayBuffer) {
    if (!audioContext) {
        initAudioEngine();
    }
    if (!audioContext) return Promise.reject(new Error('AudioContext unavailable'));
    resumeAudioContext();
    return audioContext.decodeAudioData(arrayBuffer);
}

/**
 * 播放音频轨道的音频块 (原样播放用户导入的音频, 不变速不变调)
 *
 * @param {AudioBuffer} buffer - 已解码的音频缓冲
 * @param {number} whenSec - 绝对开始时间 (audioContext.currentTime 域), 缺省立即播放
 * @param {number} offsetSec - 源音频内的起始偏移 (秒)
 * @param {number} gain - 输出增益 (1 = 原声)
 * @param {number} pan - 声像 (-1 左 ~ 1 右)
 * @param {string|number} layerKey - 层标识, 供 stopLayerAudio 按层停止
 */
function playAudioClip(buffer, whenSec, offsetSec, gain, pan, layerKey) {
    if (!audioContext) {
        initAudioEngine();
    }
    if (!audioContext || !buffer) return false;
    resumeAudioContext();

    var now = audioContext.currentTime;
    var startAt = (typeof whenSec === 'number' && isFinite(whenSec) && whenSec > now) ? whenSec : now;
    var offset = (typeof offsetSec === 'number' && isFinite(offsetSec) && offsetSec > 0)
        ? Math.min(offsetSec, buffer.duration) : 0;
    var g = (typeof gain === 'number' && isFinite(gain)) ? Math.max(0, gain) : 1;
    if (g <= 0) return false;

    // 长音频走流式播放 (AudioWorklet 分块供给):
    // AudioBufferSource 会把整段 PCM 复制进音频线程, 3 分钟音频约 57MB,
    // 复制/GC 会造成播放开头数百毫秒卡顿。流式只按 0.5s 分块推送, 开销恒定。
    if (buffer.duration > CLIP_STREAM_THRESHOLD_SEC && _clipStreamReady && (startAt - now) < 0.25) {
        if (playStreamedAudioClip(buffer, startAt, offset, g, pan, layerKey)) return true;
    }

    var source = audioContext.createBufferSource();
    source.buffer = buffer;
    var gainNode = audioContext.createGain();
    gainNode.gain.value = g;
    source.connect(gainNode);
    var clipOut = getClipOutputNode() || masterGain;
    if (audioContext.createStereoPanner) {
        var panner = audioContext.createStereoPanner();
        panner.pan.value = (typeof pan === 'number' && isFinite(pan))
            ? Math.max(-1, Math.min(1, pan)) : 0;
        gainNode.connect(panner);
        panner.connect(clipOut);
    } else {
        gainNode.connect(clipOut);
    }

    source.start(startAt, offset);
    var entry = { source: source, layer: layerKey, gainNode: gainNode, isClip: true };
    _activePush(entry);
    source.onended = function() { _activeRemove(entry); };
    return true;
}

// 音频轨道输出节点: 跳过混响/空间效果链, 保留主音量。
// 混响(卷积)与空间链会对整段音频做额外实时处理, 长音频首播卡顿的主要来源之一;
// 导入的成品音频也不应再叠混响, 直出更忠实。
function getClipOutputNode() {
    if (!audioContext || !masterGain) return null;
    // 空间风格链激活: 直接到输出保护节点, 避免经过空间处理
    if (liveStyle && liveStyle !== 'dry') return getOutputDestination();
    // NBS 增强模式: masterGain 直连输出
    if (audioEnhanceEnabled) return masterGain;
    // 原声(混响)模式: 走 masterGain 之后的干声支路, 跳过 convolver 湿声
    return dryGain || masterGain;
}

// ============ 长音频流式播放 (AudioWorklet) ============
var CLIP_STREAM_THRESHOLD_SEC = 10;  // 超过该时长的音频走流式 (短音频保持原路径, 零风险)
var CLIP_STREAM_CHUNK_SEC = 0.5;     // 每次推送的分块时长
var CLIP_STREAM_LEAD_SEC = 1.0;      // 提前量: 队列里始终保持约 1 秒数据
var _clipStreamReady = false;
var _clipStreamLoading = null;

// worklet 处理器: 从主线程推送的队列里取 PCM 输出, 队列空则静音
function ensureClipStreamWorklet() {
    if (_clipStreamReady) return Promise.resolve(true);
    if (_clipStreamLoading) return _clipStreamLoading;
    if (!audioContext || !audioContext.audioWorklet) return Promise.resolve(false);
    var code = [
        'class NBSClipStreamer extends AudioWorkletProcessor {',
        '  constructor() {',
        '    super();',
        '    this.q = []; this.cur = null; this.curPos = 0;',
        '    this.stopped = false; this.ended = false;',
        '    this.port.onmessage = (e) => {',
        '      const d = e.data || {};',
        '      if (d.type === "end") { this.ended = true; }',
        '      else if (d.type === "stop") { this.stopped = true; this.q.length = 0; this.cur = null; }',
        // 音频块: 带 type="push" 或省略 type 都接受 (只认左右声道数据本身)
        '      else if (d.l && d.r) { this.q.push(d); }',
        '    };',
        '  }',
        '  process(inputs, outputs) {',
        '    const out = outputs[0];',
        '    if (!out || !out.length) return true;',
        '    const L = out[0], R = out.length > 1 ? out[1] : null;',
        '    const n = L.length; let i = 0;',
        '    if (this.stopped) { L.fill(0); if (R) R.fill(0); return false; }',
        '    while (i < n) {',
        '      if (!this.cur) {',
        '        if (!this.q.length) break;',
        '        this.cur = this.q.shift(); this.curPos = 0;',
        '      }',
        '      const src = this.cur.l;',
        '      const avail = src.length - this.curPos;',
        '      const take = Math.min(n - i, avail);',
        '      L.set(src.subarray(this.curPos, this.curPos + take), i);',
        '      if (R) R.set(this.cur.r.subarray(this.curPos, this.curPos + take), i);',
        '      i += take; this.curPos += take;',
        '      if (this.curPos >= src.length) this.cur = null;',
        '    }',
        '    if (i < n) { L.fill(0, i); if (R) R.fill(0, i); }',
        '    if (this.ended && !this.q.length && !this.cur) {',
        '      this.port.postMessage({ type: "ended" });',
        '      return false;',
        '    }',
        '    return true;',
        '  }',
        '}',
        'registerProcessor("nbw-clip-streamer", NBSClipStreamer);'
    ].join('\n');
    var url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    _clipStreamLoading = audioContext.audioWorklet.addModule(url).then(function() {
        _clipStreamReady = true;
        try { URL.revokeObjectURL(url); } catch (e) {}
        return true;
    }).catch(function() {
        return false;
    });
    return _clipStreamLoading;
}

// 流式播放一个音频块; 返回是否成功接管 (失败时调用方可回退到 AudioBufferSource)
function playStreamedAudioClip(buffer, startAt, offsetSec, gain, pan, layerKey) {
    try {
        var ac = audioContext;
        var node = new AudioWorkletNode(ac, 'nbw-clip-streamer', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2]
        });
        var gainNode = ac.createGain();
        gainNode.gain.value = gain;
        node.connect(gainNode);
        var tail = gainNode;
        if (ac.createStereoPanner) {
            var panner = ac.createStereoPanner();
            panner.pan.value = (typeof pan === 'number' && isFinite(pan))
                ? Math.max(-1, Math.min(1, pan)) : 0;
            gainNode.connect(panner);
            tail = panner;
        }
        tail.connect(getClipOutputNode() || masterGain);

        var srcRate = buffer.sampleRate || ac.sampleRate;
        var dstRate = ac.sampleRate;
        var ratio = srcRate / dstRate;     // 源帧 / 目标帧
        var chL = buffer.getChannelData(0);
        var chR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : chL;
        // 单声道: 复制到左右声道时按 Web Audio 的等功率上混规则衰减 3dB,
        // 与 AudioBufferSource 的播放音量保持一致
        var monoGain = (buffer.numberOfChannels > 1) ? 1 : 0.7071067811865476;
        var total = chL.length;
        var readPos = Math.max(0, Math.min(total, Math.floor(offsetSec * srcRate)));
        var framesPerChunk = Math.max(1, Math.round(CLIP_STREAM_CHUNK_SEC * dstRate));
        // 后续分块的推送节奏以实际起播时刻为基准 (支持很小的提前调度)
        var started = Math.max(ac.currentTime, (typeof startAt === 'number' && isFinite(startAt)) ? startAt : ac.currentTime);
        var chunkIdx = 0;
        var timer = null;
        var stopped = false;
        var endedSent = false;

        var entry = { layer: layerKey, stream: true, node: node, gainNode: gainNode };

        function makeChunk() {
            var outL = new Float32Array(framesPerChunk);
            var outR = new Float32Array(framesPerChunk);
            for (var i = 0; i < framesPerChunk; i++) {
                var p = readPos + i * ratio;
                var i0 = Math.floor(p);
                var frac = p - i0;
                if (i0 + 1 >= total) {
                    var last = total > 0 ? (i0 < total ? i0 : total - 1) : -1;
                    outL[i] = last >= 0 ? chL[last] * monoGain : 0;
                    outR[i] = last >= 0 ? chR[last] * monoGain : 0;
                } else {
                    outL[i] = (chL[i0] * (1 - frac) + chL[i0 + 1] * frac) * monoGain;
                    outR[i] = (chR[i0] * (1 - frac) + chR[i0 + 1] * frac) * monoGain;
                }
            }
            readPos += framesPerChunk * ratio;
            return { l: outL, r: outR };
        }

        function sendEnd() {
            if (endedSent) return;
            endedSent = true;
            try { node.port.postMessage({ type: 'end' }); } catch (e) {}
        }

        function scheduleNext() {
            if (stopped || endedSent) return;
            // 第 chunkIdx 块预计在 started + chunkIdx*CHUNK 被消费, 提前 LEAD 秒推送
            var due = started + chunkIdx * CLIP_STREAM_CHUNK_SEC - CLIP_STREAM_LEAD_SEC;
            var delay = Math.max(0, (due - ac.currentTime) * 1000);
            timer = setTimeout(function() {
                timer = null;
                if (stopped) return;
                if (readPos >= total) { sendEnd(); return; }
                var chunk = makeChunk();
                try {
                    node.port.postMessage({ type: 'push', l: chunk.l, r: chunk.r }, [chunk.l.buffer, chunk.r.buffer]);
                } catch (e) {
                    return;
                }
                chunkIdx++;
                scheduleNext();
            }, delay);
        }

        entry.stop = function() {
            if (stopped) return;
            stopped = true;
            if (timer) { clearTimeout(timer); timer = null; }
            try { node.port.postMessage({ type: 'stop' }); } catch (e) {}
            try { node.disconnect(); } catch (e) {}
            try { gainNode.disconnect(); } catch (e) {}
        };

        node.port.onmessage = function(e) {
            var d = e.data || {};
            if (d.type === 'ended') {
                entry.stop();
                _activeRemove(entry);
            }
        };

        _activePush(entry);
        // 首块立即推送 (其内部会继续按时间推送后续分块, 形成约 1 秒预缓冲)
        if (readPos >= total) sendEnd();
        else {
            var first = makeChunk();
            node.port.postMessage({ type: 'push', l: first.l, r: first.r }, [first.l.buffer, first.r.buffer]);
            chunkIdx = 1;
            scheduleNext();
        }
        return true;
    } catch (e) {
        return false;
    }
}

// 预热: 在导入完成后的空闲期创建一次流式节点并播极短静音,
// 让音频线程完成 worklet 实例化, 避免首次播放时才开始初始化
function prewarmClipStreaming(buffer) {
    if (!_clipStreamReady || !audioContext || !buffer) return false;
    if (!(buffer.duration > CLIP_STREAM_THRESHOLD_SEC)) return false;
    try {
        var ac = audioContext;
        var node = new AudioWorkletNode(ac, 'nbw-clip-streamer', {
            numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2]
        });
        var g = ac.createGain();
        g.gain.value = 0;
        node.connect(g);
        g.connect(masterGain);
        var frames = Math.max(128, Math.round(0.2 * ac.sampleRate));
        var l = new Float32Array(frames);
        var r = new Float32Array(frames);
        node.port.postMessage({ type: 'push', l: l, r: r }, [l.buffer, r.buffer]);
        node.port.postMessage({ type: 'end' });
        setTimeout(function() {
            try { node.port.postMessage({ type: 'stop' }); } catch (e) {}
            try { node.disconnect(); } catch (e) {}
            try { g.disconnect(); } catch (e) {}
        }, 320);
        return true;
    } catch (e) {
        return false;
    }
}

// 同时发声的音源上限: 高密度段落里 _activeSources 会无限增长, 每个节点都占用音频线程资源
var MAX_ACTIVE_VOICES = 96;
// 超过上限的宽限: 攒够一批再一次性裁剪, 避免每个音符都扫描整个活动列表
var VOICE_CAP_SLACK = 24;

// 可被声部上限裁剪的条目: 一次性音符源带 capped 标记;
// 流式音频块、导入音频块与仅持 .node 的条目不在其列
function _isCappedVoice(entry) {
    return !!entry && !!entry.capped;
}

// 统一的入表/出表: 同步维护 _cappedVoices 计数
function _activePush(entry) {
    if (!entry) return;
    _activeSources.push(entry);
    if (entry.capped) _cappedVoices++;
}

function _activeRemove(entry) {
    var idx = _activeSources.indexOf(entry);
    if (idx >= 0) {
        _activeSources.splice(idx, 1);
        if (entry && entry.capped && _cappedVoices > 0) _cappedVoices--;
    }
}

// 按活跃声部数平滑压低主增益, 让密集段整体留出动态余量, 稀疏段自动恢复
function _updateHeadroom() {
    if (!masterGain || !audioContext || !masterGain.gain || !masterGain.gain.setTargetAtTime) return;
    var now = audioContext.currentTime;
    if (now - _headroomLastAt < 0.1) return;
    _headroomLastAt = now;
    var target = _MASTER_BASE_GAIN;
    if (_cappedVoices > 6) {
        target = _MASTER_BASE_GAIN * Math.sqrt(6 / _cappedVoices);
        if (target < 0.22) target = 0.22;
    }
    try { masterGain.gain.setTargetAtTime(target, now, 0.08); } catch (e) {}
}

/**
 * 把带 capped 标记的音源裁剪到 MAX_ACTIVE_VOICES 以内 (最旧的先停)。
 *
 * 只统计与裁剪一次性音符源: 流式音频块(.stream)与导入音频块不是一次性音符,
 * 停掉会切断长音频播放, 因此一律跳过。停止前先清空 onended, 条目摘除后其回调查
 * indexOf 得 -1, 既不会重复删除也不会误删其他条目。
 */
function _enforceVoiceCap() {
    if (_cappedVoices <= MAX_ACTIVE_VOICES + VOICE_CAP_SLACK) {
        if (_cappedVoices > 6) _updateHeadroom();
        return;
    }
    // 数组顺序 = 推入顺序, 从头部开始停 = 最旧的先让位
    var over = _cappedVoices - MAX_ACTIVE_VOICES;
    var kept = [];
    for (var i = 0; i < _activeSources.length; i++) {
        var entry = _activeSources[i];
        if (over > 0 && entry && entry.capped) {
            try { entry.source.onended = null; } catch (e) {}
            try { entry.source.stop(); } catch (e) {}
            try { entry.source.disconnect(); } catch (e) {}
            over--;
            if (_cappedVoices > 0) _cappedVoices--;
            continue;
        }
        kept.push(entry);
    }
    _activeSources = kept;
    _updateHeadroom();
}

/**
 * 播放单个音符 (Minecraft 红石音乐风格)
 *
 * @param {number} instrument - NBS 乐器索引 (0-15)
 * @param {number} key - NBS 音高 (0-87)
 * @param {number} velocity - 力度/音量 (0-100)
 * @param {number} pan - 声像 (0-100, 50=居中)
 * @param {number} [when] - 绝对调度时间 (audioContext.currentTime 域, 秒), 缺省立即播放
 */
function playMinecraftNote(instrument, key, velocity, pan, pitch, layer, when) {
    if (velocity === undefined) velocity = 100;
    if (pan === undefined) pan = 50;
    pitch = pitch || 0;
    // 只看当前乐器时全局只放这一个乐器, 其他音符不起音也不触发键闪
    if (_instrumentFilter !== null && Math.floor(instrument) !== _instrumentFilter) return;

    // 懒加载 AudioContext
    if (!audioContext) {
        initAudioEngine();
    }
    if (!audioContext) return;

    // 浏览器自动播放策略：必须在用户交互后恢复 AudioContext
    resumeAudioContext();

    // 自定义音色: instrument >= 20 时查用户注册的采样缓冲
    if (instrument >= 20) {
        var custom = _customInstruments[instrument];
        if (custom && custom.buffer) {
            // 变速比例 = 目标 key 相对基准 key 的半音比; 相对响度 custom.gain(0-100)
            playBuffer(custom.buffer, key, velocity, pan, null, {
                baseKey: (typeof custom.baseKey === 'number') ? custom.baseKey : 33,
                gain: ((typeof custom.gain === 'number' ? custom.gain : 100) / 100) * 0.7
            }, pitch, layer, when);
            notifyNoteStarted(instrument, key);
        }
        // 未注册或缓冲未就绪: 静音 (缺失提示由上层负责)
        return;
    }

    var soundName = NBS_INSTRUMENT_TO_SOUND[instrument] || 'harp';
    var buffer = audioBuffers[soundName];

    // 如果没有预加载到音频，尝试即时加载
    if (!buffer) {
        loadAndPlaySound(soundName, key, velocity, pan, pitch, when);
        notifyNoteStarted(instrument, key);
        return;
    }

    playBuffer(buffer, key, velocity, pan, soundName, null, pitch, layer, when);
    notifyNoteStarted(instrument, key);
}

/**
 * 播放已加载的音频缓冲区
 * - NBS 模式 (audioEnhanceEnabled=true): 纯干声, 无包络, 直接播放原始样本
 *   这完全匹配 NoteBlockStudio 的行为: 每个音符就是一个 OGG 样本按音高播放
 * - 原始模式 (audioEnhanceEnabled=false): 使用 ADSR 包络 + 混响 + 压缩
 *
 * when 为绝对调度时间: 调用方可提前数个 tick 预排起音, 音频线程按采样点对齐,
 * 不再被 requestAnimationFrame 的帧到达时刻量化; 缺省或非有限值时行为与旧版一致。
 */
function playBuffer(buffer, key, velocity, pan, soundName, customOpt, pitch, layer, when) {
    if (!audioContext || !masterGain) return;

    // 速率 = Minecraft playsound pitch (基于 key)
    // 自定义音色: 相对其基准音高的半音变速比
    var rate = (customOpt && customOpt.baseKey !== undefined)
        ? (getPlaybackRate(key) / getPlaybackRate(customOpt.baseKey))
        : getPlaybackRate(key);
    // NBS 音符微调 (pitch, 单位音分) 并入速率, 与离线渲染 audio_render.js 保持一致
    rate *= Math.pow(2, (pitch || 0) / 1200);

    // 乐器归一化音量（防止某乐器特别响）；自定义音色直接用其校准增益
    var instrGain = (customOpt && customOpt.gain !== undefined)
        ? customOpt.gain
        : ((soundName && INSTRUMENT_GAIN[soundName] !== undefined)
            ? INSTRUMENT_GAIN[soundName]
            : 0.70);

    // Velocity is a true percentage so track volume applies linearly.
    var v = Math.max(0, Math.min(100, velocity === undefined ? 100 : velocity));
    // A muted track must produce no audible source, rather than falling back to 100%.
    if (v <= 0) return;
    var velocityGain = v / 100;

    // 最终音量：综合乐器 & velocity
    var gain = instrGain * velocityGain;

    // 声像: pan 0-100 -> stereoPan -1 to 1
    var panValue = (typeof pan === 'number') ? pan : 50;
    var stereoValue = (panValue - 50) / 50;

    // when 为绝对调度时间, 早于当前时间或非有限值则夹到/退回当前时间
    var t = (typeof when === 'number' && isFinite(when))
        ? Math.max(audioContext.currentTime, when)
        : audioContext.currentTime;

    var source = audioContext.createBufferSource();
    source.buffer = buffer;
    if ('playbackRate' in source) source.playbackRate.value = rate;
    // 居中声像不需要 panner 节点: 每个音符省一个节点, 密集段节点创建量降三分之一
    var needPanner = !!audioContext.createStereoPanner && Math.abs(stereoValue) > 0.001;

    if (audioEnhanceEnabled) {
        // NBS 模式: 无包络, 直接恒定增益播放原始样本
        // 完全匹配 NoteBlockStudio: 样本从头到尾自然播放, 无幅度修改
        var nbsGain = audioContext.createGain();
        nbsGain.gain.value = gain;
        source.connect(nbsGain);

        if (needPanner) {
            var nbsPanner = audioContext.createStereoPanner();
            nbsPanner.pan.value = stereoValue;
            nbsGain.connect(nbsPanner);
            nbsPanner.connect(masterGain);
        } else {
            nbsGain.connect(masterGain);
        }

        // 播放完整样本 (NBS 行为: 让样本自然结束)
        var fullDuration = buffer.duration / Math.max(0.5, rate);
        source.start(t);
        source.stop(t + fullDuration + 0.05);
        _recordLayerActivity(layer, gain, t, fullDuration);

        var sourceEntry = { source: source, layer: layer, capped: true };
        _activePush(sourceEntry);
        _enforceVoiceCap();
        source.onended = function() {
            _activeRemove(sourceEntry);
            _updateHeadroom();
        };
    } else {
        // 原始模式: 使用 ADSR 包络
        var env = audioContext.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(gain, t + 0.008);
        env.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * 0.4), t + 0.12);
        env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.3, buffer.duration / Math.max(0.5, rate)));

        source.connect(env);

        if (needPanner) {
            var panner = audioContext.createStereoPanner();
            panner.pan.value = stereoValue;
            env.connect(panner);
            panner.connect(masterGain);
        } else {
            env.connect(masterGain);
        }

        source.start(t);
        source.stop(t + Math.max(0.4, buffer.duration / Math.max(0.5, rate)) + 0.05);
        _recordLayerActivity(layer, gain, t, Math.max(0.4, buffer.duration / Math.max(0.5, rate)));

        var sourceEntry = { source: source, layer: layer, capped: true };
        _activePush(sourceEntry);
        _enforceVoiceCap();
        source.onended = function() {
            _activeRemove(sourceEntry);
            _updateHeadroom();
        };
    }
}

/**
 * 即时加载并播放声音（备用方案）
 * when: 绝对调度时间, 解码完成后若已过期会由 playBuffer 夹到当前时间
 */
function loadAndPlaySound(soundName, key, velocity, pan, pitch, when) {
    if (!audioContext) return;

    getSoundArrayBuffer(soundName)
        .then(function(arrayBuffer) {
            return audioContext.decodeAudioData(arrayBuffer);
        })
        .then(function(buffer) {
            audioBuffers[soundName] = buffer;
            playBuffer(buffer, key, velocity, pan, soundName, null, pitch, undefined, when);
        })
        .catch(function(err) {
            console.warn('即时加载失败 [' + soundName + ']:', err.message);
            // 最终回退：生成合成音
            playSynthesizedNote(key, velocity, when);
        });
}

/**
 * 合成音回退 (基于 OscillatorNode)
 * when 同 playBuffer: 缺省或非有限值时即时发声
 */
function playSynthesizedNote(key, velocity, when) {
    if (!audioContext || !masterGain) return;

    var v = velocity === undefined ? 100 : velocity;
    if (v <= 0) return;
    var gain = Math.max(0, Math.min(0.3, v / 300));
    var rate = getPlaybackRate(key);
    var freq = 46.25 * rate;

    var osc = audioContext.createOscillator();
    var gainNode = audioContext.createGain();
    // when 为绝对调度时间, 早于当前时间或非有限值则夹到/退回当前时间
    var t = (typeof when === 'number' && isFinite(when))
        ? Math.max(audioContext.currentTime, when)
        : audioContext.currentTime;

    osc.type = 'square';
    osc.frequency.value = Math.max(20, Math.min(8000, freq));

    // 使用与采样音相同的包络：避免硬切换炸音
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * 0.3), t + 0.15);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);

    osc.connect(gainNode);
    gainNode.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.55);

    // 跟踪活动音源, 用于 stopAll 立即停止
    var sourceEntry = { source: osc, layer: undefined, capped: true };
    _activePush(sourceEntry);
    _enforceVoiceCap();
    osc.onended = function() {
        _activeRemove(sourceEntry);
        _updateHeadroom();
    };
}

/**
 * 批量播放音符
 */
function playNotes(notes) {
    if (!audioContext) initAudioEngine();
    if (!audioContext || !notes) return;

    for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        playMinecraftNote(n.instrument, n.key, n.velocity, n.pan, n.pitch);
    }
}

/**
 * 获取播放速率（供 UI 显示）
 */
function getNotePlaybackRate(key) {
    return getPlaybackRate(key);
}

/**
 * 获取音频是否就绪
 */
function audioReady() {
    return isAudioReady;
}

/**
 * 立即停止所有正在发声的音符并切断音频图
 * 用于暂停/停止时立即静音, 消除回声/混响尾音
 */
function stopLayerAudio(layer) {
    if (!audioContext) return;
    for (var i = _activeSources.length - 1; i >= 0; i--) {
        var entry = _activeSources[i];
        if (entry.layer !== layer) continue;
        if (entry.stream && typeof entry.stop === 'function') {
            try { entry.stop(); } catch(e) {}
        } else {
            try { entry.source.onended = null; } catch(e) {}
            try { entry.source.stop(); } catch(e) {}
            try { entry.source.disconnect(); } catch(e) {}
        }
        _activeSources.splice(i, 1);
        if (entry.capped && _cappedVoices > 0) _cappedVoices--;
    }
    _updateHeadroom();
}

/**
 * 实时调整某层正在播放的音频块增益 (不重启播放, 用于试听时拖动增益滑条)
 * @param {string|number} layerKey - 层标识
 * @param {number} gain - 目标增益 (1 = 原声)
 */
function setClipLayerGain(layerKey, gain) {
    var g = (typeof gain === 'number' && isFinite(gain)) ? Math.max(0, gain) : 1;
    for (var i = 0; i < _activeSources.length; i++) {
        var entry = _activeSources[i];
        if (!entry || entry.layer !== layerKey || !entry.gainNode) continue;
        var param = entry.gainNode.gain;
        if (audioContext && param.setTargetAtTime) {
            param.setTargetAtTime(g, audioContext.currentTime, 0.02);
        } else {
            param.value = g;
        }
    }
}

function stopAllAudio() {
    if (!audioContext) return;
    // 1. 停止并断开所有活动音源节点 (含流式音频块)
    for (var i = 0; i < _activeSources.length; i++) {
        var e = _activeSources[i];
        if (e.stream && typeof e.stop === 'function') {
            try { e.stop(); } catch(err) {}
        } else {
            try { e.source.stop(); } catch(err) {}
            try { e.source.disconnect(); } catch(err) {}
        }
    }
    _activeSources = [];
    _cappedVoices = 0;
    // 恢复主增益基准 (清掉密集段压低后的余量衰减)
    _headroomLastAt = 0;
    if (masterGain && masterGain.gain) {
        try {
            if (masterGain.gain.setTargetAtTime) {
                masterGain.gain.setTargetAtTime(_MASTER_BASE_GAIN, audioContext.currentTime, 0.02);
            } else {
                masterGain.gain.value = _MASTER_BASE_GAIN;
            }
        } catch (e) {}
    }
    // 清空分层电平记录, 电平表随后自然归零
    _layerLevels = {};
    _smoothedMasterLevel = 0;
    // 2. 重建干净的实时路由 (按当前整体风格/增强模式)
    rebuildLiveRouting();
}

/**
 * 注册自定义音色到播放引擎
 * @param {number} index - instrument 编号 (>=20)
 * @param {Object} entry - { buffer: AudioBuffer, baseKey: number(0-87), gain: number(0-100) }
 */
function registerCustomInstrument(index, entry) {
    _customInstruments[index] = entry || null;
}

/**
 * 注销自定义音色
 */
function unregisterCustomInstrument(index) {
    delete _customInstruments[index];
}

/**
 * 清空全部自定义音色注册 (重载/清库时使用)
 */
function clearCustomInstruments() {
    _customInstruments = {};
}

/**
 * 注册音符起音监听, 每个真正发声的音符回调一次
 * @param {Function} fn 回调 (instrument, key)
 * @returns {Function} 注销函数; 已注册过的函数返回空操作
 */
/**
 * 只收听指定乐器 (null 恢复全部): 用于钢琴窗「只看当前乐器」不背景放其他乐器
 * @param {number|null} instrument 乐器编号, 传 null 取消过滤
 */
function setInstrumentFilter(instrument) {
    _instrumentFilter = (typeof instrument === 'number' && isFinite(instrument))
        ? Math.floor(instrument) : null;
}

function addNoteStartedListener(fn) {
    if (typeof fn !== 'function') return function() {};
    if (_noteStartedListeners.indexOf(fn) >= 0) return function() {};
    _noteStartedListeners.push(fn);
    return function() {
        var idx = _noteStartedListeners.indexOf(fn);
        if (idx >= 0) _noteStartedListeners.splice(idx, 1);
    };
}

// 导出到全局
window.AudioEngine = {
    init: initAudioEngine,
    playNote: playMinecraftNote,
    // 音符起音监听: 每个真正发声的音符回调 (instrument, key), 返回注销函数
    addNoteStartedListener: addNoteStartedListener,
    // 乐器收听闸门: 只放指定乐器, 传 null 恢复全部
    setInstrumentFilter: setInstrumentFilter,
    playNotes: playNotes,
    // 音频轨道: 解码音频文件 + 按绝对时间播放音频块
    decodeAudio: decodeAudio,
    playClip: playAudioClip,
    getPitch: getMinecraftPitch,
    getRate: getNotePlaybackRate,
    isReady: audioReady,
    setEnhance: setAudioEnhance,
    isEnhanceEnabled: isAudioEnhanceEnabled,
    stopAll: stopAllAudio,
    stopLayer: stopLayerAudio,
    // 实时调整某层音频块的增益 (试听时拖动增益滑条)
    setClipGain: setClipLayerGain,
    // 当前仍在发声的音源数量 (音符音频完全播放结束才减一)
    getActiveVoiceCount: function() { return _activeSources.length; },
    // 长音频流式播放: 模块是否就绪 / 当前是否有流式音频块在播放
    isClipStreamReady: function() { return !!_clipStreamReady; },
    prewarmClipStreaming: prewarmClipStreaming,
    isClipStreaming: function() {
        for (var i = 0; i < _activeSources.length; i++) {
            if (_activeSources[i] && _activeSources[i].stream) return true;
        }
        return false;
    },
    getContext: function() { return audioContext; },
    // 实时电平: 主输出 / 按片段轨道估算 (0..1)
    getMasterLevel: getMasterLevel,
    getTrackLevels: getTrackLevels,
    getAnalyser: function() { return masterAnalyser; },
    registerCustomInstrument: registerCustomInstrument,
    unregisterCustomInstrument: unregisterCustomInstrument,
    clearCustomInstruments: clearCustomInstruments,
    // 实时播放整体风格 (预设见 audio_render.js; 'dry' = 原声)
    setStyle: setLiveStyle,
    getStyle: getLiveStyle,
    // 供 offline 渲染复用已解码的默认音色缓冲
    getSoundBuffer: function(name) { return audioBuffers[name] || null; },
    // 获取音色样本二进制数据 (优先内嵌 base64, 供 file:// 模式; 否则 fetch)
    getSoundArrayBuffer: getSoundArrayBuffer
};
