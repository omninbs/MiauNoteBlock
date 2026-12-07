"""MiauNoteBlock auto-update plugin

Consolidates self-update capability into a single file that can be removed as a whole, so the
service and updates stay independent.

When the file exists and auto_update.mode is not off, install() registers the webhook route and
starts scheduling; only install(app) and release_info() are exposed externally; after deleting this
file, the service keeps running without retaining routes, threads, or state. Versions are resolved
from GitHub Releases, tags, and branch heads by subscription channel, and only the highest one is
installed; after an update, user configuration and local data are preserved, the service is
restarted, and the backup is kept for manual rollback.
"""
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
from urllib.parse import quote

from fastapi import Request
from fastapi.responses import JSONResponse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
WEBHOOK_PATH = '/api/update/webhook'
WEBHOOK_MAX_BODY = 5 * 1024 * 1024
MODES = ('off', 'poll', 'webhook')
DEFAULT_REPO = 'omninbs/MiauNoteBlock'
DEFAULT_BRANCH = 'main'
DEFAULT_WINDOW = (86400, 172800)
# Version stage levels: larger numbers are newer; rc belongs to the beta channel
_STAGES = {'alpha': 0, 'beta': 1, 'rc': 2, 'release': 3}
_STAGE_CHANNELS = {'alpha': 'alpha', 'beta': 'beta', 'rc': 'beta', 'release': 'release'}
# Unknown suffixes are treated as prereleases at the same level as beta; a release still wins for
# the same version number
_CUSTOM_STAGE = 1

