"""Cache the third-party browser assets the page needs.

The repository keeps no third-party bundles, so the service downloads pinned
versions into a gitignored cache and serves them from its own origin. Online
pages thus avoid public CDNs while the source tree stays free of third-party
code and license files.

The cache lives under ``cache/vendor`` and is safe to delete; the next startup
or page request rebuilds it. Entries are versioned, so an upgrade never reuses
an older file. Failed downloads fall back to the pinned upstream URL and retry
after a short cooldown. The plugin serves only GET/HEAD requests for paths in
its manifest, never arbitrary files, and never writes into ``src/static``.
"""

import mimetypes
import os
import threading
import time
import urllib.request

from fastapi import HTTPException
from fastapi.responses import FileResponse, RedirectResponse

# Upstream pins. Bumping a version changes both the cache path and the rewrite
# target, so old and new files cannot be confused.
_FA_VERSION = '6.5.1'
_TINYSYNTH_VERSION = '1.1.3'
_TONE_MIDI_VERSION = '2.0.28'
_FA_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/' + _FA_VERSION
_UA = 'Mozilla/5.0 (compatible; MiauNoteBlock vendor-cache)'

# Manifest: local path -> pinned upstream URL. This is also the allow-list for
# the route, so a path outside it can never be read or fetched.
_ASSETS = {
    'fa/%s/css/all.min.css' % _FA_VERSION: _FA_BASE + '/css/all.min.css',
    'tinysynth/%s.js' % _TINYSYNTH_VERSION:
        'https://cdn.jsdelivr.net/npm/webaudio-tinysynth@%s/webaudio-tinysynth.js' % _TINYSYNTH_VERSION,
    'tone-midi/%s.js' % _TONE_MIDI_VERSION:
        'https://esm.sh/@tonejs/midi@%s/es2022/midi.bundle.mjs' % _TONE_MIDI_VERSION,
}
for _font in ('fa-brands-400', 'fa-regular-400', 'fa-solid-900', 'fa-v4compatibility'):
    for _ext in ('woff2', 'ttf'):
        _ASSETS['fa/%s/webfonts/%s.%s' % (_FA_VERSION, _font, _ext)] = (
            '%s/webfonts/%s.%s' % (_FA_BASE, _font, _ext)
        )

# Attribution headers prepended when an upstream bundle omits its own notice.
_HEADERS = {
    'tinysynth/%s.js' % _TINYSYNTH_VERSION:
        '/*! WebAudioTinySynth %s | Apache-2.0 | https://github.com/kevincennis/TinySynth */\n'
        % _TINYSYNTH_VERSION,
    'tone-midi/%s.js' % _TONE_MIDI_VERSION:
        '/*! @tonejs/midi %s | MIT | https://github.com/Tonejs/Midi */\n'
        % _TONE_MIDI_VERSION,
}

# Exact URLs present in src/index.html. Only these are rewritten; user-visible
# credit and privacy links in the page are left alone.
_REWRITES = (
    ('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/%s/css/all.min.css' % _FA_VERSION,
     '/vendor/fa/%s/css/all.min.css' % _FA_VERSION),
    ('https://cdn.jsdelivr.net/npm/webaudio-tinysynth',
     '/vendor/tinysynth/%s.js' % _TINYSYNTH_VERSION),
    ('https://esm.run/@tonejs/midi@%s' % _TONE_MIDI_VERSION,
     '/vendor/tone-midi/%s.js' % _TONE_MIDI_VERSION),
)

# One download may wait _TIMEOUT seconds. After a failure, lazy requests fail
# fast for _RETRY_COOLDOWN, and the next startup warm-up waits _PREFETCH_COOLDOWN.
_TIMEOUT = 12
_RETRY_COOLDOWN = 60
_PREFETCH_COOLDOWN = 300

# Process-wide state shared by the FastAPI route and the startup warm-up thread.
# _lock serializes file work; _meta_lock guards the worker flags.
_cache_root = None
_lock = threading.RLock()
_meta_lock = threading.Lock()
_prefetching = False
_last_prefetch = 0.0
_offline_until = 0.0
_warned = False


def _local_path(rel):
    """Map a manifest key to its cache path.

    Keeps the route and the warm-up thread on one allow-list, so a request can
    never resolve outside the manifest.

    Returns ``None`` for unknown keys or before :func:`install` sets the root.
    """
    if rel not in _ASSETS or _cache_root is None:
        return None
    return os.path.join(_cache_root, *rel.split('/'))


def _present(path):
    """Report whether a cache file exists and has content.

    Treats unreadable or zero-byte files as missing, so an interrupted earlier
    write is repaired on the next request.

    Returns ``False`` for any path that cannot be inspected.
    """
    try:
        return os.path.isfile(path) and os.path.getsize(path) > 0
    except OSError:
        return False


def _warn(message):
    """Print the first cache failure once per process.

    Avoids flooding the log when a page load asks for several uncached files
    during an outage.

    Later failures stay silent; the retry cooldown still gates new attempts.
    """
    global _warned
    if _warned:
        return
    _warned = True
    print('[vendor-cache] %s' % message, flush=True)


