# NBS 编曲指南（给 AI 的 SKILL）

本指南由 `get_nbs_skill` 工具返回，配合 MiauNoteBlock MCP 工具使用。它解释 NBS 数据模型、
项目内置的编曲自动化语义（延音、音色拟合/替代、智能音域处理、压缩等），以及如何用
`render_audio` 试听任意片段。

## 1. 连接与基本节奏

1. 先调用 `bridge_status`：确认 `connected=true`（本地 WebSocket 或 HTTP 桥接）并阅读 `hints`。
   未连接时提示用户打开编辑器 → 设置 → 点击“连接本地 MCP”。
2. 调用 `get_state` / `analyze_song` / `get_notes` / `get_layers` 了解当前工程再动手编辑。
3. 每次编辑类工具通常自带撤销点，可用 `undo` / `redo` 回退。
4. 改动较大时优先用批量工具（如 `add_notes`），避免逐音符调用造成卡顿。

## 2. NBS 数据模型速查

| 字段 | 含义 |
| --- | --- |
| `tick` | 时间刻度，整数；1 秒 = `tempo` 个 tick（默认 tempo=20，即 1 tick = 50ms） |
| `layer` | 轨道（音轨）索引，从 0 开始；同一 `(tick, layer)` 只能有一个音符 |
| `instrument` | 0–19 为 NBS 内置乐器；>=20 为自定义音色 |
| `key` | NBS 音高键 0–87；Minecraft 原版音符盒标准音域为 **33–57（F#3–F#5）** |
| `midi` | 实际发声音高；`实际 MIDI = key + 21 + 乐器偏移`（见下表） |
| `note` | 音名写法，如 `"C4"`、`"F#3"`；工具可自动换算 |
| `velocity` | 音量 1–100 |
| `pan` | 声像 0–100，50 为居中 |
| `pitch` | 微调音分（cents），± 值改变音高/做颤音 |

20 种内置乐器（id → 名称 / 偏移）：

| id | 名称 | 偏移 | id | 名称 | 偏移 |
| --- | --- | --- | --- | --- | --- |
| 0 | Harp/Piano | 0 | 10 | Iron Xylophone | 0 |
| 1 | Double Bass | -24 | 11 | Cow Bell | +12 |
| 2 | Bass Drum | 0 | 12 | Didgeridoo | -24 |
| 3 | Snare Drum | 0 | 13 | Bit/Pluck | 0 |
| 4 | Click/Sticks | 0 | 14 | Banjo | 0 |
| 5 | Guitar | -12 | 15 | Pling/Elec | 0 |
| 6 | Flute | +12 | 16–19 | Copper Horn 系列 | 0（19 为 -12） |
| 7 | Bell/Glock | +24 | | | |
| 8 | Chime/Box | +24 | | | |
| 9 | Xylophone | +24 | | | |

要点：不同乐器有各自偏移，因此同一 `key` 的实际音高不同。想写“音高正确”的旋律时，
可用 `midi` 或 `note` 传参，让工具换算；对已存在的音符做音域判断时以 `key` 是否落在
33–57 为准（即“音符盒能直接发出的音”）。

## 3. 项目内置编曲语义

### 3.1 延音 / 伪延音（`sustain_fill`）

NBS 没有音符时值，长音必须拆成一串重复音符（同一轨、同 key/同音色）。`sustain_fill` 在
**每个选中音符与同轨下一个选中音符之间**，用前一个音符的 key/instrument 填充重复音符：

- `interval`：相邻触发点额外间隔（tick）；步长 = `1 + interval`，默认 0 即每 tick 都填。
- `gap`：与下一个原音符之间保留的空 tick 数，默认 0。
- `volumeMode`：`off` 保持原音量；`custom` 按 `minVelocity` + `ease` 淡出；`timbre` 按音色
  SF2 包络取衰减（更接近真实乐器余音）。旧参数 `fade=true` 等价 `custom`。
- `ease`：`linear` / `easeIn` / `easeOut` / `quadIn` / `quadOut`。
- 已存在音符的位置不会被覆盖；最后一个音符会额外向后延长到 `+4 tick`。
- 至少需要 2 个选中音符；可传 `tickStart/tickEnd/layers` 等过滤器自动选中（按过滤结果
  选中后再填充，作用于所有匹配音符所在轨）。

