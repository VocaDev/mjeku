@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instalo Node.js 24 LTS nga nodejs.org dhe provo serish. & pause & exit /b 1)
if not exist node_modules\express\package.json (
 call npm ci
 if errorlevel 1 goto problem
)
start "" /b powershell.exe -NoProfile -Command "for($i=0;$i -lt 45;$i++){try{Invoke-RestMethod http://127.0.0.1:4189/api/health -TimeoutSec 1 -ErrorAction Stop | Out-Null; Start-Process http://127.0.0.1:4189; break}catch{Start-Sleep 1}}"
node server/preview.js
:problem
pause
