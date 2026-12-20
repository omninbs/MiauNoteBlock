"""
MiauNoteBlock - 基于网页的 NBS 音符块编曲工具
FastAPI 静态托管服务

说明: NBS/MIDI 的解析、转换与播放已全部在浏览器端完成 (static/js/nbs_client.js),
服务端仅负责托管前端静态文件并提供少量配置接口。
"""
import os
import re
import json
import shutil
import tempfile

from fastapi import FastAPI
from fastapi.responses import HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware

# 项目根目录: 后端代码位于 server/, 但配置、src、缓存与备份都相对项目根
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 版本号唯一来源: 页面「关于」「欢迎」、/api/config 与更新日志都从这里取,
# 配置文件不再保存版本号, 避免多处硬编码互相漂移。
APP_VERSION = '4.1.2.0'

# 配置文件结构版本: 与 APP_VERSION 相互独立, 旧版 config.yaml 在启动时按最新模板重建
CONFIG_VERSION = 4

# 第三方前端资源缓存插件: 可选, 缺失或下载失败时页面回退到原始 CDN
try:
    from . import vendor_cache as _vendor_cache
except Exception:
    _vendor_cache = None

# ============ 加载配置文件 ============
# 隐私政策正文 (简体中文, 一份文本同时覆盖"在线访问"与"离线打包软件"两种使用方式)
# 同时作为: 1) config.yaml 默认配置中的 privacy.message;
#          2) 内存默认配置的 privacy.message;
#          3) 页面内置的 #privacy-popup-message 文本与之一致。
_PRIVACY_MESSAGE = """MiauNoteBlock 隐私政策

本政策同时适用于同一份程序的两种使用方式：在浏览器中在线访问网页版，以及将程序打包为离线软件后在本地打开。程序在技术上无法区分这两种方式，因此采用统一政策；两者的数据处理差异已在文中分别说明。

一、我们不收集的信息
本程序没有账号、登录或注册功能，不会收集您的姓名、邮箱、手机号、身份证号、通讯录、位置、相册等个人信息，也不会要求您提供任何身份凭证。程序不会读取您设备上与编曲无关的文件。

二、您在程序中打开与导出的文件
您选择的 MIDI、NBS 等文件仅在您的设备上（浏览器内存）被读取与编辑，不会上传到我们的服务器；导出的 NBS、音频、作品包等文件在本地生成，由您自行保存。您的作品内容不会被我们获取或留存。

三、本地存储
为记住您的偏好，程序会在您的设备上使用浏览器本地存储：
- localStorage：界面语言、外观与功能开关、上次会话的自动保存数据（含乐谱与歌词标注）；
- IndexedDB：您导入的自定义音色音频，以及（如使用）MIDI 音色库缓存。
上述数据只保存在本机，可通过清理浏览器数据或程序内相应功能随时删除。

四、在线访问时的访问统计
在线访问网页版时，页面集成了第三方匿名访问统计服务（analytics.xozet.com），用于了解整体使用情况。它记录的是不针对个人身份的数据，例如页面访问量与访客数、访问来源、浏览器与操作系统类型、屏幕尺寸、访问时间与停留时长。该统计不用于广告投放，也不用于识别、追踪或定位您的个人身份。该第三方脚本可能使用 Cookie 或设备本地标识来区分独立访客，其数据处理遵循服务提供方的隐私规则。

五、外部资源与网络请求
- 在线访问时，图标字体等前端资源由服务器启动时从公共 CDN 下载并缓存，页面从本站加载；仅当缓存失败时才回退到公共 CDN。
- 若管理员配置了 MIDI 音色库下载地址，程序会在您选择下载时由浏览器直连下载该文件，并缓存到本机以便离线复用。
- 打包为离线软件后，音色样本与主要脚本已内嵌在程序中，无网络时上述外部请求不会成功，程序仍可完整离线使用；若离线软件在联网环境中打开，其行为与在线访问一致（包括上述匿名访问统计）。

六、数据安全与第三方共享
我们不会出售您的数据，也不会将数据分享给第三方用于营销。除上述匿名访问统计与公共 CDN 外，本程序不会向其他外部服务发送您的数据。

七、未成年人
本程序不针对特定年龄群体设计，不会有意收集未成年人的个人信息。

八、政策更新
若本政策发生变化，我们会在程序内更新本说明内容，必要时会重新征得您的同意。

九、联系方式
如对本政策有任何疑问，可通过下方邮箱与我们联系：3451392772@qq.com"""


def _indent_block(text, spaces):
    """把多行文本按指定空格数整体缩进, 用于嵌入 YAML 块标量 (|-)"""
    pad = ' ' * spaces
    return '\n'.join((pad + line) if line.strip() else '' for line in text.split('\n'))


