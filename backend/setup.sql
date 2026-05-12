-- DSA Tracker Database Setup
-- Run this file in MySQL to initialize the database

CREATE DATABASE IF NOT EXISTS dsa_tracker
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE dsa_tracker;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  username VARCHAR(50) UNIQUE,
  avatar_url VARCHAR(500) DEFAULT NULL,
  bio TEXT DEFAULT NULL,
  leetcode_username VARCHAR(100) DEFAULT NULL,
  codeforces_username VARCHAR(100) DEFAULT NULL,
  codechef_username VARCHAR(100) DEFAULT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  is_verified BOOLEAN DEFAULT FALSE,
  current_streak INT DEFAULT 0,
  longest_streak INT DEFAULT 0,
  last_active_date DATE DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Indexes for faster queries
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_is_active ON users(is_active);

-- Verify table creation
DESCRIBE users;
SHOW TABLES;
