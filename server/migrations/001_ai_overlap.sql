-- Migration 001: AI-assisted overlap detection
-- Run this once against your PostgreSQL database before restarting the server.

-- Enable trigram extension for fuzzy text similarity matching
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Add match_type column to distinguish exact vs AI-fuzzy overlaps
ALTER TABLE overlap_flags ADD COLUMN IF NOT EXISTS match_type VARCHAR(20) DEFAULT 'exact';

-- GIN index for fast similarity searches on institution names
CREATE INDEX IF NOT EXISTS idx_institutions_name_trgm ON institutions USING GIN(name gin_trgm_ops);
