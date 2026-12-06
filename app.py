"""
MiauNoteBlock - 基于网页的 NBS 音符块编曲工具
FastAPI 静态托管服务

说明: NBS/MIDI 的解析、转换与播放已全部在浏览器端完成 (static/js/nbs_client.js),
服务端仅负责托管前端静态文件并提供少量配置接口。
"""
import os
import re
import hmac
import json
import sys
import time
import signal
import shutil
import hashlib
import zipfile
import tempfile
import threading
import subprocess
import urllib.request

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware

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
- 在线访问时，页面会从公共 CDN 加载图标字体与网页字体（cdnjs.cloudflare.com、fonts.googleapis.com）。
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

# 自动更新配置 (也可使用 --auto-update 命令行参数强制启用轮询)
auto_update:
  # 更新来源仓库 (owner/repo), 需与 GitHub Webhook 所在仓库一致
  # 部署自己的 fork 时改成对应仓库, 否则推送会被忽略
  repo: "omninbs/MiauNoteBlock"
  # 更新方式三选一:
  #   off     - 不自动更新, 更新代码需手动 git pull 后重启 (默认)
  #   poll    - 定时轮询 GitHub main 分支, 发现新提交就拉取并重启
  #   webhook - 由 GitHub Push 推送触发, 提交后数秒内更新并重启
  mode: "off"
  # 检查间隔 (秒), 仅 poll 模式使用; 默认 3600 即 1 小时, 最小 60 秒
  interval: 3600
  webhook:
    # GitHub Webhook 的 Secret (webhook 模式必填; 留空时停用 webhook 更新)
    # 需与仓库 Settings -> Webhooks 中填写的 Secret 完全一致
    # 也可用环境变量 MIAU_WEBHOOK_SECRET 覆盖, 避免 secret 写入版本控制
    secret: ""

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
  version: "2.4.9"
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
    # 不在此处写 mode/enabled: 旧配置只有 enabled 时需要兼容, 迁移也不能覆盖用户原有开关
    'auto_update': {'interval': 3600, 'webhook': {'secret': ''}},
    'privacy': {'enabled': True, 'message': _PRIVACY_MESSAGE},
    'release': {
        'version': '2.4.9',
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
    config_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'config.yaml')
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
#     app.py            服务入口
#     config.yaml       服务器配置
#     sf2/              SoundFont 配置目录
#     src/
#       index.html     主页
#       static/        前端资源 (css/js/sounds/sprites)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(BASE_DIR, "src")
STATIC_DIR = os.path.join(SRC_DIR, "static")

# 前端资源挂载在 /static 前缀 (与 index.html 中的 /static/... 绝对路径保持一致,
# 因此打包/重组目录后无需修改 index.html)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


# 服务器配置 (从 config.yaml 读取)
SERVER_HOST = CONFIG.get('server', {}).get('host', '0.0.0.0')
SERVER_PORT = CONFIG.get('server', {}).get('port', 8000)
IS_PUBLIC = CONFIG.get('public', True)

# ============ 自动更新 ============
# 开启方式 (任选其一):
#   1) config.yaml: auto_update.mode = off / poll / webhook
#   2) 命令行: python app.py --auto-update (强制 poll 模式)
# poll 模式: 启动即检查一次 main 分支, 之后按间隔 (默认 1 小时) 检查。
# webhook 模式: 只响应 GitHub 推送到 /api/update/webhook 的 push 事件,
#   校验 X-Hub-Signature-256 签名通过后立即在后台更新。
# 两种模式发现新提交时都会: 备份当前目录为 backup/backup_时间戳.zip, 清空
# 目录(保留 config.yaml 与 .git), 下载仓库 main 分支代码覆盖, 然后重启服务。
# 新服务确认能正常响应 /api/config 后, 才删除备份包。
# 支持直接运行与 gunicorn 多 worker 部署: 用文件锁保证同一时刻只有一个进程
# 执行更新; gunicorn 下更新完成后由 master 平滑重启所有 worker。
_auto_update_cfg = CONFIG.get('auto_update')
if not isinstance(_auto_update_cfg, dict):
    _auto_update_cfg = {}
