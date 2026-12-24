@echo off
rem Double-click me at home. Starts Quarterlight so that friends on the same network can join.
rem The doors stay closed until somebody has an account here, because the first account runs this server.
set "QL_TITLE=Quarterlight for this network"
call "%~dp0START.bat" --lan %*
