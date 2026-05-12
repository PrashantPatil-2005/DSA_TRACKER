const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/auth.middleware');
const {
  getRevisionDue,
  markRevisionComplete,
} = require('../controllers/revision.controller');

router.use(protect);

router.get('/due', getRevisionDue);
router.put('/:id/complete', markRevisionComplete);

module.exports = router;