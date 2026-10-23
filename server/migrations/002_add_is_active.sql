-- Migration 002: Add is_active column to users table
-- Run once if your database was created before this column was added.

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
