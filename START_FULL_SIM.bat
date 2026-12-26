@echo off
title ABU Robocon 2027 - Full 3D Physics Competition Simulator
echo =========================================================
echo   Starting ABU Robocon 2027 Full 3D Physics Simulator...
echo   URL: http://localhost:5173
echo =========================================================
cd /d "%~dp0sim"
start "" "http://localhost:5173"
npm run dev
pause
