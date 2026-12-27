@echo off
cd /d "%~dp0"
if not exist "node_modules\.bin\next.cmd" (
  call npm.cmd ci --ignore-scripts
  if errorlevel 1 goto failed
)
if not exist ".next\BUILD_ID" (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
call npm.cmd start
if not errorlevel 1 exit /b 0
:failed
echo DrinkXchange konnte nicht gestartet werden.
pause
exit /b 1
