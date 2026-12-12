"""MiauNoteBlock auto-update plugin

Consolidates self-update capability into a single file that can be removed as a whole, so the
service and updates stay independent.

When the file exists and auto_update.mode is not off, install() registers the webhook route and
starts scheduling; only install(app) and release_info() are exposed externally; after deleting this
file, the service keeps running without retaining routes, threads, or state. Versions are resolved
from the configured branch head, and a new commit is installed; after an update, user configuration
and local data are preserved, the service is restarted, and the backup is kept for manual rollback.
"""
import concurrent.futures
import hashlib
import hmac
import json
import os
import random
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import zipfile
from urllib.parse import quote, urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_WEBHOOK_PATH = '/api/update/webhook'
WEBHOOK_MAX_BODY = 5 * 1024 * 1024
MODES = ('off', 'poll', 'webhook')
DEFAULT_REPO = 'omninbs/MiauNoteBlock'
DEFAULT_BRANCH = 'main'
DEFAULT_WINDOW = (86400, 172800)

STATE_FILE = '.auto_update_state.json'
LOCK_FILE = '.auto_update.lock'
BACKUP_DIR = 'backup'
STAGING_DIR = '.update_staging'
TRASH_DIR = '.update_old'
# Local build/tool directories skipped during backup and replacement (all excluded by .gitignore and
# not part of the repository code)
BACKUP_SKIP = {
    BACKUP_DIR, STAGING_DIR, TRASH_DIR, '.git', 'node_modules', '__pycache__', 'cache',
    'blbl-toy', 'target', '_workspace',
    '.codegraph', '.screenshots', '.trae', '.trae-html-share-packages',
    '.reasonix',
}
_UA = 'MiauNoteBlock-Updater'
_MAX_DOWNLOAD = 200 * 1024 * 1024
_MAX_EXTRACT = 500 * 1024 * 1024
_MAX_MEMBERS = 10000
_STATE_PATH = os.path.join(BASE_DIR, STATE_FILE)
_BACKUP_PATH = os.path.join(BASE_DIR, BACKUP_DIR)
_LOCK_PATH = os.path.join(BASE_DIR, LOCK_FILE)

# ============ GitHub 加速镜像 ============
# 收录自公开镜像列表的常用加速站 (前缀式: 镜像地址 + 原始 GitHub 链接)。
# 这些站点可用性随时间变化, 因此不写死某一个, 而是测速后缓存最优项并按需自动切换。
MIRROR_LIST = (
    'https://gh-proxy.net/',
    'https://ghfast.top/',
    'https://ghproxy.net/',
    'https://gh-proxy.com/',
    'https://ghproxy.cc/',
    'https://hub.gitmirror.com/',
    'https://gh.llkk.cc/',
    'https://ghproxy.cn/',
    'https://gitproxy.click/',
    'https://ghps.cc/',
    'https://ghproxy.cfd/',
    'https://gh.xxooo.cf/',
    'https://gh.ddlc.top/',
    'https://gh.nxnow.top/',
    'https://ghproxy.cxkpro.top/',
    'https://ghproxy.imciel.com/',
    'https://gh.con.sh/',
    'https://gh.1k.ink/',
    'https://fastgit.cc/',
    'https://hub.ddayh.com/',
    'https://github.moeyy.xyz/',
    'https://gitproxy.mrhjx.cn/',
    'https://ghproxy.vansour.top/',
    'https://ghp.keleyaa.com/',
    'https://gh.wsmdn.dpdns.org/',
    'https://github.chenc.dev/',
    'https://gh.jasonzeng.dev/',
    'https://ghproxy.sakuramoe.dev/',
    'https://gh.chjina.com/',
    'https://gh.geekertao.top/',
)
# 单次下载全程的时间上限 (秒): 超时即换镜像, 避免更新把服务卡在下载阶段
_DOWNLOAD_SECONDS = 300
# 速度下限: 连续 _SPEED_WINDOW 秒低于该速率就判定该镜像不可用
_MIN_SPEED = 100 * 1024
_SPEED_WINDOW = 2.0
_PROBE_TIMEOUT = 5
_PROBE_BYTES = 64 * 1024
_PROBE_WORKERS = 8
_MAX_MIRROR_ATTEMPTS = 4
_WEBHOOK_PATH_RE = re.compile(r'^/[A-Za-z0-9._\-/]{1,120}$')
_SETTINGS = {}
_STARTED = False
_LOCK_FD = None
_WAKE_ARMED = False
_WAKE_LOCK = threading.Lock()
_PROXY_PROBED = False
_PROXY_REFRESH_LOCK = threading.Lock()


# ============ Configuration ============
def _read_yaml():
    """Read config.yaml as a dictionary

    Lets the plugin load its own configuration without depending on the server's loading logic.

    Returns an empty dictionary when the file is missing, YAML is unavailable, or the top level is
    not a mapping; does not raise.
    """
    try:
        import yaml
        with open(os.path.join(BASE_DIR, 'config.yaml'), 'r', encoding='utf-8') as f:
            data = yaml.safe_load(f) or {}
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def _seconds(value, default):
    """Normalize a duration expression to seconds

    Lets configuration use seconds or readable forms such as 90s / 30m / 12h / 1d.

    Supports a plain integer or a number with an s/m/h/d suffix; returns the default for unparseable
    values, booleans, or empty values.
    """
    if isinstance(value, bool):
        return default
    try:
        if isinstance(value, (int, float)):
            return int(value)
        match = re.match(r'^(\d+(?:\.\d+)?)\s*([smhd]?)$', str(value).strip().lower())
        if not match:
            return default
        factor = {'': 1, 's': 1, 'm': 60, 'h': 3600, 'd': 86400}[match.group(2)]
        return int(float(match.group(1)) * factor)
    except (TypeError, ValueError):
        return default


