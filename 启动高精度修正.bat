@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PY=python"
if not exist "%PY%" (
  echo [ERROR] 未找到本地 Python 环境：
  echo   %PY%
  echo 请修改本文件里的 PY 路径，指向装有 torch / transformers / demucs 的 python.exe。
  pause
  exit /b 1
)

cd /d "%~dp0tools\hq-align"
start "LyricFlow HQ Align" cmd /k ""%PY%" -m uvicorn server:app --host 127.0.0.1 --port 8765"
timeout /t 7 /nobreak >nul
start "" "%~dp0index.html"
endlocal
