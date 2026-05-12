const db = require('../config/db');
const { sendSuccess } = require('../utils/response.helper');
const logger = require('../utils/logger');

const toInt = (value) => parseInt(value, 10) || 0;
const toFloat = (value) => parseFloat(value) || 0;

const startOfDay = (date) => {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

const formatDate = (date) => date.toISOString().split('T')[0];

const buildDayRange = (daysBack) => {
  const dates = [];
  const today = startOfDay(new Date());

  for (let offset = daysBack - 1; offset >= 0; offset -= 1) {
    const day = new Date(today);
    day.setDate(day.getDate() - offset);
    dates.push(formatDate(day));
  }

  return dates;
};

const getStats = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [statsRows] = await db.execute(
      `SELECT
        COUNT(*) AS total_questions,
        COUNT(CASE WHEN status = 'Solved' THEN 1 END) AS total_solved,
        COUNT(CASE WHEN status = 'Attempted' THEN 1 END) AS total_attempted,
        COUNT(CASE WHEN status = 'Revising' THEN 1 END) AS total_revising,
        COUNT(CASE WHEN status = 'Todo' THEN 1 END) AS total_todo,
        COUNT(CASE WHEN difficulty = 'Easy' AND status = 'Solved' THEN 1 END) AS easy_solved,
        COUNT(CASE WHEN difficulty = 'Medium' AND status = 'Solved' THEN 1 END) AS medium_solved,
        COUNT(CASE WHEN difficulty = 'Hard' AND status = 'Solved' THEN 1 END) AS hard_solved,
        COUNT(CASE WHEN difficulty = 'Easy' THEN 1 END) AS easy_total,
        COUNT(CASE WHEN difficulty = 'Medium' THEN 1 END) AS medium_total,
        COUNT(CASE WHEN difficulty = 'Hard' THEN 1 END) AS hard_total,
        COUNT(CASE WHEN is_starred = TRUE THEN 1 END) AS total_starred,
        COUNT(CASE WHEN next_revision_date <= CURDATE() AND status = 'Solved' THEN 1 END) AS revision_due,
        ROUND(AVG(CASE WHEN status = 'Solved' AND time_taken_minutes IS NOT NULL THEN time_taken_minutes END), 1) AS avg_time_minutes,
        MIN(CASE WHEN status = 'Solved' AND time_taken_minutes IS NOT NULL THEN time_taken_minutes END) AS fastest_solve,
        COUNT(DISTINCT topic) AS unique_topics,
        COUNT(DISTINCT platform) AS unique_platforms
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE`,
      [userId]
    );

    const [userRows] = await db.execute(
      `SELECT current_streak, longest_streak, last_active_date
       FROM users
       WHERE id = ?`,
      [userId]
    );

    const [weekRows] = await db.execute(
      `SELECT COUNT(*) AS solved_this_week
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)`,
      [userId]
    );

    const [monthRows] = await db.execute(
      `SELECT COUNT(*) AS solved_this_month
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND MONTH(COALESCE(date_solved, created_at)) = MONTH(CURDATE())
         AND YEAR(COALESCE(date_solved, created_at)) = YEAR(CURDATE())`,
      [userId]
    );

    const stats = statsRows[0] || {};
    const user = userRows[0] || {};
    const today = formatDate(new Date());
    const lastActive = user.last_active_date ? formatDate(new Date(user.last_active_date)) : null;

    return sendSuccess(res, 'Dashboard stats retrieved.', {
      totalQuestions: toInt(stats.total_questions),
      totalSolved: toInt(stats.total_solved),
      totalAttempted: toInt(stats.total_attempted),
      totalRevising: toInt(stats.total_revising),
      totalTodo: toInt(stats.total_todo),
      easySolved: toInt(stats.easy_solved),
      mediumSolved: toInt(stats.medium_solved),
      hardSolved: toInt(stats.hard_solved),
      easyTotal: toInt(stats.easy_total),
      mediumTotal: toInt(stats.medium_total),
      hardTotal: toInt(stats.hard_total),
      totalStarred: toInt(stats.total_starred),
      revisionDue: toInt(stats.revision_due),
      avgTimeMinutes: toFloat(stats.avg_time_minutes),
      fastestSolve: toInt(stats.fastest_solve),
      uniqueTopics: toInt(stats.unique_topics),
      uniquePlatforms: toInt(stats.unique_platforms),
      currentStreak: toInt(user.current_streak),
      longestStreak: toInt(user.longest_streak),
      streakIsActive: lastActive === today,
      lastActiveDate: lastActive,
      solvedThisWeek: toInt(weekRows[0]?.solved_this_week),
      solvedThisMonth: toInt(monthRows[0]?.solved_this_month),
    });
  } catch (error) {
    logger.error('Get stats error', error);
    next(error);
  }
};

