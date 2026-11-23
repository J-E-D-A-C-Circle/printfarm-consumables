@echo off
echo Stopping DVLA IT Cluster Nginx Gateway...
docker compose -f nginx/docker-compose.yml down
echo Nginx Reverse Proxy stopped.
pause
