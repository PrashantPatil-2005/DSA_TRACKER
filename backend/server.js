require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');

require('./config/db');

const authRoutes = require('./routes/auth.routes');
const questionRoutes = require('./routes/question.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const revisionRoutes = require('./routes/revision.routes');
const { errorHandler, notFoundHandler } = require('./middleware/error.middleware');
const logger = require('./utils/logger');

const app = express();
const frontendPath = path.join(__dirname, '..', 'frontend');

app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production',
}));

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://127.0.0.1:5500',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use(express.static(frontendPath));
logger.info(`Serving frontend from: ${frontendPath}`);

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'DSA Tracker API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    version: '1.0.0',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/revision', revisionRoutes);

app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log('=========================================');
  console.log('DSA Question Tracker - Server Running');
  console.log('=========================================');
  console.log(`Environment : ${process.env.NODE_ENV}`);
  console.log(`Backend URL : http://localhost:${PORT}`);
  console.log(`Health Check : http://localhost:${PORT}/api/health`);
  console.log('=========================================');
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception - shutting down', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', reason);
  process.exit(1);
});

module.exports = app;