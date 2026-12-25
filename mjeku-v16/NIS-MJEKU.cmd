@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instalo Node.js 24 LTS nga nodejs.org dhe provo serish. & pause & exit /b 1)
if not exist node_modules\.package-lock.json (
 call npm ci
 if errorlevel 1 goto problem
)
start "" /b powershell.exe -NoProfile -Command "for($i=0;$i -lt 45;$i++){try{Invoke-RestMethod 'http://localhost:3000/api/health' -TimeoutSec 1 -ErrorAction Stop | Out-Null; Start-Process 'http://localhost:3000'; break}catch{Start-Sleep 1}}"
call npm start
:problem
pause
