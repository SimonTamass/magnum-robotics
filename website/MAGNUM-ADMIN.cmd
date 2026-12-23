@echo off
setlocal
cd /d "%~dp0"
if exist "..\output\runtime\node_modules\node-win-x64\bin\node.exe" set "PATH=%CD%\..\output\runtime\node_modules\node-win-x64\bin;%PATH%"
node ops/hosted/connect.mjs
if errorlevel 1 pause
