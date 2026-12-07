-- Penguji 360Dialog Sandbox tambahan untuk demo tim.
-- Nomor WhatsApp hanya disimpan sebagai hash dan API key sandbox terenkripsi.
CREATE TABLE IF NOT EXISTS sandbox_testers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  phone_hash CHAR(64) NOT NULL,
  api_key_encrypted VARBINARY(512) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sandbox_testers_phone_hash (phone_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