_webhook_cfg = _auto_update_cfg.get('webhook')
if not isinstance(_webhook_cfg, dict):
    _webhook_cfg = {}

UPDATE_REPO = str(
    _auto_update_cfg.get('repo') or 'omninbs/MiauNoteBlock'
).strip() or 'omninbs/MiauNoteBlock'
UPDATE_BRANCH = 'main'
UPDATE_MODES = ('off', 'poll', 'webhook')
UPDATE_WEBHOOK_PATH = '/api/update/webhook'
UPDATE_WEBHOOK_MAX_BODY = 5 * 1024 * 1024
# webhook 模式必填的校验密钥; 空白值视为未配置, 其余原样参与 HMAC 计算
UPDATE_WEBHOOK_SECRET = str(_webhook_cfg.get('secret') or '')
if not UPDATE_WEBHOOK_SECRET.strip():
    UPDATE_WEBHOOK_SECRET = ''
# 环境变量优先, 避免把 secret 写进被版本控制的 config.yaml
UPDATE_WEBHOOK_SECRET = os.environ.get('MIAU_WEBHOOK_SECRET') or UPDATE_WEBHOOK_SECRET


def _resolve_update_mode(cfg):
    """解析自动更新方式: off 不更新 / poll 定时轮询 / webhook 由推送触发
    合同: --auto-update 强制 poll; 未写 mode 的旧配置按 enabled 兼容"""
    if '--auto-update' in sys.argv[1:]:
        if str(cfg.get('mode') or '').strip().lower() == 'webhook':
            print('[更新] 命令行 --auto-update 覆盖了 webhook 配置, 本次按轮询运行', flush=True)
        return 'poll'
    mode = str(cfg.get('mode') or '').strip().lower()
    if mode in UPDATE_MODES:
        return mode
    if mode:
        print('[警告] 未知的 auto_update.mode=%s, 已按 off 处理' % mode, flush=True)
        return 'off'
    return 'poll' if cfg.get('enabled') else 'off'


UPDATE_MODE = _resolve_update_mode(_auto_update_cfg)
AUTO_UPDATE = UPDATE_MODE != 'off'
try:
    UPDATE_INTERVAL = int(_auto_update_cfg.get('interval') or 3600)
except (TypeError, ValueError):
    UPDATE_INTERVAL = 3600
UPDATE_INTERVAL = max(UPDATE_INTERVAL, 60)

UPDATE_STATE_FILE = '.auto_update_state.json'
UPDATE_BACKUP_DIR = 'backup'
UPDATE_LOCK_FILE = '.auto_update.lock'
UPDATE_PENDING_FILE = '.auto_update_pending.json'
# 备份时跳过的本地构建/工具目录 (均已被 .gitignore 排除, 不属于仓库代码)
UPDATE_BACKUP_SKIP = {
    UPDATE_BACKUP_DIR, '.git', 'node_modules', '__pycache__',
    'blbl-toy', 'target', '_workspace',
    '.codegraph', '.screenshots', '.trae', '.trae-html-share-packages',
    '.reasonix',
}
_UPDATE_UA = 'MiauNoteBlock-Updater'
_UPDATE_STATE_PATH = os.path.join(BASE_DIR, UPDATE_STATE_FILE)
_UPDATE_BACKUP_PATH = os.path.join(BASE_DIR, UPDATE_BACKUP_DIR)
_UPDATE_LOCK_PATH = os.path.join(BASE_DIR, UPDATE_LOCK_FILE)
_UPDATE_PENDING_PATH = os.path.join(BASE_DIR, UPDATE_PENDING_FILE)
_BACKGROUND_STARTED = False
_UPDATE_LOCK_FD = None


def _server_mode():
    """当前启动方式: gunicorn / main (python app.py) / wsgi (其他导入方式)"""
    if 'gunicorn' in sys.modules:
        return 'gunicorn'
    if __name__ == '__main__':
        return 'main'
    return 'wsgi'