注意：`sustain_fill` 处理的是钢琴卷帘当前选中集；不传过滤器时需先用 `select_notes` 选中。

### 3.2 清除延音（`clear_sustain`）

把同一轨内“tick 连续且 key、instrument 相同”的重复音符视为一组延音，对选中音符/过滤结果
执行：每组只保留前 `keep` 个（`keep<=0` 时按 1 处理）。适合在压缩或导入后清理过密的
伪延音。

### 3.3 颤音（pitch 微调）

项目 UI 的颤音是在原音符后方按固定间隔生成同 key 延续音符，并把 `pitch` 交替设为
`+depth` / `-depth` 音分（step 1–16 tick，depth 1–100 音分，length 2–64 tick，不覆盖已有
音符）。MCP 暂未提供专用颤音工具，可用 `add_notes`（带 `pitch` 值）或 `update_notes` 的
`set:{pitch:...}` 手动实现；长音仍需先用重复音符构成。

### 3.4 上下起伏（`arpeggio_tracks`）

按时间顺序（同 tick 按 layer）排列选中音符，每首个音符依次放到 `pattern` 指定的轨道偏移，
循环复用。`pattern` 形如 `"1|2|1|3"`：第 1 个音符放基准轨，第 2 个放基准轨+1，第 3 个
回基准轨，第 4 个放基准轨+2。基准轨是选中区域最上面的轨；不够的轨会自动创建。目标
位置已被未选中音符占用时，该音符保留原轨。

### 3.5 转 8 度内（`transpose_to_octave_range`）

把所有超出 Minecraft 标准音域（key 33–57）的音符按八度折叠：低于 33 的反复 +12，高于
57 的反复 -12，最后钳制到 0–87。会改变音名绝对八度，但旋律轮廓不变。

### 3.6 智能音域处理（`range_process`）

按音轨把音符收进 Minecraft 标准音域 F#3–F#5（key 33–57）。参数：

| 参数 | 说明 |
| --- | --- |
| `mode` | `0` 不启用偏移（只尝试替代）；`1` 单独音符归一法（每个越界音符各自八度折叠）；`2` 整体八度偏移法（整条轨找 12 的倍数偏移，使越界最少）；`3` 整体音调偏移法（整条轨找任意半音偏移，使越界最少） |
| `layers` | 应用音轨索引列表；省略 = 全部音轨 |
| `substitute` | 是否启用音色替代（默认 `true`） |
| `forceFold` | 偏移+替代后仍越界的音符强制八度折叠进 33–57 |

处理顺序：**先应用偏移 → 再音色替代 → 最后可选强制归位**。音色替代对鼓类（instrument
2/3/4）直接跳过。替代链默认：高频 Harp→Flute→Chime 等，低频 Harp→Guitar→Bass；替代时
目标音转换 `key` 使实际发声音高保持不变（用乐器偏移抵消），保证听感不变但能由音符盒
发声。链条用尽仍越界则保持越界，除非 `forceFold=true`。

### 3.7 音色拟合（MIDI 导入概念）

项目 MIDI 导入的“音色拟合”会为外来 MIDI 乐器挑选 1–3 个 NBS 音色槽叠加（多个音色同时
演奏同一音符的不同音高，以模拟原音色质感）。MCP 没有直接调用导入器的工具，但可以用同样
思路手动实现：在同一 tick、同一发声时刻，把多个音符放到不同轨道（`layer`）并选不同
`instrument`，用 `pan`/`velocity` 微调混合比例。务必控制节奏，叠加会显著增加音符数。

### 3.8 歌曲压缩（`compress_song`）

项目压缩器在尽量听感不变的前提下去掉冗余/被掩蔽的音符并重排轨道：

| 参数 | 说明 |
| --- | --- |
| `quality` | 0–1，越大保留越多；`0.99` 约等于只去重 |
| `model` | `heuristic`（启发式）或 `presence`（存在感模型） |
| `reorder` | 是否重排轨道（默认 true） |
| `lightenLayers` | 需要减轻的音轨索引列表 |
| `excludeLayers` | 不参与压缩的音轨索引列表 |
| `pseudoSustain` | 允许把伪延音纳入压缩策略 |