# 默认配置文件模板 (带注释, 首次启动时自动写入 config.yaml)
_DEFAULT_CONFIG_YAML = """# MiauNoteBlock 配置文件
# 修改后需重启服务生效

# 配置结构版本 (由程序维护: 旧版配置会在启动时按最新模板自动重建, 请勿手动修改)
config_version: 4

# 服务器监听配置
server:
  # 监听 IP
  # - 0.0.0.0 : 公开服务, 接受任意IP访问 (公网模式)
  # - 127.0.0.1 : 仅本机访问 (本地开发模式)
  host: 0.0.0.0
  # 监听端口
  port: 8000

# 公开模式配置
# - true  : 公开为站点, 任何人可访问
# - false : 本地/受控模式, 仅受信任用户访问
public: true

# 服务器提供者声明
# 仅服务器部署时显示在「关于」弹窗的版本号下方; 留空则不显示该行
provider:
  # 提供者名称 (如社区名 / 站点运营者), 直接按原文展示
  name: ""

# Auto-update (provided by server/auto_update.py; delete that file to uninstall, the service keeps running)
auto_update:
  # Source repository (owner/repo), must match the GitHub Webhook repository
  # Point this at your fork, otherwise pushes are ignored
  repo: "omninbs/MiauNoteBlock"
  # Source branch: updates always follow this branch head; push events must match
  branch: "main"
  # Update mode:
  #   off     - no auto-update; pull and restart manually (default)
  #   poll    - poll the remote version, download and restart on a new version
  #   webhook - triggered by GitHub Push after signature verification
  mode: "off"
  # Poll mode: random wait within [min, max] after each check, default 1-2 days
  # Durations accept seconds or 90s / 30m / 12h / 1d
  poll:
    interval: ["1d", "2d"]
  webhook:
    # Webhook endpoint: either a path (must start with / and use only A-Za-z0-9/_-)
    # or the full URL from the GitHub Webhook settings; only the path part is registered.
    # Point the GitHub Webhook Payload URL at https://<your-domain><path>
    path: "/api/update/webhook"
    # GitHub Webhook secret (required for webhook mode; leave empty to disable)
    # Must match the Secret set in the repository Settings -> Webhooks
    # MIAU_WEBHOOK_SECRET overrides it, keeping the secret out of version control
    secret: ""
    # Cooldown: random wait within [min, max] after each update, default 1-2 days;
    # versions published during cooldown are installed as soon as it ends
    cooldown: ["1d", "2d"]
  # GitHub download acceleration:
  #   auto   - probe the mirror list once, cache the fastest one, switch automatically
  #            when it becomes unavailable or slower than 100 KB/s (default)
  #   off    - always download from github.com directly
  #   <url>  - always use this mirror prefix, e.g. "https://gh-proxy.net/"
  proxy: "auto"
  # Optional mirror list replacing the built-in one (prefix style, each ends with /)
  proxy_list: []

# 隐私政策 (首次访问时强制同意)
privacy:
  # 是否启用隐私弹窗
  enabled: true
  # 隐私政策内容 (完整政策, 同时覆盖在线访问与离线软件两种使用方式)
  # 留空或删除该行时, 页面会使用内置的同内容政策文本
  message: |-
    __PRIVACY_MESSAGE__

# 版本更新提示：版本号由程序内置的 APP_VERSION 提供, 这里只需维护更新日志正文
release:
  notes: |
    本次更新
    - 新增 Español、Русский、Deutsch、Français、日本語和한국어界面语言；Português (Brasil) 已继续保留。
    - 修复底部乐器选择器在桌面端图标缺失、文字被挤为竖排的问题。
    - 将四种最新铜号角乐器统一为 Minecraft Wiki 官方名称。
    - 新增简体中文、English (United States)、Português (Brasil) 和 Bahasa Indonesia 界面语言。
    - 全局补充工具栏、菜单、提示和动态控件的多语言文本。
    - 修复移动端横屏仍显示桌面工具栏的问题。
    - 所有主要右键菜单、功能菜单、文件菜单、轨道菜单、音量浮层和片段菜单均会根据实际可用空间自动翻转、限高并提供内部滚动。
    - 底部 88 键钢琴键盘改为按真实键盘宽度居中。
    - 统一右键和浮层菜单为更接近 Windows 11 WinUI 的半透明 Mica/Acrylic 视觉。

# MIDI 音色库配置 (SF3/SF2 格式)
# 配置下载链接后, 由客户端在设置中选择下载策略 (播放时询问 / 自动后台下载 / 不使用)。
# 已下载的音色库会缓存在浏览器 (IndexedDB), 再次访问直接复用。
# 未配置或下载失败时, 自动回退到浏览器内置合成器 (质量较低, 无法准确拟合)。
# 引擎: 使用 SpessaSynth 合成器 (WorkletSynthesizer), 音质与性能优于旧解析器。
soundfont:
  # SF3/SF2 音色文件下载链接 (支持 http/https 直链, 客户端直连下载, 不占用服务器带宽)
  # 文件格式: .sf3 (推荐, Vorbis 压缩, 体积小质量好) 或 .sf2 (未压缩 PCM)
  url: ""
  # 音色库名称 (仅用于下载提示显示, 如 "GeneralUser GS")
  name: ""

# MCP 实时桥接 (供本地 AI 客户端通过 MCP 控制当前打开的编辑器)
# 接口位于 /api/mcp/*, 默认只允许本机回环地址访问
mcp:
  # 是否启用桥接接口
  enabled: true
  # 是否允许非本机地址访问 (默认 false, 仅 127.0.0.1 / ::1)
  allow_remote: false
  # 可选访问令牌: 非本机访问时需在请求头 X-MCP-Token 或查询参数 token 中携带
  token: ""
"""

