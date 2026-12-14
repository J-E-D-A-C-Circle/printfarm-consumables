import { DatabaseSync } from "node:sqlite";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import {
  HARDWARE_CATEGORIES,
  SEED_STATIONS,
  SEED_HARDWARE_ITEMS,
} from "./seed-data";

export type DbDriver = "mysql" | "sqlite";

declare global {
  // eslint-disable-next-line no-var
  var _dvlaHardwareDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var _dvlaHardwareInitialized: boolean | undefined;
  // eslint-disable-next-line no-var
  var _dvlaMysqlPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var _dvlaMysqlInitPromise: Promise<void> | undefined;
}

const mysqlTxStorage = new AsyncLocalStorage<PoolConnection>();

export function getActiveDbDriver(): DbDriver {
  if (process.env.DB_DRIVER === "sqlite") return "sqlite";
  if (process.env.DB_DRIVER === "mysql" || process.env.DB_HOST) return "mysql";
  return "sqlite";
}

function translateToMysql(sql: string): string {
  return sql
    .replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, "INSERT IGNORE INTO")
    .replace(/datetime\(\s*'now'\s*\)/gi, "NOW()");
}

// ============================================================
// MYSQL 8 DRIVER (mysql2/promise)
// ============================================================
async function getMysqlPool(): Promise<Pool> {
  if (!globalThis._dvlaMysqlPool) {
    const mysql = await import("mysql2/promise");
    globalThis._dvlaMysqlPool = mysql.createPool({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || "dvla_app",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "dvla_hardware",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: "utf8mb4",
      dateStrings: true,
      decimalNumbers: true,
    });
  }
  return globalThis._dvlaMysqlPool;
}

