@echo off
echo ========================================================
echo Starting DVLA IT Cluster Suite (Nginx, Portal, Consumables, Hardware, Helpdesk, Card Production)...
echo ========================================================
echo Building services one at a time to avoid Docker memory exhaustion...
docker compose build portal
docker compose build consumable-app
docker compose build hardware-app
docker compose build helpdesk-app
docker compose build production-app
docker compose up -d
echo.
echo ========================================================
echo All DVLA IT Cluster Services Launched Behind Nginx!
echo.
echo [Central Gateway]:          http://localhost  (also :4000)
echo [Consumables Portal]:       http://localhost:4001
echo [Hardware Portal]:          http://localhost:4002
echo [IT Helpdesk Admin]:        http://localhost:4003
echo [Employee Support Desk]:    http://localhost:4004  (Detached, No Password)
echo [License Card Production]:  http://localhost:4005
echo [Consumables phpMyAdmin]:   http://localhost:8084
echo [Hardware phpMyAdmin]:      http://localhost:8085
echo [Helpdesk phpMyAdmin]:      http://localhost:8086
echo [Production phpMyAdmin]:    http://localhost:8087
echo ========================================================
pause
