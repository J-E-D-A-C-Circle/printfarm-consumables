import fs from "node:fs";
import path from "node:path";
import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { hashPassword } from "./passwords";
import { CANONICAL_STATIONS, SERVICE_TYPES, normalizeOfficerName, normalizeStationName } from "./constants";
import type { ParsedProductionRecord } from "./excel-parser";
import seedRecordsRaw from "./seed-records.json";

interface SqliteStatement {
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): { lastInsertRowid?: number | bigint; changes?: number | bigint };
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

export type DbDriver = "mysql" | "sqlite";

declare global {
  // eslint-disable-next-line no-var
  var _dvlaLcpSqlite: SqliteDatabase | undefined;
  // eslint-disable-next-line no-var
  var _dvlaLcpSqliteInit: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var _dvlaLcpMysql: Pool | undefined;
  // eslint-disable-next-line no-var
  var _dvlaLcpMysqlInit: Promise<void> | undefined;
}

export function getActiveDbDriver(): DbDriver {
  if (process.env.DB_DRIVER === "sqlite") return "sqlite";
  if (process.env.DB_DRIVER === "mysql" || process.env.DB_HOST) return "mysql";
  return "sqlite";
}

function getSqliteDb(): SqliteDatabase {
  if (!globalThis._dvlaLcpSqlite) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require("node:sqlite") as {
      DatabaseSync: new (filename: string) => SqliteDatabase;
    };
    const dataDir = path.join(process.cwd(), "data");
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, "dvla-card-production.db");
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    globalThis._dvlaLcpSqlite = db;
  }
  return globalThis._dvlaLcpSqlite;
}

async function getMysqlPool(): Promise<Pool> {
  if (!globalThis._dvlaLcpMysql) {
    const mysql = await import("mysql2/promise");
    globalThis._dvlaLcpMysql = mysql.createPool({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || "dvla_lcp_user",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "dvla_card_production",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: "utf8mb4",
      dateStrings: true,
      decimalNumbers: true,
    });
  }
  return globalThis._dvlaLcpMysql;
}

