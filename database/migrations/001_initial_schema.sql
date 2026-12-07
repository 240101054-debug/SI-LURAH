-- SIKELURAH initial schema (MySQL 8)
-- Jalankan pada database kosong. Data dummy ada di database/seeders/001_dummy.sql.

CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin','admin','petugas','pejabat') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE service_categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE services (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(190) NOT NULL,
  description TEXT NULL,
  process_text TEXT NULL,
  estimate_text VARCHAR(190) NULL,
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at DATETIME NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_services_category FOREIGN KEY (category_id) REFERENCES service_categories(id),
  CONSTRAINT fk_services_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE service_requirements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  service_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  accepted_types VARCHAR(120) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_requirements_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE officials (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  position VARCHAR(120) NOT NULL,
  nip VARCHAR(32) NULL,
  delegation_type ENUM('definitif','plt','plh','delegasi') NOT NULL DEFAULT 'definitif',
  starts_at DATE NULL,
  ends_at DATE NULL,
  photo_path VARCHAR(255) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_officials_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE service_signer_roles (
  service_id BIGINT UNSIGNED NOT NULL,
  position VARCHAR(120) NOT NULL,
  priority INT NOT NULL DEFAULT 0,
  legal_basis VARCHAR(255) NULL,
  PRIMARY KEY (service_id, position),
  CONSTRAINT fk_signer_roles_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE letter_templates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  service_id BIGINT UNSIGNED NOT NULL,
  version INT NOT NULL,
  body_template TEXT NOT NULL,
  number_format VARCHAR(120) NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_letter_template_version (service_id, version),
  CONSTRAINT fk_templates_service FOREIGN KEY (service_id) REFERENCES services(id),
  CONSTRAINT fk_templates_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE applications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_code VARCHAR(32) NOT NULL UNIQUE,
  service_id BIGINT UNSIGNED NOT NULL,
  applicant_name VARCHAR(120) NOT NULL,
  nik_encrypted VARBINARY(512) NULL,
  nik_hash CHAR(64) NULL,
  whatsapp VARCHAR(24) NOT NULL,
  address TEXT NOT NULL,
  purpose TEXT NOT NULL,
  status ENUM('menunggu_pemeriksaan','sedang_diproses','perlu_perbaikan','menunggu_tanda_tangan','proses_tte','gagal_tte','selesai_diterbitkan','ditolak','dibatalkan') NOT NULL DEFAULT 'menunggu_pemeriksaan',
  notify_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_official_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_applications_status_created (status, created_at),
  INDEX idx_applications_whatsapp (whatsapp),
  CONSTRAINT fk_applications_service FOREIGN KEY (service_id) REFERENCES services(id),
  CONSTRAINT fk_applications_official FOREIGN KEY (assigned_official_id) REFERENCES officials(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE application_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  requirement_id BIGINT UNSIGNED NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  sha256 CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_app_documents_application FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_app_documents_requirement FOREIGN KEY (requirement_id) REFERENCES service_requirements(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE application_status_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  old_status VARCHAR(40) NULL,
  new_status VARCHAR(40) NOT NULL,
  citizen_note TEXT NULL,
  internal_note TEXT NULL,
  changed_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_status_history_application FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_status_history_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE letter_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  template_id BIGINT UNSIGNED NULL,
  kind ENUM('draft','final') NOT NULL,
  version INT NOT NULL,
  stored_name VARCHAR(255) NOT NULL UNIQUE,
  sha256 CHAR(64) NOT NULL,
  letter_number VARCHAR(120) NULL UNIQUE,
  verification_token_hash CHAR(64) NULL UNIQUE,
  issued_at DATETIME NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_letter_document_version (application_id, kind, version),
  CONSTRAINT fk_letter_documents_application FOREIGN KEY (application_id) REFERENCES applications(id),
  CONSTRAINT fk_letter_documents_template FOREIGN KEY (template_id) REFERENCES letter_templates(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE signing_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  letter_document_id BIGINT UNSIGNED NULL,
  official_id BIGINT UNSIGNED NOT NULL,
  provider VARCHAR(80) NOT NULL,
  external_transaction_id VARCHAR(190) NULL UNIQUE,
  status ENUM('menunggu','proses','berhasil','gagal','kedaluwarsa') NOT NULL DEFAULT 'menunggu',
  error_code VARCHAR(120) NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  CONSTRAINT fk_signing_application FOREIGN KEY (application_id) REFERENCES applications(id),
  CONSTRAINT fk_signing_document FOREIGN KEY (letter_document_id) REFERENCES letter_documents(id) ON DELETE SET NULL,
  CONSTRAINT fk_signing_official FOREIGN KEY (official_id) REFERENCES officials(id)
) ENGINE=InnoDB;

CREATE TABLE complaints (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tracking_code VARCHAR(32) NOT NULL UNIQUE,
  reporter_name VARCHAR(120) NULL,
  whatsapp VARCHAR(24) NOT NULL,
  category VARCHAR(80) NOT NULL,
  body TEXT NOT NULL,
  photo_stored_name VARCHAR(255) NULL,
  status ENUM('baru','ditangani','selesai','ditolak') NOT NULL DEFAULT 'baru',
  assigned_to BIGINT UNSIGNED NULL,
  citizen_response TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_complaints_user FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE complaint_status_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id BIGINT UNSIGNED NOT NULL,
  old_status VARCHAR(40) NULL,
  new_status VARCHAR(40) NOT NULL,
  note TEXT NULL,
  changed_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_complaint_history_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_complaint_history_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE announcements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(160) NOT NULL UNIQUE,
  title VARCHAR(190) NOT NULL,
  body TEXT NOT NULL,
  image_path VARCHAR(255) NULL,
  published_at DATETIME NULL,
  expires_at DATETIME NULL,
  author_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_announcements_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE village_profiles (
  id TINYINT UNSIGNED PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  history TEXT NULL,
  vision TEXT NULL,
  mission TEXT NULL,
  organization_text TEXT NULL,
  address TEXT NULL,
  map_url VARCHAR(500) NULL,
  operating_hours VARCHAR(255) NULL,
  official_phone VARCHAR(40) NULL,
  official_email VARCHAR(190) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE settings (
  setting_key VARCHAR(120) PRIMARY KEY,
  setting_value TEXT NULL,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_settings_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE download_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL UNIQUE,
  application_id BIGINT UNSIGNED NOT NULL,
  letter_document_id BIGINT UNSIGNED NULL,
  purpose ENUM('draft','final') NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_download_tokens_application FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_download_tokens_document FOREIGN KEY (letter_document_id) REFERENCES letter_documents(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE chatbot_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  message_id VARCHAR(190) NOT NULL UNIQUE,
  phone_hash CHAR(64) NULL,
  event_type VARCHAR(80) NOT NULL,
  menu_choice VARCHAR(80) NULL,
  delivery_status VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE notification_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NULL,
  complaint_id BIGINT UNSIGNED NULL,
  channel ENUM('whatsapp') NOT NULL DEFAULT 'whatsapp',
  template_name VARCHAR(120) NULL,
  status ENUM('tertunda','terkirim','gagal') NOT NULL DEFAULT 'tertunda',
  external_message_id VARCHAR(190) NULL,
  error_code VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notification_application FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE SET NULL,
  CONSTRAINT fk_notification_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  action VARCHAR(120) NOT NULL,
  object_type VARCHAR(80) NOT NULL,
  object_id VARCHAR(80) NULL,
  summary VARCHAR(500) NULL,
  ip_address VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
