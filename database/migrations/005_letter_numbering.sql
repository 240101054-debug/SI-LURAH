-- Penomoran surat final SIKELURAH.
ALTER TABLE services
  ADD COLUMN letter_code VARCHAR(40) NULL AFTER slug;

CREATE TABLE letter_number_sequences (
  scope_key VARCHAR(120) PRIMARY KEY,
  service_id BIGINT UNSIGNED NOT NULL,
  year INT NOT NULL,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_letter_sequence_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
  CONSTRAINT fk_letter_sequence_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE letter_number_reservations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  service_id BIGINT UNSIGNED NOT NULL,
  scope_key VARCHAR(120) NOT NULL,
  sequence_number INT UNSIGNED NULL,
  letter_number VARCHAR(190) NOT NULL UNIQUE,
  status ENUM('dicadangkan','diterbitkan','dibatalkan') NOT NULL DEFAULT 'dicadangkan',
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT NULL,
  reserved_by BIGINT UNSIGNED NULL,
  reserved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  issued_at DATETIME NULL,
  cancelled_by BIGINT UNSIGNED NULL,
  cancelled_at DATETIME NULL,
  INDEX idx_letter_reservation_application (application_id, status),
  INDEX idx_letter_reservation_scope (scope_key, sequence_number),
  CONSTRAINT fk_letter_reservation_application FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_letter_reservation_service FOREIGN KEY (service_id) REFERENCES services(id),
  CONSTRAINT fk_letter_reservation_user FOREIGN KEY (reserved_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_letter_reservation_canceller FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
