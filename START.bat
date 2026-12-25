@echo off
rem Double-click me. Starts Quarterlight on this computer only and opens it in the browser.
rem START-LAN.bat calls this file with --lan. Everything after finding Node.js happens in tools\lib-start.mjs.
setlocal
if not defined QL_TITLE set "QL_TITLE=Quarterlight"
title %QL_TITLE%
cd /d "%~dp0"
if not exist "tools\lib-start.mjs" goto incomplete

:look
where node >nul 2>nul
if errorlevel 1 goto missing
call node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||a===22&&b>=16?0:1)"
if errorlevel 1 goto old
node --disable-warning=ExperimentalWarning tools\lib-start.mjs %*
if not errorlevel 1 exit /b 0
pause
exit /b 1

:incomplete
echo.
echo   This file needs the rest of the Quarterlight folder beside it.
echo   If you opened a zip file: unpack all of it first, then double-click START.bat in the new folder.
echo.
pause
exit /b 1

:missing
echo.
echo   Quarterlight runs on Node.js, a free program that is not on this computer yet.
goto offer

:old
echo.
echo   The Node.js on this computer is too old. Quarterlight needs version 22.16 or newer.
goto offer

:offer
if defined QL_TRIED goto failed
where winget >nul 2>nul
if errorlevel 1 goto byhand
echo.
echo   I can ask Windows to install it now (winget, package OpenJS.NodeJS.LTS from nodejs.org).
echo   Windows may ask you for permission. Nothing is installed unless you type Y.
echo.
set "QL_ANSWER="
echo   Type Y and press Enter to install Node.js. Only Enter stops here.
set /p "QL_ANSWER=> "
if not defined QL_ANSWER goto byhand
if /i not "%QL_ANSWER:"=%"=="Y" goto byhand
set "QL_TRIED=1"
echo.
call winget install --exact --id OpenJS.NodeJS.LTS --source winget
rem This window still knows the old list of programs, so look where the installer puts Node.js.
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
goto look

:failed
echo.
echo   That did not bring a Node.js I can use. If the installer said it is done, close this window and start again.

:byhand
echo.
echo   To do it yourself: open https://nodejs.org, install the version it offers, and double-click this file again.
echo.
pause
exit /b 1
