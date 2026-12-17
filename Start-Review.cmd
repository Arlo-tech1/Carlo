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
call npm run build
if errorlevel 1 goto failure
if "%~1"=="" (
  call npm run demo
) else (
  node src\cli.ts review "%~f1"
)
if errorlevel 1 goto failure
exit /b 0
:prerequisites
echo Install Node.js 24 LTS and FFmpeg with ffprobe. See README.md.
:failure
echo Could not start the local export review panel.
pause
exit /b 1
