@echo off
cd /d "%~dp0"
title Author-matic
curl -s -o nul http://localhost:3210/connexion && (start "" http://localhost:3210 & exit /b)
if not exist ".next\BUILD_ID" call npm run build
start "" /b cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:3210"
echo Author-matic est ouvert. Fermez cette fenetre pour l'arreter.
call npm start
pause