# 独立定义的 SEO 配置段 (带注释和默认值)。
# 1) 首次启动生成 config.yaml 时作为默认配置的一部分写入;
# 2) 若已有 config.yaml 但缺少 seo 段, 会把这个段追加到文件末尾,
#    使用户能看到并可修改默认关键词/标题/描述。
_SEO_CONFIG_YAML = """# SEO 搜索引擎优化配置
# 这些值会作为 <meta> 标签写入首页 <head>, 供百度/Google/Bing 等搜索引擎
# 与 QQ/微信等社交平台分享卡片读取。留空即使用默认值 (下方已标注默认)。
# 修改后需重启服务生效。
seo:
  # 站点公开地址 (用于生成分享卡片的绝对链接, 如 https://example.com/)
  # 留空则分享卡片使用相对地址 (部分平台可能需要绝对地址才能显示图片)
  site_url: ""
  # SEO 标题 (浏览器标签 + 搜索结果标题 + 分享卡片标题)
  # 默认: MiauNoteBlock - 在线 Minecraft 音符盒 (NBS) 编曲编辑器
  title: ""
  # SEO 描述 (搜索结果摘要 + 分享卡片描述), 建议 60~120 个字符
  # 默认: 免费在线 Minecraft 音符盒 (Note Block / NBS) 编曲工具：支持 NBS 导入导出、MIDI 导入、钢琴卷帘编辑、音色拟合与音频渲染，无需安装即可在浏览器中使用。
  description: ""
  # 搜索引擎关键词 (逗号分隔)。注意: 现在的搜索引擎已不依赖 keywords 决定排名,
  # 主要作用是对 HTML 进行语义标注。
  # 默认: Minecraft, 音符盒, Note Block, NBS, 编曲, 编辑器, 音乐制作, MIDI, 在线工具, Music, Editor, Note block music
  keywords: ""
"""

# 合并: 默认配置文件 = 基本配置 + seo 段
# 同时把隐私政策正文按 YAML 块标量缩进后填入模板
_DEFAULT_CONFIG_YAML = _DEFAULT_CONFIG_YAML.replace(
    '    __PRIVACY_MESSAGE__', _indent_block(_PRIVACY_MESSAGE, 4)
)
_DEFAULT_CONFIG_YAML += "\n" + _SEO_CONFIG_YAML


# ============ SEO 搜索引擎优化 ============
# 配置 seo.title/site_url/description/keywords 留空时使用的默认值。
SEO_DEFAULTS = {
    'site_url': '',
    'title': 'MiauNoteBlock - 在线 Minecraft 音符盒 (NBS) 编曲编辑器',
    'description': '免费在线 Minecraft 音符盒 (Note Block / NBS) 编曲工具：支持 NBS 导入导出、MIDI 导入、钢琴卷帘编辑、音色拟合与音频渲染，无需安装即可在浏览器中使用。',
    'keywords': 'Minecraft, 音符盒, Note Block, NBS, 编曲, 编辑器, 音乐制作, MIDI, 在线工具, Music, Editor, Note block music',
}

# 完整的默认配置树 (运行时合并用; 用户缺失的键自动回退到这里)
_DEFAULT_CONFIG = {
    'config_version': CONFIG_VERSION,
    'server': {'host': '0.0.0.0', 'port': 8000},
    'public': True,
    # 服务器提供者声明: 仅服务器部署时展示, 离线包不显示
    'provider': {'name': ''},
    # No mode/enabled here: legacy configs only have enabled, and migration must not override the user's switch
    'auto_update': {
        'repo': 'omninbs/MiauNoteBlock',
        'branch': 'main',
        'mode': 'off',
        'poll': {'interval': ['1d', '2d']},
        'webhook': {
            'path': '/api/update/webhook',
            'secret': '',
            'cooldown': ['1d', '2d'],
        },
        'proxy': 'auto',
        'proxy_list': [],
    },
    'privacy': {'enabled': True, 'message': _PRIVACY_MESSAGE},
    # 版本号来自 APP_VERSION, 配置只保留更新日志正文
    'release': {'notes': 'See config.yaml for the current release notes.'},
    'soundfont': {'url': '', 'name': ''},
    'mcp': {'enabled': True, 'allow_remote': False, 'token': ''},
    'seo': dict(SEO_DEFAULTS),
}


