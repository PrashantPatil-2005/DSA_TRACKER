const { body, validationResult } = require('express-validator');
const { sendError } = require('../utils/response.helper');

// Handle validation errors
const handleValidation = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(err => ({
      field: err.path,
      message: err.msg,
    }));

    return sendError(
      res,
      'Validation failed. Please check your input.',
      400,
      formattedErrors
    );
  }

  next();
};

// Register validation
const validateRegister = [
  body('fullName')
    .trim()
    .notEmpty()
    .withMessage('Full name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Full name must be between 2 and 100 characters')
    .matches(/^[a-zA-Z\s'-]+$/)
    .withMessage('Full name can only contain letters, spaces, hyphens, and apostrophes'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .isEmail()
    .withMessage('Please enter a valid email address')
    .normalizeEmail()
    .isLength({ max: 255 })
    .withMessage('Email must not exceed 255 characters'),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .isLength({ max: 128 })
    .withMessage('Password must not exceed 128 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),

  body('username')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Username must be between 3 and 50 characters')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username can only contain letters, numbers, and underscores')
    .toLowerCase(),

  handleValidation,
];

// Login validation
const validateLogin = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .isEmail()
    .withMessage('Please enter a valid email address'),

  body('password')
    .notEmpty()
    .withMessage('Password is required'),

  handleValidation,
];

// Change password validation
const validateChangePassword = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),

  body('newPassword')
    .notEmpty()
    .withMessage('New password is required')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must contain uppercase, lowercase, and number'),

  handleValidation,
];

// Update profile validation
const validateUpdateProfile = [
  body('fullName')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Full name must be between 2 and 100 characters'),

  body('username')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Username must be between 3 and 50 characters')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username can only contain letters, numbers, and underscores'),

  body('bio')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio must not exceed 500 characters'),

  handleValidation,
];

// ============================================================
// CONSTANTS — allowed values for ENUM fields
// Keep these in sync with the MySQL ENUM definitions
// ============================================================
const VALID_DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const VALID_STATUSES     = ['Todo', 'Attempted', 'Solved', 'Revising'];
const VALID_PLATFORMS    = [
  'LeetCode', 'Codeforces', 'CodeChef', 'HackerRank',
  'HackerEarth', 'AtCoder', 'GeeksForGeeks', 'InterviewBit',
  'SPOJ', 'TopCoder', 'Other'
];
const VALID_TOPICS = [
  'Arrays', 'Strings', 'Linked List', 'Stack', 'Queue',
  'Binary Search', 'Sorting', 'Hashing', 'Two Pointers',
  'Sliding Window', 'Recursion', 'Backtracking',
  'Dynamic Programming', 'Greedy', 'Divide and Conquer',
  'Trees', 'Binary Trees', 'Binary Search Trees', 'Heaps',
  'Graphs', 'BFS', 'DFS', 'Shortest Path', 'Union Find',
  'Tries', 'Segment Trees', 'Fenwick Trees', 'Math',
  'Bit Manipulation', 'Matrix', 'Design', 'Other'
];

// ============================================================
// VALIDATION RULES: Add / Update Question
// ============================================================
const validateQuestion = [
  // Title — required
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Problem title is required')
    .isLength({ min: 2, max: 500 })
    .withMessage('Title must be between 2 and 500 characters'),

  // Platform — required, must be from allowed list
  body('platform')
    .trim()
    .notEmpty()
    .withMessage('Platform is required')
    .isIn(VALID_PLATFORMS)
    .withMessage(`Platform must be one of: ${VALID_PLATFORMS.join(', ')}`),

  // Problem URL — optional but must be valid URL if provided
  body('problemUrl')
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_tld: true })
    .withMessage('Problem URL must be a valid URL (http or https)')
    .isLength({ max: 1000 })
    .withMessage('URL must not exceed 1000 characters'),

  // Difficulty — required, must match ENUM
  body('difficulty')
    .notEmpty()
    .withMessage('Difficulty is required')
    .isIn(VALID_DIFFICULTIES)
    .withMessage('Difficulty must be Easy, Medium, or Hard'),

  // Topic — required
  body('topic')
    .trim()
    .notEmpty()
    .withMessage('Topic is required')
    .isLength({ max: 100 })
    .withMessage('Topic must not exceed 100 characters'),

  // Subtopic — optional
  body('subtopic')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 100 })
    .withMessage('Subtopic must not exceed 100 characters'),

  // Status — required
  body('status')
    .notEmpty()
    .withMessage('Status is required')
    .isIn(VALID_STATUSES)
    .withMessage('Status must be Todo, Attempted, Solved, or Revising'),

  // Time taken — optional, must be positive integer
  body('timeTakenMinutes')
    .optional({ checkFalsy: true })
    .isInt({ min: 1, max: 1440 })    // Max 24 hours
    .withMessage('Time taken must be between 1 and 1440 minutes')
    .toInt(),

  // Confidence level — optional 1-5
  body('confidenceLevel')
    .optional({ checkFalsy: true })
    .isInt({ min: 1, max: 5 })
    .withMessage('Confidence level must be between 1 and 5')
    .toInt(),

  // Date solved — optional, valid date
  body('dateSolved')
    .optional({ checkFalsy: true })
    .isISO8601()
    .withMessage('Date solved must be a valid date (YYYY-MM-DD)')
    .toDate(),

  // Notes — optional, max length
  body('notes')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 10000 })
    .withMessage('Notes must not exceed 10000 characters'),

  // Key learning — optional
  body('keyLearning')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Key learning must not exceed 2000 characters'),

  // Tags — optional array of strings
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),

  body('tags.*')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Each tag must not exceed 50 characters'),

  // Companies — optional array
  body('companies')
    .optional()
    .isArray()
    .withMessage('Companies must be an array'),

  body('companies.*')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Each company name must not exceed 100 characters'),

  // Is starred
  body('isStarred')
    .optional()
    .isBoolean()
    .withMessage('isStarred must be true or false')
    .toBoolean(),

  handleValidation,
];

// ============================================================
// VALIDATION RULES: Status Update (quick update)
// ============================================================
const validateStatusUpdate = [
  body('status')
    .notEmpty()
    .withMessage('Status is required')
    .isIn(VALID_STATUSES)
    .withMessage('Invalid status value'),

  handleValidation,
];

module.exports = {
  validateRegister,
  validateLogin,
  validateChangePassword,
  validateUpdateProfile,
  validateQuestion,
  validateStatusUpdate,
  handleValidation,
  VALID_DIFFICULTIES,
  VALID_STATUSES,
  VALID_PLATFORMS,
  VALID_TOPICS,
};
