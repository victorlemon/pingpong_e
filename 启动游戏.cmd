@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
 echo 请先完整解压游戏压缩包，再打开启动游戏。
 pause
 exit /b 1
)
set "SPIN_NODE="
for /f "delims=" %%I in ('where node.exe 2^>nul') do if not defined SPIN_NODE set "SPIN_NODE=%%I"
if not defined SPIN_NODE if exist "%ProgramFiles%\nodejs\node.exe" set "SPIN_NODE=%ProgramFiles%\nodejs\node.exe"
if not defined SPIN_NODE if exist "%CODEX_TASK_WORKSPACE_NODE%" set "SPIN_NODE=%CODEX_TASK_WORKSPACE_NODE%"
if not defined SPIN_NODE for /f "usebackq delims=" %%I in (`powershell.exe -NoProfile -NonInteractive -Command "Get-AppxPackage -Name 'OpenAI.Codex*' | ForEach-Object { $root=$_.InstallLocation; foreach($f in 'dependencies\node\bin\node.exe','app\resources\cua_node\bin\node.exe'){ $p=Join-Path $root $f; if(Test-Path -LiteralPath $p){$p} } }"`) do if not defined SPIN_NODE set "SPIN_NODE=%%I"
if not defined SPIN_NODE (
 echo 未找到 Node.js，已打开免安装版，可单人练习或使用好友直连。
 echo 如需六位房间号，请安装 Node.js 22 或更高版本，再打开本文件。
 start "" "%~dp0dist\index.html"
 pause
 exit /b 0
)
echo SPIN 旋风乒乓 · 正在启动联机服务
"%SPIN_NODE%" server.cjs --open
if errorlevel 1 pause

