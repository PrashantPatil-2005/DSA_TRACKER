// server.js — Final version with all routes registered

require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');
const path    = require('path');

require('./config/db');  // Test DB connection on startup

const app = express();

// ── Security ─────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin:      process.env.FRONTEND_URL || 'http://127.0.0.1:5500',
  credentials: true,
  methods:     ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}));

// ── Logging ───────────────────────────────────────────────────
if (process.env.NODE_ENV === 'development') app.use(morgan('dev'));

// ── Body parsing ──────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Static files ──────────────────────────────────────────────
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({
  success: true,
  message: 'DSA Tracker API running',
  timestamp: new Date().toISOString(),
  env: process.env.NODE_ENV,
}));

// ── API Routes ────────────────────────────────────────────────
const { apiLimiter } = require('./middleware/rateLimiter.middleware');
app.use('/api/', apiLimiter);

app.use('/api/auth',      require('./routes/auth.routes'));
app.use('/api/questions', require('./routes/question.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/revision',  require('./routes/revision.routes'));
app.use('/api/analytics', require('./routes/analytics.routes'));
app.use('/api/export',    require('./routes/export.routes'));

// ── SPA Fallback ──────────────────────────────────────────────
app.get('*', (req, res) => {
  if (!req.url.startsWith('/api')) {
    res.sendFile(path.join(frontendPath, 'index.html'));
  }
});

// ── Error handling ────────────────────────────────────────────
const { notFoundHandler, errorHandler } = require('./middleware/error.middleware');
app.use(notFoundHandler);
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n✅ DSA Tracker running on http://localhost:${PORT}\n`);
});

process.on('uncaughtException',    (e) => { console.error(e); process.exit(1); });
process.on('unhandledRejection',   (e) => { console.error(e); process.exit(1); });