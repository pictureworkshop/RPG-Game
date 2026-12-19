@echo off
rem Kroniki Popiolu - uruchomienie gry (Windows)
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul && (py -3 serve.py --open & goto :eof)
where python >nul 2>nul && (python serve.py --open & goto :eof)
echo Brak Pythona 3. Pobierz go z https://www.python.org/downloads/ i sprobuj ponownie.
pause
