-- ============================================================
-- DVLA HARDWARE ASSET MANAGEMENT SYSTEM — MySQL 8.0 Schema
-- Mounted automatically in Docker: /docker-entrypoint-initdb.d/01-schema.sql
-- ============================================================
SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS system_migrations (
  migration_key VARCHAR(120) PRIMARY KEY,
  applied_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stations (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(150) NOT NULL UNIQUE,
  code         VARCHAR(30) DEFAULT '',
  station_type ENUM('Head Office','Regional Office','District Station','Ultra Station') NOT NULL DEFAULT 'District Station',
  region       VARCHAR(100) DEFAULT '',
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hardware_categories (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS departments (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(150) NOT NULL UNIQUE,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hardware_items (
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
  department           VARCHAR(150) DEFAULT NULL,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hardware_movements (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cms_settings (
  setting_key   VARCHAR(100) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_by    VARCHAR(150) DEFAULT NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS suppliers (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(150) NOT NULL UNIQUE,
  contact     VARCHAR(150) DEFAULT '',
  notes       TEXT DEFAULT NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS naming_kpis (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
