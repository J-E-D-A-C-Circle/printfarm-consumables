# DVLA Hardware Asset Management System

Internal IT Hardware Inventory, Store Balance & Station Distribution System for the Driver and Vehicle Licensing Authority (DVLA), Ghana.

## Features
- **54 Pre-loaded DVLA Stations** (Head Office, Regional Offices, District Stations, Ultra Stations) and **857 Hardware Asset Records (1,130 total units)** seeded automatically on first boot.
- **Dual Database Support**: Runs on **MySQL 8.0** in Docker/production (`DB_DRIVER=mysql`) or zero-config **SQLite** locally (`DB_DRIVER=sqlite`).
- **Unused Stocks & Auto-Separated Bulk Stock-In**: Paste/scan serial numbers or import from `.xlsx`/`.csv`, with live duplicate detection and partial-quantity distribution.
- **Chain-of-Custody & Handover Waybills**: Track station-to-station transfers, returns to Central Store, printable barcode asset tags, and signed handover receipts.
- **Role-Based Access Control & Audit Trail**: JWT HTTP-only cookie authentication, 5-attempt account lockout, security headers, and filterable before/after field diff logs.

---

## Running with Docker (App + MySQL 8 + phpMyAdmin)

1. **Create your `.env` file** from the template and set strong secrets:
   ```bash
   cp .env.example .env
   ```
   Update `JWT_SECRET` (32+ random characters), `DB_PASSWORD`, and `MYSQL_ROOT_PASSWORD`.

2. **Build and launch the stack**:
   ```bash
   docker compose up -d --build
   ```

3. **Access the services**:
   - **DVLA Hardware App**: [http://localhost:3000](http://localhost:3000)
   - **phpMyAdmin (Localhost-Only)**: [http://localhost:8080](http://localhost:8080) (sign in with `DB_USER` / `DB_PASSWORD` from `.env`)
   - **Healthcheck**: [http://localhost:3000/api/health](http://localhost:3000/api/health)

### Security Highlights
- **Non-root container**: Next.js runs as UID `1001` (`nextjs`) in a minimal standalone Alpine image with `no-new-privileges:true`.
- **Network isolation**: MySQL (`3306`) is NOT published externally—only reachable over the private `dvla_internal` Docker bridge.
- **Localhost-locked phpMyAdmin**: Bound strictly to `127.0.0.1:8080` with `PMA_ARBITRARY=0`.
- **Least-privilege DB user**: The app connects as `dvla_app` (never `root`), with `--local-infile=0` disabled on MySQL.
- **HTTP Security Headers**: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`, and HSTS when `COOKIE_SECURE=true`.

---

## Local Zero-Config Development (SQLite)

```bash
npm install
npm run dev
```

Default administrator account (change password immediately in production):
- **Email**: `admin@dvla.gov.gh`
- **Password**: `Admin@1234`