def _is_gunicorn_process(pid):
    """通过进程命令行判断是否为 gunicorn (POSIX)"""
    if os.name == 'nt' or pid <= 0:
        return False
    try:
        with open('/proc/%d/cmdline' % pid, 'rb') as f:
            return b'gunicorn' in f.read()
    except OSError:
        pass
    try:
        cmd = subprocess.check_output(
            ['ps', '-p', str(pid), '-o', 'command='],
            text=True, stderr=subprocess.DEVNULL, timeout=5
        )
        return 'gunicorn' in cmd
    except Exception:
        return False


def _http_get(url, timeout=60):
    """最简 GET (可选通过 GITHUB_TOKEN / GH_TOKEN 提高 API 限额)"""
    req = urllib.request.Request(url, headers={
        'User-Agent': _UPDATE_UA,
        'Accept': 'application/vnd.github+json',
    })
    token = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _read_update_state():
    try:
        with open(_UPDATE_STATE_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _write_update_state(state):
    fd, tmp_path = tempfile.mkstemp(prefix='.auto_update_state.', suffix='.tmp', dir=BASE_DIR)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(state, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, _UPDATE_STATE_PATH)


def _local_git_head():
    """读取当前目录 git HEAD, 用于首次运行建立本地基线; 非 git 目录返回空串"""
    try:
        return subprocess.check_output(
            ['git', 'rev-parse', 'HEAD'], cwd=BASE_DIR,
            text=True, stderr=subprocess.DEVNULL, timeout=10
        ).strip()
    except Exception:
        return ''


def _fetch_remote_head():
    """返回 (main 分支最新提交 sha, 提交标题)"""
    url = 'https://api.github.com/repos/%s/commits/%s' % (UPDATE_REPO, UPDATE_BRANCH)
    data = json.loads(_http_get(url, timeout=30).decode('utf-8'))
    sha = str(data.get('sha') or '')
    lines = str(data.get('commit', {}).get('message') or '').splitlines()
    return sha, (lines[0] if lines else '')


def _markdown_to_text(md):
    """把 release 的 Markdown 正文转成前端文本框可直接显示的纯文本"""
    lines = []
    for line in str(md or '').splitlines():
        line = re.sub(r'^\s{0,3}#{1,6}\s*', '', line)              # 标题
        line = re.sub(r'^\s*[-*+]\s+', '· ', line)                 # 无序列表
        line = re.sub(r'^\s*>\s?', '', line)                       # 引用
        line = re.sub(r'\*\*(.+?)\*\*', r'\1', line)               # 粗体
        line = re.sub(r'`([^`]*)`', r'\1', line)                   # 行内代码
        line = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', line)       # 链接
        line = re.sub(r'^\s*[-*_]{3,}\s*$', '', line)              # 分隔线
        lines.append(line.rstrip())
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(lines)).strip()


def _fetch_latest_release():
    """获取最新 release 的版本号与更新日志; 仓库没有 release 时返回 None"""
    url = 'https://api.github.com/repos/%s/releases/latest' % UPDATE_REPO
    try:
        data = json.loads(_http_get(url, timeout=30).decode('utf-8'))
    except Exception as e:
        print('[更新] 获取 release 信息失败, 沿用配置中的版本信息: %s' % e, flush=True)
        return None
    tag = str(data.get('tag_name') or '').strip()
    if not tag:
        return None
    return {
        'version': tag[1:] if tag[:1] in ('v', 'V') else tag,
        'tag': tag,
        'name': str(data.get('name') or ''),
        'notes': _markdown_to_text(data.get('body')),
        'url': str(data.get('html_url') or ''),
        'published_at': str(data.get('published_at') or ''),
    }


def _refresh_release_info():
    """拉取最新 release 并写入更新状态文件 (供所有 worker / 前端读取)"""
    info = _fetch_latest_release()
    if not info:
        return None
    state = _read_update_state()
    state['release'] = info
    _write_update_state(state)
    print('[更新] 已同步 release 版本: %s' % info['version'], flush=True)
    return info


