-- Proposed migration only. Review and approve before applying.
-- Requires the existing users, batches, and enrollments tables.
CREATE TABLE IF NOT EXISTS assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id BIGINT UNSIGNED NOT NULL,
  teacher_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  instructions TEXT NULL,
  attachment_path VARCHAR(500) NULL,
  due_date DATETIME NOT NULL,
  total_marks DECIMAL(8,2) UNSIGNED NOT NULL,
  status ENUM('draft', 'published', 'closed') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY assignments_batch_status_due (batch_id, status, due_date),
  KEY assignments_teacher (teacher_id),
  KEY assignments_due_status (due_date, status),
  CONSTRAINT assignments_batch_fk FOREIGN KEY (batch_id) REFERENCES batches (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT assignments_teacher_fk FOREIGN KEY (teacher_id) REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT assignments_marks_nonnegative CHECK (total_marks >= 0)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assignment_submissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  assignment_id BIGINT UNSIGNED NOT NULL,
  student_id INT NOT NULL,
  submission_text TEXT NULL,
  attachment_path VARCHAR(500) NULL,
  submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  marks_obtained DECIMAL(8,2) UNSIGNED NULL,
  teacher_feedback TEXT NULL,
  status ENUM('submitted', 'late', 'reviewed') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY assignment_submissions_one_per_student (assignment_id, student_id),
  KEY assignment_submissions_student_status (student_id, status),
  KEY assignment_submissions_assignment_status (assignment_id, status),
  CONSTRAINT assignment_submissions_assignment_fk FOREIGN KEY (assignment_id) REFERENCES assignments (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT assignment_submissions_student_fk FOREIGN KEY (student_id) REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT assignment_submissions_marks_nonnegative CHECK (marks_obtained IS NULL OR marks_obtained >= 0)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- The API enforces student role/enrollment and marks_obtained <= assignment.total_marks
-- transactionally. The unique key prevents duplicate submissions; resubmission is not enabled.
