@echo off
echo Stopping DVLA IT Helpdesk & Ticketing System...
docker compose -f dvla-helpdesk/docker-compose.yml down
echo IT Helpdesk stopped.
pause