def _deep_merge(base, override):
    """递归合并: override 覆盖 base, 未出现的键保留 base 默认值"""
    import copy
    result = copy.deepcopy(base)
    for key, value in (override or {}).items():
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = _deep_merge(result[key], value)
        else:
            result[key] = value
    return result


def _yaml_section_text(template, key):
    """从默认模板中抽取顶格 'key:' 段落的原文 (连同紧邻上方的注释)"""
    lines = template.splitlines()
    idx = None
    for i, line in enumerate(lines):
        if re.match(r'^' + re.escape(key) + r'\s*:', line):
            idx = i
            break
    if idx is None:
        return ''
    start = idx
    while start > 0 and lines[start - 1].startswith('#'):
        start -= 1
    end = idx + 1
    while end < len(lines):
        line = lines[end]
        if line and not line[0].isspace() and not line.startswith('#'):
            break
        end += 1
    # 去掉尾部空行与属于下一段落的顶格注释
    while end > idx + 1 and (not lines[end - 1].strip() or lines[end - 1].startswith('#')):
        end -= 1
    return '\n'.join(lines[start:end]).rstrip() + '\n'


# 最新配置模板里的顶格段落名 (重构配置时据此判断哪些段落由程序管理)
_TEMPLATE_SECTIONS = tuple(re.findall(r'^([A-Za-z0-9_]+):', _DEFAULT_CONFIG_YAML, re.M))

# 已废弃的配置键: 版本号统一由 APP_VERSION 提供, 配置文件里残留的旧值不再生效
# auto_update.interval / enabled 是旧版层级与开关, 迁移时会搬到新位置 (见 _upgrade_legacy_keys),
# 这里同时登记, 保证搬迁失败时也不会让整次重构被判定为"用户设置丢失"而放弃
_OBSOLETE_CONFIG_PATHS = {
    'release.version',
    'auto_update.interval',
    'auto_update.enabled',
}

# 由程序维护的配置键: 重建时一律写模板值, 不搬用户的旧值, 也不参与「设置是否丢失」比对
# 否则 config_version 会原样搬回旧版本号, 每次启动都判定为待迁移而重复重构
_MANAGED_CONFIG_PATHS = {'config_version'}

# 配置迁移的跨进程锁文件: 多 worker 同时启动时只让一个进程执行迁移, 其余直接读结果
_CONFIG_LOCK_FILE = '.config.migrate.lock'


def _config_lookup(config, path):
    """按路径在配置树中取值, 返回 (是否存在, 值)"""
    node = config
    for part in path:
        if not isinstance(node, dict) or part not in node:
            return False, None
        node = node[part]
    return True, node


# 旧版配置键 -> 新版路径的搬迁表
# 字段改层级后, 只按新模板重建会把旧键判成"用户设置丢失"而整体放弃, 配置就永远停在旧版本
_LEGACY_KEY_MOVES = (
    (('auto_update', 'interval'), ('auto_update', 'poll', 'interval')),
)


def _config_set(config, path, value):
    """按路径写入配置树, 中间层缺失时补建; 结构冲突时返回 False"""
    node = config
    for part in path[:-1]:
        if part in node and not isinstance(node[part], dict):
            return False
        if part not in node:
            node[part] = {}
        node = node[part]
    node[path[-1]] = value
    return True


def _config_pop(config, path):
    """按路径删除配置键, 中间层不是字典时静默返回"""
    node = config
    for part in path[:-1]:
        if not isinstance(node, dict):
            return
        node = node.get(part)
    if isinstance(node, dict):
        node.pop(path[-1], None)


def _upgrade_legacy_keys(config):
    """把旧版配置键搬到新位置, 并补上由旧开关推导出的新字段

    设计目的: 配置层级变动后, 重建只认新模板, 旧键会因"模板里没有"被判定为用户设置丢失,
    整次重构被放弃, 配置永远停在旧版本; 先搬迁再重建, 用户设置与运行行为都不变。

    约定: 仅在新位置没有值时搬迁, 两处都写以新位置为准; 搬迁后删除旧键, 让重建可以判定成功;
    旧开关 auto_update.enabled 在未写 mode 时按原语义推导成 mode, 避免重建后自动更新被关掉。
    """
    for old_path, new_path in _LEGACY_KEY_MOVES:
        found, value = _config_lookup(config, list(old_path))
        if not found:
            continue
        has_new, _ = _config_lookup(config, list(new_path))
        if not has_new:
            _config_set(config, list(new_path), value)
        _config_pop(config, list(old_path))

    auto_update = config.get('auto_update')
    if isinstance(auto_update, dict) and 'enabled' in auto_update:
        if not auto_update.get('mode'):
            auto_update['mode'] = 'poll' if auto_update.get('enabled') else 'off'
        auto_update.pop('enabled', None)
    return config


