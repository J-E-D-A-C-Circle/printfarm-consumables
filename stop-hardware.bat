@echo off
echo Stopping DVLA Hardware Asset Management System...
docker compose -f dvla-hardware/docker-compose.yml down
echo Hardware Asset Management stopped.
pause
