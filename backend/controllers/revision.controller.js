// controllers/revision.controller.js
// ============================================================
// Complete revision system logic
//
// Controllers:
// 1. getRevisionDue        — problems due today + overdue
// 2. getUpcoming           — problems due in next 7 days
// 3. markRevisionComplete  — complete one revision
// 4. getRevisionStats      — stats for revision dashboard
// 5. getRevisionHistory    — history of all past revisions
// 6. getRevisionCalendar   — monthly calendar data
// 7. bulkSnooze            — snooze multiple revisions
// 8. markMastered          — mark problem as mastered
// ============================================================

const db     = require('../config/db');
const { sendSuccess, sendError } = require('../utils/response.helper');
const logger = require('../utils/logger');

// ============================================================
// SPACED REPETITION ENGINE
// ============================================================

/**
 * Base intervals in days for each revision number
 * revision_count 0 → first revision after solve
 */
const BASE_INTERVALS = [1, 7, 30];

/**
 * Confidence multipliers
 * Low confidence = shorter interval (review sooner)
 * High confidence = longer interval (review later)
 */
const CONFIDENCE_MULTIPLIERS = {
  1: 0.25,   // Very struggling — review very soon
  2: 0.5,    // Struggling — review sooner
  3: 1.0,    // Okay — normal interval
  4: 1.5,    // Good — review later
  5: 2.0,    // Mastered — review much later
};

/**
 * Calculate next revision date based on
 * revision count and confidence level
 *
 * @param {number} revisionCount - How many revisions done so far
 * @param {number} confidenceLevel - 1-5 (null = 3 default)
 * @returns {{ date: string|null, intervalDays: number|null }}
 */
const calculateNextRevision = (revisionCount, confidenceLevel = 3) => {
  // After 3 revisions with good confidence → mastered
  if (revisionCount >= 3 && confidenceLevel >= 4) {
    return { date: null, intervalDays: null }; // mastered
  }

  // Get base interval for this revision number
  // If beyond defined intervals, use the last one
  const baseIntervalIdx = Math.min(revisionCount, BASE_INTERVALS.length - 1);
  const baseInterval    = BASE_INTERVALS[baseIntervalIdx];

  // Apply confidence multiplier
  const multiplier    = CONFIDENCE_MULTIPLIERS[confidenceLevel] || 1.0;
  const intervalDays  = Math.max(1, Math.round(baseInterval * multiplier));

  // Calculate the date
  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + intervalDays);

  return {
    date:         nextDate.toISOString().split('T')[0],
    intervalDays,
  };
};

