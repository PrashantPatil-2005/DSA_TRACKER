// controllers/export.controller.js
// ============================================================
// Export user data in multiple formats
// ============================================================

const db     = require('../config/db');
const logger = require('../utils/logger');

/**
 * GET /api/export/json
 * Export all user data as JSON
 */
const exportJSON = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [questions] = await db.execute(
      `SELECT
        id, title, platform, problem_url, difficulty,
        topic, subtopic, tags, status,
        time_taken_minutes, attempts, confidence_level,
        date_solved, date_attempted, revision_count,
        next_revision_date, last_revised_date,
        notes, key_learning, companies,
        is_starred, mastered_at, created_at
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       ORDER BY created_at DESC`,
      [userId]
    );

    const [user] = await db.execute(
      `SELECT full_name, email, username,
              current_streak, longest_streak, created_at
       FROM users WHERE id = ?`,
      [userId]
    );

    const exportData = {
      exportedAt:    new Date().toISOString(),
      exportVersion: '1.0',
      user:          user[0],
      questions:     questions.map(q => ({
        ...q,
        tags:      q.tags      ? JSON.parse(q.tags)      : [],
        companies: q.companies ? JSON.parse(q.companies) : [],
      })),
      totalQuestions: questions.length,
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dsa-tracker-export-${DateStr()}.json"`
    );
    res.json(exportData);

    logger.info(`JSON export: user ${userId}, ${questions.length} questions`);

  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/export/csv
 * Export questions as CSV
 */
const exportCSV = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [questions] = await db.execute(
      `SELECT
        title, platform, problem_url, difficulty, topic, subtopic,
        status, time_taken_minutes, confidence_level,
        date_solved, revision_count, notes, key_learning,
        is_starred, created_at
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       ORDER BY created_at DESC`,
      [userId]
    );

    const headers = [
      'Title', 'Platform', 'URL', 'Difficulty', 'Topic', 'Subtopic',
      'Status', 'Time (min)', 'Confidence', 'Date Solved',
      'Revision Count', 'Notes', 'Key Learning',
      'Starred', 'Added On',
    ];

    const rows = questions.map(q => [
      cell(q.title),
      cell(q.platform),
      cell(q.problem_url),
      cell(q.difficulty),
      cell(q.topic),
      cell(q.subtopic),
      cell(q.status),
      cell(q.time_taken_minutes),
      cell(q.confidence_level),
      cell(q.date_solved ? new Date(q.date_solved).toISOString().split('T')[0] : ''),
      cell(q.revision_count),
      cell(q.notes),
      cell(q.key_learning),
      cell(q.is_starred ? 'Yes' : 'No'),
      cell(new Date(q.created_at).toISOString().split('T')[0]),
    ]);

    const csv = [headers, ...rows]
      .map(row => row.join(','))
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dsa-tracker-${DateStr()}.csv"`
    );
    res.send('\uFEFF' + csv);  // BOM for Excel compatibility

    logger.info(`CSV export: user ${userId}, ${questions.length} questions`);

  } catch (error) {
    next(error);
  }
};

// Wrap CSV cell value
const cell = (val) => {
  if (val == null) return '""';
  const str = String(val)
    .replace(/"/g, '""')
    .replace(/\n/g, ' ');
  return `"${str}"`;
};

const DateStr = () => new Date().toISOString().split('T')[0];

module.exports = { exportJSON, exportCSV };