def _render_config_text(user_config):
    """按最新模板重建配置文本

    模板提供注释、顺序与默认值, 用户已有的设置逐项覆盖对应位置。

    支持标量、流式列表与块标量 (隐私政策、更新日志等多行文本); 用户把容器写成了标量等
    异常结构时保留模板默认值, 只替换类型兼容的项。
    """
    lines = _DEFAULT_CONFIG_YAML.splitlines()
    out = []
    path_stack = []
    i = 0
    while i < len(lines):
        line = lines[i]
        match = re.match(r'^(\s*)([A-Za-z0-9_\-]+):(.*)$', line)
        if not match:
            out.append(line)
            i += 1
            continue
        indent = len(match.group(1))
        key = match.group(2)
        tail = match.group(3).strip()
        while path_stack and path_stack[-1][0] >= indent:
            path_stack.pop()
        path = [k for _, k in path_stack] + [key]
        found, value = _config_lookup(user_config, path)
        # 程序维护的键 (如 config_version) 始终采用模板值
        if '.'.join(path) in _MANAGED_CONFIG_PATHS:
            found = False
        if tail in ('|', '|-', '|+', '>', '>-', '>+'):
            body = []
            i += 1
            while i < len(lines) and (not lines[i].strip()
                                      or len(lines[i]) - len(lines[i].lstrip()) > indent):
                body.append(lines[i])
                i += 1
            out.append(line)
            if found and isinstance(value, str):
                pad = ' ' * (indent + 2)
                out.extend((pad + text) if text.strip() else '' for text in value.splitlines())
            else:
                out.extend(body)
            continue
        if found and not isinstance(value, dict):
            out.append('%s%s: %s' % (
                ' ' * indent, key, json.dumps('' if value is None else value, ensure_ascii=False)
            ))
            i += 1
            continue
        out.append(line)
        i += 1
        if not tail:
            path_stack.append((indent, key))
    return '\n'.join(out).rstrip() + '\n'


def _lost_settings(original, rendered, prefix=''):
    """对比重构前后的配置, 返回被丢失或被改写的项路径"""
    if prefix in _OBSOLETE_CONFIG_PATHS or prefix in _MANAGED_CONFIG_PATHS:
        return []
    if isinstance(original, dict):
        problems = []
        for key, value in original.items():
            path = prefix + '.' + str(key) if prefix else str(key)
            if path in _OBSOLETE_CONFIG_PATHS:
                continue
            if not isinstance(rendered, dict) or key not in rendered:
                problems.append(path)
            else:
                problems.extend(_lost_settings(value, rendered[key], path))
        return problems
    if original is None:
        return [] if rendered in (None, '') else [prefix]
    return [] if rendered == original else [prefix]


def _migrate_config(config_path, user_config, old_text):
    """把旧版配置文件重构为当前版本

    设计目的: 新版本会新增配置项, 也会淘汰旧键; 只追加缺失键会让文件长期停留在半旧状态,
    因此按最新模板整体重建, 再把用户原有设置逐项搬进新结构。

    config_version 已是最新时原样返回; 重建结果会先与旧配置逐项比对, 一旦发现用户设置
    会丢失或被改写就放弃写回, 保证任何情况下都不会改坏现有配置。
    """
    try:
        current_version = int(user_config.get('config_version') or 0)
    except (TypeError, ValueError):
        current_version = 0
    if current_version >= CONFIG_VERSION:
        return user_config
    try:
        import yaml  # noqa: F401  重建结果必须仍可被 YAML 解析
        # 先搬迁旧版键, 否则重建会因"旧键在模板里不存在"被判定为设置丢失而整体放弃
        user_config = _upgrade_legacy_keys(user_config)
        text = _render_config_text(user_config)
        # 用户自定义、模板里没有的顶层段落原样追加, 不因重构而丢失
        for key in [k for k in user_config if k not in _TEMPLATE_SECTIONS]:
            section = _yaml_section_text(old_text, key)
            if section:
                text += '\n' + section
        rebuilt = yaml.safe_load(text)
        if not isinstance(rebuilt, dict):
            raise ValueError('rebuilt config is not a mapping')
        lost = _lost_settings(user_config, rebuilt)
        if lost:
            raise ValueError('user settings would change: %s' % ', '.join(lost[:5]))
        shutil.copy2(config_path, config_path + '.bak')
        fd, tmp_path = tempfile.mkstemp(prefix='.config.', suffix='.tmp', dir=BASE_DIR)
        try:
            with os.fdopen(fd, 'w', encoding='utf-8') as f:
                f.write(text)
            os.replace(tmp_path, config_path)
        except Exception:
            try:
                os.remove(tmp_path)
            except OSError:
                pass
            raise
        print('[MiauNoteBlock] config.yaml 已重构为 v%d, 原有设置全部保留 (旧文件备份为 '
              'config.yaml.bak)' % CONFIG_VERSION, flush=True)
        return rebuilt
    except Exception as e:
        # 带上异常类型, 便于部署方据此定位是哪一步失败 (YAML 解析 / 设置比对 / 写盘)
        print('[警告] config.yaml 重构失败 (%s), 继续使用原配置: %s'
              % (type(e).__name__, e), flush=True)
        return user_config


