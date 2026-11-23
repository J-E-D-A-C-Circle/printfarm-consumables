@echo off
echo Starting DVLA Hardware Asset Management System...
docker compose -f dvla-hardware/docker-compose.yml up -d --build
echo.
echo Hardware Asset Management launched at http://localhost:4002
pause
