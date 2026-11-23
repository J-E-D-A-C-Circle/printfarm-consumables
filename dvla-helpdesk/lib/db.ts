import fs from "node:fs";
import path from "node:path";
import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { hashPassword } from "./passwords";
import { DVLA_STATIONS, TICKET_CATEGORIES, CANNED_REPLIES, computeSlaDueAt } from "./constants";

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
  var _dvlaHelpdeskSqlite: SqliteDatabase | undefined;
  // eslint-disable-next-line no-var
  var _dvlaHelpdeskSqliteInit: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var _dvlaHelpdeskMysql: Pool | undefined;
  // eslint-disable-next-line no-var
  var _dvlaHelpdeskMysqlInit: Promise<void> | undefined;
}

export function getActiveDbDriver(): DbDriver {
  if (process.env.DB_DRIVER === "sqlite") return "sqlite";
  if (process.env.DB_DRIVER === "mysql" || process.env.DB_HOST) return "mysql";
  return "sqlite";
}

function getSqliteDb(): SqliteDatabase {
  if (!globalThis._dvlaHelpdeskSqlite) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require("node:sqlite") as {
      DatabaseSync: new (filename: string) => SqliteDatabase;
    };
    const dataDir = path.join(process.cwd(), "data");
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, "dvla-helpdesk.db");
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    globalThis._dvlaHelpdeskSqlite = db;
  }
  return globalThis._dvlaHelpdeskSqlite;
}

async function getMysqlPool(): Promise<Pool> {
  if (!globalThis._dvlaHelpdeskMysql) {
    const mysql = await import("mysql2/promise");
    globalThis._dvlaHelpdeskMysql = mysql.createPool({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || "dvla_helpdesk_user",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "dvla_helpdesk",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: "utf8mb4",
      dateStrings: true,
      decimalNumbers: true,
    });
  }
  return globalThis._dvlaHelpdeskMysql;
}