def _release_config():
    """返回给前端的更新日志与版本号:
    开启自动更新时使用 GitHub release 的内容, 否则使用 config.yaml 的 release 配置"""
    cfg_release = CONFIG.get('release', {})
    if not isinstance(cfg_release, dict):
        cfg_release = {}
    if AUTO_UPDATE:
        rel = _read_update_state().get('release')
        if not isinstance(rel, dict):
            rel = {}
        if rel.get('version'):
            return {
                'version': str(rel.get('version') or ''),
                'notes': str(rel.get('notes') or ''),
                'url': str(rel.get('url') or ''),
            }
    return {
        'version': str(cfg_release.get('version', '')),
        'notes': str(cfg_release.get('notes', '')),
    }


def _make_backup():
    """把当前目录内容打包到 backup/backup_时间戳.zip
    跳过备份目录自身和本地构建/工具目录 (见 UPDATE_BACKUP_SKIP)"""
    os.makedirs(_UPDATE_BACKUP_PATH, exist_ok=True)
    archive = os.path.join(
        _UPDATE_BACKUP_PATH,
        'backup_%s_%d.zip' % (time.strftime('%Y%m%d_%H%M%S'), os.getpid())
    )
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as zf:
        for entry in os.scandir(BASE_DIR):
            if entry.name in UPDATE_BACKUP_SKIP:
                continue
            try:
                if entry.is_dir(follow_symlinks=False):
                    for root, dirs, files in os.walk(entry.path):
                        dirs[:] = [d for d in dirs if d not in UPDATE_BACKUP_SKIP]
                        for name in files:
                            full = os.path.join(root, name)
                            zf.write(full, os.path.relpath(full, BASE_DIR))
                else:
                    zf.write(entry.path, entry.name)
            except Exception as e:
                print('[更新] 备份 %s 失败: %s' % (entry.name, e), flush=True)
    return archive


def _extract_zip(zip_path, dest):
    """解压并防止目录穿越"""
    base = os.path.abspath(dest)
    with zipfile.ZipFile(zip_path) as zf:
        for member in zf.infolist():
            target = os.path.abspath(os.path.join(dest, member.filename))
            if os.path.commonpath([base, target]) != base:
                continue
            zf.extract(member, dest)


def _download_repo_zip(dest):
    """下载 main 分支源码压缩包"""
    url = 'https://github.com/%s/archive/refs/heads/%s.zip' % (UPDATE_REPO, UPDATE_BRANCH)
    with open(dest, 'wb') as f:
        f.write(_http_get(url, timeout=180))


def _clear_current_dir(preserve):
    """删除当前目录内容, 保留指定条目与备份时跳过的本地目录
    合同: 备份没收录的目录不能被删除, 否则更新会丢失本地构建产物"""
    for entry in os.scandir(BASE_DIR):
        if entry.name in preserve or entry.name in UPDATE_BACKUP_SKIP:
            continue
        try:
            if entry.is_dir(follow_symlinks=False):
                shutil.rmtree(entry.path)
            else:
                os.remove(entry.path)
        except Exception as e:
            # 个别文件被占用时保留, 后续覆盖复制仍会更新它
            print('[更新] 删除 %s 失败: %s' % (entry.name, e), flush=True)


def _copy_new_tree(src, dst, skip):
    for root, dirs, files in os.walk(src):
        rel = os.path.relpath(root, src)
        target_dir = dst if rel == '.' else os.path.join(dst, rel)
        os.makedirs(target_dir, exist_ok=True)
        for name in files:
            rel_path = name if rel == '.' else os.path.join(rel, name)
            if rel_path.replace('\\', '/') in skip:
                continue
            shutil.copy2(os.path.join(root, name), os.path.join(target_dir, name))


