const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { sendError } = require('../utils/response.helper');
const logger = require('../utils/logger');

// Protect routes — verify JWT
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendError(
        res,
        'Access denied. No authentication token provided. Please login.',
        401
      );
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return sendError(res, 'Access denied. Invalid token format.', 401);
    }

    // Verify JWT
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtError) {
      if (jwtError.name === 'TokenExpiredError') {
        return sendError(
          res,
          'Your session has expired. Please login again.',
          401
        );
      }
      return sendError(
        res,
        'Invalid authentication token. Please login again.',
        401
      );
    }

    // Verify user still exists in database
    const [users] = await db.execute(
      'SELECT id, email, full_name, is_active FROM users WHERE id = ? AND is_active = TRUE',
      [decoded.userId]
    );

    if (users.length === 0) {
      return sendError(
        res,
        'User account not found or has been deactivated.',
        401
      );
    }

    // Attach user info to request
    req.user = {
      userId: users[0].id,
      email: users[0].email,
      fullName: users[0].full_name,
    };

    next();

  } catch (error) {
    logger.error('Auth middleware error', error);
    next(error);
  }
};

// Optional auth — doesn't require token but sets req.user if valid
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.split(' ')[1];

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = { userId: decoded.userId, email: decoded.email };
      } catch {
        // Token invalid — continue without user
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { protect, optionalAuth };