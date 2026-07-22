-- ============================================================
-- Insurance Operations Portal - Database Schema
-- Compatible with MySQL 5.6+ / MariaDB (works on shared free hosts too)
-- NOTE: No CREATE DATABASE / USE here - run this against a database
-- your host already created for you (e.g. freesqldatabase.com, db4free, etc.)
-- Just make sure that database is selected/active in your SQL client first.
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

-- Safe to re-run: drops everything first so a partial/failed previous run
-- doesn't cause "table already exists" errors.
DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS message_status;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS conversation_participants;
DROP TABLE IF EXISTS conversations;
DROP TABLE IF EXISTS notice_reads;
DROP TABLE IF EXISTS notices;
DROP TABLE IF EXISTS status_history;
DROP TABLE IF EXISTS claim_files;
DROP TABLE IF EXISTS claims;
DROP TABLE IF EXISTS quotation_files;
DROP TABLE IF EXISTS quotations;
DROP TABLE IF EXISTS insurance_companies;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roles;

-- ------------------------------------------------------------
-- ROLES
-- ------------------------------------------------------------
CREATE TABLE roles (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(50) NOT NULL UNIQUE   -- admin, sales, operations, claim
) ENGINE=InnoDB;

INSERT INTO roles (name) VALUES ('admin'), ('sales'), ('operations'), ('claim');

-- ------------------------------------------------------------
-- USERS
-- ------------------------------------------------------------
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  employee_code VARCHAR(20) UNIQUE,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20),
  password_hash VARCHAR(255) NOT NULL,
  role_id INT NOT NULL,
  is_active TINYINT(1) DEFAULT 1,
  must_reset_password TINYINT(1) DEFAULT 0,
  last_login DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL,
  FOREIGN KEY (role_id) REFERENCES roles(id),
  INDEX idx_users_role (role_id),
  INDEX idx_users_active (is_active)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- INSURANCE COMPANIES (lookup)
