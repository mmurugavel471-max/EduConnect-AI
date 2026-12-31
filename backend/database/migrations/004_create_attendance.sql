CREATE TABLE IF NOT EXISTS attendance_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id BIGINT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  topic VARCHAR(255) NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY attendance_sessions_batch_date (batch_id, attendance_date),
  KEY attendance_sessions_created_by (created_by),
  CONSTRAINT attendance_sessions_batch_fk
    FOREIGN KEY (batch_id) REFERENCES batches (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT attendance_sessions_created_by_fk
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  student_id INT NOT NULL,
  status ENUM('present', 'absent', 'late', 'excused') NOT NULL,
  remarks VARCHAR(500) NULL,
  marked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY attendance_records_session_student (session_id, student_id),
  KEY attendance_records_student_status (student_id, status),
  KEY attendance_records_status (status),
  CONSTRAINT attendance_records_session_fk
    FOREIGN KEY (session_id) REFERENCES attendance_sessions (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT attendance_records_student_fk
    FOREIGN KEY (student_id) REFERENCES users (id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

DELIMITER $$

CREATE TRIGGER attendance_records_enrollment_before_insert
BEFORE INSERT ON attendance_records
FOR EACH ROW
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM attendance_sessions s
    INNER JOIN enrollments e
      ON e.batch_id = s.batch_id
     AND e.student_id = NEW.student_id
    INNER JOIN users u
      ON u.id = NEW.student_id
     AND LOWER(u.role) = 'student'
    WHERE s.id = NEW.session_id
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Attendance requires a student enrolled in the session batch';
  END IF;
END$$

CREATE TRIGGER attendance_records_enrollment_before_update
BEFORE UPDATE ON attendance_records
FOR EACH ROW
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM attendance_sessions s
    INNER JOIN enrollments e
      ON e.batch_id = s.batch_id
     AND e.student_id = NEW.student_id
    INNER JOIN users u
      ON u.id = NEW.student_id
     AND LOWER(u.role) = 'student'
    WHERE s.id = NEW.session_id
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Attendance requires a student enrolled in the session batch';
  END IF;
END$$

DELIMITER ;
