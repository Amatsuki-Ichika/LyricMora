@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem Python interpreter used for the optional local high-accuracy aligner.
rem Priority: LYRICMORA_PYTHON > project .venv > tools\hq-align\.venv > tools\hq-align\python-path.txt > python.
if exist "%~dp0tools\hq-align\python-path.txt" set /p PY=<"%~dp0tools\hq-align\python-path.txt"
if exist "%~dp0tools\hq-align\.venv\Scripts\python.exe" set "PY=%~dp0tools\hq-align\.venv\Scripts\python.exe"
if exist "%~dp0.venv\Scripts\python.exe" set "PY=%~dp0.venv\Scripts\python.exe"
if defined LYRICMORA_PYTHON set "PY=%LYRICMORA_PYTHON%"
if not defined PY set "PY=python"
if defined PY set "PY=%PY:"=%"

"%PY%" -c "import uvicorn, fastapi, multipart" >nul 2>nul
if errorlevel 1 (
  echo [ERROR] This Python environment is missing local high-accuracy correction dependencies:
  echo   %PY%
  echo Install them with: pip install -r tools\hq-align\requirements.txt
  echo Or set LYRICMORA_PYTHON / edit tools\hq-align\python-path.txt.
  echo The editor alone can run via 启动 LyricMora.bat (no Python required).
  pause
  exit /b 1
)

if exist "%~dp0desktop\release\LyricMora.exe" (
  set "LYRICMORA_PYTHON=%PY%"
  start "" "%~dp0desktop\release\LyricMora.exe"
  exit /b 0
)
if exist "%~dp0desktop\release\LyricMora-win32-x64\LyricMora.exe" (
  set "LYRICMORA_PYTHON=%PY%"
  start "" "%~dp0desktop\release\LyricMora-win32-x64\LyricMora.exe"
  exit /b 0
)

if not exist "%~dp0dist\index.html" (
  echo [INFO] dist\index.html not found. Building the frontend...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Frontend build failed. Run "npm install" and "npm run build" first.
    pause
    exit /b 1
  )
)

cd /d "%~dp0tools\hq-align"
start "LyricMora HQ Align" cmd /k ""%PY%" -m uvicorn server:app --host 127.0.0.1 --port 8765"
timeout /t 7 /nobreak >nul
start "" "%~dp0dist\index.html"
endlocal