async function seedInitialData(
  runQuery: <T>(sql: string, params?: unknown[]) => Promise<T[]>,
  runExec: (sql: string, params?: unknown[]) => Promise<{ insertId: number }>
) {
  // Seed default users
  const existingUsers = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM users`);
  if ((existingUsers[0]?.cnt ?? 0) === 0) {
    const adminHash = await hashPassword("admin123");
    const supHash = await hashPassword("supervisor123");
    const offHash = await hashPassword("officer123");

    const defaultUsers = [
      ["System Administrator", "admin@dvla.gov.gh", adminHash, "Administrator", "Headquarters"],
      ["George Adjei Tetteh", "supervisor@dvla.gov.gh", supHash, "Production Supervisor", "Headquarters"],
      ["Thomas Owusu", "officer@dvla.gov.gh", offHash, "Production Officer", "Narhman-Accra"],
      ["Dispatch Desk", "dispatch@dvla.gov.gh", offHash, "Dispatch Officer", "Headquarters"],
    ];

    for (const [name, email, hash, role, station] of defaultUsers) {
      await runExec(
        `INSERT INTO users (name, email, password_hash, role, station_name, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
        [name, email, hash, role, station]
      ).catch(() => {});
    }
  }

  // Seed stations
  const existingStations = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM stations`);
  if ((existingStations[0]?.cnt ?? 0) === 0) {
    const seedRecords = seedRecordsRaw as ParsedProductionRecord[];
    const allStationNames = Array.from(
      new Set([...CANONICAL_STATIONS, ...seedRecords.map((r) => r.station_name).filter(Boolean)])
    ).sort();

    for (const st of allStationNames) {
      await runExec(`INSERT INTO stations (name, region) VALUES (?, ?)`, [st, "Ghana"]).catch(() => {});
    }
  }

  // Seed real production records from the user's 2025/2026 Excel workbook
  const existingRecs = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM production_records`);
  if ((existingRecs[0]?.cnt ?? 0) === 0) {
    const seedRecords = seedRecordsRaw as ParsedProductionRecord[];
    for (const r of seedRecords) {
      await runExec(
        `INSERT INTO production_records
          (station_name, service_type, date_range, cards_exported, prepared_records, confirmed_prints,
           non_conforming_cards, production_officer, comment, extra_comments,
           pickup_name, pickup_number, pickup_date, date_brought, recorded_by, source_sheet)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.station_name,
          r.service_type,
          r.date_range || "",
          r.cards_exported || 0,
          r.prepared_records || 0,
          r.confirmed_prints || 0,
          r.non_conforming_cards || 0,
          r.production_officer || "Unassigned",
          r.comment || "",
          r.extra_comments || "",
          r.pickup_name || "",
          r.pickup_number || "",
          r.pickup_date || null,
          r.date_brought || null,
          r.recorded_by || "",
          r.source_sheet || "Excel Import",
        ]
      ).catch(() => {});
    }
  }

  // Seed CMS service types
  const existingTypes = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM service_types`);
  if ((existingTypes[0]?.cnt ?? 0) === 0) {
    for (const st of SERVICE_TYPES) {
      await runExec(`INSERT INTO service_types (name, description) VALUES (?, ?)`, [
        st,
        `${st} driver's license card production service`,
      ]).catch(() => {});
    }
  }

  // Seed CMS production officers from records
  const existingOfficers = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM production_officers`);
  if ((existingOfficers[0]?.cnt ?? 0) === 0) {
    const officers = await runQuery<{ production_officer: string }>(
      `SELECT DISTINCT production_officer FROM production_records WHERE production_officer IS NOT NULL AND production_officer != '' AND production_officer != 'Unassigned'`
    );
    for (const o of officers) {
      await runExec(`INSERT INTO production_officers (name, station_name, is_active) VALUES (?, 'Headquarters', 1)`, [
        o.production_officer,
      ]).catch(() => {});
    }
  }

  // Seed CMS settings
  const existingSettings = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM cms_settings`);
  if ((existingSettings[0]?.cnt ?? 0) === 0) {
    const defaults = [
      ["announcement_enabled", "false"],
      ["announcement_text", ""],
      ["default_page_size", "25"],
      ["report_title", "DVLA National Driver's License Card Production Report"],
    ];
    for (const [k, v] of defaults) {
      await runExec(`INSERT INTO cms_settings (setting_key, setting_value) VALUES (?, ?)`, [k, v]).catch(() => {});
    }
  }

  // Always auto-merge any duplicate station names in existing databases (MySQL or SQLite)
  const distinctStations = await runQuery<{ station_name: string }>(
    `SELECT DISTINCT station_name FROM production_records`
  );
  for (const row of distinctStations) {
    const raw = row.station_name;
    const canonical = normalizeStationName(raw);
    if (canonical && canonical !== raw) {
      await runExec(`UPDATE production_records SET station_name = ? WHERE station_name = ?`, [
        canonical,
        raw,
      ]).catch(() => {});
      await runExec(`DELETE FROM stations WHERE name = ?`, [raw]).catch(() => {});
      await runExec(`INSERT INTO stations (name, region) VALUES (?, 'Ghana')`, [canonical]).catch(() => {});
    }
  }
  const stationTableRows = await runQuery<{ name: string }>(`SELECT name FROM stations`);
  for (const row of stationTableRows) {
    const canonical = normalizeStationName(row.name);
    if (canonical && canonical !== row.name) {
      await runExec(`DELETE FROM stations WHERE name = ?`, [row.name]).catch(() => {});
      await runExec(`INSERT INTO stations (name, region) VALUES (?, 'Ghana')`, [canonical]).catch(() => {});
    }
  }

  // Always auto-merge any duplicate production officer names in existing databases
  const distinctOfficers = await runQuery<{ production_officer: string }>(
    `SELECT DISTINCT production_officer FROM production_records WHERE production_officer IS NOT NULL AND production_officer != ''`
  );
  for (const row of distinctOfficers) {
    const raw = row.production_officer;
    const canonical = normalizeOfficerName(raw);
    if (canonical && canonical !== raw) {
      await runExec(
        `UPDATE production_records SET production_officer = ? WHERE production_officer = ?`,
        [canonical, raw]
      ).catch(() => {});
      await runExec(`DELETE FROM production_officers WHERE name = ?`, [raw]).catch(() => {});
      if (canonical !== "Unassigned") {
        await runExec(
          `INSERT INTO production_officers (name, station_name, is_active) VALUES (?, 'Headquarters', 1)`,
          [canonical]
        ).catch(() => {});
      }
    }
  }
  const officerTableRows = await runQuery<{ name: string }>(`SELECT name FROM production_officers`);
  for (const row of officerTableRows) {
    const canonical = normalizeOfficerName(row.name);
    if (canonical && canonical !== row.name) {
      await runExec(`DELETE FROM production_officers WHERE name = ?`, [row.name]).catch(() => {});
      if (canonical !== "Unassigned") {
        await runExec(
          `INSERT INTO production_officers (name, station_name, is_active) VALUES (?, 'Headquarters', 1)`,
          [canonical]
        ).catch(() => {});
      }
    }
  }
}

