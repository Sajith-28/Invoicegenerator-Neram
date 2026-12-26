@echo off
cd /d "%~dp0"
if not exist "start-windows.ps1" goto unzip
if not exist "public\index.html" goto unzip
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-windows.ps1"
pause
exit /b
:unzip
echo Please unzip first: right-click invoice-generator.zip, choose Extract All, then run this file from the extracted folder.
pause