async function ensureMysqlInitialized(): Promise<void> {
  if (globalThis._dvlaMysqlInitPromise) {
    return globalThis._dvlaMysqlInitPromise;
  }

  globalThis._dvlaMysqlInitPromise = (async () => {
    const pool = await getMysqlPool();

    // Ensure baseline tables exist even if schema.sql was not mounted
    const schemaStatements = [
      `CREATE TABLE IF NOT EXISTS system_migrations (
        migration_key VARCHAR(120) PRIMARY KEY,
        applied_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS users (
        id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        employee_id           VARCHAR(50) DEFAULT NULL,
        first_name            VARCHAR(100) NOT NULL,
        last_name             VARCHAR(100) NOT NULL,
        email                 VARCHAR(190) NOT NULL UNIQUE,
        phone                 VARCHAR(50) DEFAULT NULL,
        password_hash         VARCHAR(255) NOT NULL,
        role                  ENUM('Administrator','Supervisor','Store Officer','Station Officer','Viewer') NOT NULL DEFAULT 'Viewer',
        status                ENUM('Active','Inactive') NOT NULL DEFAULT 'Active',
        must_change_password  TINYINT(1) NOT NULL DEFAULT 0,
        last_login_at         DATETIME DEFAULT NULL,
        failed_login_attempts INT NOT NULL DEFAULT 0,
        locked_until          DATETIME DEFAULT NULL,
        created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS stations (
        id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name         VARCHAR(150) NOT NULL UNIQUE,
        code         VARCHAR(30) DEFAULT '',
        station_type ENUM('Head Office','Regional Office','District Station','Ultra Station') NOT NULL DEFAULT 'District Station',
        region       VARCHAR(100) DEFAULT '',
        is_active    TINYINT(1) NOT NULL DEFAULT 1,
        created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS hardware_categories (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(100) NOT NULL UNIQUE,
        is_active   TINYINT(1) NOT NULL DEFAULT 1,
        created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS hardware_items (
        id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        purchase_id          VARCHAR(50) DEFAULT NULL,
        station_id           INT UNSIGNED NOT NULL,
        station_name         VARCHAR(150) NOT NULL,
        category             VARCHAR(100) NOT NULL,
        item_name            VARCHAR(200) NOT NULL,
        specification        VARCHAR(255) DEFAULT NULL,
        serial_number        VARCHAR(150) DEFAULT NULL,
        machine_name         VARCHAR(150) DEFAULT NULL,
        quantity_purchased   INT NOT NULL DEFAULT 1,
        quantity_distributed INT NOT NULL DEFAULT 1,
        quantity_remaining   INT NOT NULL DEFAULT 0,
        unit                 VARCHAR(30) NOT NULL DEFAULT 'pcs',
        supplier_name        VARCHAR(200) DEFAULT NULL,
        purchase_date        VARCHAR(30) DEFAULT NULL,
        received_by          VARCHAR(200) DEFAULT NULL,
        assigned_to          VARCHAR(200) DEFAULT NULL,
        status               ENUM('Active','In Store','Reserved','Faulty','Replaced','Reassigned') NOT NULL DEFAULT 'Active',
        comments             TEXT DEFAULT NULL,
        created_by           INT UNSIGNED DEFAULT NULL,
        updated_by           INT UNSIGNED DEFAULT NULL,
        created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_hw_station (station_id),
        KEY idx_hw_category (category),
        KEY idx_hw_status (status),
        KEY idx_hw_serial (serial_number),
        KEY idx_hw_machine (machine_name),
        KEY idx_hw_date (purchase_date),
        CONSTRAINT fk_hw_station FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS hardware_movements (
        id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        hardware_id  INT UNSIGNED NOT NULL,
        action       VARCHAR(60) NOT NULL,
        from_station VARCHAR(150) DEFAULT NULL,
        to_station   VARCHAR(150) DEFAULT NULL,
        from_status  VARCHAR(50) DEFAULT NULL,
        to_status    VARCHAR(50) DEFAULT NULL,
        quantity     INT NOT NULL DEFAULT 1,
        received_by        VARCHAR(200) DEFAULT NULL,
        assigned_to        VARCHAR(200) DEFAULT NULL,
        from_user          VARCHAR(200) DEFAULT NULL,
        to_user            VARCHAR(200) DEFAULT NULL,
        to_user_staff_id   VARCHAR(100) DEFAULT NULL,
        to_user_department VARCHAR(150) DEFAULT NULL,
        to_user_contact    VARCHAR(150) DEFAULT NULL,
        from_machine_name  VARCHAR(150) DEFAULT NULL,
        to_machine_name    VARCHAR(150) DEFAULT NULL,
        device_condition   VARCHAR(60) DEFAULT NULL,
        accessories        TEXT DEFAULT NULL,
        notes              TEXT DEFAULT NULL,
        performed_by VARCHAR(150) DEFAULT NULL,
        created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_hw_mov_hardware (hardware_id),
        KEY idx_hw_mov_created (created_at),
        CONSTRAINT fk_hw_mov_item FOREIGN KEY (hardware_id) REFERENCES hardware_items(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS audit_log (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id     INT UNSIGNED DEFAULT NULL,
        user_name   VARCHAR(150) DEFAULT NULL,
        action      VARCHAR(100) NOT NULL,
        table_name  VARCHAR(80) DEFAULT NULL,
        record_id   INT UNSIGNED DEFAULT NULL,
        old_values  LONGTEXT DEFAULT NULL,
        new_values  LONGTEXT DEFAULT NULL,
        ip_address  VARCHAR(64) DEFAULT NULL,
        user_agent  VARCHAR(255) DEFAULT NULL,
        created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_audit_action (action),
        KEY idx_audit_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS cms_settings (
        setting_key   VARCHAR(100) PRIMARY KEY,
        setting_value TEXT NOT NULL,
        updated_by    VARCHAR(150) DEFAULT NULL,
        updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS suppliers (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(150) NOT NULL UNIQUE,
        contact     VARCHAR(150) DEFAULT '',
        notes       TEXT DEFAULT NULL,
        is_active   TINYINT(1) NOT NULL DEFAULT 1,
        created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS departments (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(150) NOT NULL UNIQUE,
        is_active   TINYINT(1) NOT NULL DEFAULT 1,
        created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      `CREATE TABLE IF NOT EXISTS naming_kpis (
        id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        label        VARCHAR(150) NOT NULL,
        prefix       VARCHAR(80) NOT NULL,
        suffix       VARCHAR(80) DEFAULT '',
        pad_length   INT NOT NULL DEFAULT 0,
        category     VARCHAR(100) DEFAULT NULL,
        station_name VARCHAR(150) DEFAULT NULL,
        department   VARCHAR(150) DEFAULT NULL,
        created_by   INT UNSIGNED DEFAULT NULL,
        created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    ];

    for (const stmt of schemaStatements) {
      await pool.query(stmt);
    }

    // Safe idempotent migration for user-to-user trace mapping columns on existing MySQL volumes
    const traceColsMysql = [
      `ALTER TABLE hardware_movements ADD COLUMN from_user VARCHAR(200) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN to_user VARCHAR(200) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN to_user_staff_id VARCHAR(100) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN to_user_department VARCHAR(150) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN to_user_contact VARCHAR(150) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN from_machine_name VARCHAR(150) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN to_machine_name VARCHAR(150) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN device_condition VARCHAR(60) DEFAULT NULL`,
      `ALTER TABLE hardware_movements ADD COLUMN accessories TEXT DEFAULT NULL`,
    ];
    for (const alter of traceColsMysql) {
      await pool.query(alter).catch(() => {});
    }
    await pool.query(`ALTER TABLE hardware_items ADD COLUMN department VARCHAR(150) DEFAULT NULL`).catch(() => {});

    const defaultDepartments = [
      "IT & Systems",
      "Driver Licensing",
      "Vehicle Registration",
      "Card Production",
      "Finance & Accounts",
      "Human Resources",
      "Administration",
      "Procurement & Stores",
      "Compliance & Enforcement",
      "Public Relations",
      "Internal Audit",
      "Legal",
      "Operations",
    ];
    for (const dep of defaultDepartments) {
      await pool.query(`INSERT IGNORE INTO departments (name, is_active) VALUES (?, 1)`, [dep]).catch(() => {});
    }

    // Auto-correct hardware categories & dirty machine names idempotently on startup
    const categoryFixQueries = [
      `UPDATE hardware_items SET category = 'Laptop' WHERE category != 'Laptop' AND (LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'laptop%' OR LOWER(COALESCE(item_name, '')) LIKE '%laptop%' OR LOWER(COALESCE(item_name, '')) LIKE '%thinkbook%' OR LOWER(COALESCE(item_name, '')) LIKE '%yoga%' OR LOWER(COALESCE(item_name, '')) LIKE '%pavillion%' OR LOWER(COALESCE(item_name, '')) LIKE '%pavilion%' OR LOWER(COALESCE(item_name, '')) LIKE '%convertible%')`,
      `UPDATE hardware_items SET category = 'Printer' WHERE category != 'Printer' AND LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'prt-%'`,
      `UPDATE hardware_items SET category = 'UPS & Power' WHERE category != 'UPS & Power' AND LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'ups-%'`,
      `UPDATE hardware_items SET category = 'Scanner' WHERE category != 'Scanner' AND LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'fcs-%'`,
      `UPDATE hardware_items SET category = 'Networking' WHERE category != 'Networking' AND (LOWER(COALESCE(item_name, '')) LIKE '%tp link%' OR LOWER(COALESCE(item_name, '')) LIKE '%tp-link%' OR LOWER(COALESCE(item_name, '')) LIKE '%turbonet%' OR LOWER(COALESCE(item_name, '')) LIKE '%broadband%')`,
      `UPDATE hardware_items SET machine_name = NULL WHERE LOWER(TRIM(COALESCE(machine_name, ''))) LIKE '###no name%'`,
      `UPDATE hardware_items SET machine_name = 'WKS-WS508_DVLA' WHERE TRIM(COALESCE(machine_name, '')) = 'WKS_WS508_DVLA'`,
      `UPDATE hardware_items SET machine_name = 'PRT-17_DVLA' WHERE TRIM(COALESCE(machine_name, '')) = 'PRT-17_ DVLA'`,
      `UPDATE hardware_items SET machine_name = 'UPS-07_DVLA' WHERE category = 'UPS & Power' AND TRIM(COALESCE(machine_name, '')) = '7'`,
      `UPDATE hardware_items SET machine_name = 'UPS-08_DVLA' WHERE category = 'UPS & Power' AND TRIM(COALESCE(machine_name, '')) = '8'`,
      `UPDATE hardware_items SET machine_name = 'UPS-09_DVLA' WHERE category = 'UPS & Power' AND TRIM(COALESCE(machine_name, '')) = '9'`,
      `UPDATE hardware_items SET machine_name = UPPER(TRIM(machine_name)) WHERE LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'wks-ws%_dvla' OR LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'prt-%_dvla' OR LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'ups-%_dvla' OR LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'laptop-%_dvla'`,
    ];
    for (const q of categoryFixQueries) {
      await pool.query(q).catch(() => {});
    }

    await pool.query(
      `INSERT IGNORE INTO stations (name, code, station_type, region, is_active) VALUES ('Central Store', 'STORE', 'Head Office', 'Headquarters', 1)`
    );

    const defaultCms: Array<[string, string]> = [
      ["app_title", "DVLA HARDWARE"],
      ["app_subtitle", "IT ASSET INVENTORY"],
      ["org_name", "Driver and Vehicle Licensing Authority — Ghana"],
      ["announcement_enabled", "false"],
      ["announcement_text", ""],
      ["announcement_type", "info"],
      ["low_stock_threshold", "5"],
      ["default_store_name", "Central Store"],
    ];
    for (const [k, v] of defaultCms) {
      await pool.query(
        `INSERT IGNORE INTO cms_settings (setting_key, setting_value) VALUES (?, ?)`,
        [k, v]
      );
    }

    const defaultSuppliers = [
      "Global Service LTD",
      "NT-Direct",
      "STORES(PROCUREMENT)",
      "PVTS",
      "DVLA Central Store",
      "World Bank",
    ];
    for (const sup of defaultSuppliers) {
      await pool.query(`INSERT IGNORE INTO suppliers (name, is_active) VALUES (?, 1)`, [sup]);
    }

    const [migRows] = await pool.query<RowDataPacket[]>(
      `SELECT migration_key FROM system_migrations WHERE migration_key = ?`,
      ["hardware_initial_seed_v1"]
    );

    if (migRows.length === 0) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();

        const defaultHash =
          "$2b$12$/MxzEYz.3Sq/n6TWF4sRPeHNRoTBrTIPFv6lxOFzZgWN/bdauGR9q";
        const defaultUsers = [
          ["System", "Administrator", "admin@dvla.gov.gh", defaultHash, "Administrator"],
          ["Richard", "Anafo", "issuer@dvla.gov.gh", defaultHash, "Store Officer"],
          ["George", "Adjei", "station@dvla.gov.gh", defaultHash, "Station Officer"],
          ["Thomas", "Owusu Manu", "supervisor@dvla.gov.gh", defaultHash, "Supervisor"],
          ["Gideon", "Odoom", "viewer@dvla.gov.gh", defaultHash, "Viewer"],
        ];
        for (const u of defaultUsers) {
          await conn.query(
            `INSERT IGNORE INTO users (first_name, last_name, email, password_hash, role, status, must_change_password)
             VALUES (?, ?, ?, ?, ?, 'Active', 0)`,
            u
          );
        }

        for (const cat of HARDWARE_CATEGORIES) {
          await conn.query(
            `INSERT IGNORE INTO hardware_categories (name, is_active) VALUES (?, 1)`,
            [cat]
          );
        }

        for (const st of SEED_STATIONS) {
          await conn.query(
            `INSERT IGNORE INTO stations (name, station_type, is_active) VALUES (?, ?, 1)`,
            [st.name, st.station_type]
          );
        }

        const [stationRows] = await conn.query<RowDataPacket[]>(`SELECT id, name FROM stations`);
        const stationMap = new Map<string, number>();
        for (const s of stationRows) {
          stationMap.set(String(s.name), Number(s.id));
        }

        for (const item of SEED_HARDWARE_ITEMS) {
          const stationId = stationMap.get(item.station_name);
          if (!stationId) continue;
          await conn.query(
            `INSERT INTO hardware_items (
              purchase_id, station_id, station_name, category, item_name,
              specification, serial_number, machine_name,
              quantity_purchased, quantity_distributed, quantity_remaining, unit,
              supplier_name, purchase_date, received_by, assigned_to, status, comments
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              item.purchase_id,
              stationId,
              item.station_name,
              item.category,
              item.item_name,
              item.specification,
              item.serial_number,
              item.machine_name,
              item.quantity_purchased,
              item.quantity_distributed,
              item.quantity_remaining,
              item.unit,
              item.supplier_name,
              item.purchase_date,
              item.received_by,
              item.assigned_to,
              item.status,
              item.comments,
            ]
          );
        }

        await conn.query(
          `INSERT IGNORE INTO system_migrations (migration_key) VALUES (?)`,
          ["hardware_initial_seed_v1"]
        );
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }
  })().catch((err) => {
    globalThis._dvlaMysqlInitPromise = undefined;
    throw err;
  });

  return globalThis._dvlaMysqlInitPromise;
}

// ============================================================
// SQLITE DRIVER (Zero-Config Local Dev Fallback)
// ============================================================
const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "dvla-hardware.db");

function getSqliteDb(): DatabaseSync {
  if (!globalThis._dvlaHardwareDb) {
    fs.mkdirSync(DB_DIR, { recursive: true });
    const db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    globalThis._dvlaHardwareDb = db;
  }
  return globalThis._dvlaHardwareDb;
}

export function ensureSchema(): void {
  if (globalThis._dvlaHardwareInitialized) return;

  const db = getSqliteDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS system_migrations (
      migration_key TEXT PRIMARY KEY,
      applied_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id           TEXT,
      first_name            TEXT NOT NULL,
      last_name             TEXT NOT NULL,
      email                 TEXT NOT NULL UNIQUE,
      phone                 TEXT,
      password_hash         TEXT NOT NULL,
      role                  TEXT NOT NULL DEFAULT 'Viewer' CHECK(role IN ('Administrator','Supervisor','Store Officer','Station Officer','Viewer')),
      status                TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Inactive')),
      must_change_password  INTEGER NOT NULL DEFAULT 0,
      last_login_at         TEXT,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until          TEXT,
      created_at            TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stations (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      name         TEXT NOT NULL UNIQUE,
      code         TEXT DEFAULT '',
      station_type TEXT NOT NULL DEFAULT 'District Station' CHECK(station_type IN ('Head Office','Regional Office','District Station','Ultra Station')),
      region       TEXT DEFAULT '',
      is_active    INTEGER NOT NULL DEFAULT 1,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hardware_categories (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      is_active   INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hardware_items (
      id                   INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id          TEXT,
      station_id           INTEGER NOT NULL,
      station_name         TEXT NOT NULL,
      category             TEXT NOT NULL,
      item_name            TEXT NOT NULL,
      specification        TEXT,
      serial_number        TEXT,
      machine_name         TEXT,
      quantity_purchased   INTEGER NOT NULL DEFAULT 1,
      quantity_distributed INTEGER NOT NULL DEFAULT 1,
      quantity_remaining   INTEGER NOT NULL DEFAULT 0,
      unit                 TEXT NOT NULL DEFAULT 'pcs',
      supplier_name        TEXT,
      purchase_date        TEXT,
      received_by          TEXT,
      assigned_to          TEXT,
      department           TEXT,
      status               TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','In Store','Reserved','Faulty','Replaced','Reassigned')),
      comments             TEXT,
      created_by           INTEGER,
      updated_by           INTEGER,
      created_at           TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at           TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_hw_station ON hardware_items(station_id);
    CREATE INDEX IF NOT EXISTS idx_hw_category ON hardware_items(category);
    CREATE INDEX IF NOT EXISTS idx_hw_status ON hardware_items(status);
    CREATE INDEX IF NOT EXISTS idx_hw_serial ON hardware_items(serial_number);
    CREATE INDEX IF NOT EXISTS idx_hw_machine ON hardware_items(machine_name);
    CREATE INDEX IF NOT EXISTS idx_hw_date ON hardware_items(purchase_date);

    CREATE TABLE IF NOT EXISTS audit_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER,
      user_name   TEXT,
      action      TEXT NOT NULL,
      table_name  TEXT,
      record_id   INTEGER,
      old_values  TEXT,
      new_values  TEXT,
      ip_address  TEXT,
      user_agent  TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cms_settings (
      setting_key   TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL DEFAULT '',
      updated_by    TEXT,
      updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      contact     TEXT DEFAULT '',
      notes       TEXT DEFAULT '',
      is_active   INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      is_active   INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hardware_movements (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      hardware_id  INTEGER NOT NULL,
      action       TEXT NOT NULL,
      from_station TEXT,
      to_station   TEXT,
      from_status  TEXT,
      to_status    TEXT,
      quantity     INTEGER NOT NULL DEFAULT 1,
      received_by        TEXT,
      assigned_to        TEXT,
      from_user          TEXT,
      to_user            TEXT,
      to_user_staff_id   TEXT,
      to_user_department TEXT,
      to_user_contact    TEXT,
      from_machine_name  TEXT,
      to_machine_name    TEXT,
      device_condition   TEXT,
      accessories        TEXT,
      notes              TEXT,
      performed_by       TEXT,
      created_at         TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (hardware_id) REFERENCES hardware_items(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_hw_mov_hardware ON hardware_movements(hardware_id);
    CREATE INDEX IF NOT EXISTS idx_hw_mov_created ON hardware_movements(created_at);

    CREATE TABLE IF NOT EXISTS naming_kpis (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      label        TEXT NOT NULL,
      prefix       TEXT NOT NULL,
      suffix       TEXT DEFAULT '',
      pad_length   INTEGER NOT NULL DEFAULT 0,
      category     TEXT,
      station_name TEXT,
      department   TEXT,
      created_by   INTEGER,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe idempotent migration for user-to-user trace mapping columns on existing SQLite DBs
  const traceColsSqlite = [
    `ALTER TABLE hardware_movements ADD COLUMN from_user TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN to_user TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN to_user_staff_id TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN to_user_department TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN to_user_contact TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN from_machine_name TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN to_machine_name TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN device_condition TEXT`,
    `ALTER TABLE hardware_movements ADD COLUMN accessories TEXT`,
  ];
  for (const alter of traceColsSqlite) {
    try {
      db.exec(alter);
    } catch {
      // column already exists
    }
  }
  try {
    db.exec(`ALTER TABLE hardware_items ADD COLUMN department TEXT`);
  } catch {
    // column already exists
  }

  // Auto-correct hardware categories & dirty machine names idempotently on startup
  const sqliteCatFixes = [
    `UPDATE hardware_items SET category = 'Laptop' WHERE category != 'Laptop' AND (LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'laptop%' OR LOWER(COALESCE(item_name, '')) LIKE '%laptop%' OR LOWER(COALESCE(item_name, '')) LIKE '%thinkbook%' OR LOWER(COALESCE(item_name, '')) LIKE '%yoga%' OR LOWER(COALESCE(item_name, '')) LIKE '%pavillion%' OR LOWER(COALESCE(item_name, '')) LIKE '%pavilion%' OR LOWER(COALESCE(item_name, '')) LIKE '%convertible%')`,
    `UPDATE hardware_items SET category = 'Printer' WHERE category != 'Printer' AND LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'prt-%'`,
    `UPDATE hardware_items SET category = 'UPS & Power' WHERE category != 'UPS & Power' AND LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'ups-%'`,
    `UPDATE hardware_items SET category = 'Scanner' WHERE category != 'Scanner' AND LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'fcs-%'`,
    `UPDATE hardware_items SET category = 'Networking' WHERE category != 'Networking' AND (LOWER(COALESCE(item_name, '')) LIKE '%tp link%' OR LOWER(COALESCE(item_name, '')) LIKE '%tp-link%' OR LOWER(COALESCE(item_name, '')) LIKE '%turbonet%' OR LOWER(COALESCE(item_name, '')) LIKE '%broadband%')`,
    `UPDATE hardware_items SET machine_name = NULL WHERE LOWER(TRIM(COALESCE(machine_name, ''))) LIKE '###no name%'`,
    `UPDATE hardware_items SET machine_name = 'WKS-WS508_DVLA' WHERE TRIM(COALESCE(machine_name, '')) = 'WKS_WS508_DVLA'`,
    `UPDATE hardware_items SET machine_name = 'PRT-17_DVLA' WHERE TRIM(COALESCE(machine_name, '')) = 'PRT-17_ DVLA'`,
    `UPDATE hardware_items SET machine_name = 'UPS-07_DVLA' WHERE category = 'UPS & Power' AND TRIM(COALESCE(machine_name, '')) = '7'`,
    `UPDATE hardware_items SET machine_name = 'UPS-08_DVLA' WHERE category = 'UPS & Power' AND TRIM(COALESCE(machine_name, '')) = '8'`,
    `UPDATE hardware_items SET machine_name = 'UPS-09_DVLA' WHERE category = 'UPS & Power' AND TRIM(COALESCE(machine_name, '')) = '9'`,
    `UPDATE hardware_items SET machine_name = UPPER(TRIM(machine_name)) WHERE LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'wks-ws%_dvla' OR LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'prt-%_dvla' OR LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'ups-%_dvla' OR LOWER(TRIM(COALESCE(machine_name, ''))) LIKE 'laptop-%_dvla'`,
  ];
  for (const q of sqliteCatFixes) {
    try {
      db.exec(q);
    } catch {
      // ignore
    }
  }

  const defaultDeptsSqlite = [
    "IT & Systems",
    "Driver Licensing",
    "Vehicle Registration",
    "Card Production",
    "Finance & Accounts",
    "Human Resources",
    "Administration",
    "Procurement & Stores",
    "Compliance & Enforcement",
    "Public Relations",
    "Internal Audit",
    "Legal",
    "Operations",
  ];
  const insertDept = db.prepare(`INSERT OR IGNORE INTO departments (name, is_active) VALUES (?, 1)`);
  for (const dep of defaultDeptsSqlite) {
    insertDept.run(dep);
  }

  db.prepare(
    `INSERT OR IGNORE INTO stations (name, code, station_type, region, is_active) VALUES ('Central Store', 'STORE', 'Head Office', 'Headquarters', 1)`
  ).run();

  const defaultCms: Array<[string, string]> = [
    ["app_title", "DVLA HARDWARE"],
    ["app_subtitle", "IT ASSET INVENTORY"],
    ["org_name", "Driver and Vehicle Licensing Authority — Ghana"],
    ["announcement_enabled", "false"],
    ["announcement_text", ""],
    ["announcement_type", "info"],
    ["low_stock_threshold", "5"],
    ["default_store_name", "Central Store"],
  ];
  const insertCms = db.prepare(
    `INSERT OR IGNORE INTO cms_settings (setting_key, setting_value) VALUES (?, ?)`
  );
  for (const [k, v] of defaultCms) {
    insertCms.run(k, v);
  }

  const defaultSuppliers = [
    "Global Service LTD",
    "NT-Direct",
    "STORES(PROCUREMENT)",
    "PVTS",
    "DVLA Central Store",
    "World Bank",
  ];
  const insertSup = db.prepare(
    `INSERT OR IGNORE INTO suppliers (name, is_active) VALUES (?, 1)`
  );
  for (const sup of defaultSuppliers) {
    insertSup.run(sup);
  }

  const mig = db
    .prepare(`SELECT migration_key FROM system_migrations WHERE migration_key = ?`)
    .get("hardware_initial_seed_v1");

  if (!mig) {
    const defaultHash =
      "$2b$12$/MxzEYz.3Sq/n6TWF4sRPeHNRoTBrTIPFv6lxOFzZgWN/bdauGR9q";
    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (first_name, last_name, email, password_hash, role, status, must_change_password)
      VALUES (?, ?, ?, ?, ?, 'Active', 0)
    `);
    const defaultUsers = [
      ["System", "Administrator", "admin@dvla.gov.gh", defaultHash, "Administrator"],
      ["Richard", "Anafo", "issuer@dvla.gov.gh", defaultHash, "Store Officer"],
      ["George", "Adjei", "station@dvla.gov.gh", defaultHash, "Station Officer"],
      ["Thomas", "Owusu Manu", "supervisor@dvla.gov.gh", defaultHash, "Supervisor"],
      ["Gideon", "Odoom", "viewer@dvla.gov.gh", defaultHash, "Viewer"],
    ];
    for (const u of defaultUsers) {
      insertUser.run(...u);
    }

    const insertCat = db.prepare(
      `INSERT OR IGNORE INTO hardware_categories (name, is_active) VALUES (?, 1)`
    );
    for (const cat of HARDWARE_CATEGORIES) {
      insertCat.run(cat);
    }

    const insertStation = db.prepare(
      `INSERT OR IGNORE INTO stations (name, station_type, is_active) VALUES (?, ?, 1)`
    );
    for (const st of SEED_STATIONS) {
      insertStation.run(st.name, st.station_type);
    }

    const stationRows = db
      .prepare(`SELECT id, name FROM stations`)
      .all() as Array<{ id: number; name: string }>;
    const stationMap = new Map<string, number>();
    for (const s of stationRows) {
      stationMap.set(s.name, s.id);
    }

    const insertHw = db.prepare(`
      INSERT INTO hardware_items (
        purchase_id, station_id, station_name, category, item_name,
        specification, serial_number, machine_name,
        quantity_purchased, quantity_distributed, quantity_remaining, unit,
        supplier_name, purchase_date, received_by, assigned_to, status, comments
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec("BEGIN TRANSACTION;");
    try {
      for (const item of SEED_HARDWARE_ITEMS) {
        const stationId = stationMap.get(item.station_name);
        if (!stationId) continue;
        insertHw.run(
          item.purchase_id,
          stationId,
          item.station_name,
          item.category,
          item.item_name,
          item.specification,
          item.serial_number,
          item.machine_name,
          item.quantity_purchased,
          item.quantity_distributed,
          item.quantity_remaining,
          item.unit,
          item.supplier_name,
          item.purchase_date,
          item.received_by,
          item.assigned_to,
          item.status,
          item.comments
        );
      }
      db.prepare(
        `INSERT OR IGNORE INTO system_migrations (migration_key) VALUES (?)`
      ).run("hardware_initial_seed_v1");
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }

  globalThis._dvlaHardwareInitialized = true;
}

// ============================================================
// UNIFIED QUERY / EXECUTE / TRANSACTION API
// ============================================================
export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  if (getActiveDbDriver() === "mysql") {
    await ensureMysqlInitialized();
    const txConn = mysqlTxStorage.getStore();
    const executor = txConn ?? (await getMysqlPool());
    const [rows] = await executor.query<RowDataPacket[]>(translateToMysql(sql), params);
    return rows as unknown as T[];
  }

  ensureSchema();
  const db = getSqliteDb();
  const stmt = db.prepare(sql);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return stmt.all(...(params as any[])) as T[];
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  if (getActiveDbDriver() === "mysql") {
    const rows = await query<T>(sql, params);
    return rows[0] ?? null;
  }

  ensureSchema();
  const db = getSqliteDb();
  const stmt = db.prepare(sql);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = stmt.get(...(params as any[])) as T | undefined;
  return row ?? null;
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<{ insertId: number; affectedRows: number }> {
  if (getActiveDbDriver() === "mysql") {
    await ensureMysqlInitialized();
    const txConn = mysqlTxStorage.getStore();
    const executor = txConn ?? (await getMysqlPool());
    const [res] = await executor.query<ResultSetHeader>(translateToMysql(sql), params);
    return {
      insertId: Number(res.insertId ?? 0),
      affectedRows: Number(res.affectedRows ?? 0),
    };
  }

  ensureSchema();
  const db = getSqliteDb();
  const stmt = db.prepare(sql);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = stmt.run(...(params as any[]));
  return {
    insertId: Number(res.lastInsertRowid ?? 0),
    affectedRows: Number(res.changes ?? 0),
  };
}

export async function runTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (getActiveDbDriver() === "mysql") {
    await ensureMysqlInitialized();
    const pool = await getMysqlPool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await mysqlTxStorage.run(conn, fn);
      await conn.commit();
      return result;
    } catch (err) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  ensureSchema();
  const db = getSqliteDb();
  db.exec("BEGIN TRANSACTION;");
  try {
    const result = await fn();
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}
