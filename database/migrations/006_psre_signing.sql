-- Persiapan integrasi TTE PSrE.
ALTER TABLE signing_requests
  ADD COLUMN mode ENUM('mock','sandbox','production') NOT NULL DEFAULT 'mock' AFTER provider,
  ADD COLUMN unsigned_stored_name VARCHAR(255) NULL,
  ADD COLUMN unsigned_sha256 CHAR(64) NULL,
  ADD COLUMN signed_stored_name VARCHAR(255) NULL,
  ADD COLUMN signed_sha256 CHAR(64) NULL,
  ADD COLUMN signing_url TEXT NULL,
  ADD COLUMN expires_at DATETIME NULL,
  ADD COLUMN certificate_subject VARCHAR(500) NULL,
  ADD COLUMN certificate_serial VARCHAR(190) NULL,
  ADD COLUMN signed_at DATETIME NULL,
  ADD COLUMN failure_reason TEXT NULL,
  ADD COLUMN provider_payload JSON NULL,
  ADD INDEX idx_signing_status (status, requested_at);

ALTER TABLE officials
  ADD COLUMN certificate_email VARCHAR(190) NULL,
  ADD COLUMN certificate_status ENUM('belum','proses','aktif','kedaluwarsa','dicabut') NOT NULL DEFAULT 'belum';
