@echo off
rem MiauNoteBlock MCP launcher (Windows): auto-install dependencies, then start stdio server
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel%==0 (
  python "%~dp0start_mcp.py" %*
) else (
  py -3 "%~dp0start_mcp.py" %*
)
