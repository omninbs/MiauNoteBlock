# MiauNoteBlock MCP 工具（本地直连版）

让 AI 客户端（Trae、Claude Desktop、Cursor 等）通过 MCP 工具实时控制
`https://www.webnbs.com` 里打开的 MiauNoteBlock 编辑器，辅助编曲。
不需要自己部署服务器，歌曲数据不经过第三方服务器。

本目录就是完整的独立工具包，既可直接使用仓库里的 `mcp/`，也可单独打包分发。

## 环境要求

- Python 3.10 及以上（开发与测试环境为 Python 3.14）
- 浏览器：Edge / Chrome（推荐 Chromium 内核）
- 支持 stdio 的 MCP 客户端

## 快速开始

1. 让 Python 自动安装依赖（首次需要联网；在仓库根目录运行用 `python mcp/start_mcp.py`，
   解压独立包后在包目录内运行 `python start_mcp.py`）：

   ```bat
   python mcp/start_mcp.py --install-only
   ```

   也可以跳过这一步：直接启动时若缺少 `mcp` 包，启动器会自动执行
   `pip install -r requirements.txt`（安装日志输出到 stderr，不会破坏 MCP 协议）。

2. 在 AI 客户端的 MCP 配置中添加（以 Trae 的 `mcp.json` 为例；请把路径换成
   `start_mcp.py` 所在的实际位置）：

   ```json
   {
     "mcpServers": {
       "noteblockweb": {
         "command": "python",
         "args": ["D:\\path\\to\\mcp\\start_mcp.py"]
       }
     }
   }
   ```

   Windows 建议把 `command` 写成 Python 的绝对路径（例如
   `C:\\Users\\你的用户名\\AppData\\Local\\Programs\\Python\\Python312\\python.exe`），
   避免客户端环境找不到 `python`。
   也可以把 `command` 写成 `mcp/run_mcp.cmd`（自动寻找 `python`，找不到时用 `py -3`）。

3. 打开 `https://www.webnbs.com/`，进入 **设置 → 通用 → 本地 MCP**，
   点击「连接本地 MCP」，连接状态变为「已连接本地 MCP」即可。
4. 在 AI 对话里调用 `bridge_status`，`localWebSocket.connected` 为 `1` 表示已连通；
   之后即可使用 `get_state`、`get_notes`、`add_note`、`add_chord_progression`、`export_nbs`
   等全部工具。

## 连接不上时

- 新版 Edge / Chrome 的 **Local Network Access** 检查可能直接拦截公网页面访问 `127.0.0.1`
  而不弹出授权框。最稳妥的做法：给浏览器快捷方式的目标后面加
  `--disable-features=LocalNetworkAccessChecks` 后用它打开网页；
  若你的浏览器版本提供站点权限，也可以在站点设置里允许 `https://www.webnbs.com` 的
  「本地网络访问」。
- 确认本地 MCP 进程已启动（AI 客户端已拉起 `start_mcp.py`），且网页设置里点击了「连接本地 MCP」。
- 自定义端口：MCP 启动参数加 `--ws-port 17891`，网页地址对应加
  `?mcp=ws://127.0.0.1:17891`（默认 17890 时无需添加）。
- 其他域名的部署：启动参数加 `--allow-origin https://你的域名`
  （默认已允许 `https://www.webnbs.com`、`https://webnbs.com` 与回环地址）。
- 同时开了多个 AI 客户端 / 多个 MCP 进程时，只有一个进程能占用 `17890`；其他进程会自动
  通过占用端口的进程的 `/mcp/command` 代理共享同一个页面连接，`bridge_status` 的
  `transport` 会显示 `hubProxy`。若 `hubProxy` 也不可用，请关闭重复的 MCP 进程并重启。
- 页面每 10 秒发送一次心跳，30 秒内收不到任何消息会判定连接已死并自动重连；设置面板会显示
  「连接已断开，正在重连…」，并显示「服务实例」ID 与 PID，便于确认页面连到了哪个 MCP 进程。
- 如果 AI 客户端提示断开但页面仍显示已连接，先对比 `bridge_status` 的 `server.serverId`
  与页面「服务实例」是否一致；不一致说明页面连到了另一个 MCP 进程，请重启客户端 MCP 并刷新页面。