def _acquire_update_lock():
    """获取跨进程更新锁, 同一时刻只允许一个进程执行更新
    合同: 成功返回 True 并持有锁; 失败返回 False; 进程退出或 execv 时自动释放"""
    global _UPDATE_LOCK_FD
    if _UPDATE_LOCK_FD is not None:
        return False
    fd = os.open(_UPDATE_LOCK_PATH, os.O_CREAT | os.O_RDWR, 0o644)
    try:
        if os.name == 'nt':
            import msvcrt
            os.lseek(fd, 0, os.SEEK_SET)
            if os.fstat(fd).st_size == 0:
                os.write(fd, b'0')
            os.lseek(fd, 0, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        os.close(fd)
        return False
    try:
        os.ftruncate(fd, 0)
        os.write(fd, json.dumps({'pid': os.getpid(), 'time': time.time()}).encode('utf-8'))
    except OSError:
        pass
    _UPDATE_LOCK_FD = fd
    return True


def _release_update_lock():
    """释放更新锁: 关闭 fd 即释放, 不删除锁文件, 避免误删其他进程刚建立的锁"""
    global _UPDATE_LOCK_FD
    fd, _UPDATE_LOCK_FD = _UPDATE_LOCK_FD, None
    if fd is not None:
        os.close(fd)


def _write_pending(backup_path):
    """记录待清理的备份包, 供重启后的新进程删除"""
    fd, tmp_path = tempfile.mkstemp(prefix='.auto_update_pending.', suffix='.tmp', dir=BASE_DIR)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump({'backup': backup_path}, f, ensure_ascii=False)
    os.replace(tmp_path, _UPDATE_PENDING_PATH)


def _claim_pending():
    """认领待清理任务 (原子改名), 多 worker 同时启动时只有一个认领成功"""
    claim_path = '%s.%d' % (_UPDATE_PENDING_PATH, os.getpid())
    try:
        os.replace(_UPDATE_PENDING_PATH, claim_path)
    except OSError:
        return None
    try:
        with open(claim_path, 'r', encoding='utf-8') as f:
            backup = str((json.load(f) or {}).get('backup') or '')
    except Exception:
        backup = ''
    return backup, claim_path


def _restart_server(backup_path):
    """写待清理标记并重启服务:
    - python app.py: execv 原地替换进程
    - gunicorn: 向 master 发送 SIGHUP 平滑重启所有 worker
    """
    _write_pending(backup_path)
    mode = _server_mode()
    if mode == 'gunicorn':
        sighup = getattr(signal, 'SIGHUP', None)
        try:
            if sighup is None:
                raise RuntimeError('当前系统不支持 SIGHUP')
            # 常规模式下当前进程是 worker, 父进程即 master;
            # preload_app 模式下模块在 master 中加载, 此时需要给自己发信号
            target = None
            if _is_gunicorn_process(os.getppid()):
                target = os.getppid()
            elif _is_gunicorn_process(os.getpid()):
                target = os.getpid()
            if target is None:
                raise RuntimeError('无法确认 gunicorn master 进程')
            os.kill(target, sighup)
            print('[更新] 已通知 gunicorn master 平滑重启 (pid=%d)' % target, flush=True)
        except Exception as e:
            print('[更新] 通知 gunicorn 重启失败, 请手动重启服务: %s' % e, flush=True)
        return
    if mode == 'main':
        args = [sys.executable, os.path.abspath(__file__)]
        if '--auto-update' in sys.argv[1:]:
            args.append('--auto-update')
        print('[更新] 更新完成, 正在重启服务...', flush=True)
        sys.stdout.flush()
        sys.stderr.flush()
        os.execv(sys.executable, args)
        return
    print('[更新] 当前启动方式不支持自动重启, 请手动重启服务', flush=True)


def _perform_update(remote_sha, remote_msg):
    """下载并替换代码, 返回备份包路径 (由调用方释放锁后再重启)"""
    tmp_dir = tempfile.mkdtemp(prefix='miau_update_')
    try:
        zip_path = os.path.join(tmp_dir, 'repo.zip')
        print('[更新] 正在下载最新代码...', flush=True)
        _download_repo_zip(zip_path)

        extract_dir = os.path.join(tmp_dir, 'extract')
        os.makedirs(extract_dir)
        _extract_zip(zip_path, extract_dir)
        roots = [e.path for e in os.scandir(extract_dir) if e.is_dir()]
        if len(roots) != 1:
            raise RuntimeError('下载的压缩包目录结构异常')
        new_root = roots[0]

        print('[更新] 正在备份当前目录...', flush=True)
        backup_path = _make_backup()

        print('[更新] 正在替换代码...', flush=True)
        # 必须保留锁文件: 否则清理期间其他 worker 可能抢到锁并重复更新
        _clear_current_dir(preserve={
            'config.yaml', '.git', UPDATE_LOCK_FILE,
            UPDATE_STATE_FILE, UPDATE_PENDING_FILE,
        })
        _copy_new_tree(new_root, BASE_DIR, skip={'config.yaml'})

        state = _read_update_state()
        state.update({
            'last_commit': remote_sha,
            'message': remote_msg,
            'updated_at': time.strftime('%Y-%m-%d %H:%M:%S'),
        })
        _write_update_state(state)
        print('[更新] 已更新到 %s (%s)' % (remote_sha[:7], remote_msg), flush=True)
        return backup_path
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _cleanup_pending_backup(backup_path, claim_path, host, port):
    """新服务启动后轮询自身接口, 确认能正常提供服务再删除备份包"""
    host = '127.0.0.1' if host in ('0.0.0.0', '::', '') else host
    # 首页依赖完整的前端文件, 比 /api/config 更能说明新代码可用
    url = 'http://%s:%s/' % (host, port)
    deadline = time.time() + 180
    ready = False
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3) as resp:
                if resp.status == 200:
                    time.sleep(1)
                    ready = True
                    break
        except Exception:
            pass
        time.sleep(2)
    if ready:
        try:
            if backup_path and os.path.exists(backup_path):
                os.remove(backup_path)
            os.remove(claim_path)
            print('[更新] 新版本已正常提供服务, 备份已删除: %s' % backup_path, flush=True)
        except OSError as e:
            print('[更新] 删除备份失败: %s' % e, flush=True)
    else:
        # 服务未在预期时间内就绪: 归还标记, 下次重启后可重试
        try:
            os.replace(claim_path, _UPDATE_PENDING_PATH)
        except OSError:
            pass
        print('[更新] 新版本未在预期时间内启动, 保留备份: %s' % backup_path, flush=True)


