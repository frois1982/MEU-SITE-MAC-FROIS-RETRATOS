@echo off
chcp 65001 >nul
title Pre-curadoria Mac Frois
rem Arraste a pasta das fotos (exportadas do Lightroom) para cima deste arquivo.
if "%~1"=="" (
  echo.
  echo  Arraste a PASTA das fotos para cima deste arquivo PRE-CURADORIA.bat
  echo.
  pause
  exit /b
)
py "%~dp0curadoria.py" "%~1" --abrir
echo.
pause
