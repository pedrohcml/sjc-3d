@echo off
title SJC 3D - feche esta janela para parar o jogo
cd /d "%~dp0web"
netstat -ano | findstr /c:"127.0.0.1:8781 " | findstr LISTENING >nul && goto abrir
start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://127.0.0.1:8781/"
"%~dp0.venv\Scripts\python.exe" "%~dp0tools\serve.py"
pause
exit /b
:abrir
start "" http://127.0.0.1:8781/
