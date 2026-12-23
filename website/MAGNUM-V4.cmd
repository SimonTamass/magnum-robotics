@echo off
setlocal
cd /d "%~dp0"
if exist "..\output\runtime\node_modules\node-win-x64\bin\node.exe" set "PATH=%CD%\..\output\runtime\node_modules\node-win-x64\bin;%PATH%"
set "ASTRO_TELEMETRY_DISABLED=1"
set "SITE_MODE=local"
set "HOST=127.0.0.1"
set "PORT=4321"
set "SITE_URL=http://127.0.0.1:4321"
set "INQUIRY_DATA_DIR=.local-private/v4"
set "ADMIN_DATA_DIR=.local-private"
if not exist "node_modules\.bin\astro.cmd" (
  echo A fuggosegek hianyoznak. Futtasd ebben a mappaban az npm ci parancsot.
  pause
  exit /b 1
)
node -e "require('net').connect(4321,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))"
if not errorlevel 1 (
  echo A 4321 port mar foglalt. Ha a MAGNUM fut, itt talalod: %SITE_URL%/ro/
  pause
  exit /b 0
)
call npm run build
if errorlevel 1 (
  pause
  exit /b 1
)
echo MAGNUM ROBOTICS V4   %SITE_URL%/ro/
echo Adminisztracio       %SITE_URL%/admin/
echo Leallitas Ctrl+C
node server/index.mjs
if errorlevel 1 pause