-- ------------------------------------------------------------
CREATE TABLE insurance_companies (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL UNIQUE,
  is_active TINYINT(1) DEFAULT 1
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- QUOTATIONS
-- ------------------------------------------------------------
CREATE TABLE quotations (
  id INT PRIMARY KEY AUTO_INCREMENT,
  quotation_number VARCHAR(30) UNIQUE,      -- QT-2026-0001
  customer_name VARCHAR(150) NOT NULL,
  mobile_number VARCHAR(20) NOT NULL,
  vehicle_number VARCHAR(30) NOT NULL,
  insurance_type VARCHAR(50) NOT NULL,      -- e.g. Comprehensive, Third-Party
  query_remarks TEXT,
  additional_notes TEXT,
  status ENUM('Pending','On It','Ongoing','Quotation Sent','Rejected','Completed')
      DEFAULT 'Pending',
  insurance_company_id INT NULL,
  premium_amount DECIMAL(12,2) NULL,
  operator_remarks TEXT,
  policy_number VARCHAR(50) NULL,
  created_by INT NOT NULL,          -- sales user
  assigned_operator INT NULL,       -- operations user
  locked_for_sales TINYINT(1) DEFAULT 0,  -- true once operations starts working
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (assigned_operator) REFERENCES users(id),
  FOREIGN KEY (insurance_company_id) REFERENCES insurance_companies(id),
  INDEX idx_quotation_number (quotation_number),
  INDEX idx_quotation_status (status),
  INDEX idx_quotation_vehicle (vehicle_number),
  INDEX idx_quotation_mobile (mobile_number),
  INDEX idx_quotation_policy (policy_number),
  INDEX idx_quotation_created_by (created_by)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- QUOTATION FILES (RC, Previous Policy, Quotation PDF, etc.)
-- ------------------------------------------------------------
CREATE TABLE quotation_files (
  id INT PRIMARY KEY AUTO_INCREMENT,
  quotation_id INT NOT NULL,
  file_type ENUM('rc','previous_policy','quotation_pdf','other') NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100),
  file_size INT,
  uploaded_by INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id),
  INDEX idx_qf_quotation (quotation_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- CLAIMS
-- ------------------------------------------------------------
CREATE TABLE claims (
  id INT PRIMARY KEY AUTO_INCREMENT,
  claim_reference VARCHAR(30) UNIQUE,   -- CLM-2026-0001
  customer_name VARCHAR(150) NOT NULL,
  mobile_number VARCHAR(20) NOT NULL,
  vehicle_number VARCHAR(30) NOT NULL,
  policy_number VARCHAR(50) NOT NULL,
  accident_date DATE NOT NULL,
  accident_time TIME NOT NULL,
  accident_location VARCHAR(255) NOT NULL,
  insurance_company_id INT NULL,
  claim_description TEXT,
  notes TEXT,
  status ENUM('Pending','Initiated','Under Process','Survey Scheduled','Approved','Rejected','Settled')
      DEFAULT 'Pending',
  surveyor_name VARCHAR(150) NULL,
  settlement_amount DECIMAL(12,2) NULL,
  claim_team_remarks TEXT,
  created_by INT NOT NULL,        -- sales user who reported
  handled_by INT NULL,            -- claim team user
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (handled_by) REFERENCES users(id),
  FOREIGN KEY (insurance_company_id) REFERENCES insurance_companies(id),
  INDEX idx_claim_reference (claim_reference),
  INDEX idx_claim_status (status),
  INDEX idx_claim_vehicle (vehicle_number),
  INDEX idx_claim_policy (policy_number),
  INDEX idx_claim_mobile (mobile_number)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- CLAIM FILES (RC, Policy, DL, Photos, Videos, Other)
-- ------------------------------------------------------------
CREATE TABLE claim_files (
  id INT PRIMARY KEY AUTO_INCREMENT,
  claim_id INT NOT NULL,
  file_type ENUM('rc','policy','dl','photo','video','other') NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100),
  file_size INT,
  uploaded_by INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id),
  INDEX idx_cf_claim (claim_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- STATUS HISTORY (generic, for both quotations & claims)
-- ------------------------------------------------------------
CREATE TABLE status_history (
  id INT PRIMARY KEY AUTO_INCREMENT,
  entity_type ENUM('quotation','claim') NOT NULL,
  entity_id INT NOT NULL,
  old_status VARCHAR(50),
  new_status VARCHAR(50) NOT NULL,
  changed_by INT NOT NULL,
  remarks TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (changed_by) REFERENCES users(id),
  INDEX idx_sh_entity (entity_type, entity_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- NOTICES
-- ------------------------------------------------------------
CREATE TABLE notices (
  id INT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  attachment_name VARCHAR(255) NULL,
  attachment_path VARCHAR(255) NULL,
  created_by INT NOT NULL,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_notice_active (is_active)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- NOTICE READ RECEIPTS (so "seen on login" can be tracked)
-- ------------------------------------------------------------
CREATE TABLE notice_reads (
  id INT PRIMARY KEY AUTO_INCREMENT,
  notice_id INT NOT NULL,
  user_id INT NOT NULL,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (notice_id) REFERENCES notices(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_notice_user (notice_id, user_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- CHAT: CONVERSATIONS (1:1 or group)
-- ------------------------------------------------------------
CREATE TABLE conversations (
  id INT PRIMARY KEY AUTO_INCREMENT,
  is_group TINYINT(1) DEFAULT 0,
  group_name VARCHAR(150) NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE conversation_participants (
  id INT PRIMARY KEY AUTO_INCREMENT,
  conversation_id INT NOT NULL,
  user_id INT NOT NULL,
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_conv_user (conversation_id, user_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- CHAT: MESSAGES
-- ------------------------------------------------------------
CREATE TABLE messages (
  id INT PRIMARY KEY AUTO_INCREMENT,
  conversation_id INT NOT NULL,
  sender_id INT NOT NULL,
  message_text TEXT NULL,
  file_name VARCHAR(255) NULL,
  file_path VARCHAR(255) NULL,
  file_type VARCHAR(50) NULL,   -- image, pdf, docx, other
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id),
  INDEX idx_msg_conv (conversation_id),
  FULLTEXT INDEX ft_msg_text (message_text)
) ENGINE=InnoDB;

CREATE TABLE message_status (
  id INT PRIMARY KEY AUTO_INCREMENT,
  message_id INT NOT NULL,
  user_id INT NOT NULL,
  is_seen TINYINT(1) DEFAULT 0,
  seen_at DATETIME NULL,
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_msg_user (message_id, user_id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- NOTIFICATIONS
-- ------------------------------------------------------------
CREATE TABLE notifications (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,            -- recipient
  type VARCHAR(50) NOT NULL,       -- quotation_assigned, claim_status_changed, etc.
  title VARCHAR(255) NOT NULL,
  message TEXT,
  reference_type VARCHAR(50) NULL, -- quotation, claim, notice, message
  reference_id INT NULL,
  is_read TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notif_user (user_id, is_read)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- ACTIVITY LOGS
-- ------------------------------------------------------------
CREATE TABLE activity_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NULL,
  action VARCHAR(100) NOT NULL,   -- LOGIN, LOGOUT, NEW_QUOTATION, STATUS_UPDATE, ...
  description TEXT,
  ip_address VARCHAR(64),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_log_user (user_id),
  INDEX idx_log_action (action),
  INDEX idx_log_date (created_at)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- SEED: default admin (password: Admin@12345 -- CHANGE IMMEDIATELY)
-- Hash below is bcrypt for 'Admin@12345' -- regenerate in production via seed script
-- ------------------------------------------------------------
-- Run backend/utils/seedAdmin.js instead of inserting a hash manually.
