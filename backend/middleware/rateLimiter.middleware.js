// middleware/rateLimiter.middleware.js
// ============================================================
// Rate limiting prevents brute-force attacks on auth routes
// and general API abuse
// ============================================================

const rateLimit = require('express-rate-limit');

/**
 * Strict limiter for auth routes
 * 10 requests per 15 minutes per IP
 * Prevents password brute-forcing
 */
const authLimiter = rateLimit({
  windowMs:         15 * 60 * 1000,  // 15 minutes
  max:              10,               // 10 attempts
  standardHeaders:  true,
  legacyHeaders:    false,
  message: {
    success: false,
    message: 'Too many attempts from this IP. Please try again in 15 minutes.',
  },
  // Skip successful requests from the count
  skipSuccessfulRequests: true,
});

/**
 * General API limiter
 * 200 requests per 15 minutes per IP
 */
const apiLimiter = rateLimit({
  windowMs:        15 * 60 * 1000,
  max:             200,
  standardHeaders: true,
  legacyHeaders:   false,
  message: {
    success: false,
    message: 'Too many requests. Please slow down.',
  },
});

/**
 * Strict limiter for password reset / sensitive actions
 */
const strictLimiter = rateLimit({
  windowMs:        60 * 60 * 1000,  // 1 hour
  max:             5,
  standardHeaders: true,
  legacyHeaders:   false,
  message: {
    success: false,
    message: 'Too many attempts. Please try again in 1 hour.',
  },
});

module.exports = { authLimiter, apiLimiter, strictLimiter };
