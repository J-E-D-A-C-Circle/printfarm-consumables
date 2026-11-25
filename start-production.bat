@echo off
echo ========================================================
echo Starting DVLA License Card Production (LCP) on :4005...
echo ========================================================
docker compose -f nginx/docker-compose.yml up -d
docker compose -f dvla-card-production/docker-compose.yml --env-file dvla-card-production/.env up -d --build
echo.
echo [License Card Production]: http://localhost:4005
echo [Production phpMyAdmin]:   http://localhost:8087
pause