def _check_for_update(seed_missing=True):
    """检查 main 分支是否有新提交, 有则更新并返回备份包路径
    合同: seed_missing 为真时, 无基线先记录而不替换; 为假时直接按远端最新提交更新"""
    # 每次检查同时同步 release 的版本号与更新日志 (失败不影响更新检查)
    _refresh_release_info()

    remote_sha, remote_msg = _fetch_remote_head()
    if not remote_sha:
        return None
    state = _read_update_state()
    last_commit = str(state.get('last_commit') or '')

    if not last_commit and seed_missing:
        # 首次运行: 优先用本地 git HEAD 作为基线; 没有 git 则记录远端提交,
        # 避免第一次检查就整体替换目录
        last_commit = _local_git_head()
        if not last_commit:
            state.update({'last_commit': remote_sha, 'message': remote_msg})
            _write_update_state(state)
            print('[更新] 已记录远端基线: %s' % remote_sha[:7], flush=True)
            return None
        state['last_commit'] = last_commit
        _write_update_state(state)
        print('[更新] 已记录本地基线: %s' % last_commit[:7], flush=True)

    if last_commit == remote_sha:
        print('[更新] 已是最新版本 (%s)' % remote_sha[:7], flush=True)
        return None

    print('[更新] 发现新提交 %s (%s)' % (remote_sha[:7], remote_msg), flush=True)
    return _perform_update(remote_sha, remote_msg)


def _verify_webhook_signature(payload, signature):
    """校验 GitHub 推送签名 (HMAC-SHA256)
    合同: 未配置 secret、签名含非 ASCII 字符或与 body 不匹配时一律返回 False"""
    if not UPDATE_WEBHOOK_SECRET or not signature:
        return False
    try:
        provided = signature.strip().encode('ascii')
    except UnicodeEncodeError:
        return False
    expected = ('sha256=' + hmac.new(
        UPDATE_WEBHOOK_SECRET.encode('utf-8'), payload, hashlib.sha256
    ).hexdigest()).encode('ascii')
    return hmac.compare_digest(expected, provided)


