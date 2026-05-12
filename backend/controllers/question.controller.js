// controllers/question.controller.js
// Full CRUD logic for DSA questions

const db = require('../config/db');
const { sendSuccess, sendError } = require('../utils/response.helper');
const logger = require('../utils/logger');

// Calculate next revision date (spaced repetition)
const getNextRevisionDate = (revisionCount) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const schedule = [1, 7, 30];
  if (revisionCount < schedule.length) {
    const nextDate = new Date(today);
    nextDate.setDate(today.getDate() + schedule[revisionCount]);
    return nextDate.toISOString().split('T')[0];
  }
  return null;
};

// Format database row to camelCase for API
const formatQuestion = (row) => ({
  id: row.id,
  userId: row.user_id,
  title: row.title,
  platform: row.platform,
  problemUrl: row.problem_url,
  difficulty: row.difficulty,
  topic: row.topic,
  subtopic: row.subtopic,
  tags: row.tags ? (typeof row.tags === 'string' ? JSON.parse(row.tags) : row.tags) : [],
  status: row.status,
  timeTakenMinutes: row.time_taken_minutes,
  attempts: row.attempts,
  confidenceLevel: row.confidence_level,
  dateSolved: row.date_solved,
  dateAttempted: row.date_attempted,
  revisionCount: row.revision_count,
  nextRevisionDate: row.next_revision_date,
  lastRevisedDate: row.last_revised_date,
  notes: row.notes,
  keyLearning: row.key_learning,
  companies: row.companies ? (typeof row.companies === 'string' ? JSON.parse(row.companies) : row.companies) : [],
  isStarred: Boolean(row.is_starred),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

// GET ALL QUESTIONS with advanced filters, search, sort, pagination
const getAllQuestions = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const parseList = (value, allowed) => {
      if (!value) return [];

      const rawItems = Array.isArray(value) ? value : String(value).split(',');
      const seen = new Set();
      const hasWhitelist = Array.isArray(allowed) && allowed.length > 0;

      return rawItems
        .map((item) => String(item).trim())
        .filter(Boolean)
        .filter((item) => (!hasWhitelist || allowed.includes(item)))
        .filter((item) => {
          if (seen.has(item)) return false;
          seen.add(item);
          return true;
        });
    };

    const {
      search = '',
      difficulty = '',
      status = '',
      topic = '',
      platform = '',
      dateFrom = '',
      dateTo = '',
      isStarred = '',
      revisionDue = '',
      hasNotes = '',
      minConfidence = '',
      maxTime = '',
      sortBy = 'created_at',
      sortOrder = 'DESC',
      page = 1,
      limit = 20,
    } = req.query;

    const conditions = ['q.user_id = ?', 'q.is_deleted = FALSE'];
    const params = [userId];

    const searchTerm = search.trim();
    if (searchTerm) {
      const likeTerm = `%${searchTerm}%`;
      conditions.push(`(
        q.title LIKE ? OR
        q.topic LIKE ? OR
        q.subtopic LIKE ? OR
        q.notes LIKE ?
      )`);
      params.push(likeTerm, likeTerm, likeTerm, likeTerm);
    }

    const validDifficulties = ['Easy', 'Medium', 'Hard'];
    const selectedDifficulties = parseList(difficulty, validDifficulties);
    if (selectedDifficulties.length === 1) {
      conditions.push('q.difficulty = ?');
      params.push(selectedDifficulties[0]);
    } else if (selectedDifficulties.length > 1) {
      conditions.push(`q.difficulty IN (${selectedDifficulties.map(() => '?').join(',')})`);
      params.push(...selectedDifficulties);
    }

    const validStatuses = ['Todo', 'Attempted', 'Solved', 'Revising'];
    const selectedStatuses = parseList(status, validStatuses);
    if (selectedStatuses.length === 1) {
      conditions.push('q.status = ?');
      params.push(selectedStatuses[0]);
    } else if (selectedStatuses.length > 1) {
      conditions.push(`q.status IN (${selectedStatuses.map(() => '?').join(',')})`);
      params.push(...selectedStatuses);
    }

    const selectedTopics = parseList(topic, []);
    if (selectedTopics.length === 1) {
      conditions.push('q.topic = ?');
      params.push(selectedTopics[0]);
    } else if (selectedTopics.length > 1) {
      conditions.push(`q.topic IN (${selectedTopics.map(() => '?').join(',')})`);
      params.push(...selectedTopics);
    }

    const selectedPlatforms = parseList(platform, []);
    if (selectedPlatforms.length === 1) {
      conditions.push('q.platform = ?');
      params.push(selectedPlatforms[0]);
    } else if (selectedPlatforms.length > 1) {
      conditions.push(`q.platform IN (${selectedPlatforms.map(() => '?').join(',')})`);
      params.push(...selectedPlatforms);
    }

    if (dateFrom) {
      conditions.push('DATE(COALESCE(q.date_solved, q.created_at)) >= ?');
      params.push(dateFrom);
    }

    if (dateTo) {
      conditions.push('DATE(COALESCE(q.date_solved, q.created_at)) <= ?');
      params.push(dateTo);
    }

    if (isStarred === 'true') {
      conditions.push('q.is_starred = TRUE');
    }

    if (revisionDue === 'true') {
      conditions.push('q.next_revision_date IS NOT NULL AND q.next_revision_date <= CURDATE()');
    }

    if (hasNotes === 'true') {
      conditions.push("q.notes IS NOT NULL AND q.notes <> ''");
    }

    if (minConfidence !== '' && !Number.isNaN(Number(minConfidence))) {
      const confidence = Math.min(Math.max(parseInt(minConfidence, 10), 1), 5);
      conditions.push('q.confidence_level >= ?');
      params.push(confidence);
    }

    if (maxTime !== '' && !Number.isNaN(Number(maxTime))) {
      conditions.push('q.time_taken_minutes IS NOT NULL AND q.time_taken_minutes <= ?');
      params.push(parseInt(maxTime, 10));
    }

    const allowedSortFields = {
      created_at: 'q.created_at',
      updated_at: 'q.updated_at',
      title: 'q.title',
      status: 'q.status',
      difficulty: 'q.difficulty',
      date_solved: 'q.date_solved',
      topic: 'q.topic',
      platform: 'q.platform',
      time_taken_minutes: 'q.time_taken_minutes',
      confidence_level: 'q.confidence_level',
      next_revision_date: 'q.next_revision_date',
      revision_count: 'q.revision_count',
    };

    const safeSortField = allowedSortFields[sortBy] || 'q.created_at';
    const safeSortOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const offset = (safePage - 1) * safeLimit;
    const whereClause = conditions.join(' AND ');

    const [countRows] = await db.execute(
      `SELECT COUNT(*) AS total FROM questions q WHERE ${whereClause}`,
      params
    );

    const [questions] = await db.execute(
      `SELECT
        q.id, q.user_id, q.title, q.platform, q.problem_url,
        q.difficulty, q.topic, q.subtopic, q.tags, q.status,
        q.time_taken_minutes, q.attempts, q.confidence_level,
        q.date_solved, q.date_attempted, q.revision_count,
        q.next_revision_date, q.last_revised_date,
        q.notes, q.key_learning, q.companies,
        q.is_starred, q.created_at, q.updated_at
       FROM questions q
       WHERE ${whereClause}
       ORDER BY ${safeSortField} ${safeSortOrder}, q.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, safeLimit, offset]
    );

    const [topicCounts] = await db.execute(
      `SELECT topic, COUNT(*) AS count
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY topic
       ORDER BY count DESC`,
      [userId]
    );

    const [difficultyCounts] = await db.execute(
      `SELECT difficulty, COUNT(*) AS count
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY difficulty`,
      [userId]
    );

    const [platformCounts] = await db.execute(
      `SELECT platform, COUNT(*) AS count
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY platform
       ORDER BY count DESC`,
      [userId]
    );

    const [statusCounts] = await db.execute(
      `SELECT status, COUNT(*) AS count
       FROM questions
       WHERE user_id = ? AND is_deleted = FALSE
       GROUP BY status`,
      [userId]
    );

    logger.info(`Filtered questions: ${questions.length}/${countRows[0].total} for user ${userId}`);

    return sendSuccess(res, 'Questions retrieved.', {
      questions: questions.map(formatQuestion),
      pagination: {
        total: countRows[0].total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(countRows[0].total / safeLimit),
        hasNextPage: safePage < Math.ceil(countRows[0].total / safeLimit),
        hasPrevPage: safePage > 1,
        offset,
      },
      activeFilters: {
        search: searchTerm || null,
        difficulty: selectedDifficulties.length ? selectedDifficulties : null,
        status: selectedStatuses.length ? selectedStatuses : null,
        topic: selectedTopics.length ? selectedTopics : null,
        platform: selectedPlatforms.length ? selectedPlatforms : null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        isStarred: isStarred === 'true',
        revisionDue: revisionDue === 'true',
        hasNotes: hasNotes === 'true',
        minConfidence: minConfidence || null,
        maxTime: maxTime || null,
        sortBy,
        sortOrder: safeSortOrder,
        page: safePage,
        limit: safeLimit,
      },
      filterMeta: {
        topics: topicCounts,
        difficulties: difficultyCounts,
        platforms: platformCounts,
        statuses: statusCounts,
      },
    });

  } catch (error) {
    logger.error('Get all questions error', error);
    next(error);
  }
};

// GET SINGLE QUESTION
const getQuestion = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const questionId = req.params.id;

    const [questions] = await db.execute(
      `SELECT * FROM questions WHERE id = ? AND user_id = ? AND is_deleted = FALSE`,
      [questionId, userId]
    );

    if (questions.length === 0) {
      return sendError(res, 'Question not found.', 404);
    }

    return sendSuccess(res, 'Question retrieved.', { question: formatQuestion(questions[0]) });

  } catch (error) {
    logger.error('Get question error', error);
    next(error);
  }
};

// ADD QUESTION
const addQuestion = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const {
      title, platform, problemUrl, difficulty, topic, subtopic,
      tags = [], status = 'Todo', timeTakenMinutes, attempts = 0,
      confidenceLevel, dateSolved, notes, keyLearning, companies = [], isStarred = false,
    } = req.body;

    let finalDateSolved = dateSolved || null;
    let finalDateAttempted = null;
    let nextRevisionDate = null;

    if (status === 'Solved') {
      finalDateSolved = finalDateSolved || new Date().toISOString().split('T')[0];
      nextRevisionDate = getNextRevisionDate(0);
    }
    if (status === 'Attempted' || status === 'Solved') {
      finalDateAttempted = new Date().toISOString().split('T')[0];
    }

    const [result] = await db.execute(
      `INSERT INTO questions (
        user_id, title, platform, problem_url, difficulty, topic, subtopic, tags, status,
        time_taken_minutes, attempts, confidence_level, date_solved, date_attempted,
        next_revision_date, notes, key_learning, companies, is_starred
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId, title.trim(), platform, problemUrl || null, difficulty,
        topic, subtopic || null, tags.length > 0 ? JSON.stringify(tags) : null, status,
        timeTakenMinutes || null, attempts, confidenceLevel || null,
        finalDateSolved, finalDateAttempted, nextRevisionDate,
        notes || null, keyLearning || null,
        companies.length > 0 ? JSON.stringify(companies) : null, isStarred,
      ]
    );

    const newId = result.insertId;

    if (status === 'Solved') {
      await updateUserStreak(userId);
    }

    const [newQuestions] = await db.execute('SELECT * FROM questions WHERE id = ?', [newId]);

    logger.success(`Question added: "${title}" by user ${userId} (ID: ${newId})`);

    return sendSuccess(res, 'Problem added successfully!', { question: formatQuestion(newQuestions[0]) }, 201);

  } catch (error) {
    logger.error('Add question error', error);
    next(error);
  }
};

