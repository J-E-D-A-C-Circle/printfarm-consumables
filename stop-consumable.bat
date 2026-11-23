@echo off
echo Stopping DVLA Consumables Management System...
docker compose -f consumable/docker-compose.yml down
echo Consumables Management stopped.
pause
