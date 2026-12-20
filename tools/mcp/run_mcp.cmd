@echo off
rem MiauNoteBlock MCP launcher: absolute Python path, stderr appended to startup.log
set "PY=C:\Users\MSI\AppData\Local\Python\pythoncore-3.14-64\python.exe"
set "DIR=%~dp0"
"%PY%" "%DIR%server.py" %* 2>>"%DIR%startup.log"