// UPDATE QUESTION
const updateQuestion = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const questionId = req.params.id;

    const [existing] = await db.execute(
      'SELECT * FROM questions WHERE id = ? AND user_id = ? AND is_deleted = FALSE',
      [questionId, userId]
    );

    if (existing.length === 0) {
      return sendError(res, 'Question not found or you do not have permission to edit it.', 404);
    }

    const currentQuestion = existing[0];
    const {
      title, platform, problemUrl, difficulty, topic, subtopic, tags, status,
      timeTakenMinutes, attempts, confidenceLevel, dateSolved, notes, keyLearning, companies, isStarred,
    } = req.body;

    let nextRevisionDate = currentQuestion.next_revision_date;
    let finalDateSolved = dateSolved !== undefined ? (dateSolved || null) : currentQuestion.date_solved;

    const wasNotSolved = currentQuestion.status !== 'Solved';
    const isNowSolved = status === 'Solved';

    if (wasNotSolved && isNowSolved) {
      finalDateSolved = finalDateSolved || new Date().toISOString().split('T')[0];
      nextRevisionDate = getNextRevisionDate(currentQuestion.revision_count);
    }

    await db.execute(
      `UPDATE questions SET
        title = COALESCE(?, title), platform = COALESCE(?, platform), problem_url = ?,
        difficulty = COALESCE(?, difficulty), topic = COALESCE(?, topic), subtopic = ?,
        tags = ?, status = COALESCE(?, status), time_taken_minutes = ?,
        attempts = COALESCE(?, attempts), confidence_level = ?,
        date_solved = ?, next_revision_date = ?,
        notes = ?, key_learning = ?, companies = ?, is_starred = COALESCE(?, is_starred),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [
        title ? title.trim() : null, platform || null, problemUrl !== undefined ? (problemUrl || null) : currentQuestion.problem_url,
        difficulty || null, topic || null, subtopic !== undefined ? (subtopic || null) : currentQuestion.subtopic,
        tags !== undefined ? (tags && tags.length > 0 ? JSON.stringify(tags) : null) : currentQuestion.tags,
        status || null, timeTakenMinutes !== undefined ? (timeTakenMinutes || null) : currentQuestion.time_taken_minutes,
        attempts !== undefined ? attempts : null,
        confidenceLevel !== undefined ? (confidenceLevel || null) : currentQuestion.confidence_level,
        finalDateSolved, nextRevisionDate,
        notes !== undefined ? (notes || null) : currentQuestion.notes,
        keyLearning !== undefined ? (keyLearning || null) : currentQuestion.key_learning,
        companies !== undefined ? (companies && companies.length > 0 ? JSON.stringify(companies) : null) : currentQuestion.companies,
        isStarred !== undefined ? isStarred : null,
        questionId, userId,
      ]
    );

    if (wasNotSolved && isNowSolved) {
      await updateUserStreak(userId);
    }

    const [updated] = await db.execute('SELECT * FROM questions WHERE id = ?', [questionId]);

    logger.success(`Question updated: ID ${questionId} by user ${userId}`);

    return sendSuccess(res, 'Problem updated successfully!', { question: formatQuestion(updated[0]) });

  } catch (error) {
    logger.error('Update question error', error);
    next(error);
  }
};

// DELETE QUESTION (soft delete)
const deleteQuestion = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const questionId = req.params.id;

    const [existing] = await db.execute(
      'SELECT id FROM questions WHERE id = ? AND user_id = ? AND is_deleted = FALSE',
      [questionId, userId]
    );

    if (existing.length === 0) {
      return sendError(res, 'Question not found or you do not have permission to delete it.', 404);
    }

    await db.execute(
      'UPDATE questions SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [questionId]
    );

    logger.success(`Question soft-deleted: ID ${questionId} by user ${userId}`);

    return sendSuccess(res, 'Problem deleted successfully.');

  } catch (error) {
    logger.error('Delete question error', error);
    next(error);
  }
};

// UPDATE STATUS QUICKLY
const updateStatus = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const questionId = req.params.id;
    const { status } = req.body;

    const [existing] = await db.execute(
      'SELECT * FROM questions WHERE id = ? AND user_id = ? AND is_deleted = FALSE',
      [questionId, userId]
    );

    if (existing.length === 0) {
      return sendError(res, 'Question not found.', 404);
    }

    const currentQuestion = existing[0];
    let dateSolved = currentQuestion.date_solved;
    let nextRevisionDate = currentQuestion.next_revision_date;

    if (status === 'Solved' && currentQuestion.status !== 'Solved') {
      dateSolved = new Date().toISOString().split('T')[0];
      nextRevisionDate = getNextRevisionDate(currentQuestion.revision_count);
      await updateUserStreak(userId);
    }

    await db.execute(
      `UPDATE questions SET status = ?, date_solved = ?, next_revision_date = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [status, dateSolved, nextRevisionDate, questionId, userId]
    );

    const [updated] = await db.execute('SELECT * FROM questions WHERE id = ?', [questionId]);

    return sendSuccess(res, `Status updated to ${status}`, { question: formatQuestion(updated[0]) });

  } catch (error) {
    logger.error('Update status error', error);
    next(error);
  }
};

