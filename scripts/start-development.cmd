@echo off
cd /d "%~dp0.."
echo Sincronizando o catalogo real...
call npm.cmd run dev:sync
if errorlevel 1 goto failed
node -e "const net=require('node:net');const s=net.connect({host:'127.0.0.1',port:3010});s.setTimeout(1500);s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));s.on('timeout',()=>{s.destroy();process.exit(1)});"
if errorlevel 1 goto serve
start "" "http://127.0.0.1:3010/filmes"
exit /b 0
:serve
echo Aguarde aparecer Ready antes de abrir http://127.0.0.1:3010/filmes
call npm.cmd run dev:local
:failed
echo.
echo O servidor foi encerrado. Confira as mensagens acima.
pause