def _download(rel, dest):
    """Fetch one manifest entry and replace the cache file safely.

    Keeps a failed or interrupted transfer from leaving a partial file visible
    to the browser, and lets one failure pause further attempts briefly.

    The resulting file starts with its attribution header; a failed transfer
    leaves no file behind and re-raises the original error.
    """
    global _offline_until
    if time.time() < _offline_until:
        raise RuntimeError('cache retry cooldown')
    url = _ASSETS[rel]
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + '.part'
    req = urllib.request.Request(url, headers={'User-Agent': _UA, 'Accept': '*/*'})
    try:
        with urllib.request.urlopen(req, timeout=_TIMEOUT) as resp:
            status = getattr(resp, 'status', 200)
            if status != 200:
                raise RuntimeError('HTTP %s' % status)
            data = resp.read()
        if len(data) < 64:
            raise RuntimeError('empty response')
        with open(tmp, 'wb') as f:
            header = _HEADERS.get(rel)
            if header:
                f.write(header.encode('utf-8'))
            f.write(data)
        os.replace(tmp, dest)
        _offline_until = 0.0
    except Exception:
        _offline_until = time.time() + _RETRY_COOLDOWN
        raise
    finally:
        try:
            if os.path.exists(tmp):
                os.remove(tmp)
        except OSError:
            pass


def ensure(rel):
    """Return a cached path for one manifest entry, downloading it when absent.

    Serves both the startup warm-up and lazy browser requests, so a fresh
    deployment can fill the cache without a separate manual step.

    Returns ``None`` for unknown paths, while a retry cooldown is active, or
    when the download fails; callers then fall back to the upstream URL.
    """
    path = _local_path(rel)
    if path is None:
        return None
    if _present(path):
        return path
    if time.time() < _offline_until:
        return None
    with _lock:
        if _present(path):
            return path
        try:
            _download(rel, path)
            print('[vendor-cache] cached %s' % rel, flush=True)
            return path
        except Exception as e:
            _warn('download failed, falling back to upstream CDN: %s' % e)
            return None


def ensure_all():
    """Warm every manifest entry in declaration order.

    Runs from the startup thread and retries on later page loads after a
    cooldown, keeping first-visit requests mostly cache hits.

    A failed entry pauses the remaining downloads until the cooldown ends; the
    function itself never raises for a missing upstream.
    """
    for rel in _ASSETS:
        ensure(rel)


def _prefetch():
    """Run one full warm-up and clear the worker flag afterwards.

    Serializes prefetch starts so overlapping page requests cannot spawn
    parallel downloaders.

    The flag is cleared even when :func:`ensure_all` raises unexpectedly.
    """
    global _prefetching
    with _meta_lock:
        if _prefetching:
            return
        _prefetching = True
    try:
        ensure_all()
    finally:
        with _meta_lock:
            _prefetching = False


def _start_prefetch(force=False):
    """Start at most one background download worker.

    Separates page rendering from network latency, so the first request is not
    held while large font files are fetched.

    ``force`` bypasses the retry window used after a failure; the worker is a
    daemon and exits with the process.
    """
    global _last_prefetch
    now = time.time()
    with _meta_lock:
        if _prefetching:
            return
        if not force and now - _last_prefetch < _PREFETCH_COOLDOWN:
            return
        _last_prefetch = now
    threading.Thread(target=_prefetch, name='vendor-cache', daemon=True).start()


def rewrite_html(html):
    """Point known CDN URLs in the served page at local vendor routes.

    Keeps ``src/index.html`` usable under ``file://`` and when the plugin is
    absent, while online deployments avoid the external request.

    Replaces only the exact manifest URLs; credit and privacy links are left
    untouched. Starts a retry warm-up before returning the HTML.
    """
    _start_prefetch()
    for upstream, local in _REWRITES:
        html = html.replace(upstream, local)
    return html


def _serve_asset(asset_path: str):
    """Serve one cached asset or redirect to its pinned upstream URL.

    Keeps the browser on the local origin whenever the cache is available, and
    preserves a working page when the server has no outbound network.

    Unknown paths return 404; cached responses are immutable for one year.
    """
    path = ensure(asset_path)
    if path is not None:
        media_type = mimetypes.guess_type(path)[0] or 'application/octet-stream'
        return FileResponse(
            path,
            media_type=media_type,
            headers={'Cache-Control': 'public, max-age=31536000, immutable'},
        )
    upstream = _ASSETS.get(asset_path)
    if upstream:
        return RedirectResponse(upstream, status_code=302, headers={'Cache-Control': 'no-store'})
    raise HTTPException(status_code=404)


def install(app, base_dir):
    """Attach the vendor route and start the initial cache warm-up.

    Gives the application one self-contained plugin boundary, so deleting this
    module leaves the CDN URLs in ``index.html`` untouched.

    ``base_dir`` is the project root; the cache lives at ``cache/vendor`` below
    it. The route handles GET and HEAD and stays out of the API schema.
    """
    global _cache_root
    _cache_root = os.path.join(os.path.abspath(base_dir), 'cache', 'vendor')
    os.makedirs(_cache_root, exist_ok=True)
    app.add_api_route(
        '/vendor/{asset_path:path}',
        _serve_asset,
        methods=['GET', 'HEAD'],
        include_in_schema=False,
    )
    _start_prefetch(force=True)
