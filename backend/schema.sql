-- VidDoc Roadmap PostgreSQL Schema
-- Run with: psql -U postgres -d viddoc_roadmap -f backend/schema.sql

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    daily_limit INTEGER NOT NULL DEFAULT 2 CHECK (daily_limit >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS video_lessons (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    source_url TEXT NOT NULL,
    platform VARCHAR(50),
    video_title TEXT,
    duration_seconds INTEGER,
    raw_transcript TEXT,
    roadmap_json JSONB NOT NULL,
    documentation_md TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP DEFAULT (CURRENT_TIMESTAMP + INTERVAL '7 days')
);

CREATE TABLE IF NOT EXISTS user_url_usage (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_url TEXT NOT NULL,
    used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Safe idempotent migrations for existing installations
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE video_lessons ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE video_lessons ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP DEFAULT (CURRENT_TIMESTAMP + INTERVAL '7 days');
UPDATE video_lessons SET expires_at = created_at + INTERVAL '7 days' WHERE expires_at IS NULL;

-- Replace legacy global source_url uniqueness with per-user uniqueness
ALTER TABLE video_lessons DROP CONSTRAINT IF EXISTS video_lessons_source_url_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_video_lessons_user_source_url
    ON video_lessons (user_id, source_url);

CREATE INDEX IF NOT EXISTS idx_video_lessons_created_at
    ON video_lessons (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_video_lessons_expires_at
    ON video_lessons (expires_at);

CREATE INDEX IF NOT EXISTS idx_video_lessons_platform
    ON video_lessons (platform);

CREATE INDEX IF NOT EXISTS idx_user_url_usage_user_date
    ON user_url_usage (user_id, used_at DESC);
