-- Data kependudukan/rumah tangga privat Kalurahan Kanigoro.
-- Tabel ini tidak boleh diekspos ke website publik. Akses hanya melalui
-- dashboard petugas terautentikasi dengan audit log pada tahap berikutnya.

CREATE TABLE population_imports (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  source_filename VARCHAR(255) NOT NULL,
  source_sha256 CHAR(64) NOT NULL,
  household_rows INT UNSIGNED NOT NULL DEFAULT 0,
  resident_rows INT UNSIGNED NOT NULL DEFAULT 0,
  notes TEXT NULL,
  imported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE hamlets (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE households (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  import_id BIGINT UNSIGNED NOT NULL,
  source_row INT UNSIGNED NOT NULL,
  source_id VARCHAR(64) NULL,
  household_code VARCHAR(64) NULL,
  kk_encrypted VARBINARY(512) NULL,
  kk_hash CHAR(64) NULL,
  head_name_encrypted VARBINARY(1024) NULL,
  hamlet_id BIGINT UNSIGNED NULL,
  rt VARCHAR(10) NULL,
  rw VARCHAR(10) NULL,
  reported_member_count INT UNSIGNED NULL,
  indicators_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_households_code (household_code),
  INDEX idx_households_kk_hash (kk_hash),
  INDEX idx_households_hamlet_rt_rw (hamlet_id, rt, rw),
  CONSTRAINT fk_households_import FOREIGN KEY (import_id) REFERENCES population_imports(id) ON DELETE CASCADE,
  CONSTRAINT fk_households_hamlet FOREIGN KEY (hamlet_id) REFERENCES hamlets(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE residents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  import_id BIGINT UNSIGNED NOT NULL,
  source_row INT UNSIGNED NOT NULL,
  source_id VARCHAR(64) NULL,
  household_code VARCHAR(64) NULL,
  nik_encrypted VARBINARY(512) NULL,
  nik_hash CHAR(64) NULL,
  kk_hash CHAR(64) NULL,
  name_encrypted VARBINARY(1024) NULL,
  hamlet_id BIGINT UNSIGNED NULL,
  rt VARCHAR(10) NULL,
  rw VARCHAR(10) NULL,
  member_order INT UNSIGNED NULL,
  gender_code VARCHAR(10) NULL,
  birth_date_encrypted VARBINARY(512) NULL,
  reported_age INT UNSIGNED NULL,
  education_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_residents_household_code (household_code),
  INDEX idx_residents_nik_hash (nik_hash),
  INDEX idx_residents_kk_hash (kk_hash),
  INDEX idx_residents_hamlet_rt_rw (hamlet_id, rt, rw),
  CONSTRAINT fk_residents_import FOREIGN KEY (import_id) REFERENCES population_imports(id) ON DELETE CASCADE,
  CONSTRAINT fk_residents_hamlet FOREIGN KEY (hamlet_id) REFERENCES hamlets(id) ON DELETE SET NULL
) ENGINE=InnoDB;
