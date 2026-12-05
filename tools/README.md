# tools

本项目自带的辅助工具集合。这里的每个子目录都可以看作一个独立的子项目，用于生成数据、离线构建、桌面打包，或保存开发期的一次性分析脚本。

## 目录结构

```
tools/
├── analyze_sf2.py           # 解析 SoundFont，生成 GM 包络特征
├── analyze_nbs.py           # NBS 音色 ↔ GM 采样拟合分析 (纯 DSP 旧版)
├── analyze_nbs_embed.py     # 预训练音频嵌入模型 (CLAP/MERT) 音色匹配 (推荐)
├── verify_timbre_sustain.js # 音色拟合 + 带音量延音的自动校验
├── nbs_timbre_report.json   # analyze_nbs.py 的完整分析结果
├── build/                   # 离线单文件构建
├── packaging/               # Windows 桌面端打包 (Tauri / MSIX)
├── blbl-toy/                # 离线构建产物 (git 忽略，可重建)
└── _workspace/              # AI / 开发临时工作区 (git 忽略)
```

## 数据生成脚本

### analyze_sf2.py

解析 `.trae/FluidR3_GM.sf2`，生成 `src/static/data/gm_sf2_profile.json`（GM 0..127 的包络特征）。

```bash
python tools/analyze_sf2.py
```

输出每个 program 的
`is_sustained / decay_ms / curve / env[12] / env_window_ms / silence_ms / loop_frac / peak_rms / tail_rms`，
供前端「带音量变化的延音」生成淡出曲线。

- RMS 包络做 150ms 移动平均平滑，消除循环采样/颤音抖动；
- **包络按绝对时间标注**：`env_window_ms` 是 env 覆盖的真实毫秒数，前端按
  `elapsed_ms / env_window_ms` 取包络，不再把不同长度的衰减统一拉伸到 4s；
- 非延音音色的 env 强制单调非增，并在衰减到静音时把末点归零，前端据此停止生成无声延音；
- `silence_ms` 是衰减到 -34dB 的时间，`loop_frac` 是循环段相对峰值的能量（用于延音检测分级）；
- 同时输出 `gm_sf2_profile.js`（`window.GM_SF2_PROFILE_DATA`），让 `file://` 离线包也能读取真实包络；
- 只用 numpy（内置最小 SF2 解析器）。

### analyze_nbs.py

对比 `src/static/sounds/*.ogg`（NBS 20 种音色）与 FluidR3 GM 采样，生成旧版纯 DSP 音色拟合数据：

- `tools/nbs_timbre_report.json`（完整特征与各 program 候选排名）
- `tools/nbs_timbre_match_dsp.json`（旧版 DSP 结果，仅用于诊断）

> 前端实际消费的 `src/static/data/gm_timbre_match.{json,js}` 由
> `analyze_nbs_embed.py` 生成；旧脚本不再覆盖它。

```bash
python tools/analyze_nbs.py
```

方法：**语义先验（GM 官方乐器族 + Minecraft 听感共识）为主，音高归一化后的 mel/包络频谱细化为辅**。
对每个 program 穷举单音色、2 音色组合、3 音色组合，分别输出 few / moderate / many 三档推荐。

注意：FluidR3 的 `phdr` 是乱序的，读取采样必须经 preset 号 -> phdr 索引映射，
不能把 program 号直接当作 phdr 索引（旧版 bug，会把钢琴取成 Gun Shot）。

### analyze_nbs_embed.py —— 预训练音频嵌入模型匹配（推荐）

用音频嵌入模型判断「听起来像不像」，不依赖手写乐器族优先级：

```bash
# 一次性准备（独立 venv, 不污染系统 Python）
python -m venv tools/.venv
tools/.venv/Scripts/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
tools/.venv/Scripts/python -m pip install transformers soundfile numpy

# 生成数据（国内网络可用 hf-mirror 镜像，脚本默认已设置）
tools/.venv/Scripts/python tools/analyze_nbs_embed.py
```