// ============================================================
// CONTROLLER 1: GET REVISION DUE (Due + Overdue)
// GET /api/revision/due
// ============================================================
const getRevisionDue = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const today  = new Date().toISOString().split('T')[0];

    // ── Problems due TODAY ──────────────────────────────────
    const [dueToday] = await db.execute(
      `SELECT
        q.id, q.title, q.platform, q.difficulty,
        q.topic, q.subtopic, q.status,
        q.next_revision_date, q.revision_count,
        q.confidence_level, q.problem_url,
        q.notes, q.date_solved,
        q.revision_interval_days,
        DATEDIFF(CURDATE(), q.next_revision_date) AS days_overdue
       FROM questions q
       WHERE q.user_id = ?
         AND q.is_deleted = FALSE
         AND q.next_revision_date = CURDATE()
         AND q.status IN ('Solved', 'Revising')
         AND q.mastered_at IS NULL
       ORDER BY q.confidence_level ASC, q.topic ASC`,
      [userId]
    );

    // ── OVERDUE problems ────────────────────────────────────
    const [overdue] = await db.execute(
      `SELECT
        q.id, q.title, q.platform, q.difficulty,
        q.topic, q.subtopic, q.status,
        q.next_revision_date, q.revision_count,
        q.confidence_level, q.problem_url,
        q.notes, q.date_solved,
        q.revision_interval_days,
        DATEDIFF(CURDATE(), q.next_revision_date) AS days_overdue
       FROM questions q
       WHERE q.user_id = ?
         AND q.is_deleted = FALSE
         AND q.next_revision_date < CURDATE()
         AND q.status IN ('Solved', 'Revising')
         AND q.mastered_at IS NULL
       ORDER BY q.next_revision_date ASC`,
      [userId]
    );

    // ── Already revised TODAY ───────────────────────────────
    const [doneToday] = await db.execute(
      `SELECT
        q.id, q.title, q.platform, q.difficulty, q.topic,
        rh.revised_at, rh.confidence_after, rh.notes AS revision_notes
       FROM revision_history rh
       JOIN questions q ON q.id = rh.question_id
       WHERE rh.user_id = ?
         AND DATE(rh.revised_at) = CURDATE()
       ORDER BY rh.revised_at DESC`,
      [userId]
    );

    const formatRevItem = (row) => ({
      id:               row.id,
      title:            row.title,
      platform:         row.platform,
      difficulty:       row.difficulty,
      topic:            row.topic,
      subtopic:         row.subtopic || null,
      status:           row.status,
      nextRevisionDate: row.next_revision_date,
      revisionCount:    row.revision_count || 0,
      confidenceLevel:  row.confidence_level || null,
      problemUrl:       row.problem_url || null,
      notes:            row.notes || null,
      dateSolved:       row.date_solved || null,
      daysOverdue:      parseInt(row.days_overdue) || 0,
      intervalDays:     row.revision_interval_days || null,
    });

    return sendSuccess(res, 'Revision due retrieved.', {
      dueToday:   dueToday.map(formatRevItem),
      overdue:    overdue.map(formatRevItem),
      doneToday:  doneToday,
      counts: {
        dueToday:  dueToday.length,
        overdue:   overdue.length,
        doneToday: doneToday.length,
        total:     dueToday.length + overdue.length,
      },
    });

  } catch (error) {
    logger.error('Get revision due error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 2: GET UPCOMING REVISIONS
// GET /api/revision/upcoming
// Next 7 days preview
// ============================================================
const getUpcoming = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const days   = Math.min(parseInt(req.query.days) || 7, 30);

    const [rows] = await db.execute(
      `SELECT
        q.id, q.title, q.platform, q.difficulty,
        q.topic, q.next_revision_date, q.revision_count,
        q.confidence_level,
        DATEDIFF(q.next_revision_date, CURDATE()) AS days_until
       FROM questions q
       WHERE q.user_id = ?
         AND q.is_deleted = FALSE
         AND q.next_revision_date > CURDATE()
         AND q.next_revision_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
         AND q.status IN ('Solved', 'Revising')
         AND q.mastered_at IS NULL
       ORDER BY q.next_revision_date ASC`,
      [userId, days]
    );

    // Group by date for calendar view
    const byDate = {};
    rows.forEach(row => {
      const dateKey = new Date(row.next_revision_date)
        .toISOString().split('T')[0];
      if (!byDate[dateKey]) byDate[dateKey] = [];
      byDate[dateKey].push({
        id:               row.id,
        title:            row.title,
        platform:         row.platform,
        difficulty:       row.difficulty,
        topic:            row.topic,
        revisionCount:    row.revision_count,
        confidenceLevel:  row.confidence_level,
        daysUntil:        parseInt(row.days_until),
      });
    });

    return sendSuccess(res, 'Upcoming revisions retrieved.', {
      upcoming: rows,
      byDate,
      totalUpcoming: rows.length,
    });

  } catch (error) {
    logger.error('Get upcoming error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 3: MARK REVISION COMPLETE
// PUT /api/revision/:id/complete
// ============================================================
const markRevisionComplete = async (req, res, next) => {
  try {
    const userId     = req.user.userId;
    const questionId = parseInt(req.params.id);
    const {
      confidenceLevel = 3,
      notes           = null,
      timeSpentMinutes = null,
    } = req.body;

    // ── Validate confidence 1-5 ─────────────────────────────
    const conf = Math.min(Math.max(parseInt(confidenceLevel) || 3, 1), 5);

    // ── Fetch current question ──────────────────────────────
    const [rows] = await db.execute(
      `SELECT id, title, revision_count, confidence_level,
              next_revision_date, revision_interval_days, status
       FROM questions
       WHERE id = ? AND user_id = ? AND is_deleted = FALSE`,
      [questionId, userId]
    );

    if (rows.length === 0) {
      return sendError(res, 'Question not found.', 404);
    }

    const q               = rows[0];
    const oldRevCount     = q.revision_count || 0;
    const oldIntervalDays = q.revision_interval_days || null;
    const newRevCount     = oldRevCount + 1;
    const today           = new Date().toISOString().split('T')[0];

    // ── Calculate next revision using spaced repetition ─────
    const { date: nextRevDate, intervalDays: newInterval } =
      calculateNextRevision(newRevCount, conf);

    // ── Check if mastered ───────────────────────────────────
    const isMastered = nextRevDate === null;
    const masteredAt = isMastered ? today : null;

    // ── Update question ─────────────────────────────────────
    await db.execute(
      `UPDATE questions SET
        revision_count         = ?,
        last_revised_date      = ?,
        next_revision_date     = ?,
        revision_interval_days = ?,
        confidence_level       = ?,
        status                 = ?,
        mastered_at            = COALESCE(mastered_at, ?),
        updated_at             = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [
        newRevCount,
        today,
        nextRevDate,
        newInterval,
        conf,
        isMastered ? 'Solved' : 'Revising',
        masteredAt,
        questionId,
        userId,
      ]
    );

    // ── Log revision history ────────────────────────────────
    await db.execute(
      `INSERT INTO revision_history
        (question_id, user_id, confidence_after,
         time_spent_minutes, notes,
         interval_days_before, interval_days_after)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        questionId, userId, conf,
        timeSpentMinutes, notes,
        oldIntervalDays, newInterval,
      ]
    );

    logger.success(
      `Revision complete: Q${questionId} user${userId} ` +
      `rev#${newRevCount} conf:${conf} next:${nextRevDate || 'mastered'}`
    );

    return sendSuccess(res, isMastered
      ? '🎉 Problem mastered! No more revisions needed.'
      : `✅ Revision complete! Next revision in ${newInterval} day${newInterval !== 1 ? 's' : ''}.`,
      {
        revisionCount:    newRevCount,
        nextRevisionDate: nextRevDate,
        intervalDays:     newInterval,
        confidenceLevel:  conf,
        isMastered,
        masteredAt,
      }
    );

  } catch (error) {
    logger.error('Mark revision complete error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 4: REVISION STATS
// GET /api/revision/stats
// ============================================================
const getRevisionStats = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    // ── Overall revision counts ─────────────────────────────
    const [overallRows] = await db.execute(
      `SELECT
        COUNT(*) AS total_revisions,
        COUNT(DISTINCT question_id) AS unique_problems_revised,
        ROUND(AVG(confidence_after), 2) AS avg_confidence,
        ROUND(AVG(time_spent_minutes), 1) AS avg_time_spent,
        COUNT(DISTINCT DATE(revised_at)) AS revision_days
       FROM revision_history
       WHERE user_id = ?`,
      [userId]
    );

    // ── Revisions this week ─────────────────────────────────
    const [weekRows] = await db.execute(
      `SELECT COUNT(*) AS this_week
       FROM revision_history
       WHERE user_id = ?
         AND revised_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
      [userId]
    );

    // ── Revisions today ─────────────────────────────────────
    const [todayRows] = await db.execute(
      `SELECT COUNT(*) AS today
       FROM revision_history
       WHERE user_id = ? AND DATE(revised_at) = CURDATE()`,
      [userId]
    );

    // ── Mastered problems ───────────────────────────────────
    const [masteredRows] = await db.execute(
      `SELECT COUNT(*) AS mastered
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE AND mastered_at IS NOT NULL`,
      [userId]
    );

    // ── Pending revisions breakdown ─────────────────────────
    const [pendingRows] = await db.execute(
      `SELECT
        COUNT(CASE WHEN next_revision_date = CURDATE()  THEN 1 END) AS due_today,
        COUNT(CASE WHEN next_revision_date < CURDATE()  THEN 1 END) AS overdue,
        COUNT(CASE WHEN next_revision_date > CURDATE()
                    AND next_revision_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
                   THEN 1 END) AS upcoming_week
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND next_revision_date IS NOT NULL
         AND mastered_at IS NULL`,
      [userId]
    );

    // ── Revision streak ─────────────────────────────────────
    // Count consecutive days with at least one revision
    const [streakRows] = await db.execute(
      `SELECT DATE(revised_at) AS rev_date
       FROM revision_history
       WHERE user_id = ?
       GROUP BY DATE(revised_at)
       ORDER BY rev_date DESC`,
      [userId]
    );

    let revisionStreak = 0;
    const today = new Date();
    for (let i = 0; i < streakRows.length; i++) {
      const expected = new Date(today);
      expected.setDate(today.getDate() - i);
      const expStr = expected.toISOString().split('T')[0];
      const rowStr = new Date(streakRows[i].rev_date)
        .toISOString().split('T')[0];
      if (expStr === rowStr) {
        revisionStreak++;
      } else {
        break;
      }
    }

    // ── Completion rate (done today / due today) ────────────
    const dueToday  = parseInt(pendingRows[0].due_today)  || 0;
    const doneToday = parseInt(todayRows[0].today)        || 0;
    const completionRate = dueToday > 0
      ? Math.round((doneToday / (dueToday + doneToday)) * 100)
      : doneToday > 0 ? 100 : 0;

    // ── Confidence distribution ─────────────────────────────
    const [confRows] = await db.execute(
      `SELECT confidence_after, COUNT(*) AS count
       FROM revision_history
       WHERE user_id = ? AND confidence_after IS NOT NULL
       GROUP BY confidence_after
       ORDER BY confidence_after`,
      [userId]
    );

    const overall = overallRows[0];

    return sendSuccess(res, 'Revision stats retrieved.', {
      totalRevisions:       parseInt(overall.total_revisions)       || 0,
      uniqueProblemsRevised:parseInt(overall.unique_problems_revised)|| 0,
      avgConfidence:        parseFloat(overall.avg_confidence)      || 0,
      avgTimeSpent:         parseFloat(overall.avg_time_spent)      || 0,
      revisionDays:         parseInt(overall.revision_days)         || 0,
      revisionsThisWeek:    parseInt(weekRows[0].this_week)         || 0,
      revisionsToday:       parseInt(todayRows[0].today)            || 0,
      masteredCount:        parseInt(masteredRows[0].mastered)      || 0,
      revisionStreak,
      completionRate,
      pending: {
        dueToday:     parseInt(pendingRows[0].due_today)      || 0,
        overdue:      parseInt(pendingRows[0].overdue)         || 0,
        upcomingWeek: parseInt(pendingRows[0].upcoming_week)  || 0,
      },
      confidenceDistribution: confRows,
    });

  } catch (error) {
    logger.error('Get revision stats error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 5: REVISION HISTORY
// GET /api/revision/history
// ============================================================
const getRevisionHistory = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const limit  = Math.min(parseInt(req.query.limit) || 30, 100);
    const page   = Math.max(parseInt(req.query.page)  || 1, 1);
    const offset = (page - 1) * limit;

    const [rows] = await db.execute(
      `SELECT
        rh.id, rh.revised_at, rh.confidence_after,
        rh.time_spent_minutes, rh.notes,
        rh.interval_days_before, rh.interval_days_after,
        q.id AS question_id, q.title, q.platform,
        q.difficulty, q.topic, q.problem_url
       FROM revision_history rh
       JOIN questions q ON q.id = rh.question_id
       WHERE rh.user_id = ?
       ORDER BY rh.revised_at DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset]
    );

    const [countRows] = await db.execute(
      `SELECT COUNT(*) AS total FROM revision_history WHERE user_id = ?`,
      [userId]
    );

    return sendSuccess(res, 'Revision history retrieved.', {
      history: rows,
      pagination: {
        total:      parseInt(countRows[0].total),
        page,
        limit,
        totalPages: Math.ceil(countRows[0].total / limit),
      },
    });

  } catch (error) {
    logger.error('Get revision history error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 6: REVISION CALENDAR
// GET /api/revision/calendar
// Returns a heatmap-style map of revision activity
// ============================================================
const getRevisionCalendar = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    // Past 90 days of revision activity
    const [doneRows] = await db.execute(
      `SELECT
        DATE(revised_at) AS rev_date,
        COUNT(*) AS count
       FROM revision_history
       WHERE user_id = ?
         AND revised_at >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
       GROUP BY DATE(revised_at)
       ORDER BY rev_date ASC`,
      [userId]
    );

    // Future 30 days of scheduled revisions
    const [scheduledRows] = await db.execute(
      `SELECT
        next_revision_date AS rev_date,
        COUNT(*) AS count
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND next_revision_date IS NOT NULL
         AND next_revision_date > CURDATE()
         AND next_revision_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
         AND mastered_at IS NULL
       GROUP BY next_revision_date
       ORDER BY next_revision_date ASC`,
      [userId]
    );

    // Build maps
    const done = {};
    doneRows.forEach(r => {
      const key = new Date(r.rev_date).toISOString().split('T')[0];
      done[key] = parseInt(r.count);
    });

    const scheduled = {};
    scheduledRows.forEach(r => {
      const key = new Date(r.rev_date).toISOString().split('T')[0];
      scheduled[key] = parseInt(r.count);
    });

    return sendSuccess(res, 'Revision calendar retrieved.', {
      done,
      scheduled,
    });

  } catch (error) {
    logger.error('Get revision calendar error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 7: BULK SNOOZE
// POST /api/revision/snooze
// Snooze multiple overdue problems by N days
// ============================================================
const bulkSnooze = async (req, res, next) => {
  try {
    const userId    = req.user.userId;
    const { questionIds, snoozeDays = 1 } = req.body;

    if (!Array.isArray(questionIds) || questionIds.length === 0) {
      return sendError(res, 'questionIds array is required.', 400);
    }

    const safeDays = Math.min(Math.max(parseInt(snoozeDays) || 1, 1), 30);

    // Validate all IDs belong to user
    const placeholders = questionIds.map(() => '?').join(',');
    const [owned] = await db.execute(
      `SELECT id FROM questions
       WHERE id IN (${placeholders}) AND user_id = ? AND is_deleted = FALSE`,
      [...questionIds, userId]
    );

    if (owned.length !== questionIds.length) {
      return sendError(res, 'Some question IDs are invalid.', 400);
    }

    // Update next_revision_date to today + snoozeDays
    await db.execute(
      `UPDATE questions
       SET next_revision_date = DATE_ADD(CURDATE(), INTERVAL ? DAY),
           updated_at = CURRENT_TIMESTAMP
       WHERE id IN (${placeholders}) AND user_id = ?`,
      [safeDays, ...questionIds, userId]
    );

    logger.info(
      `Bulk snoozed ${questionIds.length} questions by ${safeDays}d for user ${userId}`
    );

    return sendSuccess(
      res,
      `${questionIds.length} revision${questionIds.length !== 1 ? 's' : ''} snoozed by ${safeDays} day${safeDays !== 1 ? 's' : ''}.`,
      { snoozed: questionIds.length, newDate: null }
    );

  } catch (error) {
    logger.error('Bulk snooze error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 8: MARK MASTERED
// PATCH /api/revision/:id/mastered
// ============================================================
const markMastered = async (req, res, next) => {
  try {
    const userId     = req.user.userId;
    const questionId = parseInt(req.params.id);
    const today      = new Date().toISOString().split('T')[0];

    const [rows] = await db.execute(
      `SELECT id FROM questions
       WHERE id = ? AND user_id = ? AND is_deleted = FALSE`,
      [questionId, userId]
    );

    if (rows.length === 0) {
      return sendError(res, 'Question not found.', 404);
    }

    await db.execute(
      `UPDATE questions SET
        mastered_at        = ?,
        next_revision_date = NULL,
        status             = 'Solved',
        updated_at         = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [today, questionId, userId]
    );

    return sendSuccess(res, '🏆 Problem marked as mastered!', {
      masteredAt: today,
    });

  } catch (error) {
    logger.error('Mark mastered error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 9: UNSCHEDULE REVISION
// DELETE /api/revision/:id/schedule
// Remove revision scheduling for a problem
// ============================================================
const unscheduleRevision = async (req, res, next) => {
  try {
    const userId     = req.user.userId;
    const questionId = parseInt(req.params.id);

    await db.execute(
      `UPDATE questions SET
        next_revision_date     = NULL,
        revision_interval_days = NULL,
        updated_at             = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ? AND is_deleted = FALSE`,
      [questionId, userId]
    );

    return sendSuccess(res, 'Revision schedule removed.');

  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRevisionDue,
  getUpcoming,
  markRevisionComplete,
  getRevisionStats,
  getRevisionHistory,
  getRevisionCalendar,
  bulkSnooze,
  markMastered,
  unscheduleRevision,
};