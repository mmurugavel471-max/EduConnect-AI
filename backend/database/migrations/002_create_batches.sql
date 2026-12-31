-- Proposed migration only. Apply 001_create_courses.sql first after review.
CREATE TABLE IF NOT EXISTS batches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  code VARCHAR(50) NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  teacher_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  class_days VARCHAR(100) NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  capacity INT UNSIGNED NOT NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY batches_code_unique (code),
  KEY batches_course_status (course_id, status),
  KEY batches_teacher_status (teacher_id, status),
  KEY batches_dates (start_date, end_date),
  CONSTRAINT batches_capacity_positive CHECK (capacity > 0),
  CONSTRAINT batches_dates_valid CHECK (end_date > start_date),
  CONSTRAINT batches_times_valid CHECK (end_time > start_time),
  CONSTRAINT batches_course_fk FOREIGN KEY (course_id) REFERENCES courses (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT batches_teacher_fk FOREIGN KEY (teacher_id) REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
