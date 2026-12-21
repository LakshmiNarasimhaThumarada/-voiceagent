-- PostgreSQL initialization script for VoicePilot AI Jobs Portal
-- Executed automatically when the Docker volume is first created.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Dedicated schema reserved for LangGraph AsyncPostgresSaver checkpoints (Phase 7)
CREATE SCHEMA IF NOT EXISTS langgraph;