def _window(value, default):
    """Normalize a single value or bounds into a range in seconds

    Gives polling intervals and cooldown periods the same bounds validation.

    Accepts a single value, [lower, upper], or {min,max}; reversed bounds are swapped, invalid
    values fall back to defaults, and both ends are at least 60 seconds.
    """
    if isinstance(value, dict):
        low, high = value.get('min'), value.get('max')
    elif isinstance(value, (list, tuple)):
        low, high = (list(value) + [None, None])[:2]
    else:
        low = high = value
    low, high = _seconds(low, default[0]), _seconds(high, default[1])
    low, high = min(low, high), max(low, high)
    return max(low, 60), max(high, 60)


def _webhook_path(raw):
    """Normalize the configurable webhook endpoint

    Lets deployments behind a reverse proxy pick a unique path, and accepts a full URL as written
    in the GitHub Webhook settings by keeping only its path.

    Returns the configured path when it is an absolute, path-only value; otherwise falls back to
    the default path and reports the rejected value.
    """
    path = str(raw or '').strip()
    if not path:
        return DEFAULT_WEBHOOK_PATH
    if path.lower().startswith(('http://', 'https://')):
        path = urlsplit(path).path or DEFAULT_WEBHOOK_PATH
    if not _WEBHOOK_PATH_RE.match(path) or '//' in path:
        print('[update] Invalid auto_update.webhook.path=%s; using %s'
              % (path, DEFAULT_WEBHOOK_PATH), flush=True)
        return DEFAULT_WEBHOOK_PATH
    return path.rstrip('/') or DEFAULT_WEBHOOK_PATH


def _proxy_settings(raw_value, raw_list):
    """Normalize the GitHub mirror settings

    Lets one configuration switch cover auto selection, direct download, and a pinned mirror.

    Returns mode auto / off / a mirror prefix, plus the mirror list to probe: the user list when it
    contains valid http(s) prefixes, otherwise the built-in list.
    """
    value = str(raw_value if raw_value is not None else 'auto').strip()
    lowered = value.lower()
    if lowered in ('', 'auto'):
        mode = 'auto'
    elif lowered in ('off', 'none', 'direct', 'false'):
        mode = 'off'
    elif lowered.startswith(('http://', 'https://')):
        mode = value if value.endswith('/') else value + '/'
    else:
        print('[update] Unknown auto_update.proxy=%s; using auto' % value, flush=True)
        mode = 'auto'
    mirrors = []
    if isinstance(raw_list, (list, tuple)):
        for item in raw_list:
            text = str(item or '').strip()
            if text.lower().startswith(('http://', 'https://')):
                mirrors.append(text if text.endswith('/') else text + '/')
    return {'mode': mode, 'list': mirrors or list(MIRROR_LIST)}


def _load_settings():
    """Read and normalize the auto_update configuration

    Reduces user configuration to the shape scheduling logic can use directly.

    mode accepts only off / poll / webhook, with unknown values treated as off; --auto-update forces
    poll; legacy enabled and interval settings are supported; both wait windows are
    (lower, upper) seconds; the webhook path and mirror settings are normalized here as well.
    """
    section = _read_yaml().get('auto_update')
    raw = section if isinstance(section, dict) else {}
    mode = str(raw.get('mode') or '').strip().lower()
    if not mode and raw.get('enabled'):
        mode = 'poll'
    if '--auto-update' in sys.argv[1:]:
        mode = 'poll'
    if mode not in MODES:
        if mode:
            print('[update] Unknown auto_update.mode=%s, treating it as off' % mode, flush=True)
        mode = 'off'
    webhook = raw.get('webhook') if isinstance(raw.get('webhook'), dict) else {}
    poll = raw.get('poll') if isinstance(raw.get('poll'), dict) else {}
    secret = str(webhook.get('secret') or '')
    # Prefer the environment variable so the secret is not written into version-controlled
    # config.yaml
    secret = os.environ.get('MIAU_WEBHOOK_SECRET') or secret
    return {
        'repo': str(raw.get('repo') or DEFAULT_REPO).strip() or DEFAULT_REPO,
        'branch': str(raw.get('branch') or DEFAULT_BRANCH).strip() or DEFAULT_BRANCH,
        'mode': mode,
        'poll': _window(poll.get('interval', raw.get('interval')), DEFAULT_WINDOW),
        'webhook': {
            'path': _webhook_path(webhook.get('path')),
            'secret': secret if secret.strip() else '',
            'cooldown': _window(webhook.get('cooldown'), DEFAULT_WINDOW),
        },
        'proxy': _proxy_settings(raw.get('proxy'), raw.get('proxy_list')),
    }


# ============ Public entry points ============
def install(application):
    """Wire self-update into the service

    Gives the server a single integration point, while the plugin decides entirely whether it is
    enabled.

    Returns False without doing anything when mode=off or webhook mode lacks a secret; on success,
    registers POST <webhook path>, starts background scheduling, and returns True; repeated calls
    take effect only once.
    """
    global _STARTED, _SETTINGS
    if _STARTED:
        return _SETTINGS.get('mode', 'off') != 'off'
    _STARTED = True
    _SETTINGS = _load_settings()
    if _SETTINGS['mode'] == 'off':
        return False
    if _SETTINGS['mode'] == 'webhook' and not _SETTINGS['webhook']['secret']:
        print('[update] Webhook mode requires a secret; disabled '
              '(set the MIAU_WEBHOOK_SECRET environment variable)', flush=True)
        return False
    if _SETTINGS['mode'] == 'webhook':
        application.add_api_route(
            _SETTINGS['webhook']['path'], _webhook_endpoint, methods=['POST'],
            include_in_schema=False
        )
    _start_workers()
    return True


