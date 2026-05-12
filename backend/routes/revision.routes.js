// routes/revision.routes.js
// Base path: /api/revision

const express = require('express');
const router  = express.Router();

const {
  getRevisionDue,
  getUpcoming,
  markRevisionComplete,
  getRevisionStats,
  getRevisionHistory,
  getRevisionCalendar,
  bulkSnooze,
  markMastered,
  unscheduleRevision,
} = require('../controllers/revision.controller');

const { protect } = require('../middleware/auth.middleware');
const { body }    = require('express-validator');
const { handleValidation } = require('../middleware/validate.middleware');

// All revision routes require auth
router.use(protect);

// ── GET routes ───────────────────────────────────────────────
router.get('/due',      getRevisionDue);
router.get('/upcoming', getUpcoming);
router.get('/stats',    getRevisionStats);
router.get('/history',  getRevisionHistory);
router.get('/calendar', getRevisionCalendar);

// ── Action routes ────────────────────────────────────────────
router.put('/:id/complete', [
  body('confidenceLevel')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('Confidence must be 1-5')
    .toInt(),
  body('timeSpentMinutes')
    .optional()
    .isInt({ min: 1, max: 480 })
    .withMessage('Time must be 1-480 minutes')
    .toInt(),
  body('notes')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 2000 }),
  handleValidation,
], markRevisionComplete);

router.patch('/:id/mastered', markMastered);

router.delete('/:id/schedule', unscheduleRevision);

router.post('/snooze', [
  body('questionIds')
    .isArray({ min: 1 })
    .withMessage('questionIds must be a non-empty array'),
  body('snoozeDays')
    .optional()
    .isInt({ min: 1, max: 30 })
    .withMessage('snoozeDays must be 1-30')
    .toInt(),
  handleValidation,
], bulkSnooze);

module.exports = router;