def _lock_config_migration():
    """尝试获取配置迁移的跨进程排他锁

    设计目的: gunicorn 多 worker 部署时每个进程都会 import 本模块并各自执行一次配置迁移,
    同时重写 config.yaml 与 config.yaml.bak 既浪费也有互相覆盖备份的风险, 因此只让先到者
    动手, 其余进程直接读取迁移后的文件。

    约定: 返回 (状态, 句柄)。held = 本次拿到锁, 用完必须关闭句柄; busy = 别人正在迁移,
    调用方跳过迁移; unsupported = 平台不支持文件锁 (如 Windows 开发环境), 允许直接执行。
    """
    try:
        import fcntl
    except ImportError:
        return 'unsupported', None
    try:
        handle = open(os.path.join(BASE_DIR, _CONFIG_LOCK_FILE), 'w')
    except OSError:
        return 'unsupported', None
    try:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        handle.close()
        return 'busy', None
    return 'held', handle


def load_config():
    """加载 config.yaml 配置文件, 不存在则自动创建默认配置"""
    config_path = os.path.join(BASE_DIR, 'config.yaml')
    if not os.path.exists(config_path):
        # 配置文件不存在, 自动创建带注释的默认配置
        try:
            import yaml  # noqa: F401
            with open(config_path, 'w', encoding='utf-8') as f:
                f.write(_DEFAULT_CONFIG_YAML)
            print(f"[MiauNoteBlock] 已自动创建默认配置文件: {config_path}")
        except ImportError:
            print("[警告] 未安装 PyYAML, 无法写入默认配置文件, 使用内存默认配置. pip install pyyaml")
        except Exception as e:
            print(f"[警告] 创建默认 config.yaml 失败: {e}, 使用内存默认配置")
        return _deep_merge(_DEFAULT_CONFIG, {})
    try:
        import yaml
        state, lock = _lock_config_migration()
        try:
            if state == 'busy':
                # 另一个 worker 正在迁移: 它用原子替换写盘, 直接读一次即可拿到完整结果
                with open(config_path, 'r', encoding='utf-8') as f:
                    user_config = yaml.safe_load(f.read()) or {}
                if not isinstance(user_config, dict):
                    user_config = {}
            else:
                with open(config_path, 'r', encoding='utf-8') as f:
                    old_text = f.read()
                user_config = yaml.safe_load(old_text) or {}
                if not isinstance(user_config, dict):
                    user_config = {}
                # 旧结构配置整篇重构为新版, 用户设置逐项保留
                user_config = _migrate_config(config_path, user_config, old_text)
        finally:
            if lock:
                lock.close()
        # 版本号已改由 APP_VERSION 提供, 丢弃配置文件里残留的旧值
        if isinstance(user_config.get('release'), dict):
            user_config['release'].pop('version', None)
        return _deep_merge(_DEFAULT_CONFIG, user_config)
    except ImportError:
        print("[警告] 未安装 PyYAML, 使用默认配置. pip install pyyaml")
        return _deep_merge(_DEFAULT_CONFIG, {})
    except Exception as e:
        print(f"[警告] 加载 config.yaml 失败: {e}, 使用默认配置")
        return _deep_merge(_DEFAULT_CONFIG, {})


CONFIG = load_config()


