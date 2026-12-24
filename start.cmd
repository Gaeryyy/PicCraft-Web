@echo off
setlocal
cd /d "%~dp0"
set "PY=python"
if exist "..\.venv\Scripts\python.exe" set "PY=..\.venv\Scripts\python.exe"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
"%PY%" -B -c "import cv2,onnxruntime,numpy,PIL" 2>nul
if errorlevel 1 (
 echo Install the dependencies first. See README.md.
 pause
 exit /b 1
)
set "PORT=8765"
"%PY%" -B server\app.py
if errorlevel 1 pause
