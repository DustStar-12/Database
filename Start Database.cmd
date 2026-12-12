@echo off
setlocal
cd /d "%~dp0"
title Citizen Profile Database
set "PROFILE_PORT=5173"
set "PROFILE_DATA_DIR=%LOCALAPPDATA%\CitizenProfileDB"
start "" http://127.0.0.1:5173/
if exist "runtime\node.exe" (
  "runtime\node.exe" server\offline.mjs
) else (
  node server\offline.mjs
)
if errorlevel 1 pause
