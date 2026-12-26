@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if exist "%~dp0desktop\release\LyricMora.exe" (
  start "" "%~dp0desktop\release\LyricMora.exe"
  exit /b 0
)
if exist "%~dp0desktop\release\LyricMora-win32-x64\LyricMora.exe" (
  start "" "%~dp0desktop\release\LyricMora-win32-x64\LyricMora.exe"
  exit /b 0
)
if exist "%~dp0desktop\node_modules\electron\dist\electron.exe" (
  if not exist "%~dp0dist\index.html" call npm run build
  start "" "%~dp0desktop\node_modules\electron\dist\electron.exe" "%~dp0desktop"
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
start "" "%~dp0dist\index.html"
endlocal
