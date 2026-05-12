// routes/analytics.routes.js
// Base path: /api/analytics

const express = require('express');
const router  = express.Router();

const {
  getOverview,
  getHeatmap,
  getTopicAnalysis,
  getTimeline,
  getPlatformAnalytics,
  getTimeStats,
} = require('../controllers/analytics.controller');

const { protect } = require('../middleware/auth.middleware');

router.use(protect);

router.get('/overview',   getOverview);
router.get('/heatmap',    getHeatmap);
router.get('/topics',     getTopicAnalysis);
router.get('/timeline',   getTimeline);
router.get('/platforms',  getPlatformAnalytics);
router.get('/time-stats', getTimeStats);

module.exports = router;
