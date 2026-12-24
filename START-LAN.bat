@echo off
rem Double-click me at home. Starts Quarterlight so that friends on the same network can join.
rem The doors stay closed until somebody has an account here: the first account made on this computer looks after the place.
set "QL_TITLE=Quarterlight for this network"
call "%~dp0START.bat" --lan %*
