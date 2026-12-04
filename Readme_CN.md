<div align="center">

<!-- LOGO为AI生成 -->
<img src="/docs/logo.jpg" alt="MiauNoteBlock" width="1280" />

# MiauNoteBlock

**一款完全在浏览器中运行的跨平台我的世界音符盒（NBS）音乐编辑器。**

*编曲、编辑、试听、导出，全程无需安装，功能丰富，让自动化辅助你快速编曲！*

![Version](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fraw.githubusercontent.com%2Fomninbs%2FMiauNoteBlock%2Fmain%2Fconfig.yaml&query=$.release.version&label=Version&color=4a90d9&style=for-the-badge)
[![Stars](https://img.shields.io/github/stars/omninbs/MiauNoteBlock?style=for-the-badge&logo=github&color=f2b705)](https://github.com/omninbs/MiauNoteBlock/stargazers)
[![License](https://img.shields.io/github/license/omninbs/MiauNoteBlock?style=for-the-badge&color=3da639)](./LICENSE)
[![Languages](https://img.shields.io/badge/多语言-10%20种-8a63d2?style=for-the-badge&logo=googletranslate&logoColor=white)](#-支持的界面语言)

[**English**](./Readme.md) · [**简体中文**](./Readme_CN.md)

</div>

<div align="center">

### 🎹 [**打开 nbs.kemya.net/**](https://nbs.kemya.net/) · 🎹 [**B 站 Toy 版**](https://www.bilibili.com/toy/webnbs)

</div>

## 🐱 MiauNoteBlock 是什么？

**MiauNoteBlock** 是一款完全运行在浏览器端的 **Minecraft Note Block Studio（NBS）** 编辑器。它的目标是让音符盒编曲在**任何设备**上都能用——电脑、笔记本、平板、手机，打开浏览器就能创作，无需安装、无需插件、也无需把文件上传到服务器。

它读写 Minecraft 音符盒社区通用的标准 `.nbs` 格式，支持 **MIDI** 导入导出，通过**八度转换算法**把任意音乐搬进音符盒音域且尽量不损失听感，还能在本地把作品渲染成 **MP3 / WAV**。

> **隐私优先：** 所有文件都在你的浏览器里处理，不上传、不永久存储。

它最初以 *NoteBlockWeb* 的名字发布，现在正式更名为 **MiauNoteBlock**。

## ✨ 功能特性

<table>
<tr><td width="50%" valign="top">

**🎼 编辑**
- Canvas 实现的完整**钢琴卷帘**编辑器
- 标准 `.nbs` 导入 / 导出
- 画笔、橡皮、选择、演奏等多种工具
- 框选多选、复制粘贴、撤销重做
- 音符查找 / 替换（Ctrl+F）
- 音轨管理、音量与音色控制
- 音符点击次数 / 方块名叠加显示

</td><td width="50%" valign="top">

**🎧 音频与 MIDI**
- **MIDI 导入 / 导出**，完全离线
- **八度转换算法**：在尽量不损失听感的前提下把音乐塞进音符盒音域
- **GM 音色拟合**：把 MIDI 的 General MIDI 音色映射到 NBS 音色，并按乐器自动配置高 / 低替代音色
- **延音轨道自动识别**：风琴、弦乐、Pad 等持续型音色自动启用延音
- 支持 **SoundFont（SF3 / SF2）**，基于 SpessaSynth，失败时回退内置合成器
- 在浏览器内直接渲染导出 **MP3 / WAV**

</td></tr>
<tr><td width="50%" valign="top">

**🐈 更多**
- **自定义音色**：导入自己的采样，本地保存（元数据存 `localStorage`，音频存 `IndexedDB`）
- **歌曲压缩**：基于感知模型的音符精简，从「仅去重」到强力压缩，并实时预估体积
- **QWERTY 演奏模式**：把网格当成乐器来弹
- 创作辅助工具，让编排更顺手
- 完全**离线构建**（`file://`），音频内嵌可直接双击打开

</td><td width="50%" valign="top">

**🌍 平台**
- 任何现代浏览器都能跑，**免安装**就是我们的特点；原生桌面 / 移动客户端已在计划中，用来摆脱浏览器的多余界面。
- **触控优化**：画笔 / 橡皮连续涂抹、双指平移、横屏抽屉
- **10 种界面语言**（AI 翻译）
- 仿 WinUI 3 / Fluent Design 的自适应主题，含 Mica / Acrylic 半透明材质

</td></tr>
</table>

## 🌍 支持的界面语言

| 语言 | Locale |
| --- | --- |
| English (United States) | `en-US` |
| 简体中文 | `zh-CN` |
| Español | `es-ES` |
| Português (Brasil) | `pt-BR` |
| Русский | `ru-RU` |
| Deutsch | `de-DE` |
| Français | `fr-FR` |
| 日本語 | `ja-JP` |
| 한국어 | `ko-KR` |
| Bahasa Indonesia | `id-ID` |

翻译由 AI 生成，可能并不完全准确。

## 🚀 本地运行

### 开发服务器

```bash
# 安装 Python 依赖
pip install fastapi uvicorn pyyaml

# 启动服务（读取 config.yaml，默认端口 8000）
python app.py
```

访问 `http://127.0.0.1:8000`。首次启动会自动生成 `config.yaml`，用于配置监听地址与端口、隐私声明、应用内更新日志、SoundFont 下载地址以及 SEO 元数据。

### 离线包

```bash
node build_local.js    # Windows 下也可直接双击 build_local.bat
```

产物在 `blbl-toy/`：20 个 OGG 音色样本以 base64 内嵌，双击 `index.html` 即可在 `file://` 下打开，**不需要服务器，也不需要安装**。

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

**本项目约 70% 的代码由 AI 编写。**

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
