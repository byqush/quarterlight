@echo off
rem Double-click me. Starts Quarterlight so that friends on the same network can join.
title Quarterlight for this network
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Quarterlight needs Node.js: install it from https://nodejs.org and double-click START-LAN.bat again.
  echo.
  pause
  exit /b 1
)
node --disable-warning=ExperimentalWarning tools\lib-start.mjs --lan %*
if errorlevel 1 pause