`quality` 会结合当前工程的每拍 tick 数解析，无需手算。压缩后音符数减少、轨道可能重排，
如需回退用 `undo`。

### 3.9 时间缩放与空轨清理

- `scale_timing(factor)`：所有 tick 乘以系数（四舍五入），如 0.5 使歌曲时长减半，tick 重叠时
  保留后写音符。
- `remove_empty_tracks`：删除无音符轨道并重映射剩余音符的 layer。

## 4. 歌词工具

歌词是**额外轨道**，不是 NBS 音轨：不写入 `.nbs`，随工程元数据持久化，在钢琴卷帘里按
`after` 字段显示在第 `after` 条 NBS 轨道下方（`-1` 表示最上方）。最多 16 条歌词轨。

| 工具 | 作用 |
| --- | --- |
| `get_lyrics` | 查询轨道与歌词块；可按 `lane`、`tickStart`、`tickEnd`、`textContains` 过滤 |
| `add_lyric` | 在 `(tick, lane)` 新增或替换一条歌词，`duration` 为 tick 数（默认 4） |
| `add_lyrics` | 批量新增/替换（一次撤销点），每项 `{tick,text,lane,duration}` |
| `update_lyric` | 按 `id`/`ids` 或 `tick(+lane)` 修改 `set` 内的 `text/duration/tick/lane` |
| `remove_lyrics` | 按 `id`/`ids`/过滤条件删除；`all=true` 清空全部 |
| `set_lyrics` | 用给定列表整体替换歌词 |
| `add_lyric_lane` / `set_lyric_lane` / `remove_lyric_lane` | 增加/重命名或移动显示位置/删除歌词轨（删除轨会一并删掉其歌词块） |

歌词块字段：`id, tick, lane, text, duration`；工具按同 `tick+lane` 覆盖，适合按乐句逐段
写入。歌词不会进入 `render_audio` 的音频。

## 5. 参考音频工具

参考音频是另一类额外轨道（最多 16 条）：用于对齐、对拍或对照旋律，**不写入 `.nbs`，也不
参与 `render_audio` 离线渲染**。解码后的音频数据只保存在页面内存里，刷新后轨道与音频块
仍在但会标记缺失，需要重新导入。

| 工具 | 作用 |
| --- | --- |
| `get_audio_tracks` | 查看音频轨、音频块与已解码缓冲 |
| `add_audio_lane` / `set_audio_lane` / `remove_audio_lane` | 管理音频轨（名称、音量 0–200、静音、显示位置 `after`） |
| `import_reference_audio` | 以 base64 上传 wav/mp3/ogg，解码后放到指定 `lane` 的 `startTick` 处；`gain` 0–2；`durationTicks` 不传则按音频时长和当前 tempo 换算；`offsetSec` 为音频内起始偏移 |
| `update_audio_clip` | 修改音频块的 `tick/lane/dur/gain/offsetSec/bufferName` |
| `remove_audio_clips` | 按 `id`、`lane` 或 `all=true` 删除音频块 |

典型用法：用户给一段旋律音频时，`import_reference_audio` 导入 → 用 `get_audio_tracks`
查看时长 → 把音频块放在歌曲起点作时间参照，再写 NBS 音符对齐。

## 6. 离线渲染试听（`render_audio`）

无需打开导出弹窗，直接让编辑器把任意 tick 范围离线渲染成可播放音频：

- `startTick`：起始 tick（含，默认 0）；`endTick`：结束 tick（**不含**，默认到全曲结尾）。
- `format`：`wav`（默认，无损、兼容性最好）或 `mp3`（体积小，适合长曲目）；`kbps` 64–320（默认 192）；`sampleRate` 可选。
- `styleId`：`dry`（默认，无混响）、`ktv`、`live`、`hall`、`club`、`rock`、`retro`、`clear`。
- 返回：一段 JSON 元数据（`filePath` 服务端临时保存路径、`bytes`、`durationSeconds`、
  `noteCount`、`startTick/endTick`、`styleId`、`tempo`、`sampleRate`、`channels`、
  `customInstrumentNotesSkipped` 等），音频 ≤ 4 MB 时同时附带一个可播放的 MCP audio 内容块；
  超过时只落盘并给出 `filePath`，可缩小范围或改用 `format:"mp3"`。
