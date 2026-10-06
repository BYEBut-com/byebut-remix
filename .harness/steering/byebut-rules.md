---
inclusion: auto
---

# ByeBut Kiro Steering Rules

**Reglas automáticas para agentes trabajando en este proyecto.**

## Context Files

- Always read `AGENTS.md` before proposing changes
- Consult `docs/SOURCE_OF_TRUTH.md` for stack and architecture
- Check current Supabase schema before creating tables or migrations

## Database Rules

- Use `devices_unified` table only
- Never execute migrations from `migrations.DEPRECATED/`
- Enable RLS on all user-facing tables
- Fail-fast: if Postgres/Redis unavailable, process must exit (no mock mode)

## Code Standards

- One logger instance (prefer `server/lib/logger.ts`)
- One analytics client (prefer `server/lib/posthogClient.ts`)
- Input validation with Zod schemas
- No hardcoded credentials or mock data in production paths

## File Organization

- No new markdown files in project root (use `docs/`)
- No committing `.env*` or `*.backup` files
- Archive exploratory/report files to `docs/_archive/YYYY-MM/`

## Pre-refactor Checks

- Read affected files before proposing changes
- Ask before refactoring more than 3 files
- Verify tests exist before modifying critical paths (auth, payments, device registration)

## Features Out of Scope (until 2026-08-31)

- CarbonNFT / yield / Verra integration
- `quantum_architecture.rs`
- Full CI with Playwright
- Go backend (optional, not critical)

Focus: device registration → heartbeat → RLS → storage mode config.

---

_Auto-loaded by Kiro on session start_