const getStreak = async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT current_streak, longest_streak, last_active_date
       FROM users
       WHERE id = ?`,
      [req.user.userId]
    );

    const user = rows[0] || {};
    const lastActiveDate = user.last_active_date ? formatDate(new Date(user.last_active_date)) : null;

    return sendSuccess(res, 'Streak retrieved.', {
      currentStreak: toInt(user.current_streak),
      longestStreak: toInt(user.longest_streak),
      lastActiveDate,
      streakIsActive: lastActiveDate === formatDate(new Date()),
    });
  } catch (error) {
    logger.error('Get streak error', error);
    next(error);
  }
};

const getTopicStats = async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT
        topic,
        COUNT(*) AS total,
        COUNT(CASE WHEN status = 'Solved' THEN 1 END) AS solved,
        COUNT(CASE WHEN status = 'Attempted' THEN 1 END) AS attempted,
        COUNT(CASE WHEN status = 'Todo' THEN 1 END) AS todo,
        ROUND(AVG(CASE WHEN status = 'Solved' AND time_taken_minutes IS NOT NULL THEN time_taken_minutes END), 1) AS avg_time,
        ROUND(AVG(CASE WHEN confidence_level IS NOT NULL THEN confidence_level END), 1) AS avg_confidence
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY topic
       ORDER BY total DESC`,
      [req.user.userId]
    );

    return sendSuccess(res, 'Topic stats retrieved.', {
      topics: rows.map((row) => ({
        topic: row.topic,
        total: toInt(row.total),
        solved: toInt(row.solved),
        attempted: toInt(row.attempted),
        todo: toInt(row.todo),
        avgTime: toFloat(row.avg_time),
        avgConfidence: toFloat(row.avg_confidence),
        solvePercentage: row.total ? Math.round((toInt(row.solved) / toInt(row.total)) * 100) : 0,
      })),
    });
  } catch (error) {
    logger.error('Get topic stats error', error);
    next(error);
  }
};