def _inject_seo(html):
    """把 SEO 元数据注入首页 <head>:
    - 百度/Google/Bing 等搜索引擎: title/keywords/description/robots/canonical/JSON-LD
    - 社交分享卡片 (QQ/微信/微博/WhatsApp/Facebook): Open Graph + schema.org itemprop
    - Twitter: twitter:card 大图卡片
    配置 seo 段留空时使用 SEO_DEFAULTS 默认值。"""
    seo = CONFIG.get('seo', {}) or {}
    title = str(seo.get('title') or '').strip() or SEO_DEFAULTS['title']
    description = str(seo.get('description') or '').strip() or SEO_DEFAULTS['description']
    keywords = str(seo.get('keywords') or '').strip() or SEO_DEFAULTS['keywords']
    site_url = str(seo.get('site_url') or '').strip()
    base_url = site_url.rstrip('/') if site_url else ''
    page_url = (base_url + '/') if base_url else '/'
    image = (base_url + '/static/logo.png') if base_url else '/static/logo.png'

    def esc(s):  # HTML 属性转义
        return (s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
                 .replace('"', '&quot;').replace("'", '&#39;'))

    et, ed, ek, ei = esc(title), esc(description), esc(keywords), esc(image)

    # 替换已有 <title> (与配置标题保持一致)
    html = re.sub(r'<title>[^<]*</title>', '<title>' + et + '</title>', html, count=1)

    tags = []
    # ---- 搜索引擎基础元数据 (百度/Google/Bing/搜狗/360 等) ----
    tags.append('<meta name="keywords" content="' + ek + '">')
    tags.append('<meta name="description" content="' + ed + '">')
    tags.append('<meta name="robots" content="index, follow, max-image-preview:large">')
    tags.append('<meta name="author" content="MiauNoteBlock">')
    tags.append('<meta name="copyright" content="MiauNoteBlock">')
    tags.append('<meta name="application-name" content="MiauNoteBlock">')
    if base_url:
        tags.append('<link rel="canonical" href="' + esc(page_url) + '">')

    # ---- Open Graph (Facebook / WhatsApp / QQ / 微信 / 微博 / 知乎等社交平台) ----
    tags.append('<meta property="og:type" content="website">')
    tags.append('<meta property="og:site_name" content="MiauNoteBlock">')
    tags.append('<meta property="og:locale" content="zh_CN">')
    tags.append('<meta property="og:title" content="' + et + '">')
    tags.append('<meta property="og:description" content="' + ed + '">')
    tags.append('<meta property="og:image" content="' + ei + '">')
    tags.append('<meta property="og:image:alt" content="' + et + '">')
    if base_url:
        tags.append('<meta property="og:url" content="' + esc(page_url) + '">')

    # ---- QQ / 微信分享: 补充 schema.org itemprop, 与 og 互为兜底 ----
    tags.append('<meta itemprop="name" content="' + et + '">')
    tags.append('<meta itemprop="description" content="' + ed + '">')
    tags.append('<meta itemprop="image" content="' + ei + '">')
    tags.append('<meta itemprop="image:alt" content="' + et + '">')

    # ---- Twitter 分享卡片 (大图模式) ----
    tags.append('<meta name="twitter:card" content="summary_large_image">')
    tags.append('<meta name="twitter:title" content="' + et + '">')
    tags.append('<meta name="twitter:description" content="' + ed + '">')
    tags.append('<meta name="twitter:image" content="' + ei + '">')

    # ---- 结构化数据 (Google / Bing 富结果) ----
    json_ld = {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        'name': 'MiauNoteBlock',
        'url': page_url,
        'description': description,
        'applicationCategory': 'MusicApplication',
        'operatingSystem': 'Any',
        'genre': 'Music',
        'inLanguage': 'zh-CN'
    }
    tags.append('<script type="application/ld+json">' +
                json.dumps(json_ld, ensure_ascii=False) + '</script>')

    block = '\n    '.join(tags)
    if '</head>' in html:
        html = html.replace('</head>', block + '\n</head>', 1)
    else:
        html += '\n' + block
    return html


# 创建 FastAPI 应用
app = FastAPI(title="MiauNoteBlock", description="基于网页的 NBS 音符块编曲工具")

# 启用 GZip 压缩 (小响应不压缩, 大响应自动压缩, 显著降低 JSON 体积)
# 客户端需带 Accept-Encoding: gzip
app.add_middleware(GZipMiddleware, minimum_size=512, compresslevel=6)

# 目录结构 (打包后):
#   项目根/
#     app.py            进程入口 (转交给 server.app)
#     server/           后端实现 (app/auto_update/vendor_cache)
#     config.yaml       服务器配置
#     sf2/              SoundFont 配置目录
#     src/
#       index.html     主页
#       static/        前端资源 (css/js/sounds/sprites)
SRC_DIR = os.path.join(BASE_DIR, "src")
STATIC_DIR = os.path.join(SRC_DIR, "static")

# ============ 第三方前端资源缓存 ============
# 缓存目录 cache/vendor 不入库, 避免仓库携带第三方代码与许可文件。
# 插件在服务启动时预取, 页面请求由本服务提供; 下载失败时回退到原始 CDN。
if _vendor_cache is not None:
    try:
        _vendor_cache.install(app, BASE_DIR)
    except Exception as _e:
        print('[warning] vendor cache plugin failed to install, using upstream CDN: %s' % _e, flush=True)

