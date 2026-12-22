@echo off
title ABU 2027 - BR / 04 FAST Simulation
echo ============================================
echo   Starting ABU 2027 Robot Simulation...
echo   - 2D Sim:       http://localhost:8080/index.html
echo   - 3D CAD:       http://localhost:8080/3d.html
echo   - Real GLB Map: http://localhost:8080/field3d.html
echo ============================================
echo.
start "" "http://localhost:8080/field3d.html"
python -m http.server 8080
if errorlevel 1 (
  echo Python not found. Trying Node.js npx serve...
  npx -y serve -l 8080 .
)
pause
