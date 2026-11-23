@echo off
echo Starting DVLA IT Cluster Gateway Portal...
docker compose -f portal/docker-compose.yml up -d --build
echo.
echo Central Gateway Portal launched at http://localhost (and :4000)
pause
