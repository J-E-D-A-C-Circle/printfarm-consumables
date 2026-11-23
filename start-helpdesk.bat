@echo off
echo Starting DVLA IT Helpdesk & Ticketing System...
docker compose -f dvla-helpdesk/docker-compose.yml up -d --build
echo.
echo IT Helpdesk launched at http://localhost:4003
pause
