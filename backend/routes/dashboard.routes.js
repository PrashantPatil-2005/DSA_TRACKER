const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/auth.middleware');
const {
  getStats,
  getStreak,
  getTopicStats,
  getPlatformStats,
  getRecentActivity,
  getRevisionDue,
  getCalendarData,
  getWeeklyTrend,
  getDifficultyTrend,
} = require('../controllers/dashboard.controller');

router.use(protect);

router.get('/stats', getStats);
router.get('/streak', getStreak);
router.get('/topics', getTopicStats);
router.get('/platforms', getPlatformStats);
router.get('/recent', getRecentActivity);
router.get('/revision-due', getRevisionDue);
router.get('/calendar', getCalendarData);
router.get('/weekly-trend', getWeeklyTrend);
router.get('/difficulty-trend', getDifficultyTrend);

module.exports = router;