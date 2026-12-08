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

from fastapi import FastAPI
from fastapi.responses import HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware

# 项目根目录: 后端代码位于 server/, 但配置、src、缓存与备份都相对项目根
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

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
    # GitHub Webhook secret (required for webhook mode; leave empty to disable)
    # Must match the Secret set in the repository Settings -> Webhooks
    # MIAU_WEBHOOK_SECRET overrides it, keeping the secret out of version control
    secret: ""
    # Cooldown: random wait within [min, max] after each update, default 1-2 days;
    # versions published during cooldown are installed as soon as it ends
    cooldown: ["1d", "2d"]

# 隐私政策 (首次访问时强制同意)
privacy:
  # 是否启用隐私弹窗
  enabled: true
  # 隐私政策内容 (完整政策, 同时覆盖在线访问与离线软件两种使用方式)
  # 留空或删除该行时, 页面会使用内置的同内容政策文本
  message: |-
    __PRIVACY_MESSAGE__

# 版本更新提示：修改版本号或内容后，客户端会在下次访问时显示更新日志
release:
  version: "2.8.0-alpha.2"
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
    'server': {'host': '0.0.0.0', 'port': 8000},
    'public': True,
    # No mode/enabled here: legacy configs only have enabled, and migration must not override the user's switch
    'auto_update': {
        'repo': 'omninbs/MiauNoteBlock',
        'branch': 'main',
        'mode': 'off',
        'poll': {'interval': ['1d', '2d']},
        'webhook': {'secret': '', 'cooldown': ['1d', '2d']},
    },
    'privacy': {'enabled': True, 'message': _PRIVACY_MESSAGE},
    'release': {
        'version': '2.8.0-alpha.2',
        'notes': 'See config.yaml for the current release notes.'
    },
    'soundfont': {'url': '', 'name': ''},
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


def _yaml_value_lines(key, value, indent):
    """把配置值渲染成 YAML 行; 多行长文本返回 None (运行时用内置默认值兜底)"""
    pad = ' ' * indent
    if isinstance(value, dict):
        lines = [pad + key + ':']
        for sub_key, sub_value in value.items():
            sub_lines = _yaml_value_lines(sub_key, sub_value, indent + 2)
            if sub_lines:
                lines.extend(sub_lines)
        return lines
    if isinstance(value, str) and '\n' in value:
        return None
    return [pad + key + ': ' + json.dumps(value, ensure_ascii=False)]


def _find_section_end(lines, key):
    """返回顶格 'key:' 段落的结束行下标 (不含); 找不到返回 None"""
    start = None
    for i, line in enumerate(lines):
        if start is None:
            if re.match(r'^' + re.escape(key) + r'\s*:', line):
                start = i
        elif line and not line[0].isspace() and not line.lstrip().startswith('#'):
            return i
    if start is None:
        return None
    return len(lines)


def _migrate_config(config_path, user_config):
    """把新版本新增的配置项迁移进已有的 config.yaml:
    - 只追加缺失的段落/键, 不修改任何已有内容 (不丢失用户数据)
    - 迁移前备份为 config.yaml.bak
    - 多行长文本不写入文件, 运行时由内置默认值兜底
    """
    missing_sections = [k for k in _DEFAULT_CONFIG if k not in user_config]
    missing_keys = {}
    for key, value in _DEFAULT_CONFIG.items():
        if key not in user_config or not isinstance(value, dict):
            continue
        if not isinstance(user_config.get(key), dict):
            continue
        absent = {k: v for k, v in value.items() if k not in user_config[key]}
        if absent:
            missing_keys[key] = absent
    if not missing_sections and not missing_keys:
        return
    try:
        import yaml  # noqa: F401  确认 YAML 可用 (写回内容需保持可解析)
        with open(config_path, 'r', encoding='utf-8') as f:
            lines = f.read().splitlines()
        shutil.copy2(config_path, config_path + '.bak')

        # 1) 已有段落内缺失的键: 插到该段最后一个非空行之后
        added = []
        for key, absent in missing_keys.items():
            end = _find_section_end(lines, key)
            if end is None:
                continue
            insert_at = end
            while insert_at > 0 and not lines[insert_at - 1].strip():
                insert_at -= 1
            new_lines = []
            for sub_key, sub_value in absent.items():
                sub_lines = _yaml_value_lines(sub_key, sub_value, 2)
                if sub_lines:
                    new_lines.extend(sub_lines)
                    added.append(key + '.' + sub_key)
            lines[insert_at:insert_at] = new_lines

        # 2) 缺失的整段: 从默认模板取带注释的原文追加到文件末尾
        appended = []
        for key in missing_sections:
            section = _yaml_section_text(_DEFAULT_CONFIG_YAML, key)
            if section:
                appended.append(section)
                added.append(key)
        with open(config_path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines).rstrip() + '\n')
            for section in appended:
                f.write('\n' + section)
        print('[MiauNoteBlock] 已自动迁移 config.yaml, 新增配置: %s (原文件已备份为 config.yaml.bak)'
              % ', '.join(added))
    except Exception as e:
        print(f'[警告] 自动迁移 config.yaml 失败 (现有配置仍可正常使用): {e}')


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
        with open(config_path, 'r', encoding='utf-8') as f:
            user_config = yaml.safe_load(f) or {}
        if not isinstance(user_config, dict):
            user_config = {}
        # 新版本新增的配置项自动迁移进旧配置文件 (只追加, 不丢失已有数据)
        _migrate_config(config_path, user_config)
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


def _release_config():
    """Return the version and release notes shown by the frontend

    Let the frontend get consistent release info without knowing whether the plugin exists.

    Use the plugin's version, notes and url when available; otherwise fall back to the release section of config.yaml.
    """
    if _auto_update is not None:
        try:
            info = _auto_update.release_info()
        except Exception:
            info = None
        if info:
            return info
    cfg_release = CONFIG.get('release', {})
    if not isinstance(cfg_release, dict):
        cfg_release = {}
    return {
        'version': str(cfg_release.get('version', '')),
        'notes': str(cfg_release.get('notes', '')),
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
    return {
        "is_public": IS_PUBLIC,
        "server_host": SERVER_HOST,
        "server_port": SERVER_PORT,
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