## 命令行参数

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `--ws-port` | `17890` | 本地 WebSocket 端口，与网页 `?mcp=` 参数一致 |
| `--ws-host` | `127.0.0.1` | 本地 WebSocket 监听地址 |
| `--ws-token` | 空 | 可选共享令牌，要求页面 hello 时携带 |
| `--allow-origin` | 官方域名 + 回环 | 额外允许的页面来源，可重复 |
| `--allow-any-origin` | 关闭 | 接受任意页面来源（不推荐） |
| `--url` / `--token` | `http://127.0.0.1:8000` / 空 | 自托管服务器的 HTTP 桥接回退地址与令牌 |
| `--no-ws` | 关闭 | 关闭本地 WebSocket，只用 HTTP 桥接 |

## 工具一览

- **查询**：`bridge_status` `get_bridge_snippet` `get_state` `get_notes` `get_layers`
  `get_instruments` `get_selection` `get_playback` `get_view` `analyze_song`
- **歌曲**：`new_song` `set_song_meta` `set_tempo` `load_nbs` `export_nbs` `export_json`
  `undo` `redo` `clear_notes` `save_local`
- **音符编辑**：`add_note` `add_notes` `remove_notes` `update_notes` `move_notes`
  `transpose_notes` `copy_paste_notes` `duplicate_range` `quantize_notes` `humanize_notes`
  `swing_notes` `scale_velocity` `set_pan` `remove_duplicate_notes` `select_notes`
  `select_all` `clear_selection` `delete_selected`
- **轨道**：`add_layer` `remove_layer` `set_layer` `clear_layer` `move_layer`
- **播放 / 视图**：`play` `pause` `stop` `seek` `switch_view` `set_instrument` `set_tool` `show_toast`
- **内置功能**：`sustain_fill` `clear_sustain` `arpeggio_tracks` `transpose_to_octave_range`
  `range_process` `remove_empty_tracks` `compress_song` `scale_timing`
- **编曲生成**：`add_chord` `add_arpeggio` `add_scale_run` `add_drum_pattern`
  `add_bassline` `add_chord_progression` `add_melody`
- **歌词**：`get_lyrics` `add_lyric` `add_lyrics` `update_lyric` `remove_lyrics` `set_lyrics`
  `add_lyric_lane` `set_lyric_lane` `remove_lyric_lane`
- **参考音频**：`get_audio_tracks` `add_audio_lane` `set_audio_lane` `remove_audio_lane`
  `import_reference_audio` `update_audio_clip` `remove_audio_clips`
- **AI 指南与渲染**：`get_nbs_skill`（返回内置 NBS 编曲指南，解释延音、音色拟合/替代、
  智能音域处理、压缩等概念）、`render_audio`（离线渲染任意 tick 范围或全曲为 wav/mp3，
  默认 wav 无损格式，保存到系统临时目录并在 4 MB 内附带可播放的 MCP 音频内容，供多模态 AI 试听）

音高支持 `key`（NBS 键位 0–87）、`midi`（实际 MIDI 音高）与 `note`（如 `C4`、`F#3`）；
乐器支持编号（0–19）或名称（`harp`、`bass`、`flute`、`pling` 等）。

设置面板的「本地 MCP」分组会显示当前连接状态、服务地址、最近一次 AI 调用（命令名、
时间、成功/失败与错误信息）以及已响应的调用次数，方便确认 AI 是否真的连上了页面。

## 文件说明

| 文件 | 说明 |
| --- | --- |
| `server.py` | MCP stdio 服务端，注册全部工具 |
| `SKILL.md` | NBS 编曲指南（`get_nbs_skill` 返回，随包分发） |
| `ws_bridge.py` | 本地 WebSocket 服务（纯标准库实现） |
| `start_mcp.py` | 启动器：缺少依赖时自动安装，然后启动服务 |
| `requirements.txt` | Python 依赖（`mcp>=2.0.0`） |
| `run_mcp.cmd` / `run_mcp.sh` | Windows / macOS·Linux 启动脚本 |
| `loader.js` | 备用控制台注入片段（页面尚未更新时使用） |

> 页面执行器源码位于主仓库 `src/static/js/modules/42-mcp-bridge.js`；
> 单独打包时会把该文件复制到包内 `42-mcp-bridge.js`，供 `/bridge.js` 与
> `get_bridge_snippet` 使用。
