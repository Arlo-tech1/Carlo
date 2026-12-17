@echo off
setlocal
cd /d "%~dp0extensions\render-kit" || goto failure
where node >nul 2>&1 || goto prerequisites
where npm.cmd >nul 2>&1 || goto prerequisites
where ffmpeg >nul 2>&1 || goto prerequisites
where ffprobe >nul 2>&1 || goto prerequisites
if not exist "node_modules\.bin\vite.cmd" (
  call npm ci --no-fund --no-audit
  if errorlevel 1 goto failure
)
if not exist "ui\dist\index.html" (
  call npm run build
  if errorlevel 1 goto failure
)
if not exist "demo\Afterglow.render.json" (
  call npm run demo:make
  if errorlevel 1 goto failure
)
node src\studio.ts %*
if errorlevel 1 goto failure
exit /b 0
:prerequisites
echo Install Node.js 24 LTS and FFmpeg with ffprobe. See README.md.
:failure
echo Could not start Arlo Studio.
pause
exit /b 1
