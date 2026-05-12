// routes/question.routes.js
// All question-related API routes

const express = require('express');
const router = express.Router();

const {
  getAllQuestions,
  getQuestion,
  addQuestion,
  updateQuestion,
  deleteQuestion,
  updateStatus,
  toggleStar,
  getMeta,
} = require('../controllers/question.controller');

const { protect } = require('../middleware/auth.middleware');

const {
  validateQuestion,
  validateStatusUpdate,
} = require('../middleware/validate.middleware');

// Apply protect middleware to ALL routes
router.use(protect);

// META route — must be before /:id routes
router.get('/meta', getMeta);

// COLLECTION routes
router.get('/', getAllQuestions);
router.post('/', validateQuestion, addQuestion);

// ITEM routes
router.get('/:id', getQuestion);
router.put('/:id', validateQuestion, updateQuestion);
router.delete('/:id', deleteQuestion);

// SPECIAL ACTION routes
router.patch('/:id/status', validateStatusUpdate, updateStatus);
router.patch('/:id/star', toggleStar);

module.exports = router;
