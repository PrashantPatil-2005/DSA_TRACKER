const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { sendSuccess, sendError } = require('../utils/response.helper');
const logger = require('../utils/logger');

// Generate JWT Token
const generateToken = (user) => {
  return jwt.sign(
    { userId: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

// Format user for API response (never send password_hash)
const formatUser = (user) => ({
  id: user.id,
  fullName: user.full_name,
  email: user.email,
  username: user.username,
  avatarUrl: user.avatar_url,
  bio: user.bio,
  leetcodeUsername: user.leetcode_username,
  codeforcesUsername: user.codeforces_username,
  currentStreak: user.current_streak,
  longestStreak: user.longest_streak,
  createdAt: user.created_at,
});

// REGISTER
const register = async (req, res, next) => {
  try {
    const { fullName, email, password, username } = req.body;

    logger.info(`Registration attempt for email: ${email}`);

    // Check if email already exists
    const [existingUsers] = await db.execute(
      'SELECT id, email FROM users WHERE email = ?',
      [email.toLowerCase().trim()]
    );

    if (existingUsers.length > 0) {
      return sendError(
        res,
        'An account with this email already exists. Please login instead.',
        409
      );
    }

    // Check if username is taken
    if (username) {
      const [existingUsername] = await db.execute(
        'SELECT id FROM users WHERE username = ?',
        [username.toLowerCase().trim()]
      );

      if (existingUsername.length > 0) {
        return sendError(res, 'This username is already taken.', 409);
      }
    }

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    logger.info(`Password hashed for: ${email}`);

    // Insert user
    const [result] = await db.execute(
      `INSERT INTO users 
        (full_name, email, password_hash, username) 
       VALUES (?, ?, ?, ?)`,
      [
        fullName.trim(),
        email.toLowerCase().trim(),
        passwordHash,
        username ? username.toLowerCase().trim() : null,
      ]
    );

    const newUserId = result.insertId;

    logger.success(`New user registered: ID ${newUserId}, email: ${email}`);

    // Fetch the newly created user
    const [newUsers] = await db.execute(
      'SELECT * FROM users WHERE id = ?',
      [newUserId]
    );

    const newUser = newUsers[0];

    // Generate JWT
    const token = generateToken(newUser);

    return sendSuccess(
      res,
      'Account created successfully! Welcome to DSA Tracker.',
      {
        token,
        user: formatUser(newUser),
      },
      201
    );

  } catch (error) {
    logger.error('Registration error', error);
    next(error);
  }
};

// LOGIN
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    logger.info(`Login attempt for email: ${email}`);

    // Find user by email
    const [users] = await db.execute(
      'SELECT * FROM users WHERE email = ? AND is_active = TRUE',
      [email.toLowerCase().trim()]
    );

    if (users.length === 0) {
      return sendError(
        res,
        'Invalid email or password. Please try again.',
        401
      );
    }

    const user = users[0];

    // Compare password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      logger.warn(`Failed login attempt for: ${email}`);
      return sendError(
        res,
        'Invalid email or password. Please try again.',
        401
      );
    }

    // Update last active date
    await db.execute(
      'UPDATE users SET last_active_date = CURDATE() WHERE id = ?',
      [user.id]
    );

    // Generate JWT
    const token = generateToken(user);

    logger.success(`User logged in: ID ${user.id}, email: ${email}`);

    return sendSuccess(
      res,
      'Login successful! Welcome back.',
      {
        token,
        user: formatUser(user),
      }
    );

  } catch (error) {
    logger.error('Login error', error);
    next(error);
  }
};

// LOGOUT
const logout = async (req, res, next) => {
  try {
    logger.info(`User logged out: ID ${req.user?.userId}`);
    return sendSuccess(res, 'Logged out successfully.');
  } catch (error) {
    next(error);
  }
};

// GET CURRENT USER
const getMe = async (req, res, next) => {
  try {
    const [users] = await db.execute(
      `SELECT 
        id, full_name, email, username, avatar_url, bio,
        leetcode_username, codeforces_username, codechef_username,
        current_streak, longest_streak, last_active_date,
        is_active, is_verified, created_at
       FROM users 
       WHERE id = ? AND is_active = TRUE`,
      [req.user.userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User not found.', 404);
    }

    const user = users[0];

    return sendSuccess(res, 'User data retrieved.', {
      user: formatUser(user),
    });

  } catch (error) {
    logger.error('GetMe error', error);
    next(error);
  }
};

// UPDATE PROFILE
const updateProfile = async (req, res, next) => {
  try {
    const {
      fullName,
      username,
      bio,
      leetcodeUsername,
      codeforcesUsername,
      codechefUsername,
    } = req.body;

    const userId = req.user.userId;

    // Check if new username is taken
    if (username) {
      const [existing] = await db.execute(
        'SELECT id FROM users WHERE username = ? AND id != ?',
        [username.toLowerCase().trim(), userId]
      );

      if (existing.length > 0) {
        return sendError(res, 'This username is already taken.', 409);
      }
    }

    // Update user profile
    await db.execute(
      `UPDATE users SET
        full_name = COALESCE(?, full_name),
        username = COALESCE(?, username),
        bio = COALESCE(?, bio),
        leetcode_username = COALESCE(?, leetcode_username),
        codeforces_username = COALESCE(?, codeforces_username),
        codechef_username = COALESCE(?, codechef_username),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        fullName ? fullName.trim() : null,
        username ? username.toLowerCase().trim() : null,
        bio || null,
        leetcodeUsername || null,
        codeforcesUsername || null,
        codechefUsername || null,
        userId,
      ]
    );

    // Fetch updated user
    const [users] = await db.execute(
      'SELECT * FROM users WHERE id = ?',
      [userId]
    );

    logger.success(`Profile updated for user ID: ${userId}`);

    return sendSuccess(
      res,
      'Profile updated successfully.',
      { user: formatUser(users[0]) }
    );

  } catch (error) {
    logger.error('Update profile error', error);
    next(error);
  }
};

// CHANGE PASSWORD
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.userId;

    // Fetch user with password hash
    const [users] = await db.execute(
      'SELECT * FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User not found.', 404);
    }

    const user = users[0];

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password_hash
    );

    if (!isCurrentPasswordValid) {
      return sendError(res, 'Current password is incorrect.', 400);
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    // Update password
    await db.execute(
      'UPDATE users SET password_hash = ? WHERE id = ?',
      [newPasswordHash, userId]
    );

    logger.success(`Password changed for user ID: ${userId}`);

    return sendSuccess(res, 'Password changed successfully.');

  } catch (error) {
    logger.error('Change password error', error);
    next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword,
};