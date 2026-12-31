-- Proposed migration only. Review and approve before applying.
-- User references match signed INT users.id. Course and batch references match BIGINT UNSIGNED IDs.
CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  created_by INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  audience_type ENUM('all', 'teachers', 'students', 'course', 'batch') NOT NULL DEFAULT 'all',
  course_id BIGINT UNSIGNED NULL,
  batch_id BIGINT UNSIGNED NULL,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY announcements_status_published (status, published_at),
  KEY announcements_audience_course (course_id, audience_type, status),
  KEY announcements_audience_batch (batch_id, audience_type, status),
  KEY announcements_creator (created_by),
  CONSTRAINT announcements_creator_fk FOREIGN KEY (created_by)
    REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT announcements_course_fk FOREIGN KEY (course_id)
    REFERENCES courses (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT announcements_batch_fk FOREIGN KEY (batch_id)
    REFERENCES batches (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT announcements_audience_columns_valid CHECK (
    (audience_type = 'course' AND course_id IS NOT NULL AND batch_id IS NULL)
    OR (audience_type = 'batch' AND batch_id IS NOT NULL AND course_id IS NULL)
    OR (audience_type IN ('all', 'teachers', 'students') AND course_id IS NULL AND batch_id IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  announcement_id BIGINT UNSIGNED NOT NULL,
  user_id INT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  read_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY notifications_announcement_user (announcement_id, user_id),
  KEY notifications_user_unread_created (user_id, is_read, created_at),
  CONSTRAINT notifications_announcement_fk FOREIGN KEY (announcement_id)
    REFERENCES announcements (id) ON UPDATE RESTRICT ON DELETE CASCADE,
  CONSTRAINT notifications_user_fk FOREIGN KEY (user_id)
    REFERENCES users (id) ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Publishing creates one notification per eligible recipient in the same transaction.
-- Course and batch recipients include assigned teachers and actively enrolled students.
