@echo off
echo Starting DVLA Consumables Management System...
docker compose -f consumable/docker-compose.yml up -d --build
echo.
echo Consumables Management launched at http://localhost:4001
pause