const getPlatformStats = async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT
        platform,
        COUNT(*) AS total,
        COUNT(CASE WHEN status = 'Solved' THEN 1 END) AS solved,
        COUNT(CASE WHEN difficulty = 'Easy' THEN 1 END) AS easy,
        COUNT(CASE WHEN difficulty = 'Medium' THEN 1 END) AS medium,
        COUNT(CASE WHEN difficulty = 'Hard' THEN 1 END) AS hard
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY platform
       ORDER BY total DESC`,
      [req.user.userId]
    );

    return sendSuccess(res, 'Platform stats retrieved.', {
      platforms: rows.map((row) => ({
        platform: row.platform,
        total: toInt(row.total),
        solved: toInt(row.solved),
        easy: toInt(row.easy),
        medium: toInt(row.medium),
        hard: toInt(row.hard),
      })),
    });
  } catch (error) {
    logger.error('Get platform stats error', error);
    next(error);
  }
};

const getRecentActivity = async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 20);

    const [rows] = await db.execute(
      `SELECT id, title, platform, difficulty, topic, status, date_solved, time_taken_minutes, problem_url, is_starred, created_at
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
       ORDER BY COALESCE(date_solved, created_at) DESC, updated_at DESC
       LIMIT ?`,
      [req.user.userId, limit]
    );

    return sendSuccess(res, 'Recent activity retrieved.', {
      recent: rows.map((row) => ({
        id: row.id,
        title: row.title,
        platform: row.platform,
        difficulty: row.difficulty,
        topic: row.topic,
        status: row.status,
        dateSolved: row.date_solved,
        timeTakenMinutes: row.time_taken_minutes,
        problemUrl: row.problem_url,
        isStarred: Boolean(row.is_starred),
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    logger.error('Get recent activity error', error);
    next(error);
  }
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

    const today = startOfDay(new Date());

    return sendSuccess(res, 'Revision due retrieved.', {
      due: rows.map((row) => ({
        id: row.id,
        title: row.title,
        platform: row.platform,
        difficulty: row.difficulty,
        topic: row.topic,
        status: row.status,
        nextRevisionDate: row.next_revision_date,
        revisionCount: toInt(row.revision_count),
        dateSolved: row.date_solved,
        confidenceLevel: row.confidence_level,
        problemUrl: row.problem_url,
        daysOverdue: Math.max(0, Math.floor((today - startOfDay(new Date(`${row.next_revision_date}T00:00:00`))) / 86400000)),
      })),
      count: rows.length,
    });
  } catch (error) {
    logger.error('Get revision due error', error);
    next(error);
  }
};

const getCalendarData = async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT DATE(COALESCE(date_solved, created_at)) AS solve_date, COUNT(*) AS count
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 365 DAY)
       GROUP BY DATE(COALESCE(date_solved, created_at))
       ORDER BY solve_date ASC`,
      [req.user.userId]
    );

    const byDate = new Map(rows.map((row) => [formatDate(new Date(row.solve_date)), toInt(row.count)]));
    const dates = buildDayRange(365);
    const maxCount = Math.max(0, ...Array.from(byDate.values()));

    const calendar = dates.map((date) => {
      const count = byDate.get(date) || 0;
      let level = 0;
      if (count > 0 && maxCount > 0) {
        const ratio = count / maxCount;
        level = ratio > 0.75 ? 4 : ratio > 0.5 ? 3 : ratio > 0.25 ? 2 : 1;
      }

      return { date, count, level };
    });

    return sendSuccess(res, 'Calendar data retrieved.', {
      calendar,
      maxCount,
      activeDays: calendar.filter((day) => day.count > 0).length,
      rangeStart: calendar[0]?.date || null,
      rangeEnd: calendar[calendar.length - 1]?.date || null,
    });
  } catch (error) {
    logger.error('Get calendar data error', error);
    next(error);
  }
};

const getWeeklyTrend = async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT DATE(COALESCE(date_solved, created_at)) AS solve_date, COUNT(*) AS count
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 28 DAY)
       GROUP BY DATE(COALESCE(date_solved, created_at))
       ORDER BY solve_date ASC`,
      [req.user.userId]
    );

    const byDate = new Map(rows.map((row) => [formatDate(new Date(row.solve_date)), toInt(row.count)]));
    const dates = buildDayRange(28);

    return sendSuccess(res, 'Weekly trend retrieved.', {
      trend: dates.map((date) => ({
        date,
        count: byDate.get(date) || 0,
        dayName: new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' }),
      })),
    });
  } catch (error) {
    logger.error('Get weekly trend error', error);
    next(error);
  }
};

const getDifficultyTrend = async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT DATE_FORMAT(COALESCE(date_solved, created_at), '%Y-%m') AS month, difficulty, COUNT(*) AS count
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
       GROUP BY month, difficulty
       ORDER BY month ASC`,
      [req.user.userId]
    );

    const byMonth = new Map();
    rows.forEach((row) => {
      if (!byMonth.has(row.month)) {
        byMonth.set(row.month, { month: row.month, Easy: 0, Medium: 0, Hard: 0 });
      }
      byMonth.get(row.month)[row.difficulty] = toInt(row.count);
    });

    return sendSuccess(res, 'Difficulty trend retrieved.', {
      trend: Array.from(byMonth.values()),
    });
  } catch (error) {
    logger.error('Get difficulty trend error', error);
    next(error);
  }
};

module.exports = {
  getStats,
  getStreak,
  getTopicStats,
  getPlatformStats,
  getRecentActivity,
  getRevisionDue,
  getCalendarData,
  getWeeklyTrend,
  getDifficultyTrend,
};