def release_info():
    """Return the version and release notes for frontend display

    Lets the server display the current version without knowing update details.

    Returns None when the plugin is disabled or no version is known; otherwise returns version,
    notes, and url as three strings. The server only uses the optional url, because the displayed
    version always comes from its own APP_VERSION constant.
    """
    if _SETTINGS.get('mode', 'off') == 'off':
        return None
    state = _read_state()
    installed = state.get('installed')
    latest = state.get('latest')
    info = None
    if isinstance(installed, dict) and installed.get('version') and not installed.get('baseline'):
        info = installed
    if not info and isinstance(latest, dict) and latest.get('version'):
        info = latest
    if not info:
        return None
    return {
        'version': str(info.get('version') or ''),
        'notes': str(info.get('notes') or ''),
        'url': str(info.get('url') or ''),
    }


# ============ Version model ============
def _version_candidate(repo, branch, sha, notes=''):
    """Build a description for the current branch head

    Lets scheduling and state logic compare installation identity and build the download URL.

    Identity is branch@sha and version is branch@short-sha; the archive follows the branch head.
    """
    return {
        'identity': '%s@%s' % (branch, sha),
        'version': '%s@%s' % (branch, (sha or '')[:7]),
        'sha': sha,
        'notes': notes,
        'url': '',
        'archive': 'https://github.com/%s/archive/refs/heads/%s.zip' % (
            repo, quote(branch, safe='')),
    }


def _github_json(path):
    """Fetch one GitHub API resource as JSON

    Centralizes the API base URL, timeout and decoding for every remote lookup.

    Returns the decoded value; raises on network or JSON errors.
    """
    return json.loads(_http_get(
        'https://api.github.com/repos/' + path, timeout=30
    ).decode('utf-8'))


def _remote_head(repo, branch):
    """Return the current commit at the configured branch head

    Makes every check follow one branch instead of releases or tags.

    Returns a candidate, or None when the API response has no sha; raises on network or JSON errors.
    """
    data = _github_json('%s/commits/%s' % (repo, quote(branch, safe='')))
    sha = str(data.get('sha') or '') if isinstance(data, dict) else ''
    if not sha:
        return None
    commit = data.get('commit') if isinstance(data.get('commit'), dict) else {}
    notes = str(commit.get('message') or '').splitlines()
    return _version_candidate(repo, branch, sha, notes[0] if notes else '')


def _resolve_target(settings):
    """Select the branch head to deploy

    Centralizes remote lookup so scheduling only cares whether a target exists.

    Returns the current branch head, or None when the lookup fails.
    """
    try:
        return _remote_head(settings['repo'], settings['branch'])
    except Exception as e:
        print('[update] Failed to fetch the remote branch head: %s' % e, flush=True)
        return None