async function ensureSqliteInitialized(): Promise<void> {
  if (!globalThis._dvlaLcpSqliteInit) {
    globalThis._dvlaLcpSqliteInit = (async () => {
      const db = getSqliteDb();
      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'Production Officer',
          station_name TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS stations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          region TEXT NOT NULL DEFAULT 'Ghana',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS production_records (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          station_name TEXT NOT NULL,
          service_type TEXT NOT NULL DEFAULT 'Regular',
          date_range TEXT NOT NULL DEFAULT '',
          cards_exported INTEGER NOT NULL DEFAULT 0,
          prepared_records INTEGER NOT NULL DEFAULT 0,
          confirmed_prints INTEGER NOT NULL DEFAULT 0,
          non_conforming_cards INTEGER NOT NULL DEFAULT 0,
          production_officer TEXT NOT NULL DEFAULT 'Unassigned',
          comment TEXT,
          extra_comments TEXT,
          pickup_name TEXT,
          pickup_number TEXT,
          pickup_date TEXT,
          date_brought TEXT,
          recorded_by TEXT,
          source_sheet TEXT NOT NULL DEFAULT 'Manual',
          created_by INTEGER,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_lcp_station ON production_records(station_name);
        CREATE INDEX IF NOT EXISTS idx_lcp_date ON production_records(date_brought);
        CREATE INDEX IF NOT EXISTS idx_lcp_service ON production_records(service_type);

        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER,
          user_name TEXT,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT,
          details TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS service_types (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          description TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS production_officers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          station_name TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS cms_settings (
          setting_key TEXT PRIMARY KEY,
          setting_value TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      await seedInitialData(
        async <T>(sql: string, params: unknown[] = []) => db.prepare(sql).all(...params) as T[],
        async (sql: string, params: unknown[] = []) => {
          const info = db.prepare(sql).run(...params);
          return { insertId: Number(info.lastInsertRowid ?? 0) };
        }
      );
    })();
  }
  await globalThis._dvlaLcpSqliteInit;
}

async function ensureMysqlInitialized(): Promise<void> {
  if (!globalThis._dvlaLcpMysqlInit) {
    globalThis._dvlaLcpMysqlInit = (async () => {
      const pool = await getMysqlPool();
      const stmts = [
        `CREATE TABLE IF NOT EXISTS users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(120) NOT NULL,
          email VARCHAR(160) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NOT NULL,
          role ENUM('Administrator','Production Supervisor','Production Officer','Dispatch Officer','Viewer') NOT NULL DEFAULT 'Production Officer',
          station_name VARCHAR(120) NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        `CREATE TABLE IF NOT EXISTS stations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(120) NOT NULL UNIQUE,
          region VARCHAR(80) NOT NULL DEFAULT 'Ghana',
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        `CREATE TABLE IF NOT EXISTS production_records (
          id INT AUTO_INCREMENT PRIMARY KEY,
          station_name VARCHAR(120) NOT NULL,
          service_type VARCHAR(60) NOT NULL DEFAULT 'Regular',
          date_range VARCHAR(120) NOT NULL DEFAULT '',
          cards_exported INT NOT NULL DEFAULT 0,
          prepared_records INT NOT NULL DEFAULT 0,
          confirmed_prints INT NOT NULL DEFAULT 0,
          non_conforming_cards INT NOT NULL DEFAULT 0,
          production_officer VARCHAR(120) NOT NULL DEFAULT 'Unassigned',
          comment TEXT NULL,
          extra_comments TEXT NULL,
          pickup_name VARCHAR(120) NULL,
          pickup_number VARCHAR(60) NULL,
          pickup_date VARCHAR(30) NULL,
          date_brought VARCHAR(30) NULL,
          recorded_by VARCHAR(120) NULL,
          source_sheet VARCHAR(80) NOT NULL DEFAULT 'Manual',
          created_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_station_name (station_name),
          INDEX idx_service_type (service_type),
          INDEX idx_date_brought (date_brought),
          INDEX idx_officer (production_officer)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        `CREATE TABLE IF NOT EXISTS audit_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NULL,
          user_name VARCHAR(120) NULL,
          action VARCHAR(80) NOT NULL,
          entity_type VARCHAR(60) NOT NULL,
          entity_id VARCHAR(60) NULL,
          details TEXT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_audit_created (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        `CREATE TABLE IF NOT EXISTS service_types (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(80) NOT NULL UNIQUE,
          description VARCHAR(255) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        `CREATE TABLE IF NOT EXISTS production_officers (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(120) NOT NULL UNIQUE,
          station_name VARCHAR(120) NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        `CREATE TABLE IF NOT EXISTS cms_settings (
          setting_key VARCHAR(80) PRIMARY KEY,
          setting_value TEXT NOT NULL,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
      ];

      for (const s of stmts) {
        await pool.execute(s);
      }

      await seedInitialData(
        async <T>(sql: string, params: unknown[] = []) => {
          const [rows] = await pool.execute<RowDataPacket[]>(sql, params as never[]);
          return rows as T[];
        },
        async (sql: string, params: unknown[] = []) => {
          const [res] = await pool.execute<ResultSetHeader>(sql, params as never[]);
          return { insertId: res.insertId };
        }
      );
    })();
  }
  await globalThis._dvlaLcpMysqlInit;
}

export async function ensureDbReady(): Promise<void> {
  if (getActiveDbDriver() === "mysql") {
    await ensureMysqlInitialized();
  } else {
    await ensureSqliteInitialized();
  }
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureDbReady();
  if (getActiveDbDriver() === "mysql") {
    const pool = await getMysqlPool();
    const [rows] = await pool.execute<RowDataPacket[]>(sql, params as never[]);
    return rows as T[];
  }
  const db = getSqliteDb();
  return db.prepare(sql).all(...params) as T[];
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<{ insertId: number; affectedRows: number }> {
  await ensureDbReady();
  if (getActiveDbDriver() === "mysql") {
    const pool = await getMysqlPool();
    const [res] = await pool.execute<ResultSetHeader>(sql, params as never[]);
    return { insertId: res.insertId, affectedRows: res.affectedRows };
  }
  const db = getSqliteDb();
  const info = db.prepare(sql).run(...params);
  return {
    insertId: Number(info.lastInsertRowid ?? 0),
    affectedRows: Number(info.changes ?? 0),
  };
}