- 规则：尊重轨道静音/独奏（静音轨不渲染，有独奏时只渲染独奏轨）；只渲染 `instrument`
  0–19 与已加载样本的自定义音色，缺失自定义音色会被跳过并计入 `customInstrumentNotesSkipped`；
  不混入参考音频轨；混响风格会在歌曲尾部加余量。
- 性能：范围越小渲染越快。整曲较长或音符极密时建议先渲染小节片段试听；一次渲染时间
  过长请缩小 `[startTick, endTick)` 重试。

试听流程建议：每次结构性改动后 `render_audio(startTick, endTick)` 渲染 1–2 小节确认音高、
节奏与音量，再继续下一步。

## 7. 推荐编曲工作流

1. `bridge_status` → `get_nbs_skill`（本文件）→ `get_state` / `analyze_song`。
2. 规划轨道：`add_layer` / `set_layer`（命名、音量、声像）。
3. 写入骨架：`add_chord_progression`、`add_bassline`、`add_drum_pattern`、`add_scale_run`、
   `add_arpeggio`、`add_melody`，或直接 `add_notes` 批量写旋律。
4. 长音处理：`select_notes` + `sustain_fill`（`volumeMode:"timbre"` 更自然，或 `custom` 淡出）；
   之后可用 `clear_sustain` 清理过密延音。
5. 音域与可演奏性：`range_process`（模式 2/3 + `substitute:true` + `forceFold:false`），
   必要时 `transpose_to_octave_range` 或 `forceFold:true`。
6. 织体变化：`arpeggio_tracks` 做跨轨起伏；`humanize_notes` / `swing_notes` / `scale_velocity`
   增加人性化。
7. 试听：`render_audio` 渲染片段核对；有问题用 `update_notes` / `remove_notes` / `undo` 修正。
8. 收尾：`compress_song`（`quality` 先高后低试探）、`remove_empty_tracks`、`set_song_meta`。
9. 全曲 `render_audio` 检查整体；满意后 `export_nbs` 交付，并按需补充歌词（`add_lyrics`）。

## 8. 工具速查

- 状态：`bridge_status` `get_nbs_skill` `get_state` `analyze_song` `get_layers`
  `get_instruments` `get_notes` `get_selection` `get_playback` `get_view`
- 歌曲：`new_song` `load_nbs` `export_nbs` `export_json` `set_song_meta` `set_tempo` `save_local`
  `undo` `redo` `clear_notes`
- 音符：`add_note` `add_notes` `remove_notes` `update_notes` `move_notes` `transpose_notes`
  `copy_paste_notes` `duplicate_range` `quantize_notes` `humanize_notes` `swing_notes`
  `scale_velocity` `set_pan` `remove_duplicate_notes` `select_notes` `select_all`
  `clear_selection` `delete_selected`
- 轨道：`add_layer` `remove_layer` `set_layer` `clear_layer` `move_layer`
- 播放与视图：`play` `pause` `stop` `seek` `switch_view` `set_instrument` `set_tool` `show_toast`
- 编曲功能：`sustain_fill` `clear_sustain` `arpeggio_tracks` `transpose_to_octave_range`
  `range_process` `remove_empty_tracks` `compress_song` `scale_timing`
- 生成器：`add_chord` `add_arpeggio` `add_scale_run` `add_drum_pattern` `add_bassline`
  `add_chord_progression` `add_melody`
- 歌词：`get_lyrics` `add_lyric` `add_lyrics` `update_lyric` `remove_lyrics` `set_lyrics`
  `add_lyric_lane` `set_lyric_lane` `remove_lyric_lane`
- 参考音频：`get_audio_tracks` `add_audio_lane` `set_audio_lane` `remove_audio_lane`
  `import_reference_audio` `update_audio_clip` `remove_audio_clips`
- 渲染：`render_audio`
