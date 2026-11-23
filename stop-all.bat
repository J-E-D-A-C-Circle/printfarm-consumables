@echo off
echo ========================================================
echo Stopping all DVLA IT Cluster Services...
echo ========================================================
docker compose down
echo.
echo All DVLA IT Cluster services and containers stopped.
pause
