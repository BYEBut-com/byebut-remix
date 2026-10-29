# Implementation Plan: ByeBut Unified Platform Dashboard

## Overview

This implementation plan breaks down the ByeBut Unified Platform Dashboard into discrete, actionable tasks organized by implementation phases. The platform is an enterprise-grade, multi-tenant Progressive Web Application with comprehensive digital wellness monitoring, carbon footprint tracking, and NFT marketplace integration.

**Total Estimated Timeline:** 12-16 weeks  
**Team Size:** 3-5 developers  
**Complexity:** High

---

## Phase 1: Foundation (Weeks 1-3)

### Database Schema & Infrastructure

- [x] 1.1 Create core accounts and members tables
  - Create `accounts` table with account_type enum, subscription_tier, widget_layout JSONB
  - Create `account_members` table with member_role enum, status enum, metadata JSONB
  - Add indexes on foreign keys and frequently queried columns
  - Set up cascade delete relationships
  - _Requirements: 1.1-1.9, 3.1-3.10_
  - _Design: §3.1 Core Schema (accounts, account_members)_
  - **Verify:** Query tables exist with `\dt` in psql, check constraints with `\d+ accounts`
  - ✅ COMPLETED 2026-09-01 — see TASK_1.1_COMPLETED.md

- [x] 1.2 Create devices_unified extensions
  - Add `account_id` and `assigned_member_id` columns to existing `devices_unified` table
  - Create indexes on new columns
  - Migrate existing device data to link with accounts (if any exists)
  - _Requirements: 4.8, 20.2_
  - _Design: §3.1 Core Schema (devices_unified updates)_
  - **Verify:** Run `SELECT * FROM devices_unified LIMIT 1` to confirm new columns
  - ✅ COMPLETED 2026-09-01 — see TASK_1.2_COMPLETED.md

- [x] 1.3 Create widget and carbon tracking tables
  - Create `widget_layouts` table with widgets JSONB array, layout_name, is_default flag
  - Create `carbon_logs` table with activity_type enum, co2_saved_kg, calculation_factors JSONB
  - Create `carbon_stats` table with period_type enum, aggregated metrics, efficiency_score
  - Add appropriate indexes for time-series queries
  - _Requirements: 5.1-5.10, 6.1-6.10_
  - _Design: §3.1 Core Schema (widget_layouts, carbon_logs, carbon_stats)_
  - **Verify:** Insert and retrieve sample data from each table
  - ✅ COMPLETED 2026-09-01 — see TASK_1.3_VERIFICATION.md

- [x] 1.4 Create NFT and gamification tables
  - Create `nft_collection` table with nft_type enum, rarity enum, attributes JSONB
  - Create `eco_points_transactions` table with transaction_type enum, balance_after
  - Create `family_challenges` table with challenge_type, goal_type, progress JSONB
  - Create `onboarding_sessions` table with onboarding_method enum, session_token unique
  - _Requirements: 8.1-8.12, 9.1-9.9, 10.1-10.11, 4.1-4.11_
  - _Design: §3.1 Core Schema (all remaining tables)_
  - **Verify:** Check all enums with `SELECT enum_range(NULL::nft_type)`

- [x] 1.5 Implement Row-Level Security policies
  - Enable RLS on all tables
  - Create "Users can view their accounts" policy on accounts table
  - Create account membership validation policies on account_members
  - Create tenant isolation policies on widget_layouts, carbon_logs, carbon_stats
  - Create NFT and eco_points access policies
  - _Requirements: 2.1-2.9_
  - _Design: §3.2 RLS Policies (all policies)_
  - **Verify:** Test with different user contexts, attempt cross-tenant access (should fail)
  - ✅ COMPLETED 2026-09-01 — migration: 20260901000005_unified_dashboard_rls_policies.sql

- [x] 1.6 Create database migration scripts
  - Package all schema changes into numbered migration files (001_initial_schema.sql, 002_rls_policies.sql)
  - Create rollback migrations for each change
  - Document migration order and dependencies
  - _Requirements: All DB requirements_
  - _Design: §3.1, §3.2_
  - **Verify:** Run migrations up and down, confirm idempotency
  - ✅ COMPLETED 2026-09-01 — migration: 20260901000006_rollback_migration_infrastructure.sql

- [x] 1.7 Set up Redis cache infrastructure
  - Configure Redis connection with ioredis client
  - Implement cache key naming conventions (e.g., `byebut:dashboard:{accountId}`)
  - Create cache utility functions (get, set, delete, invalidate)
  - Set up connection pooling and error handling
  - _Requirements: 12.4-12.7_
  - _Design: §13 Performance Strategy (Redis caching)_
  - **Verify:** Test cache operations, confirm TTL works correctly
  - ✅ COMPLETED 2026-09-01 — files: server/lib/redis.ts, server/middleware/redis-init.ts

### Authentication & Authorization

- [x] 1.8 Implement Supabase Auth integration
  - Set up Supabase client configuration (browser and server variants)
  - Create auth context provider for React
  - Implement login, register, logout flows
  - Add session management and token refresh logic
  - _Requirements: 13.1-13.3_
  - _Design: §6.2 API Authentication & Authorization_
  - **Verify:** Complete login flow, check JWT token structure
  - ✅ COMPLETED 2026-09-01 — files: landing-next/src/lib/supabase-client.ts, landing-next/src/contexts/AuthContext.tsx

- [x] 1.9 Implement device JWT authentication
  - Create device JWT signing function using DEVICE_JWT_SECRET
  - Implement device JWT verification middleware
  - Add device registration endpoint that issues device JWTs
  - Create device heartbeat endpoint that validates device JWTs
  - _Requirements: 20.3, 20.4_
  - _Design: §6.2 API Authentication (Device JWT)_
  - **Verify:** Generate device token, validate it in heartbeat endpoint
  - ✅ COMPLETED 2026-09-01 — file: server/lib/device-jwt.ts

- [x] 1.10 Create auth middleware for Express
  - Implement `authenticateUser` middleware for Supabase JWT validation
  - Implement `requireAccountAccess` middleware with role checking
  - Add error handling for expired tokens and invalid signatures
  - Create middleware composition utilities
  - _Requirements: 2.4, 13.1_
  - _Design: §6.2 API Authentication (middleware examples)_
  - **Verify:** Test with valid/invalid tokens, verify 401/403 responses
  - ✅ COMPLETED 2026-09-01 — file: server/middleware/auth.ts

- [x] 1.11 Implement rate limiting
  - Set up Redis-based rate limiter with express-rate-limit
  - Configure standard limiter (100 req/min) and strict limiter (10 req/min)
  - Apply limiters to appropriate endpoints
  - Add rate limit headers to responses
  - _Requirements: 13.7, 13.8_
  - _Design: §12.2 Security Implementation (rate limiting)_
  - **Verify:** Exceed rate limits, confirm 429 responses
  - ✅ COMPLETED 2026-09-01 — file: server/middleware/rate-limit.ts

### Core API Foundation

- [x] 1.12 Set up Express server structure
  - Initialize Express app with TypeScript
  - Configure middleware (helmet, cors, body-parser, compression)
  - Set up error handling middleware
  - Create health check endpoint (/health)
  - Configure environment variables with dotenv
  - _Requirements: All API requirements_
  - _Design: §2.1 System Architecture, §6.1 API Endpoints_
  - **Verify:** Server starts, health check returns 200

