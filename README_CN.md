<div align="center">

<!-- LOGO为AI生成 -->
<img src="docs/logo.jpg" alt="MiauNoteBlock" width="1280" />

# MiauNoteBlock - 新一代NBS编辑器

**一款完全在浏览器中运行的跨平台我的世界音符盒（NBS）音乐编辑器。**

*编曲、编辑、试听、导出，全程无需安装，功能强大、丰富，让自动化辅助你快速编曲！*

![Version](https://img.shields.io/badge/Version-4.1.2.0-4a90d9?style=for-the-badge)
[![Stars](https://img.shields.io/github/stars/omninbs/MiauNoteBlock?style=for-the-badge&logo=github&color=f2b705)](https://github.com/omninbs/MiauNoteBlock/stargazers)
[![License](https://img.shields.io/github/license/omninbs/MiauNoteBlock?style=for-the-badge&color=3da639)](./LICENSE)
[![Languages](https://img.shields.io/badge/多语言-10%20种-8a63d2?style=for-the-badge&logo=googletranslate&logoColor=white)](#-支持的界面语言)

[**English**](./README.md) · [**简体中文**](./README_CN.md)

</div>

<div align="center">

### 🎹 [**在线使用 webnbs.com**](https://webnbs.com/) · 🎹 [**备用 nbs.kemya.net**](https://nbs.kemya.net/) · 🎹 [**B 站 Toy 版**](https://www.bilibili.com/toy/webnbs)

</div>

## 🐱 MiauNoteBlock 是什么？

**MiauNoteBlock** 是一款完全运行在浏览器端的 **Minecraft Note Block Studio（NBS）** 编辑器。它的目标是让音符盒编曲在**任何设备**上都能用——电脑、笔记本、平板、手机，打开浏览器就能创作，无需安装、无需插件、也无需把文件上传到服务器。

它读写 Minecraft 音符盒社区通用的标准 `.nbs` 格式，支持 **MIDI** 导入导出，通过**八度转换算法**把任意音乐搬进音符盒音域且尽量不损失听感，还能在本地把作品渲染成 **MP3 / WAV**。

> **隐私优先：** 所有文件都在你的浏览器里处理，不上传、不永久存储。

它最初以 *NoteBlockWeb* 的名字发布，现在正式更名为 **MiauNoteBlock**。

## ✨ 功能特性

### 🎼 编辑

- **多种功能**：音符查找 / 替换（Ctrl+F）、延音填充、延音消除、歌曲有损压缩。
- **片段模式**：使用FL Studio的方式去编辑你的歌曲，允许分割、组合、编辑片段。
- **支持多端**：针对 手机端横屏 / 竖屏 和 平板 等触控屏设备进行了优化，你完全可以使用任意设备完成NBS的试听和编辑。
- **音调偏移**：选择了音符，使用滚轮即可快速偏移，按住Shift+滚轮可以偏移八度。
- **自由视图**：允许自由缩放、移动编辑区。
- **视觉特效**：可以开启视觉特效，以提高在播放时的视觉效果。

### 🎧 MIDI转NBS

- **MIDI导入**：领先的MIDI转NBS生成器。
- **八度转换算法**：在尽量不损失听感的前提下，把音符通过音色替代来转换到八度范围内。
- **延音轨道**：智能检测延音，并通过智能音量淡出实现极佳听感。
- **处理音域**：在保证八度范围内，通过智能替换音色以达到最大听感体验。
- **音色拟合**：使用多种NBS音色去尽可能还原MIDI音色，默认自动检测并选择最优选项。
- **声部分离**：分离旋律的声部到不同轨道，让工程更加标准化。
- **片段分割**：自动寻找重复旋律和音符，将其分割为多个片段。

### 🐈 更多

- **自定义音色**：导入自己的采样，本地保存（元数据存 `localStorage`，音频存 `IndexedDB`）
- **歌曲压缩**：通过物理声音判断，在不大幅度降低听感的情况下，通过算法删除存在感低的音符，来减少歌曲总音符数量。
- **创作辅助工具**：提高编曲效率，可一键实现填充延音等高效创作辅助。
- **个性化设置**：最重要的是一个好心情，所以本软件支持自定义背景图片，且提供了一些个性化选项。

## 🖼️ 截图

<table>
<tr>
<td align="center" width="50%"><img src="docs/pics1.png" alt="音色拟合" style="width:100%;height:100%;aspect-ratio: 945 / 593;overflow:hidden;"></td>
<td align="center" width="50%"><img src="docs/pics2.png" alt="后处理" style="width:100%;height:100%;aspect-ratio: 945 / 593;overflow:hidden;"></td>
</tr>
<tr>
<td align="center" width="50%"><img src="docs/pics3.png" alt="脚本设置" ></td>
<td align="center" width="50%"><img src="docs/pics4.png" alt="轨道查看" ></td>
</tr>
<tr>
<td align="center" width="50%"><img src="docs/pics7.png" alt="右键菜单" ></td>
<td align="center" width="50%"><img src="docs/pics8.png" alt="功能展示" ></td>
</tr>
<tr>
<td align="center" width="50%"><img src="docs/pics5.png" alt="NBS模式" ></td>
<td align="center" width="50%"><img src="docs/pics6.png" alt="片段模式" ></td>
</tr>
</table>

## 🌍 支持的界面语言

| 语言 | Locale | 语言 | Locale |
| --- | --- | --- | --- |
| English (United States) | `en-US` | 简体中文 | `zh-CN` |
| Español | `es-ES` | Português (Brasil) | `pt-BR` |
| Русский | `ru-RU` | Deutsch | `de-DE` |
| Français | `fr-FR` | 日本語 | `ja-JP` |
| 한국어 | `ko-KR` | Bahasa Indonesia | `id-ID` |

> 翻译由 AI 生成，可能并不完全准确。

## 🚀 本地运行

### 开发服务器

```bash
# 安装 Python 依赖
pip install fastapi uvicorn pyyaml
```

正常启动服务：
```bash
# 启动服务（读取 config.yaml，默认端口 8000）
python app.py
```

自动更新（跟随 `branch` 头）：`auto_update.mode`：`off`（默认）/ `poll`（`poll.interval` 随机等待）/
`webhook`（`/api/update/webhook` + `webhook.secret`，`webhook.cooldown` 随机等待）；
`--auto-update` 强制 `poll`；删除 `server/auto_update.py` 即卸载。

> [!WARNING]
> 出于安全考虑，**不要开启自动更新功能！**除非你的服务器不重要！

访问 `http://127.0.0.1:8000`。首次启动会自动生成 `config.yaml`，用于配置监听地址与端口、隐私声明、应用内更新日志、SoundFont 下载地址以及 SEO 元数据。

### 离线包

```bash
node build_local.js    # Windows 下也可直接双击 build_local.bat
```

产物在 `blbl-toy/`：20 个 OGG 音色样本以 base64 内嵌，双击 `index.html` 即可在 `file://` 下打开，**不需要服务器，也不需要安装**。

## 🧩 嵌入到其他网站

MiauNoteBlock 支持通过 `iframe` 嵌入，可作为**只读预览**或**内嵌编辑器**使用。NBS 文件通过 `postMessage` 传递，不会上传到服务器。

默认使用主站 `webnbs.com`。主站偶尔可能因访问量过大导致性能不足、短时间无法打开，建议按下面的方式在超时后自动切换到备用站 `nbs.kemya.net`。备用站功能与主站一致。

### 站点选择与自动回退

编辑器初始化完成后会向宿主发送 `nbs:ready`。如果主站在约 6 秒内没有发出这个事件，就切换 iframe 到备用站：

```html
<iframe id="nbs" style="width:100%;height:520px;border:0" title="NBS"></iframe>
<script>
const PRIMARY = 'https://webnbs.com';
const BACKUP = 'https://nbs.kemya.net';
const QUERY = '/?embed=1&mode=preview'; // 按需追加 &src=...
const frame = document.getElementById('nbs');

let host = PRIMARY;
let ready = false;
frame.src = PRIMARY + QUERY;

const fallbackTimer = setTimeout(() => {
  if (ready) return;
  host = BACKUP;
  frame.src = BACKUP + QUERY;
}, 6000);

window.addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow) return;
  if (e.origin !== PRIMARY && e.origin !== BACKUP) return;
  if (e.data && e.data.type === 'nbs:ready') {
    ready = true;
    host = e.origin; // 后续 postMessage 使用实际来源
    clearTimeout(fallbackTimer);
  }
});

// 传入文件时:
// frame.contentWindow.postMessage(msg, host, [transfer]);
</script>
```

> 6 秒只是建议值，可按网络情况调整；如果主站只是加载较慢，可以适当延长。下面的示例默认使用主站 `webnbs.com`，接入回退逻辑时请把 `NBS_ORIGIN` 换成实际来源 `host`。

### 只读预览（最简方式）

```html
<iframe
  src="https://webnbs.com/?embed=1&mode=preview&src=https://example.com/song.nbs"
  style="width:100%;height:520px;border:0"
  loading="lazy"
  title="NBS Preview"></iframe>
```

`src` 指向的 NBS 文件需要允许跨域访问（CORS），适合静态页面快速展示。

### 通过 postMessage 传入与更新

宿主页面收到 `nbs:ready` 后发送 `nbs:load`；文件变化时再发送 `nbs:update`。`ArrayBuffer` 通过 transfer 零拷贝传递。

```html
<iframe id="nbs" src="https://webnbs.com/?embed=1&mode=preview"
        style="width:100%;height:520px;border:0"></iframe>
<script>
const NBS_ORIGIN = 'https://webnbs.com';
const frame = document.getElementById('nbs');

window.addEventListener('message', async (e) => {
  if (e.origin !== NBS_ORIGIN) return;
  if (e.data.type === 'nbs:ready') {
    const buf = await fetch('/song.nbs').then(r => r.arrayBuffer());
    frame.contentWindow.postMessage(
      { type: 'nbs:load', data: buf, filename: 'song.nbs', revision: 1 },
      NBS_ORIGIN, [buf]
    );
  }
});
</script>
```

### 内嵌编辑与原位保存

`mode=edit` 时编辑器默认只读，宿主发送 `nbs:hello { canSaveInPlace: true }` 后才解锁编辑。保存时编辑器发送 `nbs:save`，由宿主使用 File System Access API 写回原文件：

```js
const NBS_ORIGIN = 'https://webnbs.com';
const frame = document.getElementById('nbs');
let fileHandle = null;

async function openLocalNbs() {
  [fileHandle] = await showOpenFilePicker({
    types: [{ description: 'NBS', accept: { 'application/octet-stream': ['.nbs'] } }]
  });
  const perm = await fileHandle.requestPermission({ mode: 'readwrite' }).catch(() => 'denied');
  const file = await fileHandle.getFile();
  const buf = await file.arrayBuffer();

  frame.contentWindow.postMessage(
    { type: 'nbs:hello', mode: 'edit', canSaveInPlace: perm === 'granted' },
    NBS_ORIGIN
  );
  frame.contentWindow.postMessage(
    { type: 'nbs:load', data: buf, filename: file.name, revision: 1 },
    NBS_ORIGIN, [buf]
  );
}

window.addEventListener('message', async (e) => {
  if (e.origin !== NBS_ORIGIN || e.data.type !== 'nbs:save') return;
  try {
    if (await fileHandle.queryPermission({ mode: 'readwrite' }) !== 'granted') {
      throw Object.assign(new Error('需要重新授权'), { code: 'permission-prompt' });
    }
    const w = await fileHandle.createWritable();
    await w.write(e.data.data);
    await w.close();
    frame.contentWindow.postMessage(
      { type: 'nbs:saved', revision: e.data.revision },
      NBS_ORIGIN
    );
  } catch (err) {
    frame.contentWindow.postMessage({
      type: 'nbs:save-error',
      revision: e.data.revision,
      code: err.code || 'write-failed',
      message: err.message
    }, NBS_ORIGIN);
  }
});
```

### 参数与消息

| 参数 | 说明 |
| --- | --- |
| `embed=1` | 启用嵌入模式 |
| `mode=preview` | 只读预览（默认） |
| `mode=edit` | 内嵌编辑器，需宿主确认保存能力 |
| `fallback=readonly` | 宿主不支持原位保存时切换只读（默认） |
| `fallback=download` | 宿主不支持时允许编辑，保存走下载 |
| `src=URL` | 只读预览的 NBS 直链兜底，需 CORS |
| `parentOrigin=URL` | 可选，限定接收消息的父页来源 |
| `autosave=host` | 编辑模式内容变化后自动回传保存 |

| 消息 | 方向 | 说明 |
| --- | --- | --- |
| `nbs:ready` | 编辑器 → 宿主 | 编辑器初始化完成 |
| `nbs:hello` | 宿主 → 编辑器 | 告知模式、是否可原位保存、降级方式 |
| `nbs:load` / `nbs:update` | 宿主 → 编辑器 | 传入或更新 NBS（`ArrayBuffer`） |
| `nbs:loaded` | 编辑器 → 宿主 | 加载完成，附歌曲元信息 |
| `nbs:save` | 编辑器 → 宿主 | 编辑结果（`ArrayBuffer`），由宿主落盘 |
| `nbs:saved` / `nbs:save-error` | 宿主 → 编辑器 | 保存结果 |
| `nbs:command` | 宿主 → 编辑器 | `play` / `pause` / `stop` / `save` |

> File System Access API 目前仅桌面 Chromium 系支持；其他浏览器会按 `fallback` 切换为只读或下载。跨域嵌入请使用 HTTPS，并始终校验 `event.origin`。服务端默认不发送 `X-Frame-Options`，可直接嵌入；若使用反向代理或自定义 CSP，请允许 `frame-ancestors`。

## 🔌 MCP：让 AI 帮你编曲

项目自带独立的 **MCP（Model Context Protocol）工具**，位于 [`mcp/`](./mcp/README.md)，可以让 AI 客户端（Trae、Claude Desktop、Cursor 等）直接操作网页里打开的编辑器：查询歌曲、增删改音符、生成和弦 / 琶音 / 鼓点 / 贝斯、执行延音填充与歌曲压缩、导入导出 `.nbs` 等，共 66 个工具。

- **本地直连，无需自建服务器**：在编辑器里打开 **设置 → 通用 → 本地 MCP**，点击「连接本地 MCP」，页面通过 `ws://127.0.0.1:17890` 连到你本机的 MCP 进程，歌曲数据不经过任何第三方服务器。
- **一键启动**：`python mcp/start_mcp.py`，首次运行会自动安装 `mcp` 依赖；也可以用 `mcp/run_mcp.cmd`（Windows）或 `mcp/run_mcp.sh`（macOS / Linux）。
- **接入 AI 客户端**：在 MCP 配置中添加 `"command": "python"`、`"args": ["<项目路径>/mcp/start_mcp.py"]`。
- 详细配置、端口参数、浏览器本地网络授权说明见 [`mcp/README.md`](./mcp/README.md)。

## 👥 参与贡献

欢迎任何规模的贡献——报 Bug、修翻译、加功能、提设计建议都行。

1. **发现 BUG 或有新想法？** 请到 [Issues](../../issues/new/choose) 提交。
2. **翻译：** 10 种语言的词典都在 `src/static/js/i18n.js`，补充或修正文案是很好的入门贡献。

本地开发需要 **Node.js**（用于构建与测试脚本）和 **Python 3**（用于开发服务器）。

交流：QQ 交流群 **2156069838**（分享乐曲、获取技术支持）· 反馈邮箱 `3451392772@qq.com`

## 📜 开源协议

本项目采用 **GNU Affero General Public License v3.0（AGPL-3.0）** 开源协议。

- 允许个人学习、本地自由修改与使用；
- 任何形式的分发（无论免费还是商业）的衍生程序，**必须保持开源、标注原作者，并遵循 AGPL-3.0 协议**；
- 网络服务同样适用：修改后的版本若供他人通过网络使用，**必须公开对应源码**。

我们只是想让更多人能在不同设备上编辑 NBS，同时也加入了很多实用的新颖功能。

完整协议内容见 [LICENSE](./LICENSE)。

## 🤖 关于 AI 生成的代码

**本项目约 80% 的代码由 AI 编写。**

> 虽然它不能保证代码质量完美，但事实证明 AI 确实令人印象深刻。由于个人习惯，有些代码缺乏完美的注释，并充斥着 AI 生成的无关备注。阅读代码时，你可以让 AI 提供协助。

我们不排斥你使用AI编写后提交PR，但是不要不经过review和测试就提交PR，这很烦。

---

<div align="center">

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Canvas](https://img.shields.io/badge/Canvas%202D-000000?style=flat-square&logo=html5&logoColor=white)
![Web Audio](https://img.shields.io/badge/Web%20Audio%20API-9b59b6?style=flat-square&logo=audiomack&logoColor=white)
![Web MIDI](https://img.shields.io/badge/Web%20MIDI%20API-1abc9c?style=flat-square&logo=midi&logoColor=white)
<br/>
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri%202-24C8DB?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=white)

**如果它对你的音符盒创作有帮助，点个 ⭐ Star，这对我很重要！**

<a href="https://github.com/COM1919/MiauNoteBlock/stargazers"><img src="https://img.shields.io/github/stars/COM1919/MiauNoteBlock?style=social" alt="给项目点 Star" /></a>

<sub>用 ❤ 和大量的提示词工程制作，还有时间哦。</sub>

</div>