async function seedInitialData(
  runQuery: <T>(sql: string, params?: unknown[]) => Promise<T[]>,
  runExec: (sql: string, params?: unknown[]) => Promise<{ insertId: number }>
) {
  // Seed stations
  const existingStations = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM stations`);
  if ((existingStations[0]?.cnt ?? 0) === 0) {
    for (const s of DVLA_STATIONS) {
      await runExec(
        `INSERT INTO stations (code, name, region) VALUES (?, ?, ?)`,
        [s.code, s.name, s.region]
      ).catch(() => { });
    }
  }

  // Seed CMS ticket categories
  const existingCats = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ticket_categories`);
  if ((existingCats[0]?.cnt ?? 0) === 0) {
    for (const c of TICKET_CATEGORIES) {
      const defPrio = c === "Network & Internet" ? "Critical" : c === "Card Printer" || c === "Biometric / Camera" ? "High" : "Medium";
      await runExec(
        `INSERT INTO ticket_categories (name, default_priority) VALUES (?, ?)`,
        [c, defPrio]
      ).catch(() => { });
    }
  }

  // Seed CMS canned replies
  const existingReplies = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM canned_replies`);
  if ((existingReplies[0]?.cnt ?? 0) === 0) {
    for (const r of CANNED_REPLIES) {
      await runExec(
        `INSERT INTO canned_replies (label, body) VALUES (?, ?)`,
        [r.label, r.text]
      ).catch(() => { });
    }
  }

  // Seed CMS default settings
  const existingSettings = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM cms_settings`);
  if ((existingSettings[0]?.cnt ?? 0) === 0) {
    const defaults = [
      ["announcement_enabled", "false"],
      ["announcement_text", ""],
      ["support_phone", "IT Helpdesk Ext. 4000 / support@dvla.gov.gh"],
    ];
    for (const [k, v] of defaults) {
      await runExec(
        `INSERT INTO cms_settings (setting_key, setting_value) VALUES (?, ?)`,
        [k, v]
      ).catch(() => { });
    }
  }

  // Seed default users
  const existingUsers = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM users`);
  if ((existingUsers[0]?.cnt ?? 0) === 0) {
    const adminHash = await hashPassword("Admin@2026");
    const techHash = await hashPassword("Tech@2026");
    const staffHash = await hashPassword("Dvla@2026");

    const seedUsers = [
      ["System", "Administrator", "admin@dvla.gov.gh", adminHash, "Administrator", "Headquarters (Cantonments / 37)"],
      ["Richard", "Anafo", "supervisor@dvla.gov.gh", techHash, "IT Supervisor", "Headquarters (Cantonments / 37)"],
      ["Gideon", "Odoom", "tech@dvla.gov.gh", techHash, "IT Technician", "Headquarters (Cantonments / 37)"],
      ["George", "Adjei", "station@dvla.gov.gh", staffHash, "Station Officer", "Weija Office"],
    ];

    for (const u of seedUsers) {
      await runExec(
        `INSERT INTO users (first_name, last_name, email, password_hash, role, station_name, status) VALUES (?, ?, ?, ?, ?, ?, 'Active')`,
        u
      ).catch(() => { });
    }
  }

  // Seed initial sample tickets so dashboard is immediately rich
  const existingTickets = await runQuery<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM tickets`);
  if ((existingTickets[0]?.cnt ?? 0) === 0) {
    const now = new Date();
    const samples = [
      {
        num: "TKT-2026-0001",
        title: "MCC660 Card Printer Ribbon Jam at Desk 2",
        desc: "Card printer stops mid-print with ribbon tension error after every 5 cards.",
        cat: "Card Printer",
        prio: "High" as const,
        status: "In Progress",
        station: "Weija Office",
        asset: "DVLA-PRT-014",
        req: "George Adjei",
        contact: "024-555-0101",
        tech: "Gideon Odoom",
        due: computeSlaDueAt("High", now),
      },
      {
        num: "TKT-2026-0002",
        title: "Regional VPN Link Intermittently Dropping",
        desc: "Licensing workstations lose connection to central database every 20 minutes.",
        cat: "Network & Internet",
        prio: "Critical" as const,
        status: "Open",
        station: "Kumasi Regional Office",
        asset: "DVLA-RTR-003",
        req: "Kwame Mensah",
        contact: "020-555-0142",
        tech: null,
        due: computeSlaDueAt("Critical", now),
      },
      {
        num: "TKT-2026-0003",
        title: "Biometric Fingerprint Scanner Not Detected",
        desc: "USB fingerprint scanner on Capture Bay 1 shows driver error after Windows update.",
        cat: "Biometric / Camera",
        prio: "Medium" as const,
        status: "Open",
        station: "Tema Office",
        asset: "DVLA-BIO-027",
        req: "Abena Owusu",
        contact: "055-555-0188",
        tech: "Gideon Odoom",
        due: computeSlaDueAt("Medium", now),
      },
      {
        num: "TKT-2026-0004",
        title: "New Station Officer Portal Account Setup",
        desc: "Please provision Consumables and Hardware portal access for newly posted officer.",
        cat: "Account & Access",
        prio: "Low" as const,
        status: "Resolved",
        station: "Headquarters (Cantonments / 37)",
        asset: null,
        req: "Richard Anafo",
        contact: "024-555-0199",
        tech: "System Administrator",
        due: computeSlaDueAt("Low", now),
      },
    ];

    for (const t of samples) {
      const resolvedAt = t.status === "Resolved" ? now.toISOString().slice(0, 19).replace("T", " ") : null;
      const res = await runExec(
        `INSERT INTO tickets (
          ticket_number, title, description, category, priority, status,
          station_name, asset_tag, requester_name, requester_contact,
          assigned_to_name, sla_due_at, resolved_at, resolution_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.num,
          t.title,
          t.desc,
          t.cat,
          t.prio,
          t.status,
          t.station,
          t.asset,
          t.req,
          t.contact,
          t.tech,
          t.due,
          resolvedAt,
          t.status === "Resolved" ? "Account provisioned and login credentials shared." : null,
        ]
      ).catch(() => ({ insertId: 0 }));

      if (res.insertId && t.num === "TKT-2026-0001") {
        await runExec(
          `INSERT INTO ticket_comments (ticket_id, author_name, author_role, body, is_internal) VALUES (?, ?, ?, ?, ?)`,
          [res.insertId, "Gideon Odoom", "IT Technician", "Inspecting feed rollers and ribbon sensor remotely; replacement kit ready.", 0]
        ).catch(() => { });
      }
    }
  }
}

async function ensureInitialized(): Promise<void> {
  const driver = getActiveDbDriver();

  if (driver === "sqlite") {
    if (!globalThis._dvlaHelpdeskSqliteInit) {
      globalThis._dvlaHelpdeskSqliteInit = (async () => {
        const db = getSqliteDb();
        db.exec(`
          CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'Station Officer',
            station_name TEXT DEFAULT NULL,
            status TEXT NOT NULL DEFAULT 'Active',
            failed_login_attempts INTEGER NOT NULL DEFAULT 0,
            locked_until TEXT DEFAULT NULL,
            last_login_at TEXT DEFAULT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE TABLE IF NOT EXISTS stations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL UNIQUE,
            region TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE TABLE IF NOT EXISTS tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_number TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            priority TEXT NOT NULL DEFAULT 'Medium',
            status TEXT NOT NULL DEFAULT 'Open',
            station_name TEXT NOT NULL,
            department TEXT DEFAULT NULL,
            asset_tag TEXT DEFAULT NULL,
            attachment_url TEXT DEFAULT NULL,
            requester_id INTEGER DEFAULT NULL,
            requester_name TEXT NOT NULL,
            staff_id TEXT DEFAULT NULL,
            requester_contact TEXT DEFAULT NULL,
            assigned_to_id INTEGER DEFAULT NULL,
            assigned_to_name TEXT DEFAULT NULL,
            sla_due_at TEXT NOT NULL,
            resolved_at TEXT DEFAULT NULL,
            closed_at TEXT DEFAULT NULL,
            resolution_notes TEXT DEFAULT NULL,
            rating INTEGER DEFAULT NULL,
            rating_feedback TEXT DEFAULT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE TABLE IF NOT EXISTS ticket_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_id INTEGER NOT NULL,
            author_id INTEGER DEFAULT NULL,
            author_name TEXT NOT NULL,
            author_role TEXT NOT NULL,
            body TEXT NOT NULL,
            is_internal INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
          );
          CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER DEFAULT NULL,
            user_name TEXT DEFAULT NULL,
            action TEXT NOT NULL,
            target_table TEXT DEFAULT NULL,
            target_id TEXT DEFAULT NULL,
            details TEXT DEFAULT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE TABLE IF NOT EXISTS ticket_categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            default_priority TEXT NOT NULL DEFAULT 'Medium',
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE TABLE IF NOT EXISTS canned_replies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            label TEXT NOT NULL,
            body TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE TABLE IF NOT EXISTS cms_settings (
            setting_key TEXT PRIMARY KEY,
            setting_value TEXT DEFAULT NULL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
        `);

        // Safe additive column migrations for existing databases
        const sqliteMigrations = [
          "ALTER TABLE tickets ADD COLUMN department TEXT DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN attachment_url TEXT DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN staff_id TEXT DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN rating INTEGER DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN rating_feedback TEXT DEFAULT NULL",
        ];
        for (const m of sqliteMigrations) {
          try {
            db.exec(m);
          } catch {
            // column already exists
          }
        }

        await seedInitialData(
          async <T>(sql: string, params: unknown[] = []) =>
            db.prepare(sql).all(...(params as never[])) as T[],
          async (sql: string, params: unknown[] = []) => {
            const info = db.prepare(sql).run(...(params as never[]));
            return { insertId: Number(info.lastInsertRowid || 0) };
          }
        );
      })();
    }
    await globalThis._dvlaHelpdeskSqliteInit;
  } else {
    if (!globalThis._dvlaHelpdeskMysqlInit) {
      globalThis._dvlaHelpdeskMysqlInit = (async () => {
        const pool = await getMysqlPool();
        // Safe additive column migrations for existing MySQL databases
        const mysqlMigrations = [
          "ALTER TABLE tickets ADD COLUMN department VARCHAR(120) DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN attachment_url TEXT DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN staff_id VARCHAR(64) DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN rating INT DEFAULT NULL",
          "ALTER TABLE tickets ADD COLUMN rating_feedback TEXT DEFAULT NULL",
          "CREATE TABLE IF NOT EXISTS ticket_categories (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL UNIQUE, default_priority ENUM('Critical','High','Medium','Low') NOT NULL DEFAULT 'Medium', is_active TINYINT(1) NOT NULL DEFAULT 1, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
          "CREATE TABLE IF NOT EXISTS canned_replies (id INT AUTO_INCREMENT PRIMARY KEY, label VARCHAR(100) NOT NULL, body TEXT NOT NULL, is_active TINYINT(1) NOT NULL DEFAULT 1, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
          "CREATE TABLE IF NOT EXISTS cms_settings (setting_key VARCHAR(100) PRIMARY KEY, setting_value TEXT DEFAULT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)",
        ];
        for (const m of mysqlMigrations) {
          try {
            await pool.execute(m);
          } catch {
            // column already exists
          }
        }

        await seedInitialData(
          async <T>(sql: string, params: unknown[] = []) => {
            const [rows] = await pool.query<RowDataPacket[]>(sql, params);
            return rows as T[];
          },
          async (sql: string, params: unknown[] = []) => {
            const [res] = await pool.execute<ResultSetHeader>(sql, params as never[]);
            return { insertId: Number(res.insertId || 0) };
          }
        );
      })();
    }
    await globalThis._dvlaHelpdeskMysqlInit;
  }
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureInitialized();
  const driver = getActiveDbDriver();
  if (driver === "sqlite") {
    const db = getSqliteDb();
    const translated = sql.replace(/\bNOW\(\)/gi, "datetime('now')");
    return db.prepare(translated).all(...(params as never[])) as T[];
  }
  const pool = await getMysqlPool();
  const translated = sql.replace(/datetime\(\s*'now'\s*\)/gi, "NOW()");
  const [rows] = await pool.query<RowDataPacket[]>(translated, params);
  return rows as T[];
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<{ insertId: number; affectedRows: number }> {
  await ensureInitialized();
  const driver = getActiveDbDriver();
  if (driver === "sqlite") {
    const db = getSqliteDb();
    const translated = sql.replace(/\bNOW\(\)/gi, "datetime('now')");
    const info = db.prepare(translated).run(...(params as never[]));
    return {
      insertId: Number(info.lastInsertRowid || 0),
      affectedRows: Number(info.changes || 0),
    };
  }
  const pool = await getMysqlPool();
  const translated = sql.replace(/datetime\(\s*'now'\s*\)/gi, "NOW()");
  const [res] = await pool.execute<ResultSetHeader>(translated, params as never[]);
  return {
    insertId: Number(res.insertId || 0),
    affectedRows: Number(res.affectedRows || 0),
  };
}
