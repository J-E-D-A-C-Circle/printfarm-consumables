@echo off
echo ========================================================
echo Setting MySQL root password to ADMIN_ROOT_PASSWORD
echo across all 4 DVLA IT Cluster MySQL containers...
echo ========================================================

echo.
echo [1/4] Consumables (dvla_mysql)...
docker exec dvla_mysql mysql -u root -e "CREATE USER IF NOT EXISTS 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; GRANT ALL PRIVILEGES ON *.* TO 'root'@'%%' WITH GRANT OPTION; FLUSH PRIVILEGES;" 2>nul || docker exec dvla_mysql mysql -u root -pADMIN_ROOT_PASSWORD -e "ALTER USER 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; GRANT ALL PRIVILEGES ON *.* TO 'root'@'%%' WITH GRANT OPTION; FLUSH PRIVILEGES;"

echo [2/4] Hardware (dvla-hardware-mysql)...
docker exec dvla-hardware-mysql mysql -u root -pADMIN_ROOT_PASSWORD -e "CREATE USER IF NOT EXISTS 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; GRANT ALL PRIVILEGES ON *.* TO 'root'@'%%' WITH GRANT OPTION; FLUSH PRIVILEGES;"

echo [3/4] Helpdesk (dvla-helpdesk-mysql)...
docker exec dvla-helpdesk-mysql mysql -u root -pADMIN_ROOT_PASSWORD -e "CREATE USER IF NOT EXISTS 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; GRANT ALL PRIVILEGES ON *.* TO 'root'@'%%' WITH GRANT OPTION; FLUSH PRIVILEGES;"

echo [4/4] Card Production (dvla-production-mysql)...
docker exec dvla-production-mysql mysql -u root -pADMIN_ROOT_PASSWORD -e "CREATE USER IF NOT EXISTS 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'%%' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'ADMIN_ROOT_PASSWORD'; GRANT ALL PRIVILEGES ON *.* TO 'root'@'%%' WITH GRANT OPTION; FLUSH PRIVILEGES;"

echo.
echo ========================================================
echo Done! You can now log in to all 4 phpMyAdmin portals with:
echo   Username: root
echo   Password: ADMIN_ROOT_PASSWORD
echo ========================================================
pause
