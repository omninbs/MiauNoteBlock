"""
Launcher for the MiauNoteBlock MCP server.

Design purpose: let a fresh machine start the stdio server with one command; missing Python
packages from requirements.txt are installed automatically before the server starts, so the
user only needs Python itself.

Contract: run `python start_mcp.py [server options]`; `--install-only` installs the
dependencies and exits. Installer output goes to stderr so stdout stays clean for the MCP
stdio protocol.
"""
import importlib.util
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def _pip_available():
    try:
        subprocess.check_call([sys.executable, '-m', 'pip', '--version'],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return True
    except Exception:
        return False


def ensure_deps():
    """Install requirements.txt when the mcp package is missing."""
    if importlib.util.find_spec('mcp') is not None:
        return
    print('[mcp] installing Python dependencies from requirements.txt ...', file=sys.stderr, flush=True)
    if not _pip_available():
        subprocess.check_call([sys.executable, '-m', 'ensurepip', '--upgrade'],
                              stdout=sys.stderr, stderr=sys.stderr)
    requirements = os.path.join(HERE, 'requirements.txt')
    subprocess.check_call([sys.executable, '-m', 'pip', 'install', '-r', requirements],
                          stdout=sys.stderr, stderr=sys.stderr)
    importlib.invalidate_caches()


def main():
    if '--install-only' in sys.argv[1:]:
        sys.argv.remove('--install-only')
        ensure_deps()
        print('[mcp] dependencies ready', file=sys.stderr, flush=True)
        return
    ensure_deps()
    from server import main as server_main
    server_main()


if __name__ == '__main__':
    main()
