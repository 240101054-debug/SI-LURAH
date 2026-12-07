-- QR persetujuan pejabat. QR hanya membuka halaman; pejabat tetap wajib login
-- dengan akun yang terhubung dan mengautentikasi TTE sendiri melalui PSrE.
CREATE TABLE approval_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  official_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  status ENUM('menunggu','disetujui','perlu_perbaikan','ditolak','kedaluwarsa') NOT NULL DEFAULT 'menunggu',
  note TEXT NULL,
  created_by BIGINT UNSIGNED NULL,
  decided_by BIGINT UNSIGNED NULL,
  expires_at DATETIME NOT NULL,
  decided_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_approval_application (application_id, status),
  INDEX idx_approval_official (official_id, status),
  CONSTRAINT fk_approval_application FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_approval_official FOREIGN KEY (official_id) REFERENCES officials(id),
  CONSTRAINT fk_approval_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_approval_decider FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
