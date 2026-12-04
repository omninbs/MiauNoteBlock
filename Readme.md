<div align="center">

<!-- LOGO为AI生成 -->
<img src="/docs/logo.jpg" alt="MiauNoteBlock" width="1280" />

# MiauNoteBlock

**A cross-platform Minecraft Note Block (NBS) music editor that runs entirely in your browser.**

*Compose, edit, preview, export — nothing to install, packed with features, and automation that helps you arrange faster!*

![Version](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fraw.githubusercontent.com%2Fomninbs%2FMiauNoteBlock%2Fmain%2Fconfig.yaml&query=$.release.version&label=Version&color=4a90d9&style=for-the-badge)
[![Stars](https://img.shields.io/github/stars/omninbs/MiauNoteBlock?style=for-the-badge&logo=github&color=f2b705)](https://github.com/omninbs/MiauNoteBlock/stargazers)
[![License](https://img.shields.io/github/license/omninbs/MiauNoteBlock?style=for-the-badge&color=3da639)](./LICENSE)
[![Languages](https://img.shields.io/badge/Languages-10-8a63d2?style=for-the-badge&logo=googletranslate&logoColor=white)](#-supported-languages)

[**English**](./Readme.md) · [**简体中文**](./Readme_CN.md)

</div>

<div align="center">

### 🎹 [**Open nbs.kemya.net/**](https://nbs.kemya.net/) · 🎹 [**Bilibili Toy version**](https://www.bilibili.com/toy/webnbs)

</div>

## 🐱 What is MiauNoteBlock?

**MiauNoteBlock** is a **Minecraft Note Block Studio (NBS)** editor that runs entirely in the browser. Its goal is to make note block arranging available on **any device** — desktop, laptop, tablet or phone. Open a browser and start creating: no installation, no plugins, and no uploads to a server.

It reads and writes the standard `.nbs` format used by the Minecraft note block community, imports and exports **MIDI**, squeezes arbitrary music into the limited note block range with an **octave-shifting algorithm** that preserves the listening experience as much as possible, and renders your work to **MP3 / WAV** locally.

> **Privacy first:** every file is processed inside your browser — never uploaded, never persisted.

It was originally released as *NoteBlockWeb* and has since been renamed to **MiauNoteBlock**.

## ✨ Features

<table>
<tr><td width="50%" valign="top">

**🎼 Editing**
- Full **piano roll** editor built on Canvas
- Standard `.nbs` import / export
- Pencil, eraser, select and play tools
- Marquee multi-select, copy & paste, undo & redo
- Find / replace notes (Ctrl+F)
- Track management, volume and instrument control
- Overlay display of note click counts and block names

</td><td width="50%" valign="top">

**🎧 Audio & MIDI**
- **MIDI import / export**, fully offline
- **Octave-shifting algorithm** that fits music into the note block range with minimal loss of listening experience
- **GM instrument fitting** that maps General MIDI programs to NBS instruments and automatically configures high / low substitute instruments per instrument
- **Automatic sustain-track detection**: sustained timbres such as organ, strings and pads enable sustain automatically
- **SoundFont (SF3 / SF2)** support via SpessaSynth, falling back to the built-in synthesizer on failure
- Render and export **MP3 / WAV** directly in the browser

</td></tr>
<tr><td width="50%" valign="top">

**🐈 And More**
- **Custom instruments**: import your own samples, stored locally (metadata in `localStorage`, audio in `IndexedDB`)
- **Song compression**: perceptual-model-driven note reduction, from "dedupe only" to aggressive compression, with live size estimation
- **QWERTY play mode**: treat the grid as an instrument and play it
- Composition helpers that make arranging smoother
- Fully **offline builds** (`file://`) with embedded audio — just double-click to open

</td><td width="50%" valign="top">

**🌍 Platform**
- Runs in any modern browser; **zero installation** is our headline feature, and native desktop / mobile clients are planned to drop the extra browser chrome.
- **Touch optimized**: continuous pencil / eraser strokes, two-finger panning, landscape drawer
- **10 UI languages** (AI translated)
- Adaptive theme inspired by WinUI 3 / Fluent Design, including Mica / Acrylic translucent materials

</td></tr>
</table>

## 🌍 Supported Languages

| Language | Locale |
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

Translations are AI generated and may not always be accurate.

## 🚀 Run Locally

### Dev server

```bash
# Install Python dependencies
pip install fastapi uvicorn pyyaml

# Start the server (reads config.yaml, default port 8000)
python app.py
```

Then visit `http://127.0.0.1:8000`. On first start a `config.yaml` is generated, covering bind address and port, the privacy statement, the in-app changelog, the SoundFont download URL and SEO metadata.

### Offline package

```bash
node build_local.js       # or double-click build_local.bat on Windows
```

Output lands in `blbl-toy/`: the 20 OGG instrument samples are embedded as base64, so `index.html` opens straight from disk under `file://` — **no server, no installation**.

## 👥 Contributing

Contributions of any size are welcome — bug reports, translation fixes, features, design suggestions.

1. **Found a bug or have an idea?** Open an [Issue](../../issues/new/choose).
2. **Translations:** all 10 language dictionaries live in `src/static/js/i18n.js`; adding or fixing strings is a great first contribution.

Local development needs **Node.js** (for the build script) and **Python 3** (for the dev server).

Community: QQ group **2156069838** (share music, get support) · email `3451392772@qq.com`

## 📜 License

This project is released under the **GNU Affero General Public License v3.0 (AGPL-3.0)**.

- Personal study, local modification and use are allowed;
- Any distributed derivative (commercial or not) **must stay open source, credit the original author and comply with AGPL-3.0**;
- The network clause also applies: if a modified version is offered to others over a network, **the corresponding source must be published**.

We simply want more people to be able to edit NBS on whatever device they have, and we have added plenty of handy new features along the way.

See [LICENSE](./LICENSE) for the full text.

## 🤖 About AI-Generated Code

**Roughly 70% of this project was written by AI.**

> It cannot guarantee perfect code quality, but AI has proven genuinely impressive. Out of personal habit some code lacks thorough comments and is littered with AI-generated asides. Feel free to ask AI for help while reading it.

We are not against PRs written with AI, but please do not submit one without review and testing — that is genuinely annoying.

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

**If it helps your note block work, leave a ⭐ Star — it matters to me!**

<a href="https://github.com/COM1919/MiauNoteBlock/stargazers"><img src="https://img.shields.io/github/stars/COM1919/MiauNoteBlock?style=social" alt="Star this project" /></a>

<sub>Made with ❤, a lot of prompt engineering, and time.</sub>

</div>