流程：
1. 把全部 NBS 采样与 128 个 GM program 采样统一采样率、音高（MIDI 66）和长度；
2. 用模型提取 embedding；
3. **全量穷举**单音色 / 2 音色 / 3 音色组合（双音色权重 0.1~0.9，三音色覆盖均分与主音色主导等分配）；
4. 对每档 Top-N 组合做**真实时域混音**，重新提取 embedding 验证；
5. 按音符数量分档，每档只保留该档最优；另给出全局最优（smart）。

输出 `tools/nbs_timbre_embed_report.json`、`src/static/data/gm_timbre_match.json`
以及离线内嵌版 `gm_timbre_match.js`：

| 档位 | 含义 |
| --- | --- |
| `few` | 1 个音色的全量最优 |
| `moderate` | 2 个音色的全量最优 |
| `many` | 3 个音色的全量最优 |
| `smart` | 三档中分数最高者（无视等级，只追求最像） |

- `few / moderate / many` 带语义锚点（GM 表主音色 + 乐器族先验），
  全量遍历但不会把钢琴带到完全无关的音色；
- `smart` 不加先验，是纯模型/声学的全局最优，可能改变主音色；
- 每个组合同时输出 `weights`（匹配权重，副槽按比例降低）与
  `flat_weights`（全 1，对应界面的“副槽音量：全部 100”）。

> 模型只用于生成数据，不会进入浏览器包。`tools/.venv/` 与模型缓存不纳入版本库。

### verify_timbre_sustain.js

校验音色拟合与延音生成（Node，无需浏览器）：

```bash
node tools/verify_timbre_sustain.js
```

检查项：未启用拟合时钢琴回退 Harp、四档组合（few/moderate/many/smart）槽位与权重有效、
`flat_weights` 全为 1、钢琴延音单调衰减并在静音后停止、弦乐中段不应被压到 0.2、
离线内嵌数据可加载。

## 构建与打包

### build/ —— 离线单文件构建

`build_local.js` 把 `src/` 下的 OGG 音色编码为 base64 内嵌表，并连同完整前端资源复制到
`tools/blbl-toy/`，使其在 `file://` 协议下双击即可离线使用。

```bash
node tools/build/build_local.js            # 默认 src/ -> tools/blbl-toy/
node tools/build/build_local.js --out dir  # 自定义输出
npm run build                              # 同上
```

Windows 下也可直接运行 `tools/build/build_local.bat`。

### packaging/ —— Windows 桌面端打包

基于 Tauri 生成绿色版 exe 与 MSIX 安装包，调用前需先完成 `build/` 的前端构建。

| 文件 | 用途 |
| --- | --- |
| `build.ps1` | 生成免安装绿色版 exe（输出到 `packaging/dist`） |
| `build-msix.ps1` | 生成 MSIX 安装包（输出到 `packaging/output`） |
| `install-unsigned.ps1` | 安装本地未签名测试包 |
| `run-as-admin.bat` / `install-unsigned.cmd` | 自动提权入口 |

- `src-tauri/` 为 Tauri 工程源码；`target/`、`gen/`、`dist/`、`output/` 为编译缓存与产物（git 忽略）。
- 打包前请先运行 `node tools/build/build_local.js` 生成 `tools/blbl-toy/`。

### blbl-toy/

`build_local.js` 的默认输出目录，内容完全由脚本生成，可随时删除重建，不纳入版本库。

## _workspace/

开发期与 AI 协作产生的临时文件统一放在这里，按类型分类，整体不纳入版本库：

```
_workspace/
├── scripts/    # 一次性调试 / 验证 / 采集脚本 (js, py)
├── shots/      # 页面截图
├── reports/    # 扫描与校验输出 (txt)
└── fixtures/   # 测试夹具 (html, wav)
```
