@echo off
cd /d "%~dp0"
set "PHP=php"
if exist "C:\xampp\php\php.exe" set "PHP=C:\xampp\php\php.exe"
"%PHP%" -v >nul 2>&1
if errorlevel 1 goto python
start "" http://localhost:8000
"%PHP%" -S localhost:8000
goto end
:python
python --version >nul 2>&1
if errorlevel 1 goto none
start "" http://localhost:8000
python -m http.server 8000 --bind 127.0.0.1
goto end
:none
echo PHP or Python was not found on this computer.
:end
pause