# 前端资源挂载在 /static 前缀 (与 index.html 中的 /static/... 绝对路径保持一致,
# 因此打包/重组目录后无需修改 index.html)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


# 服务器配置 (从 config.yaml 读取)
SERVER_HOST = CONFIG.get('server', {}).get('host', '0.0.0.0')
SERVER_PORT = CONFIG.get('server', {}).get('port', 8000)
IS_PUBLIC = CONFIG.get('public', True)

# ============ Auto-update plugin ============
# Auto-update is a standalone plugin file, server/auto_update.py: deleting it leaves the
# service running (no routes, threads or errors). The plugin reads the auto_update
# section of config.yaml and decides whether to enable itself; a plugin failure
# never affects the rest of the service.
try:
    from . import auto_update as _auto_update
except Exception:
    _auto_update = None

if _auto_update is not None:
    try:
        _auto_update.install(app)
    except Exception as _e:
        print('[warning] auto-update plugin failed to install, service continues: %s' % _e, flush=True)

# ============ MCP bridge plugin ============
# Standalone plugin file, server/mcp_bridge.py: deleting it removes the /api/mcp/* routes
# without affecting the rest of the service. The plugin reads the mcp section of config.yaml.
try:
    from . import mcp_bridge as _mcp_bridge
except Exception:
    _mcp_bridge = None

if _mcp_bridge is not None:
    try:
        _mcp_bridge.install(app, CONFIG, APP_VERSION)
    except Exception as _e:
        print('[warning] mcp bridge plugin failed to install, service continues: %s' % _e, flush=True)


def _release_config():
    """Return the version and release notes shown by the frontend

    Let the frontend get consistent release info without knowing whether the plugin exists.

    The version always comes from APP_VERSION, the single source of truth; notes come from
    config.yaml, and the plugin only contributes an optional release url.
    """
    info = {}
    if _auto_update is not None:
        try:
            info = _auto_update.release_info() or {}
        except Exception:
            info = {}
    cfg_release = CONFIG.get('release', {})
    if not isinstance(cfg_release, dict):
        cfg_release = {}
    return {
        'version': APP_VERSION,
        'notes': str(cfg_release.get('notes') or info.get('notes') or ''),
        'url': str(info.get('url') or ''),
    }


# 路由
@app.get("/")
async def index():
    """主页"""
    # 禁止缓存首页, 避免手机端一直加载旧版 HTML/JS (版本号防缓存的双保险)
    # 注入 SEO 元数据 (标题/关键词/描述/OG/微信QQ分享卡片/Twitter/JSON-LD)
    with open(os.path.join(SRC_DIR, "index.html"), 'r', encoding='utf-8') as f:
        html = _inject_seo(f.read())
    if _vendor_cache is not None:
        try:
            html = _vendor_cache.rewrite_html(html)
        except Exception:
            pass
    return HTMLResponse(content=html, headers={"Cache-Control": "no-cache"})


@app.get("/robots.txt", include_in_schema=False)
async def robots_txt():
    """robots.txt: 允许所有搜索引擎抓取全站"""
    return PlainTextResponse(
        content="User-agent: *\nAllow: /\n",
        headers={"Cache-Control": "public, max-age=86400"}
    )


@app.get("/api/config")
async def get_config():
    """获取服务器配置 (供前端决定是否显示隐私弹窗、更新日志、音色库策略)"""
    privacy_cfg = CONFIG.get('privacy', {})
    provider_cfg = CONFIG.get('provider', {})
    return {
        "version": APP_VERSION,
        "is_public": IS_PUBLIC,
        "server_host": SERVER_HOST,
        "server_port": SERVER_PORT,
        # 服务器提供者声明: 仅在服务器部署时下发, 名称留空时前端不显示该行
        "provider": {
            "name": str(provider_cfg.get('name', '') or '').strip()
        },
        "privacy": {
            "enabled": privacy_cfg.get('enabled', True),
            "message": privacy_cfg.get('message', '')
        },
        "release": _release_config(),
        "soundfont": {
            "url": str(CONFIG.get('soundfont', {}).get('url', '')),
            "name": str(CONFIG.get('soundfont', {}).get('name', ''))
        }
    }


# 启动服务器
def main():
    import uvicorn
    print(f"[MiauNoteBlock] 启动服务器: http://{SERVER_HOST}:{SERVER_PORT}", flush=True)
    print(f"[MiauNoteBlock] 公开模式: {IS_PUBLIC}", flush=True)
    print(f"[MiauNoteBlock] 前端目录: {STATIC_DIR}", flush=True)
    uvicorn.run(app, host=SERVER_HOST, port=SERVER_PORT, workers=1)


if __name__ == "__main__":
    main()
