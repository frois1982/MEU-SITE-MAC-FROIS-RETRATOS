@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0criar-senha.ps1" %*
echo.
pause