- [x] 1.13 Create API route structure
  - Set up route modules: /api/dashboard, /api/onboarding, /api/carbon, /api/marketplace, /api/challenges
  - Implement route registration in main app
  - Add request logging with winston
  - Configure CORS for Next.js frontend
  - _Requirements: All API requirements_
  - _Design: §6.1 API Endpoints (all sections)_
  - **Verify:** All route prefixes respond with 404 or appropriate method not allowed
  - ✅ COMPLETED 2026-09-01 — files: server/routes/dashboard/* (index, accounts, members, dashboard-config, onboarding, devices)

- [x] 1.14 Implement input validation with Zod
  - Create Zod schemas for all request payloads (CreateAccountSchema, OnboardingSessionSchema, etc.)
  - Create validation middleware that uses Zod schemas
  - Add field-level error message formatting
  - Create reusable validation utilities
  - _Requirements: 13.9, 19.3_
  - _Design: §12.2 Security Implementation (input validation)_
  - **Verify:** Send invalid payloads, confirm 400 with field errors
  - ✅ COMPLETED 2026-09-01 — file: server/schemas/dashboard.ts

- [x] 1.15 Set up Supabase client for backend
  - Initialize Supabase client with service role key (for RLS bypass when needed)
  - Create database query utilities
  - Implement connection pooling configuration
  - Add query logging for debugging
  - _Requirements: All DB operations_
  - _Design: §3 Multi-Tenant Data Model_
  - **Verify:** Execute sample query, confirm connection works
  - ✅ COMPLETED 2026-09-01 — file: server/lib/supabase-server.ts

---

## Phase 2: Core Features (Weeks 4-7)

### Account Management API

- [x] 2.1 Implement account creation endpoint
  - POST /api/accounts - Create new account with owner assignment
  - Validate account_type enum and subscription_tier
  - Initialize default widget layout based on account type
  - Create account_member record for owner with member_role = owner
  - _Requirements: 1.1-1.7_
  - _Design: §6.1 Dashboard API_
  - **Verify:** Create account, check both accounts and account_members tables
  - ✅ COMPLETED 2026-09-01 — implemented in server/routes/dashboard/accounts.ts

- [x] 2.2 Implement account management endpoints
  - GET /api/accounts - List user's accounts (owned + member of)
  - GET /api/accounts/:id - Get single account details
  - PUT /api/accounts/:id - Update account (owner only)
  - DELETE /api/accounts/:id - Delete account with cascade (owner only)
  - _Requirements: 1.8, 1.9_
  - _Design: §6.1 Dashboard API_
  - **Verify:** Test all CRUD operations, verify RLS enforcement
  - ✅ COMPLETED 2026-09-01 — implemented in server/routes/dashboard/accounts.ts

- [x] 2.3 Implement member management endpoints
  - POST /api/accounts/:id/members - Invite member (admin/owner only)
  - GET /api/accounts/:id/members - List members
  - PUT /api/accounts/:id/members/:memberId - Update member role/status
  - DELETE /api/accounts/:id/members/:memberId - Remove member
  - _Requirements: 3.1-3.10_
  - _Design: §6.1 Dashboard API_
  - **Verify:** Test role-based access, verify parent can add child
  - ✅ COMPLETED 2026-09-01 — implemented in server/routes/dashboard/members.ts

### Device Onboarding API

- [x] 2.4 Implement QR code generation endpoint
  - POST /api/onboarding/generate-qr - Create onboarding_session with 5min expiry
  - Generate cryptographically random session_token
  - Generate QR code image using qrcode library
  - Return QR data URI and session details
  - _Requirements: 4.1, 4.2, 4.3_
  - _Design: §5.3 QR/PIN Onboarding Flow, §6.1 Onboarding API_
  - **Verify:** Generate QR, scan with phone, confirm valid JSON payload
  - ✅ COMPLETED 2026-09-01 — implemented in server/routes/dashboard/onboarding.ts (QR + PIN + verify + register)

- [x] 2.5 Implement PIN code generation endpoint
  - POST /api/onboarding/generate-pin - Create 6-digit PIN with 24h expiry
  - Ensure PIN is cryptographically random (crypto.randomInt)
  - Store hashed PIN in database
  - Return PIN and session details
  - _Requirements: 4.5, 4.6_
  - _Design: §5.3 QR/PIN Onboarding Flow, §6.1 Onboarding API_
  - **Verify:** Generate PIN, verify it's 6 digits, check expiry logic

- [x] 2.6 Implement onboarding verification endpoint
  - POST /api/onboarding/verify - Verify session_token or pin_code
  - Check expiry (NOW() < expires_at)
  - Update session status to active
  - Return account_id and device_agent_download_url
  - _Requirements: 4.3, 4.4, 4.7, 4.10_
  - _Design: §5.3 QR/PIN Onboarding Flow, §6.1 Onboarding API_
  - **Verify:** Verify valid/expired/invalid tokens, confirm proper responses

- [x] 2.7 Implement device registration endpoint
  - POST /api/devices/register - Create device in devices_unified
  - Validate onboarding session is active
  - Generate and return device JWT
  - Update onboarding_session with linked_device_id and status=completed
  - _Requirements: 4.8, 4.9, 20.2, 20.3_
  - _Design: §5.3 QR/PIN Onboarding Flow, §6.1 Onboarding API_
  - **Verify:** Complete full onboarding flow, device appears in DB

- [x] 2.8 Implement device heartbeat endpoint
  - POST /api/devices/heartbeat - Update device last_seen
  - Validate device JWT
  - Update device status to online
  - Accept and store telemetry data based on storage_mode
  - _Requirements: 20.4, 20.5, 20.6, 20.7_
  - _Design: §6.1 Device Agent Integration_
  - **Verify:** Send heartbeats, verify last_seen updates, test JWT validation

### Dashboard Configuration API

- [x] 2.9 Implement dashboard config endpoint
  - GET /api/dashboard/config - Return account, members, widgets, subscription, features
  - Load widget layout from cache (Redis) with 15min TTL
  - Fall back to database if cache miss
  - Return navigation items based on account_type
  - _Requirements: 5.4, 12.4_
  - _Design: §6.1 Dashboard API (GET /api/dashboard/config)_
  - **Verify:** Load dashboard, check response structure, verify cache hit/miss

- [x] 2.10 Implement widget layout save endpoint
  - PUT /api/dashboard/widgets - Save widget layout for user
  - Validate widgets JSONB structure with Zod
  - Update widget_layouts table
  - Invalidate Redis cache for this user
  - _Requirements: 5.4, 5.5, 5.9_
  - _Design: §6.1 Dashboard API (PUT /api/dashboard/widgets)_
  - **Verify:** Save layout, reload dashboard, confirm layout persists

- [x] 2.11 Implement dashboard stats endpoint
  - GET /api/dashboard/stats - Return overview statistics
  - Aggregate device counts (total, online, restricted)
  - Calculate screen time (today, weekly)
  - Fetch carbon data (today_kg, weekly_kg, monthly_kg)
  - Get eco_points balance and rank
  - _Requirements: 12.1, 12.2_
  - _Design: §6.1 Dashboard API (GET /api/dashboard/stats)_
  - **Verify:** Check stats accuracy, verify query performance (<500ms)

### Frontend Dashboard Shell

- [x] 2.12 Create Next.js app structure
  - Set up Next.js 14 App Router structure with (auth) and (dashboard) layout groups
  - Configure Tailwind CSS with design tokens
  - Set up TypeScript configuration
  - Create root layout with metadata and fonts
  - _Requirements: All frontend requirements_
  - _Design: §4.1 Next.js App Structure_
  - **Verify:** App builds successfully, pages render

- [x] 2.13 Create authentication pages
  - Create /login page with email/password form
  - Create /register page with account creation flow
  - Implement Supabase Auth integration in forms
  - Add loading states and error handling
  - Redirect to /dashboard after successful login
  - _Requirements: 13.1, 13.4_
  - _Design: §4.1 Next.js App Structure (app/(auth)/)_
  - **Verify:** Complete login flow, verify session persistence

- [x] 2.14 Create dashboard shell layout
  - Create (dashboard)/layout.tsx with navigation, sidebar, header
  - Implement responsive navigation (desktop sidebar, mobile menu)
  - Add user menu with account switcher and logout
  - Create breadcrumb navigation
  - _Requirements: All dashboard requirements_
  - _Design: §4.1 Component Architecture (DashboardShell)_
  - **Verify:** Navigate between pages, verify responsive behavior

- [x] 2.15 Implement dashboard overview page
  - Create (dashboard)/page.tsx with stats cards
  - Fetch data from GET /api/dashboard/stats
  - Display device counts, screen time, carbon saved, eco points
  - Add loading skeletons and error states
  - _Requirements: 12.1, 12.2_
  - _Design: §4.1 Component Architecture_
  - **Verify:** Dashboard loads with real data, loading states work

- [x] 2.16 Create widget grid system
  - Implement WidgetGrid.tsx with react-grid-layout
  - Add drag-and-drop functionality for widget repositioning
  - Implement responsive breakpoints (desktop, tablet, mobile)
  - Add widget add/remove controls
  - Save layout changes to backend
  - _Requirements: 5.3, 5.4, 5.5_
  - _Design: §4.1 Component Architecture (WidgetGrid), §4.2 RSC vs RCC_
  - **Verify:** Drag widgets, resize, save layout, reload page (layout persists)

- [x] 2.17 Create base widget component
  - Create WidgetContainer.tsx wrapper component
  - Add widget header with title, controls (minimize, maximize, remove)
  - Implement widget loading states
  - Add error boundaries for widget crashes
  - _Requirements: 5.1, 5.2_
  - _Design: §4.1 Component Architecture (WidgetContainer)_
  - **Verify:** Test with sample widget, verify controls work

### Core Widget Components

- [x] 2.18 Create Device Status Widget
  - Implement DeviceStatusWidget.tsx with device list
  - Fetch devices from /api/devices
  - Display device name, type, status (online/offline/restricted)
  - Show last_seen timestamp
  - Subscribe to real-time device updates (WebSocket)
  - _Requirements: 5.2, 7.4_
  - _Design: §4.1 Component Architecture (widgets/DeviceStatusWidget.tsx), §7.3 Widget Example_
  - **Verify:** Devices appear, status updates in real-time

- [x] 2.19 Create Screen Time Widget
  - Implement ScreenTimeWidget.tsx with time display
  - Fetch screen time from /api/dashboard/stats
  - Display today's usage, weekly chart (recharts)
  - Show limit and remaining time
  - Add visual progress bar
  - _Requirements: 5.2_
  - _Design: §4.1 Component Architecture (widgets/ScreenTimeWidget.tsx)_
  - **Verify:** Screen time displays correctly, chart renders

- [x] 2.20 Create Carbon Footprint Widget
  - Implement CarbonFootprintWidget.tsx with CO₂ counter
  - Fetch carbon data from /api/carbon/stats
  - Display today's CO₂ saved, trend indicator
  - Show equivalents (trees planted, km not driven)
  - Add animated counter (framer-motion)
  - Subscribe to real-time carbon updates
  - _Requirements: 6.1-6.10, 7.5_
  - _Design: §4.1 Component Architecture (widgets/CarbonFootprintWidget.tsx)_
  - **Verify:** Carbon data displays, counter animates, real-time updates work

---

## Phase 3: Advanced Features (Weeks 8-11)

### Carbon Tracking System

- [x] 3.1 Implement carbon calculation engine
  - Create carbonCalculator.ts with calculation logic
  - Implement CARBON_FACTORS constants (screen_off, low_brightness, etc.)
  - Implement DEVICE_MULTIPLIERS (phone, tablet, computer, smart_tv, console)
  - Implement TIME_MULTIPLIERS (peak, standard, off_peak)
  - Add calculateCarbonSaved() function with all factors
  - _Requirements: 6.1-6.5_
  - _Design: §8.1 CO₂ Calculation Factors, §8.2 Calculation Service_
  - **Verify:** Unit test all calculation scenarios, verify Property 5, 6, 9, 10

- [x] 3.2 Implement carbon logging endpoint
  - POST /api/carbon/log - Accept activity from device agent
  - Call calculateCarbonSaved() with input data
  - Insert carbon_logs record with calculation_factors
  - Update carbon_stats aggregations
  - Award eco_points proportional to CO₂ saved
  - Broadcast carbon_update event via WebSocket
  - _Requirements: 6.1-6.6, 9.1_
  - _Design: §6.1 Carbon Tracking API (POST /api/carbon/log)_
  - **Verify:** Log activity, verify DB records, check eco_points awarded

- [x] 3.3 Implement carbon stats endpoint
  - GET /api/carbon/stats - Return aggregated carbon data
  - Support period filtering (daily, weekly, monthly, yearly)
  - Calculate efficiency_score (0-100)
  - Return activity_breakdown and device_breakdown
  - Cache results in Redis with 5min TTL
  - _Requirements: 6.7, 6.8, 6.9_
  - _Design: §6.1 Carbon Tracking API (GET /api/carbon/stats)_
  - **Verify:** Query different periods, verify aggregations correct

- [x] 3.4 Implement carbon leaderboard endpoint
  - GET /api/carbon/leaderboard - Return rankings
  - Support family and global scopes
  - Calculate rankings by period (weekly, monthly, all_time)
  - Include user's rank and top N members
  - _Requirements: 6.9_
  - _Design: §6.1 Carbon Tracking API (GET /api/carbon/leaderboard)_
  - **Verify:** Check rankings accuracy, verify RLS isolation
  - ✅ COMPLETED 2026-09-01 - 30 tests passing, RLS isolation verified, ranking integrity validated

- [x] 3.5 Create carbon dashboard page
  - Create (dashboard)/carbon/page.tsx
  - Display total CO₂ saved with animated counter
  - Show historical chart (recharts line chart)
  - Display activity breakdown (pie chart)
  - Show device breakdown table
  - Add recommendations section
  - _Requirements: 6.1-6.10_
  - _Design: §4.1 Component Architecture (carbon/)_
  - **Verify:** All charts render, data accurate, interactions work

- [-] 3.6 Implement AI recommendations engine
  - Create generateCarbonRecommendations() function
  - Analyze user's carbon logs for patterns
  - Generate recommendations with difficulty and potential_savings
  - Support recommendation types: enable_auto_brightness, schedule_sleep_times, etc.
  - _Requirements: 29.1-29.10_
  - _Design: §8.2 Carbon Calculator (AI Recommendations)_
  - **Verify:** Generate recommendations, verify Property 27 (difficulty classification)

- [x] 3.7 Implement carbon offset marketplace
  - POST /api/carbon/offset/purchase - Purchase carbon credits
  - Deduct eco_points from user
  - Generate carbon_credit NFT with certificate
  - Create certificate PDF with unique ID
  - _Requirements: 22.1-22.10_
  - _Design: §6.1 Carbon Tracking API (POST /api/carbon/offset/purchase)_
  - **Verify:** Purchase offset, verify NFT created, certificate generated

### NFT Marketplace System

- [x] 3.8 Create NFT service layer
  - Implement NFTService class with methods: awardAchievementBadge, purchaseNFT, equipNFT
  - Implement atomic NFT purchase transaction (deduct buyer points, add seller points, transfer ownership)
  - Add NFT ownership validation
  - Implement single equipped NFT per type enforcement
  - _Requirements: 8.1-8.12_
  - _Design: §9.2 NFT Service_
  - **Verify:** Unit test all methods, verify Property 8, 12, 13, 14

- [x] 3.9 Implement NFT marketplace browse endpoint
  - ✅ COMPLETED 2026-09-01 — see marketplace.ts GET /api/marketplace/nfts
  - Caching with Redis (5min TTL) implemented
  - Zod validation with BrowseNFTsSchema
  - Filters: category, rarity, sort, pagination
  - GET /api/marketplace/nfts - List available NFTs
  - Support filtering by category, rarity
  - Support sorting (newest, popular, price_low, price_high)
  - Implement pagination
  - _Requirements: 8.1, 8.2_
  - _Design: §6.1 NFT Marketplace API (GET /api/marketplace/nfts)_
  - **Verify:** Browse marketplace, test filters and sorting

- [x] 3.10 Implement NFT purchase endpoint
  - POST /api/marketplace/purchase - Purchase NFT
  - ✅ Auth: authenticateUser + extractJWT middleware
  - ✅ Validation: PurchaseNFTSchema with Zod
  - ✅ Balance check: queries eco_points_transactions for latest balance_after
  - ✅ Call NFTService.purchaseNFT() for atomic transaction
  - ✅ Error handling: 400 insufficient/self-purchase, 403 not tradeable, 404 not found
  - ✅ Broadcast nft_purchased event (fire-and-forget)
  - ✅ Return 200 with { success, nft_id, eco_points_spent, new_balance }
  - _Requirements: 8.4, 8.5, 8.6_
  - _Design: §6.1 NFT Marketplace API (POST /api/marketplace/purchase)_
  - ✅ COMPLETED 2026-09-01 — marketplace.ts fully implements endpoint
  - Properties validated: 8 (atomic), 12 (debit/credit), 13 (sufficient balance)

- [x] 3.11 Implement NFT collection endpoint
  - GET /api/marketplace/collection - Get user's NFTs
  - Return all NFTs owned by member
  - Calculate total_value_eco_points
  - Return rarity_breakdown
  - _Requirements: 8.1_
  - _Design: §6.1 NFT Marketplace API (GET /api/marketplace/collection)_
  - **Verify:** Check collection, verify ownership filtering

- [-] 3.12 Implement NFT equip endpoint
  - POST /api/marketplace/equip - Equip NFT
  - Unequip previous NFT of same type
  - Mark new NFT as equipped
  - Apply theme if premium_skin type
  - _Requirements: 8.8, 8.9, 8.10_
  - _Design: §6.1 NFT Marketplace API (POST /api/marketplace/equip)_
  - **Verify:** Equip NFT, verify Property 14 (single equipped per type)

- [x] 3.13 Create NFT marketplace page
  - Create (dashboard)/marketplace/page.tsx
  - Display NFT grid with filters and sorting
  - Implement NFT card component with image, rarity, price
  - Add purchase modal with confirmation
  - Show user's eco_points balance
  - _Requirements: 8.1-8.12_
  - _Design: §4.1 Component Architecture (marketplace/)_
  - **Verify:** Browse marketplace, purchase NFT, verify UI updates

- [x] 3.14 Create NFT collection page
  - Create (dashboard)/marketplace/collection/page.tsx
  - Display user's NFT collection in grid
  - Show equipped indicator on NFTs
  - Add equip/unequip buttons
  - Display rarity breakdown stats
  - _Requirements: 8.1, 8.8, 8.9_
  - _Design: §4.1 Component Architecture (marketplace/collection/)_
  - **Verify:** View collection, equip NFT, see visual changes

- [x] 3.15 Implement P2P NFT trading
  - POST /api/marketplace/trade/offer - Create trade offer
  - POST /api/marketplace/trade/accept - Accept trade
  - PUT /api/marketplace/trade/cancel - Cancel trade
  - Implement atomic trade execution (swap NFTs or NFT for eco_points)
  - _Requirements: 23.1-23.11_
  - _Design: §9.2 NFT Service (trading), Req 23_
  - **Verify:** Create trade, accept, verify Property 23, 24 (atomicity, ownership validation)

### Eco Points & Challenges System

- [x] 3.16 Implement eco points endpoints
  - GET /api/eco-points/balance - Get current balance
  - GET /api/eco-points/transactions - Get transaction history with pagination
  - POST /api/eco-points/transfer - Transfer points between members (family only)
  - _Requirements: 9.1-9.9_
  - _Design: §6.1 Eco Points API_
  - **Verify:** Check balance, verify Property 7, 15 (non-negative balance)

- [x] 3.17 Implement challenges endpoints
  - GET /api/challenges - List active challenges for account
  - POST /api/challenges - Create new challenge (admin/parent only)
  - POST /api/challenges/:id/join - Join challenge
  - GET /api/challenges/:id/progress - Get progress for all participants
  - _Requirements: 10.1-10.11_
  - _Design: §6.1 Challenges API_
  - **Verify:** Create challenge, join, update progress
  - ✅ COMPLETED 2026-09-01 — see TASK_3.17_COMPLETED.md

- [x] 3.18 Implement challenge progress tracking
  - Create background job to update challenge progress
  - Calculate progress percentage from carbon_logs, screen_time, etc.
  - Check for challenge completion (progress >= 100%)
  - Award reward_eco_points to participants
  - Award reward_nft to top contributor
  - Broadcast challenge_progress events
  - _Requirements: 10.6-10.10_
  - _Design: §6.1 Challenges API (progress tracking)_
  - **Verify:** ✅ COMPLETED 2026-09-01 — see TASK_3.18_COMPLETED.md
  - **Bug Fixed:** Field name `amount` → `points` in eco_points_transactions insert
  - **Properties Verified:** Property 11 (bounds), Property 17 (reward distribution), Property 7 (balance non-negativity)

- [x] 3.19 Create challenges page
  - Create (dashboard)/challenges/page.tsx (family accounts only)
  - Display active, completed, expired challenges
  - Show progress bars for each challenge
  - Add challenge creation form (parents only)
  - Display participant contributions
  - _Requirements: 10.1-10.11_
  - _Design: §4.1 Component Architecture (family/challenges/)_
  - **Verify:** View challenges, join, see progress updates in real-time

- [-] 3.20 Create leaderboard widget
  - Implement LeaderboardWidget.tsx with rankings
  - Display top 10 members by eco_points or CO₂ saved
  - Highlight current user's rank
  - Show avatar, name, score
  - _Requirements: 5.2, 9.9_
  - _Design: §4.1 Component Architecture (widgets/LeaderboardWidget.tsx)_
  - **Verify:** Rankings accurate, user highlighted

### Real-Time WebSocket Integration

- [x] 3.21 Set up Rust WebSocket server
  - Implement Axum WebSocket server on port 8080
  - Create AppState with account_channels HashMap
  - Implement authentication from Supabase JWT
  - Create broadcast channels per account_id
  - _Requirements: 7.1, 7.2, 7.3_
  - _Design: §7.1 WebSocket Server (Rust Sidecar)_
  - **Verify:** Server starts, WebSocket endpoint accessible

- [x] 3.22 Implement WebSocket event handlers
  - Handle RealtimeEvent enum (DeviceStatusUpdate, CarbonUpdate, ChallengeProgress, NFTPurchased)
  - Implement event serialization with serde_json
  - Add connection lifecycle management (connect, disconnect, heartbeat)
  - Implement automatic reconnection with exponential backoff
  - _Requirements: 7.4-7.10_
  - _Design: §7.1 WebSocket Server (handle_socket function)_
  - **Verify:** Send events, verify received on client, verify Property 13 (channel isolation)
  - ✅ COMPLETED 2026-09-01 — see WEBSOCKET_EVENT_HANDLERS.md for integration guide

- [x] 3.23 Create broadcast endpoint for Express
  - POST /broadcast (internal endpoint) - Trigger WebSocket broadcast
  - Accept account_id and event payload
  - Forward to Rust WebSocket server
  - _Requirements: 7.4-7.7_
  - _Design: §7.1 WebSocket Server (broadcast_endpoint)_
  - **Verify:** Trigger broadcast from API, confirm clients receive event
  - ✅ COMPLETED 2026-09-02 — see TASK_3_23_COMPLETED.md

- [x] 3.24 Implement frontend WebSocket hook
  - Create useRealtime() hook with connection management
  - Implement authentication on connection open
  - Handle incoming events and dispatch to callbacks
  - Add automatic reconnection with 5-second interval
  - _Requirements: 7.8, 7.9_
  - _Design: §7.2 Frontend Real-Time Hook_
  - **Verify:** Connect from dashboard, receive events, test reconnection
  - ✅ COMPLETED 2026-09-02 — see TASK_3_24_COMPLETED.md

- [-] 3.25 Integrate WebSocket into widgets
  - Update DeviceStatusWidget to subscribe to device_status events
  - Update CarbonFootprintWidget to subscribe to carbon_update events
  - Update ChallengesWidget to subscribe to challenge_progress events
  - Update NFTCollection to subscribe to nft_purchased events
  - _Requirements: 7.4-7.7_
  - _Design: §7.3 Widget Real-Time Update Example_
  - **Verify:** Real-time updates visible in all widgets

---

## Phase 4: Polish & Enhancement (Weeks 12-14)

### Progressive Web App Implementation

- [-] 4.1 Create PWA manifest
  - Implement app/manifest.ts with Next.js 14 metadata
  - Configure icons (72x72 to 512x512)
  - Add shortcuts for dashboard, carbon, marketplace, add device
  - Add screenshots for install prompt
  - _Requirements: 11.1, 11.2_
  - _Design: §5.2 PWA Manifest_
  - **Verify:** Lighthouse audit shows installable PWA

- [~] 4.2 Implement service worker
  - Create public/service-worker.js with caching strategies
  - Implement install event with precache of essential assets
  - Implement fetch event with network-first for API, cache-first for assets
  - Add offline fallback page
  - _Requirements: 11.3-11.7_
  - _Design: §5.1 Service Worker Strategy_
  - **Verify:** Test offline, verify cached assets served

- [~] 4.3 Implement background sync
  - Add sync event handler for carbon-logs and widget-layout
  - Implement IndexedDB queue for pending operations
  - Create SyncService class with addToQueue, syncAll methods
  - Trigger sync when connection restored
  - _Requirements: 11.8, 11.9_
  - _Design: §5.1 Service Worker (background sync), §10.2 Sync Service_
  - **Verify:** Make changes offline, go online, verify sync happens

- [~] 4.4 Implement push notifications
  - Add push event handler in service worker
  - Implement notification click handler with URL navigation
  - Create notification permission request flow in UI
  - Add notification preferences to user settings
  - _Requirements: 11.10, 26.1-26.12_
  - _Design: §5.1 Service Worker (push notifications)_
  - **Verify:** Send test notification, click, verify navigation

- [~] 4.5 Implement notification system
  - Create notifications table in database
  - POST /api/notifications/send - Send notification
  - GET /api/notifications - Get user's notifications
  - PUT /api/notifications/:id/read - Mark as read
  - Implement notification types (device_alert, challenge_update, etc.)
  - _Requirements: 26.1-26.12_
  - _Design: Requirement 26_
  - **Verify:** Send notification, verify delivery via push/WebSocket/in-app, verify Property 26

- [~] 4.6 Create notification center UI
  - Add notification bell icon in header with unread count
  - Create NotificationPanel component with list
  - Display notifications grouped by date
  - Add mark as read functionality
  - Add notification preferences page
  - _Requirements: 26.11, 26.12_
  - _Design: §4.1 Component Architecture_
  - **Verify:** View notifications, mark as read, verify badge updates

### Account Type Specific Features

- [x] 4.7 Implement family account features
  - Create (dashboard)/family/children/page.tsx with children overview
  - Add screen time limit setting for children
  - Create family challenges page (reuse from 3.19)
  - Add parental controls UI
  - _Requirements: 16.1, 16.5_
  - _Design: §4.1 Component Architecture (family/)_
  - **Verify:** Test as parent role, verify child controls work
  - ✅ COMPLETED 2026-09-01 — see TASK_4.7_COMPLETED.md

- [x] 4.8 Implement enterprise account features
  - Create (dashboard)/enterprise/employees/page.tsx
  - Create departments management page
  - Add productivity analytics dashboard
  - Restrict access to manager/admin roles
  - _Requirements: 16.2, 16.6_
  - _Design: §4.1 Component Architecture (enterprise/)_
  - **Verify:** Test as manager role, view employee aggregations
  - ✅ COMPLETED 2026-09-01 — see TASK_4.8_COMPLETED.md

- [x] 4.9 Implement school account features
  - Create (dashboard)/school/students/page.tsx
  - Create classrooms management page
  - Add student device usage by classroom
  - Restrict access to teacher/staff roles
  - _Requirements: 16.3, 16.7_
  - _Design: §4.1 Component Architecture (school/)_
  - **Verify:** Test as teacher role, view classroom data
  - ✅ COMPLETED 2026-09-01 — see TASK_4.9_COMPLETED.md

- [~] 4.10 Implement government account features
  - Create (dashboard)/government/institutions/page.tsx
  - Create public areas management page
  - Display kiosk device monitoring
  - _Requirements: 16.4_
  - _Design: §4.1 Component Architecture (government/)_
  - **Verify:** Test government account, verify UI differences

- [x] 4.11 Implement dynamic navigation based on account type
  - Update dashboard layout to show/hide nav items by account_type
  - Create navigation config with role/type permissions
  - Implement route guards for account-type-specific pages
  - _Requirements: 16.8_
  - _Design: §4.1 Component Architecture (navigation)_
  - **Verify:** Switch account types, verify nav changes
  - ✅ COMPLETED 2026-09-01 — see TASK_4.11_COMPLETED.md
  - **Files:** navigation-config.ts, DashboardShell.tsx

### Subscription & Billing

- [-] 4.12 Implement subscription tier enforcement
  - Create middleware to check subscription_tier for features
  - Enforce device limits (free: 5, basic: 20, premium: 100, enterprise: unlimited)
  - Enforce member limits (free: 3, basic: 10, premium: 50, enterprise: unlimited)
  - Add feature flags based on tier
  - _Requirements: 17.1-17.5_
  - _Design: Requirement 17_
  - **Verify:** Test limits, verify Property 21 (free tier device limit)

- [~] 4.13 Create billing page
  - Create (dashboard)/settings/billing/page.tsx
  - Display current tier and usage
  - Show upgrade options with pricing
  - Add subscription status (active, cancelled, expired, trial)
  - Handle expired subscriptions with access restrictions
  - _Requirements: 17.6-17.10_
  - _Design: §4.1 Component Architecture (settings/billing/)_
  - **Verify:** View billing, test tier restrictions

### Internationalization (i18n)

- [-] 4.14 Set up i18n infrastructure
  - Install next-intl or react-i18next
  - Create translation files for en, es, pt
  - Set up locale detection and persistence
  - Configure Next.js middleware for locale routing
  - _Requirements: 14.1, 14.2_
  - _Design: Requirement 14_
  - **Verify:** Switch languages, verify all text translates

- [~] 4.15 Translate UI components
  - Extract all hardcoded strings to translation keys
  - Translate buttons, labels, headings, tooltips, error messages
  - Translate widget titles and descriptions
  - Add translation keys to validation error messages
  - _Requirements: 14.3, 14.4_
  - _Design: Requirement 14_
  - **Verify:** Check all pages in all 3 languages

- [~] 4.16 Implement locale-specific formatting
  - Format dates with date-fns and locale
  - Format numbers and currency by locale
  - Add RTL layout support preparation
  - Implement fallback to English for missing translations
  - _Requirements: 14.5, 14.6, 14.7, 14.8_
  - _Design: Requirement 14_
  - **Verify:** Check date/number formats in different locales

### Accessibility (WCAG 2.1 AA)

- [-] 4.17 Implement keyboard navigation
  - Ensure all interactive elements are keyboard accessible
  - Add visible focus indicators (outline)
  - Implement skip navigation links
  - Add keyboard shortcuts for common actions
  - _Requirements: 15.3, 15.7, 15.9_
  - _Design: Requirement 15_
  - **Verify:** Navigate dashboard with keyboard only, verify tab order

- [~] 4.18 Add ARIA labels and semantic HTML
  - Add ARIA labels to all icons and interactive elements
  - Use proper heading hierarchy (h1 → h2 → h3)
  - Add ARIA live regions for dynamic content updates
  - Use semantic HTML elements (nav, main, article, aside)
  - _Requirements: 15.4, 15.5, 15.8_
  - _Design: Requirement 15_
  - **Verify:** Test with screen reader (NVDA/JAWS), verify announcements

- [~] 4.19 Ensure color contrast compliance
  - Audit all text for WCAG AA contrast ratios (4.5:1 normal, 3:1 large)
  - Adjust colors in design tokens if needed
  - Add text alternatives for all images and icons
  - Ensure focus indicators meet 3:1 contrast
  - _Requirements: 15.1, 15.2, 15.6_
  - _Design: §11.1 Design Tokens_
  - **Verify:** Run axe DevTools, verify no contrast issues

- [~] 4.20 Add captions and transcripts
  - Add captions to any video content
  - Provide transcripts for audio content
  - Add alt text to all images
  - _Requirements: 15.10_
  - _Design: Requirement 15_
  - **Verify:** Check all media has alternatives

### Performance Optimization

- [x] 4.21 Implement code splitting and lazy loading
  - Use Next.js dynamic imports for widgets below fold
  - Lazy load charts (recharts) and heavy components
  - Split route bundles automatically with App Router
  - Implement progressive image loading
  - _Requirements: 12.8, 12.9_
  - _Design: §13.1 Performance Strategy (frontend)_
  - **Verify:** Check bundle sizes with webpack-bundle-analyzer, target <200KB initial

- [~] 4.22 Optimize images and fonts
  - Use Next.js Image component for all images
  - Convert images to WebP format
  - Self-host fonts with preload
  - Add font-display: swap to CSS
  - _Requirements: 12.10_
  - _Design: §13.1 Performance Strategy (frontend)_
  - **Verify:** Lighthouse audit, check image optimization

- [~] 4.23 Implement API response caching
  - Enable gzip/brotli compression in Express
  - Cache dashboard config in Redis (15min TTL)
  - Cache device status in Redis (30s TTL)
  - Cache carbon stats in Redis (5min TTL)
  - Implement cache invalidation on mutations
  - _Requirements: 12.4-12.7, 12.11_
  - _Design: §13.1 Performance Strategy (caching)_
  - **Verify:** Check Redis hit rates, measure API response times

- [~] 4.24 Optimize database queries
  - Add covering indexes on frequently queried columns
  - Use EXPLAIN ANALYZE to identify slow queries
  - Implement query result pagination
  - Create materialized views for carbon_stats aggregations
  - _Requirements: 12.4_
  - _Design: §13.1 Performance Strategy (database)_
  - **Verify:** All queries <100ms, no missing indexes

- [~] 4.25 Implement Web Vitals monitoring
  - Create reportWebVitals() function
  - Send metrics to /api/analytics/vitals endpoint
  - Monitor LCP, FID, CLS
  - Add performance marks for critical operations
  - _Requirements: 12.1, 12.2, 12.3_
  - _Design: §13.2 Performance Monitoring_
  - **Verify:** Lighthouse scores 90+, LCP <2.5s, FID <100ms, CLS <0.1

### Cross-Platform Desktop Applications

- [~] 4.26 Set up desktop app framework
  - Choose framework (.NET MAUI, Electron, or Tauri)
  - Initialize desktop project structure
  - Configure build process for Windows, macOS, Linux
  - Set up code sharing with web app (API client, types)
  - _Requirements: 24.1, 24.2_
  - _Design: Requirement 24_
  - **Verify:** Desktop app builds for all platforms

- [~] 4.27 Implement desktop app features
  - Integrate same Supabase Auth flow
  - Store auth tokens in OS secure storage (Keychain, Credential Manager)
  - Render widget-based dashboard (reuse web components if possible)
  - Implement OS notifications
  - Add system tray/menu bar integration
  - _Requirements: 24.3-24.10_
  - _Design: Requirement 24_
  - **Verify:** Desktop app feature parity with web, auth works, notifications show

### Age-Based Smart Configuration

- [~] 4.28 Implement age-based preset system
  - Define preset configurations for age groups (0-5, 6-12, 13-17, 18+)
  - Create preset suggestion logic when adding child members
  - Implement preset application (screen time limits, app restrictions, bedtime rules)
  - Store applied preset in member_metadata
  - _Requirements: 21.1-21.8_
  - _Design: Requirement 21_
  - **Verify:** Add child, verify preset suggested, apply, verify Property 21 (age matching)

- [~] 4.29 Create preset configuration UI
  - Add age-based preset wizard in member creation flow
  - Display suggested settings with accept/modify/reject options
  - Allow manual adjustment of preset values
  - Show preset change suggestions when child ages into new category
  - _Requirements: 21.5, 21.8_
  - _Design: Requirement 21_
  - **Verify:** Create child member, see presets, modify, apply

### Data Export & Audit Logging

- [~] 4.30 Implement data export
  - POST /api/export/request - Generate data export
  - Include all account data (account, members, devices, carbon, NFTs, eco points, challenges)
  - Generate JSON file and store temporarily
  - Return download link valid for 24 hours
  - _Requirements: 18.1-18.3_
  - _Design: Requirement 18_
  - **Verify:** Export data, download, verify completeness per Property 18

- [~] 4.31 Implement audit logging
  - Create audit_logs table with timestamp, user_id, action, resource_type, old_value, new_value
  - Log sensitive operations (member add/remove, device registration, subscription changes, exports, deletions)
  - GET /api/audit-logs - View logs (owners only)
  - Add filtering by date range, user, action type
  - Retain logs for 90 days minimum
  - _Requirements: 18.4-18.7_
  - _Design: Requirement 18_
  - **Verify:** Perform sensitive action, check audit log entry

- [~] 4.32 Implement GDPR data deletion
  - POST /api/export/delete - Delete all user data
  - Cascade delete all related records
  - Log deletion in audit_logs before deletion
  - Send confirmation email
  - _Requirements: 13.15_
  - _Design: §12.1 Security Measures (privacy)_
  - **Verify:** Delete account, verify all data removed

### Widget Marketplace

- [~] 4.33 Create widget marketplace infrastructure
  - Create widget_marketplace table with widget metadata
  - Add available_widgets JSONB array to accounts
  - Implement widget sandboxing for custom widgets
  - _Requirements: 27.1-27.10_
  - _Design: Requirement 27_
  - **Verify:** Widget marketplace table exists, sample widgets added

- [~] 4.34 Implement widget marketplace page
  - Create (dashboard)/settings/widgets/marketplace/page.tsx
  - Display available widgets with name, description, preview, rating
  - Add category filters (productivity, wellness, entertainment, education)
  - Implement widget installation (add to available_widgets)
  - Enforce subscription tier limits (free: 5 custom widgets)
  - _Requirements: 27.1-27.7_
  - _Design: Requirement 27_
  - **Verify:** Browse marketplace, install widget, verify tier limits

### Analytics Dashboard

- [~] 4.35 Implement analytics endpoints
  - GET /api/analytics/screen-time - Time-series screen time data
  - GET /api/analytics/device-usage - Device usage distribution
  - GET /api/analytics/carbon-trends - Carbon savings trends
  - Cache analytics in Redis with 1-hour TTL
  - _Requirements: 28.1-28.12_
  - _Design: Requirement 28_
  - **Verify:** Query analytics, verify aggregations correct

- [~] 4.36 Create analytics dashboard page
  - Create (dashboard)/analytics/page.tsx (owners/admins only)
  - Display screen time trends (line chart)
  - Display device usage distribution (pie chart)
  - Display carbon savings trends (area chart)
  - Show period-over-period changes (%, arrows)
  - Add date range filters (7d, 30d, 90d, 1y, custom)
  - Highlight anomalies (spikes, offline devices)
  - _Requirements: 28.1-28.12_
  - _Design: Requirement 28_
  - **Verify:** View analytics, test filters, export CSV

---

## Phase 5: Testing & Documentation (Weeks 15-16)

### Unit Testing

- [~] 5.1 Write unit tests for carbon calculator
  - Test calculateCarbonSaved() with all activity types
  - Test device multipliers application
  - Test time-of-day multipliers
  - Test equivalent calculations (trees, km)
  - **Property 5:** Verify calculation consistency for identical inputs
  - **Property 6:** Verify calculation non-negativity
  - **Property 9:** Verify carbon amount always >= 0
  - **Property 10:** Verify equivalent formulas correct
  - _Requirements: 6.1-6.10_
  - _Design: §14.3 Example Test Cases (carbon-calculator.test.ts)_
  - **Target Coverage:** 100%

- [~] 5.2 Write unit tests for auth middleware
  - Test authenticateUser with valid/invalid/expired tokens
  - Test requireAccountAccess with different roles
  - Test RLS policy enforcement
  - **Property 3:** Verify account ownership uniqueness
  - **Property 4:** Verify unauthorized access returns 403
  - **Property 18:** Verify JWT expiry enforcement
  - _Requirements: 2.1-2.9, 13.1-13.3_
  - _Design: §6.2 API Authentication & Authorization_
  - **Target Coverage:** 90%

- [~] 5.3 Write unit tests for NFT service
  - Test awardAchievementBadge() creates correct NFT
  - Test purchaseNFT() atomic transaction
  - Test equipNFT() single equipped per type
  - **Property 8:** Verify NFT ownership transfer correct
  - **Property 12:** Verify purchase points conservation
  - **Property 13:** Verify sufficient balance validation
  - **Property 14:** Verify single equipped NFT per type
  - _Requirements: 8.1-8.12_
  - _Design: §9.2 NFT Service_
  - **Target Coverage:** 100%

- [~] 5.4 Write unit tests for widget layout
  - Test widget layout save/load round-trip
  - Test widget validation with Zod
  - Test widget rendering based on enabled flag
  - **Property 4:** Verify widget layout round-trip preservation
  - **Property 16:** Verify widget enabled rendering
  - _Requirements: 5.1-5.10_
  - _Design: §4.1 Component Architecture_
  - **Target Coverage:** 85%

- [~] 5.5 Write unit tests for eco points
  - Test eco points transaction creation
  - Test balance calculation
  - Test negative balance prevention
  - **Property 7:** Verify eco points balance non-negative
  - **Property 15:** Verify balance_after >= 0
  - _Requirements: 9.1-9.9_
  - _Design: §6.1 Eco Points API_
  - **Target Coverage:** 100%

- [~] 5.6 Write unit tests for challenges
  - Test challenge creation and validation
  - Test progress tracking and bounds
  - Test completion and reward distribution
  - **Property 11:** Verify challenge progress bounds
  - **Property 17:** Verify reward distribution
  - _Requirements: 10.1-10.11_
  - _Design: §6.1 Challenges API_
  - **Target Coverage:** 90%

- [~] 5.7 Write unit tests for sync service
  - Test addToQueue(), getUnsynced(), markSynced()
  - Test syncAll() with success and failure cases
  - Test IndexedDB operations
  - _Requirements: 11.8, 11.9_
  - _Design: §10.2 Sync Service_
  - **Target Coverage:** 85%

- [~] 5.8 Write unit tests for rate limiting
  - Test rate limit enforcement
  - Test Redis counter increment
  - **Property 19:** Verify rate limit rejection after threshold
  - _Requirements: 13.7, 13.8_
  - _Design: §12.2 Security Implementation_
  - **Target Coverage:** 95%

### Integration Testing

- [~] 5.9 Write integration tests for onboarding API
  - Test POST /api/onboarding/generate-qr full flow
  - Test POST /api/onboarding/generate-pin full flow
  - Test POST /api/onboarding/verify with valid/expired sessions
  - Test POST /api/devices/register with session linkage
  - **Property 5:** Verify onboarding session expiry validation
  - **Property 10:** Verify session expiry check correct
  - _Requirements: 4.1-4.11_
  - _Design: §14.3 Example Test Cases (onboarding.integration.test.ts)_
  - **Target Coverage:** 70%

- [~] 5.10 Write integration tests for dashboard API
  - Test GET /api/dashboard/config with cache
  - Test PUT /api/dashboard/widgets with validation
  - Test GET /api/dashboard/stats aggregations
  - _Requirements: 5.1-5.10, 12.1-12.7_
  - _Design: §6.1 Dashboard API_
  - **Target Coverage:** 70%

- [~] 5.11 Write integration tests for carbon API
  - Test POST /api/carbon/log with calculation
  - Test GET /api/carbon/stats with filtering
  - Test GET /api/carbon/leaderboard with rankings
  - Test POST /api/carbon/offset/purchase with NFT creation
  - **Property 22:** Verify carbon offset NFT generation
  - **Property 26:** Verify carbon stats aggregation consistency
  - _Requirements: 6.1-6.10, 22.1-22.10_
  - _Design: §6.1 Carbon Tracking API_
  - **Target Coverage:** 70%

- [~] 5.12 Write integration tests for marketplace API
  - Test GET /api/marketplace/nfts with filters
  - Test POST /api/marketplace/purchase atomic transaction
  - Test POST /api/marketplace/equip with unequip logic
  - Test POST /api/marketplace/trade with P2P flow
  - **Property 23:** Verify NFT trade atomicity
  - **Property 24:** Verify trade offer ownership validation
  - _Requirements: 8.1-8.12, 23.1-23.11_
  - _Design: §6.1 NFT Marketplace API_
  - **Target Coverage:** 70%

- [~] 5.13 Write integration tests for subscription enforcement
  - Test device limit enforcement per tier
  - Test member limit enforcement per tier
  - Test feature flag restrictions
  - **Property 21:** Verify subscription tier device limit (free = 5)
  - _Requirements: 17.1-17.10_
  - _Design: Requirement 17_
  - **Target Coverage:** 70%

- [~] 5.14 Write integration tests for multi-tenant isolation
  - Test RLS policies prevent cross-tenant access
  - Test account membership validation
  - **Property 1:** Verify multi-tenant query isolation
  - **Property 2:** Verify RLS policy enforcement
  - **Property 27:** Verify RLS universal enforcement
  - _Requirements: 2.1-2.9_
  - _Design: §3.2 RLS Policies_
  - **Target Coverage:** 80%

### End-to-End Testing

- [~] 5.15 Write E2E test for account creation and onboarding
  - Test: Create account → Add family members → QR device onboarding → Dashboard load
  - Verify account creation with correct owner role
  - Verify QR code generation and expiry
  - Verify device appears in dashboard after registration
  - Verify real-time notification of device connection
  - **Property 25:** Verify QR onboarding time bound (<10s)
  - _Requirements: 1.1-1.9, 4.1-4.11, 25.1-25.10_
  - _Design: §14.3 Example Test Cases (dashboard-onboarding.spec.ts)_

- [~] 5.16 Write E2E test for widget customization
  - Test: Login → Dashboard → Customize widgets → Save → Reload
  - Verify drag-and-drop works
  - Verify widget enable/disable works
  - Verify layout persists after reload
  - _Requirements: 5.1-5.10_
  - _Design: §4.1 Component Architecture_

- [~] 5.17 Write E2E test for carbon tracking flow
  - Test: Device logs activity → Carbon update appears → View stats → Purchase offset
  - Verify carbon log processed
  - Verify CO₂ calculation correct
  - Verify eco_points awarded
  - Verify real-time widget update
  - Verify offset purchase creates NFT
  - _Requirements: 6.1-6.10, 22.1-22.10_
  - _Design: §8 Carbon Calculation Engine_

- [~] 5.18 Write E2E test for NFT marketplace
  - Test: Browse marketplace → Filter NFTs → Purchase → Equip → View in collection
  - Verify filtering works
  - Verify purchase deducts eco_points
  - Verify NFT appears in collection
  - Verify equip unequips previous NFT of same type
  - _Requirements: 8.1-8.12_
  - _Design: §9 NFT Marketplace Integration_

- [~] 5.19 Write E2E test for family challenges
  - Test: Create challenge → Members join → Progress updates → Challenge completes → Rewards distributed
  - Verify challenge creation (parents only)
  - Verify members can join
  - Verify progress tracking
  - Verify rewards awarded on completion
  - _Requirements: 10.1-10.11_
  - _Design: §6.1 Challenges API_

- [~] 5.20 Write E2E test for PWA offline functionality
  - Test: Load dashboard online → Go offline → Interact with cached pages → Go online → Verify sync
  - Verify service worker caches assets
  - Verify offline page served when unavailable
  - Verify background sync triggers on reconnection
  - _Requirements: 11.1-11.11_
  - _Design: §5 PWA Implementation_

- [~] 5.21 Write E2E test for real-time updates
  - Test: Open dashboard in two browsers → Trigger event in one → Verify updates in other
  - Verify device status updates
  - Verify carbon updates
  - Verify challenge progress updates
  - Verify NFT purchase notifications
  - **Property 13:** Verify WebSocket account channel isolation
  - _Requirements: 7.1-7.10_
  - _Design: §7 Real-Time Architecture_

- [~] 5.22 Write E2E test for notifications
  - Test: Device goes offline → Notification sent → Click notification → Navigate to device page
  - Verify push notification received
  - Verify WebSocket notification received
  - Verify in-app notification appears
  - **Property 26:** Verify notification delivery guarantee
  - _Requirements: 26.1-26.12_
  - _Design: Requirement 26_

### Property-Based Testing

- [~] 5.23 Write property tests for carbon calculations
  - **Property 5:** For any identical inputs, co2_saved_kg is identical
  - **Property 6:** For any calculation, co2_saved_kg >= 0
  - Generate random inputs with fast-check
  - _Requirements: 6.1-6.5_
  - _Design: §8.2 Calculation Service_

- [~] 5.24 Write property tests for eco points
  - **Property 7:** For any transaction, balance_after >= 0
  - **Property 15:** Balance never goes negative
  - Generate random transaction sequences with fast-check
  - _Requirements: 9.1-9.9_
  - _Design: §6.1 Eco Points API_

- [~] 5.25 Write property tests for NFT system
  - **Property 8:** Purchase transfers ownership and adjusts balances correctly
  - **Property 14:** At most one NFT per type is equipped
  - Generate random purchase and equip operations
  - _Requirements: 8.1-8.12_
  - _Design: §9 NFT Marketplace Integration_

- [~] 5.26 Write property tests for RLS policies
  - **Property 1:** All query results have account_id matching user's accounts
  - **Property 27:** Universal RLS enforcement on all tables
  - Generate random queries across different tables
  - _Requirements: 2.1-2.9_
  - _Design: §3.2 RLS Policies_

- [~] 5.27 Write property tests for input validation
  - **Property 20:** Invalid inputs are rejected with 400 and field errors
  - Generate random malformed payloads with fast-check
  - _Requirements: 13.9, 19.3_
  - _Design: §12.2 Security Implementation_

### Performance Testing

- [~] 5.28 Conduct load testing
  - Use k6 or Artillery to simulate 10,000 concurrent users
  - Test critical endpoints: /api/dashboard/config, /api/devices/heartbeat, /api/carbon/log
  - Verify response times stay under thresholds (dashboard: 500ms, heartbeat: 100ms)
  - Identify bottlenecks and optimize
  - _Requirements: NFR-1 Scalability_
  - _Design: §13 Performance Strategy_

- [~] 5.29 Conduct WebSocket load testing
  - Simulate 10,000 concurrent WebSocket connections
  - Broadcast events and measure delivery time
  - Verify channel isolation under load
  - _Requirements: NFR-1 Scalability, 7.1-7.10_
  - _Design: §7.1 WebSocket Server_

- [~] 5.30 Run Lighthouse audits
  - Run Lighthouse on all major pages
  - Verify Web Vitals: LCP <2.5s, FID <100ms, CLS <0.1
  - Verify Performance score >90
  - Verify Accessibility score >90
  - Verify Best Practices score >90
  - Verify SEO score >90
  - _Requirements: 12.1-12.3, 15.1_
  - _Design: §13.2 Performance Monitoring_

- [~] 5.31 Measure bundle sizes
  - Run webpack-bundle-analyzer
  - Verify initial JS bundle <200KB
  - Verify no duplicate dependencies
  - Identify and lazy-load heavy components
  - _Requirements: 12.8_
  - _Design: §13.1 Performance Strategy_

### Security Testing

- [~] 5.32 Conduct security audit
  - Run npm audit and fix vulnerabilities
  - Test SQL injection attempts (verify parameterized queries prevent)
  - Test XSS attempts (verify CSP headers prevent)
  - Test CSRF attempts (verify tokens prevent)
  - Test rate limiting bypasses
  - Test RLS policy bypasses
  - _Requirements: 13.1-13.15_
  - _Design: §12 Security & Privacy_

- [~] 5.33 Test authentication security
  - Verify JWT expiry enforcement
  - Verify device JWT validation
  - Test token refresh flow
  - Test logout invalidation
  - _Requirements: 13.1-13.3_
  - _Design: §6.2 API Authentication_

- [~] 5.34 Test multi-tenant isolation
  - Attempt cross-tenant data access from browser
  - Attempt direct database queries from different users
  - Verify all attempts blocked by RLS
  - **Property 3:** Verify isolation at query level
  - _Requirements: 2.1-2.9_
  - _Design: §3.2 RLS Policies_

### Documentation

- [~] 5.35 Write API documentation
  - Document all endpoints with OpenAPI/Swagger
  - Include request/response examples
  - Document authentication requirements
  - Document rate limits
  - Document error codes
  - _Requirements: NFR-3 Maintainability_
  - _Design: §6.1 API Endpoints_

- [~] 5.36 Write component documentation
  - Document all public components with JSDoc
  - Include prop types and examples
  - Document hooks and their usage
  - Create Storybook stories for UI components
  - _Requirements: NFR-3 Maintainability_
  - _Design: §4 Component Architecture_

- [~] 5.37 Write developer onboarding guide
  - Create CONTRIBUTING.md with setup instructions
  - Document development workflow (branch strategy, PR process)
  - Document local development setup (env vars, database, services)
  - Document testing strategy and how to run tests
  - Document deployment process
  - _Requirements: NFR-3 Maintainability_
  - _Design: All sections_

- [~] 5.38 Write user documentation
  - Create user guide for dashboard usage
  - Document device onboarding process (QR and PIN)
  - Document carbon tracking features
  - Document NFT marketplace usage
  - Document challenges and gamification
  - Create FAQ section
  - _Requirements: All user-facing features_

- [~] 5.39 Write database schema documentation
  - Document all tables with descriptions
  - Document column purposes and constraints
  - Document RLS policies and their purpose
  - Create entity-relationship diagram
  - _Requirements: All DB requirements_
  - _Design: §3 Multi-Tenant Data Model_

- [~] 5.40 Create deployment documentation
  - Document production deployment steps
  - Document environment variable configuration
  - Document monitoring and alerting setup
  - Document backup and disaster recovery procedures
  - Document scaling guidelines
  - _Requirements: NFR-2 Availability_

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.7", "1.12", "2.12"] },
    { "id": 1, "tasks": ["1.5", "1.6", "1.8", "1.13", "1.15", "2.13"] },
    { "id": 2, "tasks": ["1.9", "1.10", "1.11", "1.14", "2.1", "2.14"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.15"] },
    { "id": 4, "tasks": ["2.6", "2.7", "2.8", "2.9", "2.16", "2.17"] },
    { "id": 5, "tasks": ["2.10", "2.11", "2.18", "2.19", "2.20"] },
    { "id": 6, "tasks": ["3.1", "3.8", "3.16", "3.21"] },
    { "id": 7, "tasks": ["3.2", "3.9", "3.17", "3.22"] },
    { "id": 8, "tasks": ["3.3", "3.10", "3.18", "3.23"] },
    { "id": 9, "tasks": ["3.4", "3.5", "3.11", "3.19", "3.24"] },
    { "id": 10, "tasks": ["3.6", "3.12", "3.20", "3.25"] },
    { "id": 11, "tasks": ["3.7", "3.13", "3.14", "3.15"] },
    {
      "id": 12,
      "tasks": ["4.1", "4.7", "4.12", "4.14", "4.17", "4.21", "4.26", "4.28", "4.30", "4.33"]
    },
    {
      "id": 13,
      "tasks": ["4.2", "4.8", "4.13", "4.15", "4.18", "4.22", "4.27", "4.29", "4.31", "4.34"]
    },
    { "id": 14, "tasks": ["4.3", "4.9", "4.16", "4.19", "4.23", "4.32", "4.35"] },
    { "id": 15, "tasks": ["4.4", "4.10", "4.20", "4.24", "4.36"] },
    { "id": 16, "tasks": ["4.5", "4.11", "4.25"] },
    { "id": 17, "tasks": ["4.6"] },
    { "id": 18, "tasks": ["5.1", "5.2", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8"] },
    { "id": 19, "tasks": ["5.9", "5.10", "5.11", "5.12", "5.13", "5.14"] },
    { "id": 20, "tasks": ["5.15", "5.16", "5.17", "5.18", "5.19", "5.20", "5.21", "5.22"] },
    { "id": 21, "tasks": ["5.23", "5.24", "5.25", "5.26", "5.27"] },
    { "id": 22, "tasks": ["5.28", "5.29", "5.30", "5.31"] },
    { "id": 23, "tasks": ["5.32", "5.33", "5.34"] },
    { "id": 24, "tasks": ["5.35", "5.36", "5.37", "5.38", "5.39", "5.40"] }
  ]
}
```

---

## Notes

### Implementation Priorities

1. **Critical Path:** Phase 1 (Foundation) must be completed before other phases. Database schema and authentication are blockers for all features.
2. **Parallel Development:** Once foundation is complete, Phase 2 and Phase 3 can be worked on in parallel by different developers.
3. **Testing Integration:** Unit tests should be written alongside implementation (not saved for Phase 5). Phase 5 focuses on integration, E2E, and property-based tests.

### Task Estimation Guidelines

- **Small tasks (1.1-1.7 DB schema):** 1-2 days each
- **Medium tasks (2.1-2.20 API + UI):** 2-4 days each
- **Large tasks (3.1-3.25 full features):** 3-7 days each
- **Testing tasks (5.1-5.34):** 1-3 days each
- **Documentation tasks (5.35-5.40):** 1-2 days each

### Verification Standards

- All endpoints must return appropriate status codes (200, 400, 401, 403, 404, 500)
- All database operations must respect RLS policies
- All inputs must be validated with Zod schemas
- All async operations must have error handling
- All UI components must have loading and error states
- All properties from requirements must be verified in tests

### Performance Targets

- **API Response Times:** <500ms for dashboard, <100ms for heartbeat
- **Bundle Size:** Initial JS <200KB
- **Web Vitals:** LCP <2.5s, FID <100ms, CLS <0.1
- **Cache Hit Rate:** >80% for dashboard config
- **Test Coverage:** Unit tests >80%, Integration tests >70%

### Accessibility Standards

- All interactive elements must be keyboard accessible
- All images must have alt text
- All forms must have labels
- Color contrast must meet WCAG AA (4.5:1 for text, 3:1 for large text)
- Screen reader testing required for all pages

### Security Checklist

- [~] All passwords hashed with bcrypt (salt rounds = 12)
- [~] All API inputs validated with Zod
- [~] All database queries parameterized (no string interpolation)
- [~] All sensitive endpoints rate limited
- [~] All tables have RLS policies enabled
- [~] All secrets in environment variables (not committed)
- [~] Content Security Policy headers configured
- [~] HTTPS enforced (TLS 1.3)

---

**End of Implementation Plan**