async def _read_webhook_body(request):
    """流式读取推送体并限制大小, 超限返回 None
    合同: 必须先于签名校验调用, 避免未鉴权请求把整个 body 留在内存"""
    length = request.headers.get('content-length', '')
    if length.isdigit() and int(length) > UPDATE_WEBHOOK_MAX_BODY:
        return None
    chunks = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > UPDATE_WEBHOOK_MAX_BODY:
            return None
        chunks.append(chunk)
    return b''.join(chunks)


def _webhook_commit(payload):
    """从 push 载荷取出 (提交 sha, 提交标题); 删除分支等无效推送返回 ('', '')"""
    sha = str(payload.get('after') or '')
    if not sha or set(sha) == {'0'}:
        return '', ''
    head = payload.get('head_commit')
    if not isinstance(head, dict):
        head = {}
    lines = str(head.get('message') or '').splitlines()
    return sha, (lines[0] if lines else '')


def _run_update_once():
    """抢锁后检查并执行一次更新, 返回备份包路径
    合同: 未抢到锁或无需更新时返回 None; 锁必须在重启前释放"""
    if not _acquire_update_lock():
        return None
    try:
        return _check_for_update()
    except Exception as e:
        print('[更新] 检查更新失败: %s' % e, flush=True)
        return None
    finally:
        # 必须先释放锁再重启: execv 不会执行 finally, 否则锁文件会残留
        _release_update_lock()


def _auto_update_loop():
    print('[更新] 轮询模式已开启 (每 %d 秒检查一次 %s 分支, 启动方式: %s)'
          % (UPDATE_INTERVAL, UPDATE_BRANCH, _server_mode()), flush=True)
    while True:
        backup = _run_update_once()
        if backup:
            _restart_server(backup)
            return
        time.sleep(UPDATE_INTERVAL)


def _webhook_update_worker():
    """后台执行 webhook 触发的更新
    合同: 短时间内重试获取更新锁, 避免与启动对账撞车时漏掉推送"""
    for _ in range(6):
        if _acquire_update_lock():
            break
        time.sleep(2)
    else:
        print('[更新] 等待更新锁超时, 跳过本次推送', flush=True)
        return
    backup = None
    try:
        backup = _check_for_update(seed_missing=False)
    except Exception as e:
        print('[更新] webhook 更新失败: %s' % e, flush=True)
    finally:
        _release_update_lock()
    if backup:
        _restart_server(backup)


def _webhook_startup_check():
    """启动时对齐远端版本: 补上停机或并发更新期间可能错过的推送
    合同: 无新提交时只同步 release 信息, 不重启服务"""
    backup = _run_update_once()
    if backup:
        _restart_server(backup)


def _start_background_tasks():
    """启动自动更新与备份清理线程; 多 worker 下靠文件锁和认领保证只有一个执行"""
    global _BACKGROUND_STARTED
    if _BACKGROUND_STARTED:
        return
    _BACKGROUND_STARTED = True
    if UPDATE_MODE == 'poll':
        threading.Thread(target=_auto_update_loop, name='auto-update', daemon=True).start()
    elif UPDATE_MODE == 'webhook':
        print('[更新] webhook 模式已开启: POST %s (密钥%s)'
              % (UPDATE_WEBHOOK_PATH,
                 '已配置' if UPDATE_WEBHOOK_SECRET else '未配置, 更新已停用'), flush=True)
        if UPDATE_WEBHOOK_SECRET:
            threading.Thread(
                target=_webhook_startup_check, name='webhook-startup', daemon=True
            ).start()
    pending = _claim_pending()
    if pending and pending[0]:
        threading.Thread(
            target=_cleanup_pending_backup,
            args=(pending[0], pending[1], SERVER_HOST, SERVER_PORT),
            name='backup-cleanup', daemon=True
        ).start()


