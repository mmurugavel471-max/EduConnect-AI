CREATE TABLE IF NOT EXISTS enrollments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id INT NOT NULL,
  batch_id BIGINT UNSIGNED NOT NULL,
  enrollment_date DATE NOT NULL DEFAULT (CURRENT_DATE),
  status ENUM('active', 'completed', 'cancelled') NOT NULL DEFAULT 'active',
  active_enrollment_guard TINYINT
    GENERATED ALWAYS AS (CASE WHEN status = 'active' THEN 1 ELSE NULL END) PERSISTENT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY enrollments_one_active_per_student_batch (student_id, batch_id, active_enrollment_guard),
  KEY enrollments_batch_status (batch_id, status),
  KEY enrollments_student_status (student_id, status),
  KEY enrollments_date (enrollment_date),
  CONSTRAINT enrollments_student_fk FOREIGN KEY (student_id)
    REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT enrollments_batch_fk FOREIGN KEY (batch_id)
    REFERENCES batches (id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

DELIMITER $$
CREATE TRIGGER enrollments_student_role_before_insert
BEFORE INSERT ON enrollments
FOR EACH ROW
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users WHERE id = NEW.student_id AND LOWER(role) = 'student'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Enrollment student_id must reference a student user';
  END IF;
END$$

CREATE TRIGGER enrollments_student_role_before_update
BEFORE UPDATE ON enrollments
FOR EACH ROW
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users WHERE id = NEW.student_id AND LOWER(role) = 'student'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Enrollment student_id must reference a student user';
  END IF;
END$$

CREATE TRIGGER users_keep_enrolled_student_role
BEFORE UPDATE ON users
FOR EACH ROW
BEGIN
  IF LOWER(OLD.role) = 'student'
    AND LOWER(NEW.role) <> 'student'
    AND EXISTS (SELECT 1 FROM enrollments WHERE student_id = OLD.id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Users with enrollment history must keep the student role';
  END IF;
END$$
DELIMITER ;
