USE dsa_tracker;

-- Ignore errors if columns already exist by using a script without IF NOT EXISTS
ALTER TABLE questions
  ADD COLUMN revision_interval_days INT DEFAULT NULL COMMENT 'Current interval in days for next revision',
  ADD COLUMN mastered_at DATE DEFAULT NULL COMMENT 'Date when problem was marked as mastered';

ALTER TABLE revision_history
  ADD COLUMN time_spent_minutes INT DEFAULT NULL,
  ADD COLUMN notes TEXT DEFAULT NULL,
  ADD COLUMN interval_days_before INT DEFAULT NULL COMMENT 'What was the interval before this revision',
  ADD COLUMN interval_days_after INT DEFAULT NULL COMMENT 'What is the interval after this revision';

CREATE TABLE IF NOT EXISTS revision_sessions (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  started_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ended_at      TIMESTAMP DEFAULT NULL,
  problems_due  INT DEFAULT 0,
  problems_done INT DEFAULT 0,
  avg_confidence DECIMAL(3,2) DEFAULT NULL,

  CONSTRAINT fk_rev_session_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_rev_sessions_user
  ON revision_sessions(user_id, started_at);
