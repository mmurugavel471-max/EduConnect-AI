-- Proposed migration only. Review and apply manually after approval.
CREATE TABLE IF NOT EXISTS courses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  code VARCHAR(50) NOT NULL,
  description TEXT NOT NULL,
  duration VARCHAR(100) NOT NULL,
  fee DECIMAL(10, 2) NOT NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY courses_code_unique (code),
  KEY courses_status_created_at (status, created_at),
  CONSTRAINT courses_fee_nonnegative CHECK (fee >= 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
