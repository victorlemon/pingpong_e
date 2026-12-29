@echo off
setlocal
chcp 65001 >nul
set "HOST=127.0.0.1"
set "PORT=80"
cd /d "%~dp0"
echo SPIN - http://127.0.0.1/
call "%~dp0启动游戏.cmd"
endlocal
