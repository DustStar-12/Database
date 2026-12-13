@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title Citizen Profile Database
set "PROFILE_PORT=5173"
set "PROFILE_DATA_DIR=%LOCALAPPDATA%\CitizenProfileDB"
if not exist "server\offline.mjs" goto incomplete
if not exist "dist\index.html" goto incomplete
set "NODE_BIN=%~dp0runtime\node.exe"
if exist "%NODE_BIN%" goto launch
where.exe node.exe >nul 2>&1 || goto missing
set "NODE_BIN=node.exe"
:launch
"%NODE_BIN%" -e "if (parseInt(process.versions.node) < 24) process.exit(1); require('node:sqlite')" >nul 2>&1
if errorlevel 1 goto missing
"%NODE_BIN%" server\offline.mjs --open
if errorlevel 1 goto failed
exit /b 0
:incomplete
echo The app files are missing. Extract the full Citizen-Offline-Windows.zip.
echo For a GitHub source checkout, follow Source checkout in README.md.
goto failed
:missing
echo Node.js 24 or newer with SQLite is required.
echo Extract the full Citizen-Offline-Windows.zip and keep runtime\node.exe
echo in the runtime folder next to this launcher.
:failed
pause
exit /b 1
