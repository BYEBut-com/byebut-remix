-- ByeBut Notebook Database Schema
-- SQLite schema for notebook management system
-- Created: 2026-10-04

-- Enable foreign keys
PRAGMA foreign_keys = ON;

-- Notebooks table
CREATE TABLE IF NOT EXISTS notebooks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    tags TEXT, -- JSON array
    language TEXT DEFAULT 'ES',
    author TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Sources table
CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY,
    notebook_id TEXT NOT NULL,
    source_type TEXT NOT NULL, -- 'pdf', 'docx', 'web', 'audio', 'video', 'text'
    path TEXT,
    url TEXT,
    content TEXT NOT NULL,
    title TEXT,
    page_count INTEGER,
    duration_seconds INTEGER,
    transcript TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
);

-- Artifacts table
CREATE TABLE IF NOT EXISTS artifacts (
    id TEXT PRIMARY KEY,
    notebook_id TEXT NOT NULL,
    artifact_type TEXT NOT NULL, -- 'mind_map', 'audio_overview', 'video_overview', 'flashcard_deck', 'infographic', 'slide_deck', 'report'
    created_at TEXT NOT NULL,
    FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
);

-- Chat sessions table
CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    notebook_id TEXT NOT NULL,
    topic TEXT,
    language TEXT DEFAULT 'ES',
    last_updated TEXT NOT NULL,
    FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
);

-- Chat messages table
CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL, -- 'user', 'assistant'
    content TEXT NOT NULL,
    citations TEXT, -- JSON array
    timestamp TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_sources_notebook_id ON sources(notebook_id);
CREATE INDEX IF NOT EXISTS idx_artifacts_notebook_id ON artifacts(notebook_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_notebook_id ON chat_sessions(notebook_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_notebooks_created_at ON notebooks(created_at);

-- Flashcard progress table
CREATE TABLE IF NOT EXISTS flashcard_progress (
    deck_id TEXT PRIMARY KEY,
    total_cards INTEGER NOT NULL,
    mastered INTEGER NOT NULL DEFAULT 0,
    missed INTEGER NOT NULL DEFAULT 0,
    last_studied TEXT NOT NULL
);
