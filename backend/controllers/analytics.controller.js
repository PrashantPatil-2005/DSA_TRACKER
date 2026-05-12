// controllers/analytics.controller.js
// ============================================================
// All analytics queries — read-only, aggregate-heavy
// Every query here uses SQL aggregates, GROUP BY, and
// date functions to produce chart-ready data
// ============================================================

const db     = require('../config/db');
const { sendSuccess, sendError } = require('../utils/response.helper');
const logger = require('../utils/logger');

// ============================================================
// CONTROLLER 1: OVERVIEW SUMMARY
// GET /api/analytics/overview
// Top-level numbers for the analytics header cards
// ============================================================
const getOverview = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    // ── Single comprehensive query ──────────────────────────
    const [rows] = await db.execute(
      `SELECT
        COUNT(*) AS total_tracked,
        COUNT(CASE WHEN status = 'Solved' THEN 1 END) AS total_solved,
        COUNT(CASE WHEN status = 'Attempted' THEN 1 END) AS total_attempted,
        COUNT(CASE WHEN status = 'Revising'  THEN 1 END) AS total_revising,
        COUNT(CASE WHEN status = 'Todo'      THEN 1 END) AS total_todo,

        -- Difficulty breakdown
        COUNT(CASE WHEN difficulty='Easy'   AND status='Solved' THEN 1 END) AS easy_solved,
        COUNT(CASE WHEN difficulty='Medium' AND status='Solved' THEN 1 END) AS medium_solved,
        COUNT(CASE WHEN difficulty='Hard'   AND status='Solved' THEN 1 END) AS hard_solved,

        -- Time stats
        ROUND(AVG(CASE WHEN status='Solved' AND time_taken_minutes IS NOT NULL
                       THEN time_taken_minutes END), 1) AS avg_time,
        MIN(CASE WHEN status='Solved' AND time_taken_minutes IS NOT NULL
                 THEN time_taken_minutes END) AS min_time,
        MAX(CASE WHEN status='Solved' AND time_taken_minutes IS NOT NULL
                 THEN time_taken_minutes END) AS max_time,

        -- Confidence
        ROUND(AVG(CASE WHEN confidence_level IS NOT NULL
                       THEN confidence_level END), 2) AS avg_confidence,

        -- Mastered
        COUNT(CASE WHEN mastered_at IS NOT NULL THEN 1 END) AS mastered_count,

        -- Starred
        COUNT(CASE WHEN is_starred = TRUE THEN 1 END) AS starred_count,

        -- With notes
        COUNT(CASE WHEN notes IS NOT NULL AND notes != ''
                   THEN 1 END) AS with_notes,

        -- Unique topics and platforms
        COUNT(DISTINCT topic) AS unique_topics,
        COUNT(DISTINCT platform) AS unique_platforms

       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE`,
      [userId]
    );

    // ── Streak data ─────────────────────────────────────────
    const [userRows] = await db.execute(
      `SELECT current_streak, longest_streak, last_active_date
       FROM users WHERE id = ?`,
      [userId]
    );

    // ── Problems solved in different time periods ────────────
    const [periodRows] = await db.execute(
      `SELECT
        COUNT(CASE WHEN COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 7  DAY)
                        AND status='Solved' THEN 1 END) AS last_7_days,
        COUNT(CASE WHEN COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
                        AND status='Solved' THEN 1 END) AS last_30_days,
        COUNT(CASE WHEN COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
                        AND status='Solved' THEN 1 END) AS last_90_days,
        COUNT(CASE WHEN YEAR(COALESCE(date_solved, created_at)) = YEAR(CURDATE())
                        AND status='Solved' THEN 1 END) AS this_year
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE`,
      [userId]
    );

    // ── Consistency score ────────────────────────────────────
    // Count distinct days with at least one solved problem (last 30 days)
    const [consistencyRows] = await db.execute(
      `SELECT COUNT(DISTINCT DATE(COALESCE(date_solved, created_at))) AS active_days
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
      [userId]
    );

    const activeDays      = parseInt(consistencyRows[0].active_days) || 0;
    const consistencyScore = Math.round((activeDays / 30) * 100);

    const s = rows[0];
    const u = userRows[0] || {};
    const p = periodRows[0];

    return sendSuccess(res, 'Analytics overview retrieved.', {
      totalTracked:   parseInt(s.total_tracked)   || 0,
      totalSolved:    parseInt(s.total_solved)     || 0,
      totalAttempted: parseInt(s.total_attempted)  || 0,
      totalRevising:  parseInt(s.total_revising)   || 0,
      totalTodo:      parseInt(s.total_todo)        || 0,

      easySolved:     parseInt(s.easy_solved)      || 0,
      mediumSolved:   parseInt(s.medium_solved)    || 0,
      hardSolved:     parseInt(s.hard_solved)      || 0,

      avgTime:        parseFloat(s.avg_time)        || 0,
      minTime:        parseInt(s.min_time)          || 0,
      maxTime:        parseInt(s.max_time)          || 0,
      avgConfidence:  parseFloat(s.avg_confidence)  || 0,

      masteredCount:  parseInt(s.mastered_count)   || 0,
      starredCount:   parseInt(s.starred_count)    || 0,
      withNotes:      parseInt(s.with_notes)       || 0,
      uniqueTopics:   parseInt(s.unique_topics)    || 0,
      uniquePlatforms:parseInt(s.unique_platforms) || 0,

      currentStreak:  parseInt(u.current_streak)   || 0,
      longestStreak:  parseInt(u.longest_streak)   || 0,

      last7Days:      parseInt(p.last_7_days)      || 0,
      last30Days:     parseInt(p.last_30_days)     || 0,
      last90Days:     parseInt(p.last_90_days)     || 0,
      thisYear:       parseInt(p.this_year)        || 0,

      consistencyScore,
      activeDaysLast30: activeDays,
    });

  } catch (error) {
    logger.error('Analytics overview error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 2: HEATMAP DATA
// GET /api/analytics/heatmap
// 365 days of daily solve counts
// ============================================================
const getHeatmap = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [rows] = await db.execute(
      `SELECT
        DATE(COALESCE(date_solved, created_at)) AS day,
        COUNT(*) AS count
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 365 DAY)
       GROUP BY DATE(COALESCE(date_solved, created_at))
       ORDER BY day ASC`,
      [userId]
    );

    // Build map: { "2024-01-15": 3, ... }
    const heatmap = {};
    rows.forEach(r => {
      const key = new Date(r.day).toISOString().split('T')[0];
      heatmap[key] = parseInt(r.count);
    });

    // Stats about the heatmap
    const values     = Object.values(heatmap);
    const totalDays  = Object.keys(heatmap).length;
    const maxPerDay  = Math.max(...values, 0);
    const totalSolves= values.reduce((a, b) => a + b, 0);

    // Find longest streak in the heatmap
    let longestStreak = 0;
    let currentStreak = 0;
    let prevDate      = null;

    Object.keys(heatmap).sort().forEach(dateStr => {
      const d = new Date(dateStr);
      if (prevDate) {
        const diff = (d - prevDate) / (1000 * 60 * 60 * 24);
        if (diff === 1) {
          currentStreak++;
        } else {
          longestStreak = Math.max(longestStreak, currentStreak);
          currentStreak = 1;
        }
      } else {
        currentStreak = 1;
      }
      prevDate = d;
    });
    longestStreak = Math.max(longestStreak, currentStreak);

    return sendSuccess(res, 'Heatmap data retrieved.', {
      heatmap,
      stats: {
        totalDays,
        maxPerDay,
        totalSolves,
        longestStreak,
      },
    });

  } catch (error) {
    logger.error('Heatmap error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 3: TOPIC ANALYSIS (with weakness scoring)
// GET /api/analytics/topics
// ============================================================
const getTopicAnalysis = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [rows] = await db.execute(
      `SELECT
        topic,
        COUNT(*)                                                    AS total,
        COUNT(CASE WHEN status='Solved'    THEN 1 END)              AS solved,
        COUNT(CASE WHEN status='Attempted' THEN 1 END)              AS attempted,
        COUNT(CASE WHEN status='Todo'      THEN 1 END)              AS todo,
        COUNT(CASE WHEN status='Revising'  THEN 1 END)              AS revising,

        COUNT(CASE WHEN difficulty='Easy'   AND status='Solved' THEN 1 END) AS easy_solved,
        COUNT(CASE WHEN difficulty='Medium' AND status='Solved' THEN 1 END) AS medium_solved,
        COUNT(CASE WHEN difficulty='Hard'   AND status='Solved' THEN 1 END) AS hard_solved,

        ROUND(AVG(CASE WHEN status='Solved' AND confidence_level IS NOT NULL
                       THEN confidence_level END), 2)               AS avg_confidence,

        ROUND(AVG(CASE WHEN status='Solved' AND time_taken_minutes IS NOT NULL
                       THEN time_taken_minutes END), 1)             AS avg_time,

        COUNT(CASE WHEN next_revision_date < CURDATE()
                    AND next_revision_date IS NOT NULL
                    AND mastered_at IS NULL THEN 1 END)             AS overdue_revisions,

        COUNT(CASE WHEN mastered_at IS NOT NULL THEN 1 END)         AS mastered

       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY topic
       ORDER BY total DESC`,
      [userId]
    );

    // Calculate weakness score for each topic
    const topics = rows.map(row => {
      const total     = parseInt(row.total)    || 1;
      const solved    = parseInt(row.solved)   || 0;
      const attempted = parseInt(row.attempted)|| 0;
      const avgConf   = parseFloat(row.avg_confidence) || 3;
      const overdue   = parseInt(row.overdue_revisions)|| 0;

      const solveRate      = solved / total;
      const confScore      = avgConf / 5;
      const overdueRatio   = overdue / Math.max(solved, 1);
      const attemptedRatio = attempted / total;

      // Weakness = weighted sum of negative indicators
      const weaknessScore = Math.round(
        (1 - solveRate)    * 40 +
        (1 - confScore)    * 30 +
        overdueRatio       * 20 +
        attemptedRatio     * 10
      );

      return {
        topic:         row.topic,
        total:         parseInt(row.total),
        solved,
        attempted:     parseInt(row.attempted)  || 0,
        todo:          parseInt(row.todo)        || 0,
        revising:      parseInt(row.revising)    || 0,
        easySolved:    parseInt(row.easy_solved) || 0,
        mediumSolved:  parseInt(row.medium_solved)|| 0,
        hardSolved:    parseInt(row.hard_solved) || 0,
        avgConfidence: avgConf,
        avgTime:       parseFloat(row.avg_time)  || 0,
        overdueRevisions: overdue,
        mastered:      parseInt(row.mastered)    || 0,
        solveRate:     Math.round(solveRate * 100),
        weaknessScore: Math.min(weaknessScore, 100),
      };
    });

    // Sort by weakness score for the weak topics list
    const weakTopics = [...topics]
      .sort((a, b) => b.weaknessScore - a.weaknessScore)
      .slice(0, 8);

    return sendSuccess(res, 'Topic analysis retrieved.', {
      topics,
      weakTopics,
    });

  } catch (error) {
    logger.error('Topic analysis error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 4: TIMELINE (monthly / weekly trends)
// GET /api/analytics/timeline
// ============================================================
const getTimeline = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const months = Math.min(parseInt(req.query.months) || 12, 24);

    // ── Monthly breakdown ───────────────────────────────────
    const [monthlyRows] = await db.execute(
      `SELECT
        DATE_FORMAT(COALESCE(date_solved, created_at), '%Y-%m') AS month,
        COUNT(*)                                                  AS total,
        COUNT(CASE WHEN status='Solved'          THEN 1 END)     AS solved,
        COUNT(CASE WHEN difficulty='Easy'   AND status='Solved'  THEN 1 END) AS easy,
        COUNT(CASE WHEN difficulty='Medium' AND status='Solved'  THEN 1 END) AS medium,
        COUNT(CASE WHEN difficulty='Hard'   AND status='Solved'  THEN 1 END) AS hard,
        ROUND(AVG(CASE WHEN status='Solved' AND time_taken_minutes IS NOT NULL
                       THEN time_taken_minutes END), 1)          AS avg_time,
        COUNT(DISTINCT topic)                                     AS topics_covered
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND COALESCE(date_solved, created_at) >=
             DATE_SUB(CURDATE(), INTERVAL ? MONTH)
       GROUP BY DATE_FORMAT(COALESCE(date_solved, created_at), '%Y-%m')
       ORDER BY month ASC`,
      [userId, months]
    );

    // ── Daily for last 30 days ──────────────────────────────
    const [dailyRows] = await db.execute(
      `SELECT
        DATE(COALESCE(date_solved, created_at))   AS day,
        COUNT(CASE WHEN status='Solved' THEN 1 END) AS solved
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
       GROUP BY DATE(COALESCE(date_solved, created_at))
       ORDER BY day ASC`,
      [userId]
    );

    // Fill in missing days with 0
    const dailyMap = {};
    dailyRows.forEach(r => {
      dailyMap[new Date(r.day).toISOString().split('T')[0]] = parseInt(r.solved);
    });

    const daily = [];
    for (let i = 29; i >= 0; i--) {
      const d   = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      daily.push({
        date:   key,
        solved: dailyMap[key] || 0,
        label:  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      });
    }

    // Format monthly data
    const monthly = monthlyRows.map(r => ({
      month:         r.month,
      label:         new Date(r.month + '-01').toLocaleDateString('en-US',
                       { month: 'short', year: '2-digit' }),
      total:         parseInt(r.total)   || 0,
      solved:        parseInt(r.solved)  || 0,
      easy:          parseInt(r.easy)    || 0,
      medium:        parseInt(r.medium)  || 0,
      hard:          parseInt(r.hard)    || 0,
      avgTime:       parseFloat(r.avg_time) || 0,
      topicsCovered: parseInt(r.topics_covered) || 0,
    }));

    return sendSuccess(res, 'Timeline retrieved.', { monthly, daily });

  } catch (error) {
    logger.error('Timeline error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 5: PLATFORM ANALYTICS
// GET /api/analytics/platforms
// ============================================================
const getPlatformAnalytics = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [rows] = await db.execute(
      `SELECT
        platform,
        COUNT(*)                                                     AS total,
        COUNT(CASE WHEN status='Solved'          THEN 1 END)        AS solved,
        COUNT(CASE WHEN difficulty='Easy'        THEN 1 END)        AS easy,
        COUNT(CASE WHEN difficulty='Medium'      THEN 1 END)        AS medium,
        COUNT(CASE WHEN difficulty='Hard'        THEN 1 END)        AS hard,
        ROUND(AVG(CASE WHEN status='Solved' AND time_taken_minutes IS NOT NULL
                       THEN time_taken_minutes END), 1)             AS avg_time,
        ROUND(AVG(CASE WHEN confidence_level IS NOT NULL
                       THEN confidence_level END), 2)               AS avg_confidence,
        MIN(CASE WHEN status='Solved' AND date_solved IS NOT NULL
                 THEN date_solved END)                              AS first_solved,
        MAX(CASE WHEN status='Solved' AND date_solved IS NOT NULL
                 THEN date_solved END)                              AS last_solved
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY platform
       ORDER BY total DESC`,
      [userId]
    );

    const platforms = rows.map(r => ({
      platform:      r.platform,
      total:         parseInt(r.total)   || 0,
      solved:        parseInt(r.solved)  || 0,
      easy:          parseInt(r.easy)    || 0,
      medium:        parseInt(r.medium)  || 0,
      hard:          parseInt(r.hard)    || 0,
      avgTime:       parseFloat(r.avg_time) || 0,
      avgConfidence: parseFloat(r.avg_confidence) || 0,
      solveRate:     r.total > 0
        ? Math.round((r.solved / r.total) * 100) : 0,
      firstSolved:   r.first_solved || null,
      lastSolved:    r.last_solved  || null,
    }));

    return sendSuccess(res, 'Platform analytics retrieved.', { platforms });

  } catch (error) {
    logger.error('Platform analytics error', error);
    next(error);
  }
};

// ============================================================
// CONTROLLER 6: TIME ANALYSIS
// GET /api/analytics/time-stats
// Solving time patterns and distributions
// ============================================================
const getTimeStats = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    // ── Time by difficulty ──────────────────────────────────
    const [diffTimeRows] = await db.execute(
      `SELECT
        difficulty,
        COUNT(*)                                                AS count,
        ROUND(AVG(time_taken_minutes), 1)                      AS avg_time,
        MIN(time_taken_minutes)                                 AS min_time,
        MAX(time_taken_minutes)                                 AS max_time,
        ROUND(STDDEV(time_taken_minutes), 1)                   AS std_dev
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND time_taken_minutes IS NOT NULL
       GROUP BY difficulty
       ORDER BY FIELD(difficulty, 'Easy', 'Medium', 'Hard')`,
      [userId]
    );

    // ── Time by topic (top 10) ──────────────────────────────
    const [topicTimeRows] = await db.execute(
      `SELECT
        topic,
        COUNT(*)                          AS count,
        ROUND(AVG(time_taken_minutes), 1) AS avg_time
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND time_taken_minutes IS NOT NULL
       GROUP BY topic
       HAVING count >= 2
       ORDER BY avg_time DESC
       LIMIT 10`,
      [userId]
    );

    // ── Time buckets (distribution) ─────────────────────────
    // How many problems solved in each time range
    const [bucketRows] = await db.execute(
      `SELECT
        CASE
          WHEN time_taken_minutes <= 15  THEN '0-15 min'
          WHEN time_taken_minutes <= 30  THEN '15-30 min'
          WHEN time_taken_minutes <= 60  THEN '30-60 min'
          WHEN time_taken_minutes <= 120 THEN '60-120 min'
          ELSE '120+ min'
        END AS bucket,
        COUNT(*) AS count
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND time_taken_minutes IS NOT NULL
       GROUP BY bucket
       ORDER BY MIN(time_taken_minutes)`,
      [userId]
    );

    // ── Improvement over time ───────────────────────────────
    // Average solving time per month
    const [improvementRows] = await db.execute(
      `SELECT
        DATE_FORMAT(COALESCE(date_solved, created_at), '%Y-%m') AS month,
        ROUND(AVG(time_taken_minutes), 1)                        AS avg_time,
        COUNT(*)                                                  AS count
       FROM questions
       WHERE user_id = ?
         AND is_deleted = FALSE
         AND status = 'Solved'
         AND time_taken_minutes IS NOT NULL
         AND COALESCE(date_solved, created_at) >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
       GROUP BY month
       ORDER BY month ASC`,
      [userId]
    );

    return sendSuccess(res, 'Time stats retrieved.', {
      byDifficulty: diffTimeRows.map(r => ({
        difficulty: r.difficulty,
        count:      parseInt(r.count),
        avgTime:    parseFloat(r.avg_time) || 0,
        minTime:    parseInt(r.min_time)   || 0,
        maxTime:    parseInt(r.max_time)   || 0,
        stdDev:     parseFloat(r.std_dev)  || 0,
      })),
      byTopic: topicTimeRows.map(r => ({
        topic:   r.topic,
        count:   parseInt(r.count),
        avgTime: parseFloat(r.avg_time) || 0,
      })),
      buckets: bucketRows.map(r => ({
        bucket: r.bucket,
        count:  parseInt(r.count),
      })),
      improvement: improvementRows.map(r => ({
        month:   r.month,
        label:   new Date(r.month + '-01').toLocaleDateString('en-US',
                   { month: 'short', year: '2-digit' }),
        avgTime: parseFloat(r.avg_time) || 0,
        count:   parseInt(r.count),
      })),
    });

  } catch (error) {
    logger.error('Time stats error', error);
    next(error);
  }
};

module.exports = {
  getOverview,
  getHeatmap,
  getTopicAnalysis,
  getTimeline,
  getPlatformAnalytics,
  getTimeStats,
};
