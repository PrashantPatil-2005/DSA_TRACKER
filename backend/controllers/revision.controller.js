const db = require('../config/db');
const { sendSuccess, sendError } = require('../utils/response.helper');
const logger = require('../utils/logger');

const getNextRevisionDate = (revisionCount) => {
  const schedule = [1, 7, 30];

  if (revisionCount < schedule.length) {
    const nextDate = new Date();
    nextDate.setHours(0, 0, 0, 0);
    nextDate.setDate(nextDate.getDate() + schedule[revisionCount]);
    return nextDate.toISOString().split('T')[0];
  }

  return null;
};

const getRevisionDue = async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, title, platform, difficulty, topic, status, next_revision_date, revision_count, date_solved, confidence_level, problem_url
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND next_revision_date IS NOT NULL
         AND next_revision_date <= CURDATE()
         AND status IN ('Solved', 'Revising')
       ORDER BY next_revision_date ASC
       LIMIT 20`,
      [req.user.userId]
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return sendSuccess(res, 'Revision due retrieved.', {
      due: rows.map((row) => ({
        id: row.id,
        title: row.title,
        platform: row.platform,
        difficulty: row.difficulty,
        topic: row.topic,
        status: row.status,
        nextRevisionDate: row.next_revision_date,
        revisionCount: row.revision_count,
        dateSolved: row.date_solved,
        confidenceLevel: row.confidence_level,
        problemUrl: row.problem_url,
        daysOverdue: Math.max(0, Math.floor((today - new Date(`${row.next_revision_date}T00:00:00`)) / 86400000)),
      })),
      count: rows.length,
    });
  } catch (error) {
    logger.error('Get revision due error', error);
    next(error);
  }
};

const markRevisionComplete = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const questionId = req.params.id;

    const [rows] = await db.execute(
      `SELECT id, revision_count
       FROM questions
       WHERE id = ? AND user_id = ? AND is_deleted = FALSE`,
      [questionId, userId]
    );

    if (rows.length === 0) {
      return sendError(res, 'Question not found.', 404);
    }

    const currentRevisionCount = rows[0].revision_count || 0;
    const newRevisionCount = currentRevisionCount + 1;
    const nextRevisionDate = getNextRevisionDate(currentRevisionCount);
    const today = new Date().toISOString().split('T')[0];

    await db.execute(
      `UPDATE questions
       SET revision_count = ?,
           last_revised_date = ?,
           next_revision_date = ?,
           status = 'Solved',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [newRevisionCount, today, nextRevisionDate, questionId, userId]
    );

    await db.execute(
      `INSERT INTO revision_history (question_id, user_id, revised_at)
       VALUES (?, ?, NOW())`,
      [questionId, userId]
    );

    logger.success(`Revision marked complete: question ${questionId} by user ${userId}`);

    return sendSuccess(res, 'Revision marked complete!', {
      revisionCount: newRevisionCount,
      nextRevisionDate,
    });
  } catch (error) {
    logger.error('Mark revision complete error', error);
    next(error);
  }
};

module.exports = {
  getRevisionDue,
  markRevisionComplete,
};