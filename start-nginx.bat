@echo off
echo Starting DVLA IT Cluster Nginx Gateway...
docker compose -f nginx/docker-compose.yml up -d
echo.
echo Nginx Reverse Proxy launched on ports 80, 4000, 4001, 4002, 4003, 4004
pause
