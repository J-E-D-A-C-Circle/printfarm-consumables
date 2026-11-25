@echo off
echo Stopping DVLA License Card Production (LCP)...
docker compose -f dvla-card-production/docker-compose.yml --env-file dvla-card-production/.env down
pause
