@echo off
setlocal

set "SCRIPT_DIR=%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found in PATH. Install Node.js and try again.
  exit /b 1
)

cd /d "%SCRIPT_DIR%"
if errorlevel 1 (
  echo Could not switch to "%SCRIPT_DIR%".
  exit /b 1
)

node "%SCRIPT_DIR%start-dev.mjs" %*
exit /b %errorlevel%
