USE dsa_tracker;

-- ============================================================
-- QUESTIONS TABLE
-- The core table of the entire application
-- ============================================================
CREATE TABLE IF NOT EXISTS questions (
  -- Primary key
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

  -- Which user added this question
  -- FOREIGN KEY links to users table
  -- ON DELETE CASCADE: if user is deleted, their questions are too
  user_id INT UNSIGNED NOT NULL,

  -- --------------------------------------------------------
  -- PROBLEM IDENTIFICATION
  -- --------------------------------------------------------
  title VARCHAR(500) NOT NULL,           -- Problem title
  platform VARCHAR(100) NOT NULL,        -- LeetCode, Codeforces, etc.
  problem_url VARCHAR(1000) DEFAULT NULL, -- Link to the problem

  -- --------------------------------------------------------
  -- CLASSIFICATION
  -- --------------------------------------------------------
  difficulty ENUM('Easy', 'Medium', 'Hard') NOT NULL DEFAULT 'Medium',

  -- Topic: Arrays, Trees, Graphs, etc.
  topic VARCHAR(100) NOT NULL,

  -- Subtopic: Two Pointers, BFS, DFS, etc.
  subtopic VARCHAR(100) DEFAULT NULL,

  -- Tags stored as JSON array: ["dp", "bitmask", "memoization"]
  -- MySQL 5.7+ supports JSON column type
  tags JSON DEFAULT NULL,

  -- --------------------------------------------------------
  -- STATUS TRACKING
  -- --------------------------------------------------------
  status ENUM('Todo', 'Attempted', 'Solved', 'Revising') 
    NOT NULL DEFAULT 'Todo',

  -- --------------------------------------------------------
  -- PERFORMANCE TRACKING
  -- --------------------------------------------------------
  -- How long the user took to solve (in minutes)
  time_taken_minutes INT UNSIGNED DEFAULT NULL,

  -- Number of attempts before solving
  attempts INT UNSIGNED DEFAULT 0,

  -- User's confidence level (1=low, 5=high)
  confidence_level TINYINT UNSIGNED DEFAULT NULL
    CHECK (confidence_level BETWEEN 1 AND 5),

  -- --------------------------------------------------------
  -- DATES
  -- --------------------------------------------------------
  date_solved DATE DEFAULT NULL,         -- When it was solved
  date_attempted DATE DEFAULT NULL,      -- When first attempted

  -- --------------------------------------------------------
  -- REVISION SYSTEM
  -- Spaced repetition: 1 day, 7 days, 30 days
  -- --------------------------------------------------------
  revision_count INT UNSIGNED DEFAULT 0, -- How many times revised
  next_revision_date DATE DEFAULT NULL,  -- When to revise next
  last_revised_date DATE DEFAULT NULL,   -- When last revised

  -- --------------------------------------------------------
  -- NOTES & LEARNING
  -- --------------------------------------------------------
  -- User's approach/solution notes
  notes TEXT DEFAULT NULL,

  -- Key learning from this problem
  key_learning TEXT DEFAULT NULL,

  -- Companies that asked this problem
  companies JSON DEFAULT NULL,           -- ["Google", "Amazon"]

  -- --------------------------------------------------------
  -- METADATA
  -- --------------------------------------------------------
  is_starred BOOLEAN DEFAULT FALSE,      -- Bookmarked/important
  is_deleted BOOLEAN DEFAULT FALSE,      -- Soft delete flag

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  -- Foreign key constraint
  CONSTRAINT fk_questions_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
);

-- ============================================================
-- INDEXES FOR QUESTIONS TABLE
-- Add indexes on columns we search/filter by frequently
-- ============================================================

-- Most queries filter by user_id first
CREATE INDEX idx_questions_user_id 
  ON questions(user_id);

-- Filter by status
CREATE INDEX idx_questions_status 
  ON questions(user_id, status);

-- Filter by difficulty
CREATE INDEX idx_questions_difficulty 
  ON questions(user_id, difficulty);

-- Filter by topic
CREATE INDEX idx_questions_topic 
  ON questions(user_id, topic);

-- Filter by platform
CREATE INDEX idx_questions_platform 
  ON questions(user_id, platform);

-- Revision queries — find questions due for revision
CREATE INDEX idx_questions_revision_date 
  ON questions(user_id, next_revision_date);

-- Search by title (prefix search)
CREATE INDEX idx_questions_title 
  ON questions(title(100));

-- Date solved — for streak calculation
CREATE INDEX idx_questions_date_solved 
  ON questions(user_id, date_solved);

-- Soft delete — we always filter out deleted questions
CREATE INDEX idx_questions_is_deleted 
  ON questions(user_id, is_deleted);

-- ============================================================
-- REVISION HISTORY TABLE
-- Tracks every time a user marks a question as revised
-- Useful for analytics and streak calculations
-- ============================================================
CREATE TABLE IF NOT EXISTS revision_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  question_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  revised_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  notes TEXT DEFAULT NULL,              -- Notes from this revision session
  confidence_after TINYINT UNSIGNED DEFAULT NULL
    CHECK (confidence_after BETWEEN 1 AND 5),

  CONSTRAINT fk_revision_question
    FOREIGN KEY (question_id) REFERENCES questions(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_revision_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
);

CREATE INDEX idx_revision_history_user 
  ON revision_history(user_id, revised_at);

CREATE INDEX idx_revision_history_question 
  ON revision_history(question_id);

-- ============================================================
-- VERIFY TABLES
-- ============================================================
SHOW TABLES;