STATE_FILE = '.auto_update_state.json'
LOCK_FILE = '.auto_update.lock'
BACKUP_DIR = 'backup'
# Local build/tool directories skipped during backup and replacement (all excluded by .gitignore and
# not part of the repository code)
BACKUP_SKIP = {
    BACKUP_DIR, '.git', 'node_modules', '__pycache__',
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

_SETTINGS = {}
_STARTED = False
_LOCK_FD = None
_WAKE_ARMED = False
_WAKE_LOCK = threading.Lock()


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


def _channels(value):
    """Parse the list of subscribed channels

    Allows any tag suffix to be configured without enumerating channel names in advance.

    Accepts a list or a comma/whitespace-separated string; converts to lowercase and removes
    duplicates, ignoring empty items; defaults to [release] when no valid items remain; release and
    all are reserved names.
    """
    items = re.split(r'[\s,]+', value) if isinstance(value, str) else value
    if not isinstance(items, (list, tuple)):
        return ['release']
    picked = []
    for item in items:
        name = str(item).strip().lower()
        if name and name not in picked:
            picked.append(name)
    return picked or ['release']


def _load_settings():
    """Read and normalize the auto_update configuration

    Reduces user configuration to the shape scheduling logic can use directly.

    mode accepts only off / poll / webhook, with unknown values treated as off; --auto-update forces
    poll; legacy enabled and interval settings are supported; channels is non-empty, and both wait
    windows are (lower, upper) seconds.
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
        'channels': _channels(raw.get('channels')),
        'poll': _window(poll.get('interval', raw.get('interval')), DEFAULT_WINDOW),
        'webhook': {
            'secret': secret if secret.strip() else '',
            'cooldown': _window(webhook.get('cooldown'), DEFAULT_WINDOW),
        },
    }


# ============ Public entry points ============
def install(application):
    """Wire self-update into the service

    Gives the server a single integration point, while the plugin decides entirely whether it is
    enabled.

    Returns False without doing anything when mode=off or webhook mode lacks a secret; on success,
    registers POST /api/update/webhook, starts background scheduling, and returns True; repeated
    calls take effect only once.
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
    application.add_api_route(
        WEBHOOK_PATH, _webhook_endpoint, methods=['POST'], include_in_schema=False
    )
    _start_workers()
    return True


def release_info():
    """Return the version and release notes for frontend display

    Lets the server display the current version without knowing update details.

    Returns None when the plugin is disabled or no version is known, leaving fallback to config.yaml
    to the caller; otherwise returns version, notes, and url as three strings.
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
def _version_key(tag, prerelease=False):
    """Parse a tag's version key, channel, and stage

    Lets any suffix participate in comparison while preserving the existing alpha/beta/rc/release
    order.

    The version key is (4 numeric parts, stage level, stage number); alpha < beta < rc < release,
    and unknown suffixes rank with beta; the key is None when the tag contains no number; the stage
    is release/alpha/beta/rc/custom, and the suffix text is returned as well.
    """
    text = str(tag or '').strip().lstrip('vV')
    match = re.search(r'\d+(?:\.\d+)*', text)
    if not match:
        return None, 'release', 'release', ''
    numbers = [int(part) for part in match.group(0).split('.')][:4]
    numbers += [0] * (4 - len(numbers))
    suffix = text[match.end():].strip().lstrip('._-+').strip().lower()
    stage = 'release'
    for name in ('alpha', 'beta', 'rc'):
        if re.search(r'(?:^|[._-])' + name + r'(?:[._-]?\d+)?$', text, re.I):
            stage = name
            break
    if stage == 'release' and prerelease and not suffix:
        stage = 'beta'
    if stage == 'release' and suffix:
        stage = 'custom'
    number = 0
    marker = None
    if stage == 'custom':
        marker = re.search(r'(\d+)$', suffix)
    elif stage != 'release':
        marker = re.search(stage + r'[._-]?(\d+)', text, re.I)
    if marker:
        number = int(marker.group(1))
    if stage == 'custom':
        return tuple(numbers + [_CUSTOM_STAGE, number]), suffix, stage, suffix
    return tuple(numbers + [_STAGES[stage], number]), _STAGE_CHANNELS[stage], stage, suffix


def _version_candidate(source, repo, tag='', branch='', sha='', prerelease=False,
                       notes='', url=''):
    """Build a comparable description for a release, tag, or branch version

    Lets scheduling logic use one data structure to determine version precedence and download URLs.

    Returns None when a tag has no parseable version number; branch versions have no version key and
    use the commit sha as identity; stage and suffix are used only for subscription matching.
    """
    if tag:
        key, channel, stage, suffix = _version_key(tag, prerelease)
        if key is None:
            return None
        version = tag[1:] if tag[:1] in ('v', 'V') else tag
        identity = '%s:%s' % (channel, tag)
        archive = 'https://github.com/%s/archive/refs/tags/%s.zip' % (
            repo, quote(tag, safe=''))
    else:
        key, channel, stage, suffix = None, 'release', 'release', ''
        version = '%s@%s' % (branch, (sha or '')[:7])
        identity = '%s@%s' % (branch, sha)
        archive = 'https://github.com/%s/archive/refs/heads/%s.zip' % (
            repo, quote(branch, safe=''))
    return {
        'source': source,
        'identity': identity,
        'version': version,
        'tag': tag,
        'sha': sha,
        'channel': channel,
        'stage': stage,
        'suffix': suffix,
        'sort_key': key,
        'notes': notes,
        'url': url,
        'archive': archive,
    }


def _github_json(path):
    """Fetch one GitHub API resource as JSON

    Centralizes the API base URL, timeout and decoding for every remote lookup.

    Returns the decoded value; raises on network or JSON errors.
    """
    return json.loads(_http_get(
        'https://api.github.com/repos/' + path, timeout=30
    ).decode('utf-8'))


def _remote_versions(repo, branch):
    """Return the preferred remote source and its candidates

    Applies the Releases -> tags -> branch-head fallback in one place.

    Returns (level, candidates); branch candidates appear only when no release or tag parses.
    """
    data = _github_json('%s/releases?per_page=30' % repo)
    items = []
    for raw in data if isinstance(data, list) else []:
        if not isinstance(raw, dict) or raw.get('draft'):
            continue
        candidate = _version_candidate(
            'release', repo, tag=str(raw.get('tag_name') or '').strip(),
            prerelease=bool(raw.get('prerelease')),
            notes=str(raw.get('body') or '').strip(),
            url=str(raw.get('html_url') or ''),
        )
        if candidate:
            items.append(candidate)
    if items:
        return 'release', items
    data = _github_json('%s/tags?per_page=100' % repo)
    items = []
    for raw in data if isinstance(data, list) else []:
        if not isinstance(raw, dict):
            continue
        commit = raw.get('commit') if isinstance(raw.get('commit'), dict) else {}
        candidate = _version_candidate(
            'tag', repo, tag=str(raw.get('name') or '').strip(),
            sha=str(commit.get('sha') or ''),
        )
        if candidate:
            items.append(candidate)
    if items:
        return 'tag', items
    data = _github_json('%s/commits/%s' % (repo, quote(branch, safe='')))
    sha = str(data.get('sha') or '') if isinstance(data, dict) else ''
    if not sha:
        return 'branch', []
    commit = data.get('commit') if isinstance(data.get('commit'), dict) else {}
    notes = str(commit.get('message') or '').splitlines()
    return 'branch', [_version_candidate(
        'branch', repo, branch=branch, sha=sha,
        notes=notes[0] if notes else '',
    )]


def _matches_channel(candidate, channels):
    """Determine whether a version falls within the subscription scope

    Lets a version match either a built-in channel name or any tag substring.

    all matches everything; release matches only versions without a suffix; other names match the
    full tag case-insensitively as substrings; rc remains a prerelease alias for beta.
    """
    if 'all' in channels:
        return True
    if candidate.get('stage') == 'release':
        return 'release' in channels
    names = [name for name in channels if name not in ('release', 'all')]
    if not candidate.get('suffix'):
        return candidate.get('channel') in channels
    tag = str(candidate.get('tag') or '').lower()
    return any(name in tag for name in names) or (
        candidate.get('stage') == 'rc' and 'beta' in names
    )


def _resolve_target(settings):
    """Select the version to deploy according to subscribed channels

    Centralizes source fallback and channel filtering so scheduling only cares whether a target
    exists.

    Releases come first, then tags, and the branch head is used only when both are empty; filtering
    by subscription applies within one source only, with no fallback to another source on no match;
    returns the highest version key among them, or None when no version is available.
    """
    repo, channels = settings['repo'], settings['channels']
    try:
        level, items = _remote_versions(repo, settings['branch'])
    except Exception as e:
        print('[update] Failed to fetch remote versions: %s' % e, flush=True)
        return None
    if level == 'branch':
        branch = items[0] if items else None
        accepted = branch and ('release' in channels or 'all' in channels)
        return branch if accepted else None
    picked = [item for item in items if _matches_channel(item, channels)]
    if not picked:
        print('[update] Remote returned %d %s candidates, but none match the subscribed channels (%s)'
              % (len(items), level, '/'.join(channels)), flush=True)
        return None
    return max(picked, key=lambda item: item['sort_key'])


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
    """Build a state record for a candidate version

    Lets the frontend and the next scheduling run reuse the installed and latest versions in the
    state file.

    Includes identity, version, channel, source, tag, sha, version key, release notes, and url; the
    version key is stored as a list.
    """
    return {
        'identity': candidate['identity'],
        'version': candidate['version'],
        'channel': candidate['channel'],
        'source': candidate['source'],
        'tag': candidate['tag'],
        'sha': candidate['sha'],
        'sort_key': list(candidate['sort_key']) if candidate['sort_key'] else None,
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

    Prefers the nearest tag, otherwise uses the branch head; returns an empty dictionary without git
    information, leaving fallback to the caller.
    """
    sha = _git('rev-parse', 'HEAD')
    if not sha:
        return {}
    tag = _git('describe', '--tags', '--abbrev=0')
    candidate = _version_candidate(
        'tag', _SETTINGS['repo'], tag=tag, sha=sha
    ) if tag else None
    if candidate:
        entry = _state_entry(candidate)
    else:
        entry = _state_entry(_version_candidate(
            'branch', _SETTINGS['repo'], branch=_SETTINGS['branch'], sha=sha))
    entry['baseline'] = True
    return entry


def _is_newer(target, installed):
    """Determine whether the target version is newer than the installed one

    Blocks duplicates and downgrades before installation.

    Compares versions when both sides have version keys; treats a target-only key as alignment to a
    release; compares branch targets by commit identity.
    """
    target_key = target.get('sort_key')
    try:
        installed_key = tuple(int(part) for part in installed.get('sort_key') or [])
    except (TypeError, ValueError):
        installed_key = None
    if target_key and installed_key:
        return target_key > installed_key
    if target_key:
        return True
    return target['identity'] != installed.get('identity')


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


def _download(url, dest):
    """Download an archive with a hard size limit

    Prevents a hostile or broken upstream from exhausting memory or disk.

    Writes to dest until completion; raises when the download exceeds the limit.
    """
    req = urllib.request.Request(url, headers={'User-Agent': _UA})
    token = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    total = 0
    with urllib.request.urlopen(req, timeout=180) as resp, open(dest, 'wb') as f:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            total += len(chunk)
            if total > _MAX_DOWNLOAD:
                raise RuntimeError('The downloaded archive is too large')
            f.write(chunk)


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


def _clear_current_dir(preserve):
    """Clear the current directory while preserving specified entries

    Lets new code fully replace old code without deleting configuration or local data.

    Preserves entries in preserve and local directories skipped during backup; logs individual
    deletion failures without affecting later copying.
    """
    for entry in os.scandir(BASE_DIR):
        if entry.name in preserve or entry.name in BACKUP_SKIP:
            continue
        try:
            if entry.is_dir(follow_symlinks=False):
                shutil.rmtree(entry.path)
            else:
                os.remove(entry.path)
        except Exception as e:
            # Keep a file that is in use; the subsequent copy will still update it
            print('[update] Failed to delete %s: %s' % (entry.name, e), flush=True)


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

    Sends SIGHUP to the gunicorn master when gunicorn hosts the service; otherwise replaces the
    current process in place when the entry is a Python script, passing arguments through; any other
    startup method only prompts for a manual restart.
    """
    if 'gunicorn' in sys.modules:
        pid = _gunicorn_pid()
        if not pid:
            print('[update] Could not identify the gunicorn master; restart manually (backup: %s)'
                  % backup_path, flush=True)
            return
        try:
            os.kill(pid, signal.SIGHUP)
            print('[update] Notified the gunicorn master to reload gracefully (pid=%d)' % pid,
                  flush=True)
        except OSError as e:
            print('[update] Failed to notify gunicorn; restart manually: %s' % e, flush=True)
        return
    entry = getattr(sys.modules.get('__main__'), '__file__', '') or ''
    entry = os.path.abspath(entry) if entry else ''
    if entry.endswith('.py') and entry != os.path.abspath(__file__):
        print('[update] Update complete, restarting the service...', flush=True)
        sys.stdout.flush()
        sys.stderr.flush()
        try:
            os.execv(sys.executable, [sys.executable, entry] + sys.argv[1:])
        except OSError as e:
            print('[update] Restart failed; restart manually: %s (backup: %s)'
                  % (e, backup_path), flush=True)
        return
    print('[update] This startup method cannot restart automatically; restart manually '
          '(backup: %s)' % backup_path, flush=True)


# ============ Checks and deployment ============
def _perform_update(target, state):
    """Download the target version and replace the current directory

    Completes all file operations for one installation so callers only care about the backup path.

    Backs up before replacing; preserves config.yaml and local data; returns the backup archive
    path; leaves the current directory untouched if download or extraction fails.
    """
    tmp_dir = tempfile.mkdtemp(prefix='miau_update_')
    try:
        zip_path = os.path.join(tmp_dir, 'repo.zip')
        print('[update] Downloading %s ...' % target['version'], flush=True)
        _download(target['archive'], zip_path)

        extract_dir = os.path.join(tmp_dir, 'extract')
        os.makedirs(extract_dir)
        _extract_zip(zip_path, extract_dir)
        roots = [entry.path for entry in os.scandir(extract_dir) if entry.is_dir()]
        if len(roots) != 1:
            raise RuntimeError('The downloaded archive has an unexpected directory structure')

        print('[update] Backing up the current directory...', flush=True)
        backup_path = _make_backup()

        print('[update] Replacing code...', flush=True)
        # The lock file must be preserved: otherwise another worker could acquire the lock during
        # cleanup and repeat the update
        _clear_current_dir(preserve={
            'config.yaml', '.git', LOCK_FILE, STATE_FILE,
        })
        _copy_new_tree(roots[0], BASE_DIR, skip={'config.yaml', LOCK_FILE, STATE_FILE})

        state['installed'] = _state_entry(target)
        state['updated_at'] = _now_text()
        state.pop('pending', None)
        if _SETTINGS['mode'] == 'webhook':
            low, high = _SETTINGS['webhook']['cooldown']
            state['cooldown_until'] = time.time() + random.uniform(low, high)
        _write_state(state)
        print('[update] Installed %s (%s)' % (target['version'], target['channel']), flush=True)
        return backup_path
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _check_and_update(seed_missing=True):
    """Check the subscribed version and deploy once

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
    if not _is_newer(target, installed):
        _write_state(state)
        print('[update] Remote %s is not newer than local %s; skipping'
              % (target['version'], installed.get('version') or 'unknown'), flush=True)
        return None
    print('[update] Found subscribed version %s (%s)' % (target['version'], target['channel']), flush=True)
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

    Continuously checks subscribed versions at randomized intervals.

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

    Catches releases that may have been missed during downtime or cooldown.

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

    poll starts the polling thread; webhook starts the startup-check thread.
    """
    settings = _SETTINGS
    if settings['mode'] == 'poll':
        print('[update] Poll mode enabled: every %d~%d seconds, checking %s (subscribed %s)'
              % (settings['poll'][0], settings['poll'][1],
                 settings['repo'], '/'.join(settings['channels'])), flush=True)
        threading.Thread(target=_poll_loop, name='auto-update', daemon=True).start()
    else:
        print('[update] Webhook mode enabled: POST %s (subscribed %s, cooldown %d~%d seconds)'
              % (WEBHOOK_PATH, '/'.join(settings['channels']),
                 settings['webhook']['cooldown'][0],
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
    ignored for a non-subscribed repository, branch, event, or action; returns 202 for a valid
    push/release.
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
        return {'ok': True, 'pong': True, 'mode': _SETTINGS['mode'],
                'channels': _SETTINGS['channels']}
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
    elif event == 'release':
        action = str(payload.get('action') or '')
        if action not in ('published', 'released', 'prereleased'):
            return {'ok': True, 'ignored': 'action ' + (action or 'unknown')}
    else:
        return {'ok': True, 'ignored': 'event ' + (event or 'unknown')}
    return _request_update(event)