// TOGGLE STAR
const toggleStar = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const questionId = req.params.id;

    const [existing] = await db.execute(
      'SELECT id, is_starred FROM questions WHERE id = ? AND user_id = ? AND is_deleted = FALSE',
      [questionId, userId]
    );

    if (existing.length === 0) {
      return sendError(res, 'Question not found.', 404);
    }

    const newStarred = !existing[0].is_starred;

    await db.execute(
      'UPDATE questions SET is_starred = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [newStarred, questionId]
    );

    return sendSuccess(res, newStarred ? 'Problem starred!' : 'Star removed.', { isStarred: newStarred });

  } catch (error) {
    logger.error('Toggle star error', error);
    next(error);
  }
};

// GET METADATA FOR FILTERS
const getMeta = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [topics] = await db.execute(
      `SELECT DISTINCT topic, COUNT(*) as count FROM questions
       WHERE user_id = ? AND is_deleted = FALSE GROUP BY topic ORDER BY count DESC`,
      [userId]
    );

    const [platforms] = await db.execute(
      `SELECT DISTINCT platform, COUNT(*) as count FROM questions
       WHERE user_id = ? AND is_deleted = FALSE GROUP BY platform ORDER BY count DESC`,
      [userId]
    );

    const [statusCounts] = await db.execute(
      `SELECT status, COUNT(*) as count FROM questions
       WHERE user_id = ? AND is_deleted = FALSE GROUP BY status`,
      [userId]
    );

    const [difficultyCounts] = await db.execute(
      `SELECT difficulty, COUNT(*) as count FROM questions
       WHERE user_id = ? AND is_deleted = FALSE GROUP BY difficulty`,
      [userId]
    );

    return sendSuccess(res, 'Meta data retrieved.', { topics, platforms, statusCounts, difficultyCounts });

  } catch (error) {
    logger.error('Get meta error', error);
    next(error);
  }
};

// UPDATE USER STREAK
const updateUserStreak = async (userId) => {
  try {
    const today = new Date().toISOString().split('T')[0];

    const [users] = await db.execute(
      'SELECT last_active_date, current_streak, longest_streak FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) return;

    const user = users[0];
    const lastActive = user.last_active_date
      ? new Date(user.last_active_date).toISOString().split('T')[0]
      : null;

    let newStreak = user.current_streak;

    if (!lastActive) {
      newStreak = 1;
    } else if (lastActive !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];

      if (lastActive === yesterdayStr) {
        newStreak = user.current_streak + 1;
      } else {
        newStreak = 1;
      }
    }

    const newLongest = Math.max(newStreak, user.longest_streak);

    await db.execute(
      `UPDATE users SET current_streak = ?, longest_streak = ?, last_active_date = ? WHERE id = ?`,
      [newStreak, newLongest, today, userId]
    );

    logger.info(`Streak updated for user ${userId}: ${newStreak} days`);

  } catch (error) {
    logger.error('Update streak error', error);
  }
};

module.exports = {
  getAllQuestions,
  getQuestion,
  addQuestion,
  updateQuestion,
  deleteQuestion,
  updateStatus,
  toggleStar,
  getMeta,
};
