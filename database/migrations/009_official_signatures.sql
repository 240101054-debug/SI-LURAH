-- Tanda tangan QR yang dapat dikelola admin dan dipilih untuk permohonan.
-- QR pada PDF adalah penanda visual/verifikasi; keabsahan final tetap TTE PSrE.
CREATE TABLE official_signatures (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  official_id BIGINT UNSIGNED NOT NULL,
  label VARCHAR(150) NOT NULL,
  signature_type ENUM('qr','qr_dengan_gambar','gambar') NOT NULL DEFAULT 'qr',
  qr_text TEXT NULL,
  image_stored_name VARCHAR(255) NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_signature_official (official_id, is_active, is_default),
  CONSTRAINT fk_signature_official FOREIGN KEY (official_id) REFERENCES officials(id) ON DELETE CASCADE,
  CONSTRAINT fk_signature_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

ALTER TABLE applications
  ADD COLUMN assigned_signature_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_application_signature
    FOREIGN KEY (assigned_signature_id) REFERENCES official_signatures(id) ON DELETE SET NULL;