# 路由
@app.get("/")
async def index():
    """主页"""
    # 禁止缓存首页, 避免手机端一直加载旧版 HTML/JS (版本号防缓存的双保险)
    # 注入 SEO 元数据 (标题/关键词/描述/OG/微信QQ分享卡片/Twitter/JSON-LD)
    with open(os.path.join(SRC_DIR, "index.html"), 'r', encoding='utf-8') as f:
        html = _inject_seo(f.read())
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


@app.post(UPDATE_WEBHOOK_PATH, include_in_schema=False)
async def github_webhook(request: Request):
    """GitHub 推送入口: 校验签名并触发后台更新
    契约: 仅 webhook 模式且配置密钥时开放, 否则与未开启无差别 (404);
    签名错误 401, 非 push 事件或非目标分支直接忽略; 更新在后台线程完成"""
    if UPDATE_MODE != 'webhook' or not UPDATE_WEBHOOK_SECRET:
        return JSONResponse({'ok': False}, status_code=404)
    body = await _read_webhook_body(request)
    if body is None:
        return JSONResponse({'ok': False, 'error': 'payload too large'}, status_code=413)
    if not _verify_webhook_signature(body, request.headers.get('x-hub-signature-256', '')):
        print('[更新] 拒绝 webhook: 签名校验失败', flush=True)
        return JSONResponse({'ok': False, 'error': 'invalid signature'}, status_code=401)
    event = request.headers.get('x-github-event', '')
    if event == 'ping':
        return {'ok': True, 'pong': True, 'mode': UPDATE_MODE}
    if event != 'push':
        return {'ok': True, 'ignored': 'event ' + (event or 'unknown')}
    try:
        payload = json.loads(body.decode('utf-8'))
    except Exception:
        return JSONResponse({'ok': False, 'error': 'invalid payload'}, status_code=400)
    if not isinstance(payload, dict):
        return JSONResponse({'ok': False, 'error': 'invalid payload'}, status_code=400)
    ref = str(payload.get('ref') or '')
    if ref != 'refs/heads/' + UPDATE_BRANCH:
        return {'ok': True, 'ignored': 'ref ' + ref}
    repo_info = payload.get('repository')
    if not isinstance(repo_info, dict):
        repo_info = {}
    repo = str(repo_info.get('full_name') or '')
    if repo.lower() != UPDATE_REPO.lower():
        print('[更新] 忽略其他仓库的推送: %s (期望 %s)' % (repo or 'unknown', UPDATE_REPO), flush=True)
        return {'ok': True, 'ignored': 'repository ' + repo}
    sha, msg = _webhook_commit(payload)
    if not sha:
        return {'ok': True, 'ignored': 'no commit'}
    if sha == str(_read_update_state().get('last_commit') or ''):
        return {'ok': True, 'up_to_date': True, 'commit': sha[:7]}
    print('[更新] 收到推送 %s (%s), 开始后台更新' % (sha[:7], msg), flush=True)
    threading.Thread(
        target=_webhook_update_worker, name='webhook-update', daemon=True
    ).start()
    return JSONResponse(
        {'ok': True, 'updating': True, 'commit': sha[:7]}, status_code=202
    )


# 被 gunicorn/uvicorn 等服务器导入时 (非 __main__), 在模块加载阶段启动后台任务
# (每个 worker 都会执行, 内部靠文件锁与认领保证只有一个进程真正更新/清理)
if __name__ != "__main__":
    _start_background_tasks()


# 启动服务器
if __name__ == "__main__":
    import uvicorn
    print(f"[MiauNoteBlock] 启动服务器: http://{SERVER_HOST}:{SERVER_PORT}")
    print(f"[MiauNoteBlock] 公开模式: {IS_PUBLIC}")
    print(f"[MiauNoteBlock] 前端目录: {STATIC_DIR}")
    _start_background_tasks()
    uvicorn.run(app, host=SERVER_HOST, port=SERVER_PORT, workers=1)