# ============ State ============
def _read_state():
    """Read update state

    Lets the version baseline, cooldown, and pending-update marker survive across processes and
    restarts.

    Returns an empty dictionary when the state file is missing or damaged; does not raise.
    """
    try:
        with open(_STATE_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _write_state(state):
    """Write update state atomically

    Ensures multiple workers and frontend requests read a complete, consistent snapshot.

    Replaces the old file only after a successful write; raises on failure and leaves no
    half-written content.
    """
    fd, tmp_path = tempfile.mkstemp(prefix='.auto_update_state.', suffix='.tmp', dir=BASE_DIR)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(state, f, ensure_ascii=False, indent=2)
        os.replace(tmp_path, _STATE_PATH)
    except Exception:
        try:
            os.remove(tmp_path)
        except OSError:
            pass
        raise


def _now_text():
    """Return the current time in readable form

    The state file records human-readable timestamps.

    The format is always YYYY-MM-DD HH:MM:SS.
    """
    return time.strftime('%Y-%m-%d %H:%M:%S')


def _state_entry(candidate):
    """Build a state record for a branch-head candidate

    Lets the frontend and the next scheduling run reuse the installed and latest versions in the
    state file.

    Includes identity, version, sha, release notes, and url.
    """
    return {
        'identity': candidate['identity'],
        'version': candidate['version'],
        'sha': candidate['sha'],
        'notes': candidate['notes'],
        'url': candidate['url'],
        'at': _now_text(),
    }


def _git(*args):
    """Run a git command in the install directory

    Lets baseline detection reuse one guarded subprocess call.

    Returns trimmed stdout, or an empty string outside a git directory or on failure.
    """
    try:
        return subprocess.check_output(
            ['git'] + list(args), cwd=BASE_DIR, text=True,
            stderr=subprocess.DEVNULL, timeout=10
        ).strip()
    except Exception:
        return ''


def _local_baseline():
    """Establish the installed baseline from the local git version

    Prevents the first check from replacing the entire directory with the remote version.

    Uses the local HEAD commit as identity; returns an empty dictionary without git information.
    """
    sha = _git('rev-parse', 'HEAD')
    if not sha:
        return {}
    entry = _state_entry(_version_candidate(
        _SETTINGS['repo'], _SETTINGS['branch'], sha))
    entry['baseline'] = True
    return entry


# ============ Network and files ============
def _http_get(url, timeout=60):
    """Perform a GET request

    Centralizes GitHub API headers and the optional token to help raise the rate limit.

    Returns the response body bytes; network or HTTP errors propagate upward.
    """
    req = urllib.request.Request(url, headers={
        'User-Agent': _UA,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
    })
    token = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _download_once(url, dest, deadline):
    """Stream one URL to disk, aborting slow or oversized transfers

    Keeps a stalled mirror from blocking the update: progress is sampled once per second and the
    transfer is abandoned when the sustained rate stays below the floor.

    Raises RuntimeError on timeout or size overflow, and OSError/URLError on network failure; the
    caller decides whether to retry through another mirror.
    """
    req = urllib.request.Request(url, headers={'User-Agent': _UA})
    token = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    total = 0
    head = b''
    started = last_check = time.monotonic()
    last_bytes = 0
    with urllib.request.urlopen(req, timeout=30) as resp, open(dest, 'wb') as f:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            total += len(chunk)
            if total > _MAX_DOWNLOAD:
                raise RuntimeError('The downloaded archive is too large')
            if len(head) < 4:
                head += chunk[:4 - len(head)]
            f.write(chunk)
            now = time.monotonic()
            elapsed = now - last_check
            if elapsed >= 1.0:
                speed = (total - last_bytes) / elapsed
                last_check, last_bytes = now, total
                if now - started >= _SPEED_WINDOW and speed < _MIN_SPEED:
                    raise RuntimeError('speed %.0f KB/s is below the %.0f KB/s floor'
                                       % (speed / 1024, _MIN_SPEED / 1024))
                if now > deadline:
                    raise RuntimeError('the download did not finish in time')
    if total <= 0:
        raise RuntimeError('the response is empty')
    # 部分镜像会返回反爬的 HTML 跳转页, 只有 zip 魔数才说明真的拿到了压缩包
    if not head.startswith(b'PK'):
        raise RuntimeError('the mirror returned a web page instead of an archive')


def _probe_mirror(mirror, url):
    """Measure the first-byte latency of one mirror

    Latency alone cannot prove throughput, so it only ranks candidates; real speed is verified
    during the actual download.

    Returns the elapsed seconds on success and None when the mirror is unreachable or answers with
    something other than the archive (some mirrors serve an anti-bot page instead).
    """
    try:
        started = time.monotonic()
        req = urllib.request.Request(mirror + url, headers={'User-Agent': _UA})
        with urllib.request.urlopen(req, timeout=_PROBE_TIMEOUT) as resp:
            head = resp.read(_PROBE_BYTES)
        if not head.startswith(b'PK'):
            return None
        return time.monotonic() - started
    except Exception:
        return None


def _rank_mirrors(url, mirrors):
    """Probe mirrors concurrently and return the reachable ones, fastest first

    Turns a long serial latency test into one short round so an update never waits on it for long.

    Returns an empty list when nothing responds; the probe result is not cached here, so callers
    decide what to persist.
    """
    if not mirrors:
        return []
    print('[update] Probing %d GitHub mirrors...' % len(mirrors), flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=_PROBE_WORKERS) as pool:
        results = list(pool.map(lambda mirror: (mirror, _probe_mirror(mirror, url)), mirrors))
    usable = sorted(
        (latency, index, mirror)
        for index, (mirror, latency) in enumerate(results) if latency is not None
    )
    ranked = [mirror for _, _, mirror in usable]
    print('[update] %d mirror(s) reachable%s' % (
        len(ranked), (', fastest: ' + ranked[0]) if ranked else ''), flush=True)
    return ranked


def _archive_url():
    """Build the archive URL of the configured branch head

    Gives the probe and the download one source for the target address so both test the same file.
    """
    return 'https://github.com/%s/archive/refs/heads/%s.zip' % (
        _SETTINGS['repo'], quote(_SETTINGS['branch'], safe=''))


def _cached_mirror():
    """Return the mirror cached by the last successful download

    Avoids repeating the latency test on every update.

    Returns an empty string when nothing is cached or the stored value is not an http(s) URL.
    """
    entry = _read_state().get('mirror')
    url = str((entry if isinstance(entry, dict) else {}).get('url') or '')
    return url if url.startswith(('http://', 'https://')) else ''


def _save_mirror(mirror):
    """Persist the mirror that actually served a download

    Records only the working choice, so a failed candidate never becomes the cached one.

    Writes the state file on change; a write failure is ignored because the next update can probe
    again.
    """
    state = _read_state()
    entry = state.get('mirror') if isinstance(state.get('mirror'), dict) else {}
    if entry.get('url') == mirror:
        return
    state['mirror'] = {'url': mirror, 'at': _now_text()}
    try:
        _write_state(state)
    except Exception:
        pass


def _try_mirror(mirror, url, dest, deadline):
    """Download through one mirror

    Keeps the failure handling for a single candidate in one place.

    Returns True and caches the mirror on success; returns False after removing the partial file.
    """
    print('[update] Downloading through %s ...' % mirror, flush=True)
    try:
        _download_once(mirror + url, dest, deadline)
    except Exception as e:
        print('[update] Mirror %s failed: %s' % (mirror, e), flush=True)
        try:
            os.remove(dest)
        except OSError:
            pass
        return False
    _save_mirror(mirror)
    return True


def _download_archive(url, dest):
    """Download the archive through the fastest usable GitHub mirror

    Keeps a slow or broken mirror from stalling the whole update: the cached mirror is tried
    first, mirrors below the speed floor are abandoned, and the winner is cached for next time.

    Returns normally once the archive is complete; raises RuntimeError when no candidate works or
    the overall time budget is exhausted.
    """
    proxy = _SETTINGS.get('proxy') or {'mode': 'off', 'list': list(MIRROR_LIST)}
    mode = proxy['mode']
    deadline = time.monotonic() + _DOWNLOAD_SECONDS
    if mode == 'off':
        _download_once(url, dest, deadline)
        return
    if mode != 'auto':
        _download_once(mode + url, dest, deadline)
        return
    tried = []
    cached = _cached_mirror()
    if cached:
        tried.append(cached)
        if _try_mirror(cached, url, dest, deadline):
            return
    if time.monotonic() < deadline:
        others = [m for m in proxy['list'] if m not in tried]
        for mirror in _rank_mirrors(url, others):
            if len(tried) >= _MAX_MIRROR_ATTEMPTS or time.monotonic() >= deadline:
                break
            tried.append(mirror)
            if _try_mirror(mirror, url, dest, deadline):
                return
    if time.monotonic() < deadline:
        # 所有镜像都不可用时退回直连: 慢但不会因为第三方站点全线故障而完全无法更新
        print('[update] No mirror worked; downloading from github.com directly', flush=True)
        _download_once(url, dest, deadline)
        return
    raise RuntimeError('no usable GitHub mirror (tried %d)' % len(tried))


def _ensure_mirror():
    """Pick and cache the fastest mirror on first use

    Runs the latency test once per installation so later updates start immediately instead of
    repeating the probe.

    Does nothing when a mirror is cached or the proxy mode is not auto; a failed probe leaves the
    next update to try github.com directly.
    """
    global _PROXY_PROBED
    proxy = _SETTINGS.get('proxy') or {'mode': 'off', 'list': []}
    if proxy['mode'] != 'auto' or _cached_mirror():
        return
    with _PROXY_REFRESH_LOCK:
        if _PROXY_PROBED or _cached_mirror():
            return
        _PROXY_PROBED = True
        ranked = _rank_mirrors(_archive_url(), proxy['list'])
        if ranked:
            _save_mirror(ranked[0])
            print('[update] Cached GitHub mirror: %s' % ranked[0], flush=True)
        else:
            print('[update] No GitHub mirror responded; github.com is used directly', flush=True)


def _zip_add(zf, path, rel):
    """Add one file, symlink, or directory tree to the backup archive

    Keeps backup creation shallow and gives every entry the same failure handling.

    Does not follow directory symlinks; stores a symlink as its target path.
    """
    if os.path.islink(path):
        zf.writestr(rel, os.readlink(path))
        return
    if not os.path.isdir(path):
        zf.write(path, rel)
        return
    for root, dirs, files in os.walk(path):
        dirs[:] = [d for d in dirs if d not in BACKUP_SKIP]
        for name in files:
            full = os.path.join(root, name)
            _zip_add(zf, full, os.path.relpath(full, BASE_DIR))


def _make_backup():
    """Package the current directory as a backup zip

    Gives users a recoverable snapshot before the code is replaced.

    Returns the backup archive path; skips the backup directory itself and local build/tool
    directories.
    """
    os.makedirs(_BACKUP_PATH, exist_ok=True)
    # Keep only the latest archive so repeated updates cannot fill the disk unchecked
    for entry in os.scandir(_BACKUP_PATH):
        try:
            os.remove(entry.path)
        except OSError:
            pass
    archive = os.path.join(
        _BACKUP_PATH,
        'backup_%s_%d.zip' % (time.strftime('%Y%m%d_%H%M%S'), os.getpid())
    )
    entries = [entry for entry in os.scandir(BASE_DIR) if entry.name not in BACKUP_SKIP]
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as zf:
        for entry in entries:
            try:
                _zip_add(zf, entry.path, entry.name)
            except Exception as e:
                print('[update] Failed to back up %s: %s' % (entry.name, e), flush=True)
    return archive


def _extract_zip(zip_path, dest):
    """Extract a zip safely

    Prevents paths in the archive from writing files outside the destination directory.

    All members stay within the destination directory; out-of-bounds members are ignored.
    """
    base = os.path.abspath(dest)
    with zipfile.ZipFile(zip_path) as zf:
        members = zf.infolist()
        if len(members) > _MAX_MEMBERS or sum(m.file_size for m in members) > _MAX_EXTRACT:
            raise RuntimeError('The downloaded archive is too large')
        for member in members:
            target = os.path.abspath(os.path.join(dest, member.filename))
            if os.path.commonpath([base, target]) != base:
                continue
            zf.extract(member, dest)


def _stage_tree(src, staging):
    """Copy the new code tree into a staging directory inside the install root

    Moves the expensive copy outside the moment the live tree is replaced, so the window in which
    requests can miss files shrinks to a few renames.

    Excludes configuration, lock and state files; a copy failure leaves the live tree untouched.
    """
    shutil.rmtree(staging, ignore_errors=True)
    _copy_new_tree(src, staging, skip={'config.yaml', LOCK_FILE, STATE_FILE})


def _swap_tree(staging):
    """Replace the live code tree with the staged one

    Moves the old tree aside instead of deleting it first, so the swap becomes a series of
    same-volume renames and the service only lacks files for the shortest possible moment.

    Preserves configuration, the lock and state files, and local data directories; entries that
    cannot be moved are logged and then overwritten by the staged copy.
    """
    trash = os.path.join(BASE_DIR, TRASH_DIR)
    shutil.rmtree(trash, ignore_errors=True)
    os.makedirs(trash, exist_ok=True)
    preserve = {'config.yaml', '.git', LOCK_FILE, STATE_FILE}
    for entry in os.scandir(BASE_DIR):
        if entry.name in preserve or entry.name in BACKUP_SKIP:
            continue
        try:
            os.replace(entry.path, os.path.join(trash, entry.name))
        except OSError as e:
            print('[update] Failed to move %s aside: %s' % (entry.name, e), flush=True)
    for entry in os.scandir(staging):
        try:
            os.replace(entry.path, os.path.join(BASE_DIR, entry.name))
        except OSError as e:
            print('[update] Failed to install %s: %s' % (entry.name, e), flush=True)
    shutil.rmtree(trash, ignore_errors=True)


def _copy_new_tree(src, dst, skip):
    """Copy the new code tree into the installation directory

    Restores the complete directory structure after clearing and allows specific files to be
    excluded.

    Files whose relative paths appear in skip are not copied; copy failures propagate upward.
    """
    for root, dirs, files in os.walk(src):
        rel = os.path.relpath(root, src)
        target_dir = dst if rel == '.' else os.path.join(dst, rel)
        os.makedirs(target_dir, exist_ok=True)
        for name in files:
            rel_path = name if rel == '.' else os.path.join(rel, name)
            if rel_path.replace('\\', '/') in skip:
                continue
            shutil.copy2(os.path.join(root, name), os.path.join(target_dir, name))


# ============ Process coordination ============
def _acquire_update_lock():
    """Acquire the cross-process update lock

    Ensures only one process performs replacement and restart at a time.

    Returns True and holds the lock on success; returns False when already held; the lock is
    released automatically when the process exits or restarts.
    """
    global _LOCK_FD
    if _LOCK_FD is not None:
        return False
    flags = os.O_CREAT | os.O_RDWR
    if hasattr(os, 'O_NOFOLLOW'):
        flags |= os.O_NOFOLLOW
    try:
        fd = os.open(_LOCK_PATH, flags, 0o644)
    except OSError:
        return False
    if not stat.S_ISREG(os.fstat(fd).st_mode):
        os.close(fd)
        return False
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
    _LOCK_FD = fd
    return True


def _release_update_lock():
    """Release the update lock

    Lets other waiting processes continue after an update finishes.

    Does nothing when the lock is not held; the lock file remains after release to avoid deleting a
    lock another process may have just created.
    """
    global _LOCK_FD
    fd, _LOCK_FD = _LOCK_FD, None
    if fd is not None:
        os.close(fd)


def _proc_argv(pid):
    """Return a process command line as arguments

    Lets restart inspection share one guarded /proc read.

    Returns an empty list when the command line is unavailable.
    """
    try:
        with open('/proc/%d/cmdline' % pid, 'rb') as f:
            return f.read().split(b'\0')
    except OSError:
        return []


def _gunicorn_pid():
    """Find the gunicorn master that hosts this process

    Handles both worker mode (parent is master) and preload mode (self is master).

    Returns the master pid, or 0 when no matching process is found.
    """
    for pid in (os.getppid(), os.getpid()):
        try:
            same_group = os.getpgid(pid) == os.getpgid(0)
        except OSError:
            continue
        if not same_group:
            continue
        if any(os.path.basename(arg) == b'gunicorn' for arg in _proc_argv(pid) if arg):
            return pid
    return 0


def _restart_server(backup_path):
    """Restart the service so the new code takes over

    Makes the updated code serve requests as soon as possible while leaving the backup in place.

    Tries the graceful reload of a gunicorn master, then in-place replacement of a Python entry
    script; when neither is permitted (restricted users, containers, foreign supervisors) it keeps
    the already-updated static files live and records that a manual restart is still needed.
    """
    if 'gunicorn' in sys.modules:
        pid = _gunicorn_pid()
        if pid:
            try:
                os.kill(pid, signal.SIGHUP)
                print('[update] Notified the gunicorn master to reload gracefully (pid=%d)' % pid,
                      flush=True)
                return
            except OSError as e:
                print('[update] Failed to notify gunicorn: %s' % e, flush=True)
        _static_fallback(backup_path, 'the gunicorn master cannot be signalled')
        return
    entry = getattr(sys.modules.get('__main__'), '__file__', '') or ''
    entry = os.path.abspath(entry) if entry else ''
    if entry.endswith('.py') and entry != os.path.abspath(__file__):
        print('[update] Update complete, restarting the service...', flush=True)
        sys.stdout.flush()
        sys.stderr.flush()
        try:
            os.execv(sys.executable, [sys.executable, entry] + sys.argv[1:])
            return
        except OSError as e:
            print('[update] Restart failed: %s' % e, flush=True)
    _static_fallback(backup_path, 'this startup method cannot restart automatically')


def _static_fallback(backup_path, reason):
    """Keep the updated static assets live when the process cannot be restarted

    Front-end files are read from disk on every request, so the new HTML/CSS/JS are already served
    while the running Python code stays old until an operator restarts it.

    Records the pending restart in the state file so the situation stays visible, and never raises.
    """
    print('[update] Automatic restart unavailable (%s)' % reason, flush=True)
    print('[update] Updated HTML/CSS/JS are already served from disk; reloading the browser picks '
          'them up. Restart the service manually to load new Python code.', flush=True)
    print('[update] Backup kept at %s' % backup_path, flush=True)
    try:
        state = _read_state()
        state['restart_pending'] = {
            'at': _now_text(),
            'reason': reason,
            'backup': os.path.basename(backup_path),
        }
        _write_state(state)
    except Exception:
        pass


# ============ Checks and deployment ============
def _perform_update(target, state):
    """Download the target version and replace the current directory

    Completes all file operations for one installation so callers only care about the backup path.

    Backs up before replacing; preserves config.yaml and local data; returns the backup archive
    path; leaves the current directory untouched if download or extraction fails.
    """
    tmp_dir = tempfile.mkdtemp(prefix='miau_update_')
    staging = os.path.join(BASE_DIR, STAGING_DIR)
    try:
        zip_path = os.path.join(tmp_dir, 'repo.zip')
        print('[update] Downloading %s ...' % target['version'], flush=True)
        # The service keeps serving during the download; replacement only starts once the archive
        # is complete and extracted
        _download_archive(target['archive'], zip_path)

        extract_dir = os.path.join(tmp_dir, 'extract')
        os.makedirs(extract_dir)
        _extract_zip(zip_path, extract_dir)
        roots = [entry.path for entry in os.scandir(extract_dir) if entry.is_dir()]
        if len(roots) != 1:
            raise RuntimeError('The downloaded archive has an unexpected directory structure')

        print('[update] Backing up the current directory...', flush=True)
        backup_path = _make_backup()

        print('[update] Staging the new code...', flush=True)
        _stage_tree(roots[0], staging)

        print('[update] Replacing code...', flush=True)
        # The lock file must be preserved: otherwise another worker could acquire the lock during
        # the swap and repeat the update
        _swap_tree(staging)

        state['installed'] = _state_entry(target)
        state['updated_at'] = _now_text()
        state.pop('pending', None)
        state.pop('restart_pending', None)
        if _SETTINGS['mode'] == 'webhook':
            low, high = _SETTINGS['webhook']['cooldown']
            state['cooldown_until'] = time.time() + random.uniform(low, high)
        _write_state(state)
        print('[update] Installed %s' % target['version'], flush=True)
        return backup_path
    finally:
        shutil.rmtree(staging, ignore_errors=True)
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _check_and_update(seed_missing=True):
    """Check the latest version and deploy once

    Combines baseline establishment, downgrade protection, and installation into one complete
    decision.

    When seed_missing is true and no baseline exists, only establishes a baseline without replacing
    this time; returns None when there is no update or the remote is not newer; otherwise installs
    and returns the backup path.
    """
    target = _resolve_target(_SETTINGS)
    state = _read_state()
    state['checked_at'] = _now_text()
    state.pop('release', None)  # Legacy field; no longer used after migration
    if target:
        state['latest'] = _state_entry(target)
    installed = state.get('installed') if isinstance(state.get('installed'), dict) else {}
    if target and not installed.get('identity') and seed_missing:
        baseline = _local_baseline()
        if not baseline:
            baseline = _state_entry(target)
            baseline['baseline'] = True
            print('[update] Non-git directory; recorded remote baseline %s' % target['version'], flush=True)
        else:
            print('[update] Recorded local version baseline %s; not replacing the directory this time' % baseline['version'], flush=True)
        state['installed'] = baseline
        _write_state(state)
        return None
    if not target:
        _write_state(state)
        return None
    if installed.get('identity') == target['identity']:
        _write_state(state)
        print('[update] Already at the latest version %s' % target['version'], flush=True)
        return None
    print('[update] Found version %s' % target['version'], flush=True)
    return _perform_update(target, state)


def _run_check(seed_missing=True, retries=0):
    """Run one check after acquiring the lock

    Gives all scheduling entry points the same concurrency and exception protection.

    Returns None when the lock is not acquired or there is no update; returns the backup path when
    there is an update; releases the lock before returning.
    """
    for attempt in range(retries + 1):
        if _acquire_update_lock():
            break
        if attempt < retries:
            time.sleep(2)
    else:
        print('[update] Another process is updating; skipping this check', flush=True)
        return None
    try:
        return _check_and_update(seed_missing)
    except Exception as e:
        print('[update] Update check failed: %s' % e, flush=True)
        return None
    finally:
        # The lock must be released before restart: execv does not run finally, so the lock would
        # remain held
        _release_update_lock()


# ============ Scheduling ============
def _check_and_restart(seed_missing=True, retries=0):
    """Check for an update and restart when one is installed

    Gives every scheduling path the same check-then-restart step.

    Returns True when an update was installed and a restart was attempted; otherwise False.
    """
    backup = _run_check(seed_missing=seed_missing, retries=retries)
    if backup:
        _restart_server(backup)
        return True
    return False


def _poll_loop():
    """Main loop for poll mode

    Continuously checks the latest remote version at randomized intervals.

    Checks immediately on startup, then waits randomly between the bounds each round; ends after an
    update triggers a restart.
    """
    low, high = _SETTINGS['poll']
    while not _check_and_restart(seed_missing=True):
        wait = random.uniform(low, high)
        print('[update] Next check in %d seconds' % wait, flush=True)
        time.sleep(wait)


def _cooldown_wake(due):
    """Trigger a check after the cooldown ends

    Ensures versions accumulated during cooldown are installed immediately when it ends.

    Continues only while a pending marker exists; clears the marker, then checks and restarts when
    needed.
    """
    global _WAKE_ARMED
    try:
        while due - time.time() > 0:
            time.sleep(min(due - time.time(), 60))
    finally:
        with _WAKE_LOCK:
            _WAKE_ARMED = False
    state = _read_state()
    if not isinstance(state.get('pending'), dict):
        return
    state.pop('pending', None)
    try:
        _write_state(state)
    except Exception:
        pass
    _check_and_restart(seed_missing=False, retries=5)


def _arm_cooldown_wake(due):
    """Schedule a wake-up when the cooldown ends

    Lets multiple pushes share one wake-up thread.

    Schedules only once per process; returns immediately when a wake-up thread already exists.
    """
    global _WAKE_ARMED
    with _WAKE_LOCK:
        if _WAKE_ARMED:
            return
        _WAKE_ARMED = True
    threading.Thread(target=_cooldown_wake, args=(due,), name='cooldown-wake',
                     daemon=True).start()


def _cooldown_due(state):
    """Return a bounded cooldown deadline

    Keeps corrupted or hostile state from raising or suppressing updates indefinitely.

    Returns 0 for invalid values and caps the deadline at 30 days from now.
    """
    try:
        due = float(state.get('cooldown_until') or 0)
    except (TypeError, ValueError):
        return 0.0
    return min(due, time.time() + 30 * 86400)


def _request_update(reason):
    """Handle a GitHub push

    Centralizes the cooldown policy at the webhook entry point to avoid frequent restarts.

    During cooldown, only records the pending update and schedules a check for when cooldown ends,
    returning 202 queued; outside cooldown, checks in the background immediately, returning 202
    updating.
    """
    state = _read_state()
    now = time.time()
    due = _cooldown_due(state)
    if now < due:
        state['pending'] = {'reason': reason, 'at': _now_text(), 'due': due}
        _write_state(state)
        _arm_cooldown_wake(due)
        print('[update] Received %s; cooling down, will check in %d seconds'
              % (reason, due - now), flush=True)
        return JSONResponse(
            {'ok': True, 'queued': True, 'cooldown_remaining': int(due - now)},
            status_code=202
        )
    print('[update] Received %s; starting background update' % reason, flush=True)
    threading.Thread(target=_check_and_restart, kwargs={'seed_missing': False, 'retries': 5},
                     name='webhook-update', daemon=True).start()
    return JSONResponse(
        {'ok': True, 'updating': True, 'reason': reason}, status_code=202
    )


def _webhook_startup():
    """Align the remote version at startup

    Catches pushes that may have been missed during downtime or cooldown.

    When an unexpired pending marker exists, only schedules a wake-up; otherwise checks immediately
    and restarts the service if there is an update.
    """
    state = _read_state()
    due = _cooldown_due(state)
    if isinstance(state.get('pending'), dict) and due > time.time():
        print('[update] Cooling down; will check in %d seconds' % (due - time.time()), flush=True)
        _arm_cooldown_wake(due)
        return
    _check_and_restart(seed_missing=False)


def _start_workers():
    """Start background threads

    Connects polling or webhook scheduling according to the mode.

    poll starts the polling thread; webhook starts the startup-check thread; in both cases the
    mirror probe runs once in the background so the first update does not wait on it.
    """
    settings = _SETTINGS
    if settings['proxy']['mode'] == 'auto':
        threading.Thread(target=_ensure_mirror, name='mirror-probe', daemon=True).start()
    if settings['mode'] == 'poll':
        print('[update] Poll mode enabled: every %d~%d seconds, checking %s'
              % (settings['poll'][0], settings['poll'][1], settings['repo']), flush=True)
        threading.Thread(target=_poll_loop, name='auto-update', daemon=True).start()
    else:
        print('[update] Webhook mode enabled: POST %s (cooldown %d~%d seconds)'
              % (settings['webhook']['path'], settings['webhook']['cooldown'][0],
                 settings['webhook']['cooldown'][1]), flush=True)
        threading.Thread(target=_webhook_startup, name='webhook-startup',
                         daemon=True).start()


# ============ Webhook entry point ============
def _verify_webhook_signature(payload, signature):
    """Verify the GitHub push signature

    Ensures only requests that know the secret can trigger an update.

    Returns False when no secret is configured or the signature is missing, non-ASCII, or
    mismatched; returns True on a match.
    """
    secret = _SETTINGS['webhook']['secret']
    if not secret or not signature:
        return False
    try:
        provided = signature.strip().encode('ascii')
    except UnicodeEncodeError:
        return False
    expected = ('sha256=' + hmac.new(
        secret.encode('utf-8'), payload, hashlib.sha256
    ).hexdigest()).encode('ascii')
    return hmac.compare_digest(expected, provided)


async def _read_webhook_body(request):
    """Read and limit the webhook request body

    Avoids unauthenticated oversized requests consuming memory.

    Returns None above 5MB; otherwise returns the complete bytes.
    """
    length = request.headers.get('content-length', '')
    if length.isdigit() and int(length) > WEBHOOK_MAX_BODY:
        return None
    chunks = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > WEBHOOK_MAX_BODY:
            return None
        chunks.append(chunk)
    return b''.join(chunks)


async def _webhook_endpoint(request: Request):
    """Handle GitHub webhook requests

    After verifying the source, hands updates to the cooldown policy and keeps the interface
    idempotent.

    Returns 401 for a bad signature, 413 for an oversized body, and 400 for invalid JSON; returns
    ignored for another repository, branch, or event; returns 202 for a valid push.
    """
    signature = request.headers.get('x-hub-signature-256', '')
    if not signature:
        return JSONResponse({'ok': False, 'error': 'invalid signature'}, status_code=401)
    body = await _read_webhook_body(request)
    if body is None:
        return JSONResponse({'ok': False, 'error': 'payload too large'}, status_code=413)
    if not _verify_webhook_signature(body, signature):
        print('[update] Rejected webhook: signature verification failed', flush=True)
        return JSONResponse({'ok': False, 'error': 'invalid signature'}, status_code=401)
    event = request.headers.get('x-github-event', '')
    if event == 'ping':
        return {'ok': True, 'pong': True, 'mode': _SETTINGS['mode']}
    try:
        payload = json.loads(body.decode('utf-8'))
    except Exception:
        return JSONResponse({'ok': False, 'error': 'invalid payload'}, status_code=400)
    if not isinstance(payload, dict):
        return JSONResponse({'ok': False, 'error': 'invalid payload'}, status_code=400)
    repo_info = payload.get('repository')
    repo = str((repo_info if isinstance(repo_info, dict) else {}).get('full_name') or '')
    if repo.lower() != _SETTINGS['repo'].lower():
        print('[update] Ignored push from another repository: %s (expected %s)'
              % (repo or 'unknown', _SETTINGS['repo']), flush=True)
        return {'ok': True, 'ignored': 'repository ' + repo}
    if event == 'push':
        ref = str(payload.get('ref') or '')
        if ref != 'refs/heads/' + _SETTINGS['branch']:
            return {'ok': True, 'ignored': 'ref ' + ref}
    else:
        return {'ok': True, 'ignored': 'event ' + (event or 'unknown')}
    return _request_update(event)
