#!/usr/bin/env sh
# MiauNoteBlock MCP launcher (macOS/Linux): auto-install dependencies, then start stdio server
DIR="$(cd "$(dirname "$0")" && pwd)"
exec python3 "$DIR/start_mcp.py" "$@"
