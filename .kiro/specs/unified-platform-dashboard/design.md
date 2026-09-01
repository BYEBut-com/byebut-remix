# Design Document: ByeBut Unified Platform Dashboard

**Feature Name:** unified-platform-dashboard  
**Version:** 1.0.0  
**Created:** 2026-09-01  
**Status:** Design Phase  
**Workflow:** Design-First (Design → Requirements → Tasks)

---

## 1. Overview

The ByeBut Unified Platform Dashboard is an enterprise-grade, multi-tenant Progressive Web Application (PWA) that provides comprehensive digital wellness monitoring, carbon footprint tracking, and NFT marketplace integration. The platform supports five distinct account types (Individual, Family, Enterprise, School, Government) with customizable widget-based dashboards, real-time device monitoring, and gamification features.

### Key Features

- **Multi-Tenant Architecture**: Complete tenant isolation with role-based access control
- **Customizable Widget System**: Drag-and-drop dashboard with 15+ specialized widgets
- **PWA Capabilities**: Installable app with offline support, push notifications, and QR/PIN onboarding
- **Carbon Footprint Module**: Real-time CO₂ tracking with AI recommendations and offset marketplace
- **NFT Marketplace**: Achievement badges, premium skins, power-ups, and carbon credits
- **Cross-Platform Support**: Web, Desktop (Windows/macOS/Linux), Mobile (iOS/Android)
- **Real-Time Sync**: WebSocket + Supabase Realtime for instant updates across all devices
- **Smart Automation**: AI-assisted setup, age-based presets, intelligent notifications

### Business Value

- Reduces family onboarding from 30 minutes to 10 seconds (QR flow)
- Increases engagement through gamification and marketplace
- Differentiates through integrated carbon tracking (first in parental control space)
- Enables enterprise/school market expansion through multi-tenant architecture
- Generates revenue through NFT marketplace, premium skins, and subscription tiers

---

## 2. Architecture Overview

### 2.1 System Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        PWA[PWA Dashboard<br/>Next.js 14 App Router]
        Desktop[Desktop Apps<br/>.NET MAUI / SwiftUI / Qt]
        Mobile[Mobile Apps<br/>React Native]
    end
    
    subgraph "API Gateway Layer"
        Express[Express.js Backend<br/>Port 3002]
        WS[WebSocket Server<br/>Rust Sidecar Port 8080]
    end
    
    subgraph "Service Layer"
        Auth[Auth Service<br/>Supabase Auth + JWT]
        Widget[Widget Service<br/>Layout & Config]
        Carbon[Carbon Service<br/>CO₂ Calculation]
        NFT[NFT Service<br/>Marketplace & Wallet]
        Device[Device Service<br/>Registration & Heartbeat]
        Notification[Notification Service<br/>Push & Real-time]
    end
    
    subgraph "Data Layer"
        Supabase[(Supabase Postgres<br/>Multi-Tenant DB)]
        Redis[(Redis Cache<br/>Session & Heartbeat)]
        Storage[Supabase Storage<br/>Avatars & Assets]
    end
    
    subgraph "External Services"
        QR[QR Generator<br/>Onboarding Sessions]
        Push[Push Notifications<br/>Web Push API]
        Analytics[Analytics<br/>Plausible/PostHog]
    end
    
    PWA --> Express
    Desktop --> Express
    Mobile --> Express
    PWA --> WS
    Desktop --> WS
    Mobile --> WS
    
    Express --> Auth
    Express --> Widget
    Express --> Carbon
    Express --> NFT
    Express --> Device
    Express --> Notification
    
    WS --> Device
    WS --> Notification
    
    Auth --> Supabase
    Widget --> Supabase
    Widget --> Redis
    Carbon --> Supabase
    NFT --> Supabase
    Device --> Supabase
    Device --> Redis
    Notification --> Supabase
    
    Express --> QR
    Notification --> Push
    Express --> Analytics
    
    Auth --> Storage
```

### 2.2 Multi-Tenant Model

```mermaid
graph TD
    Account[Account Entity<br/>Tenant Root]
    
    Individual[Individual Account<br/>1 User, N Devices]
    Family[Family Account<br/>Parents + Children]
    Enterprise[Enterprise Account<br/>Admin + Employees]
    School[School Account<br/>Staff + Students]
    Government[Government Account<br/>Institutions + Areas]
    
    Account --> Individual
    Account --> Family
    Account --> Enterprise
    Account --> School
    Account --> Government
    
    Family --> Parents[Parents<br/>Full Access]
    Family --> Children[Children<br/>Monitored Devices]
    
    Enterprise --> Admin[Admin Users<br/>Full Access]
    Enterprise --> Employees[Employees<br/>Productivity Tracking]
    Enterprise --> Departments[Departments<br/>Grouped Metrics]
    
    School --> Staff[Teachers/Staff<br/>Management Access]
    School --> Students[Students<br/>Monitored Devices]
    School --> Classrooms[Classrooms<br/>Group Management]
    
    Government --> Institutions[Institutions<br/>Public Facilities]
    Government --> PublicAreas[Public Areas<br/>Kiosk Devices]
```

### 2.3 Data Flow Architecture

```mermaid
sequenceDiagram
    participant U as User Browser
    participant PWA as PWA/Service Worker
    participant API as Express API
    participant WS as WebSocket
    participant DB as Supabase
    participant Redis as Redis Cache
    participant Agent as Device Agent
    
    Note over U,Agent: Dashboard Load Sequence
    U->>PWA: Open Dashboard
    PWA->>API: GET /api/dashboard/config
    API->>Redis: Check cached layout
    alt Cache Hit
        Redis-->>API: Widget layout
    else Cache Miss
        API->>DB: Query widget_layouts
        DB-->>API: Layout config
        API->>Redis: Cache layout (15min TTL)
    end
    API-->>PWA: Dashboard config + widgets
    PWA-->>U: Render customizable dashboard
    
    Note over U,Agent: Real-Time Device Updates
    Agent->>WS: Connect WebSocket
    Agent->>WS: Send heartbeat + telemetry
    WS->>DB: Store device_telemetry
    WS->>Redis: Update device_status cache
    WS-->>PWA: Broadcast device update
    PWA-->>U: Update widget (Device Status)
    
    Note over U,Agent: Carbon Footprint Calculation
    Agent->>API: POST /api/carbon/log
    API->>DB: Insert carbon_logs
    API->>API: Calculate CO₂ saved
    API->>DB: Update carbon_stats
    API->>WS: Trigger real-time update
    WS-->>PWA: Carbon widget update
    PWA-->>U: Show new CO₂ saved
```

---

## 3. Multi-Tenant Data Model

### 3.1 Core Schema

```sql
-- ============================================
-- ACCOUNTS TABLE (Tenant Root)
-- ============================================
CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_type TEXT NOT NULL CHECK (
    account_type IN ('individual', 'family', 'enterprise', 'school', 'government')
  ),
  account_name TEXT NOT NULL,
  account_avatar_url TEXT,
  
  -- Tenant-specific configuration
  tenant_data JSONB DEFAULT '{}'::jsonb,
  -- Example: {"max_devices": 10, "max_users": 5, "features": ["carbon", "nft"]}
  
  -- Widget layout configuration
  widget_layout JSONB DEFAULT '[]'::jsonb,
  -- Example: [{"id": "device-status", "position": [0,0], "size": "medium", "enabled": true}]
  
  -- Subscription & billing
  subscription_tier TEXT DEFAULT 'free' CHECK (
    subscription_tier IN ('free', 'basic', 'premium', 'enterprise')
  ),
  subscription_status TEXT DEFAULT 'active' CHECK (
    subscription_status IN ('active', 'cancelled', 'expired', 'trial')
  ),
  subscription_expires_at TIMESTAMPTZ,
  
  -- Audit fields
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  last_active_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  -- Indexes
  CONSTRAINT unique_account_name_per_owner UNIQUE(owner_id, account_name)
);

CREATE INDEX idx_accounts_owner ON accounts(owner_id);
CREATE INDEX idx_accounts_type ON accounts(account_type);
CREATE INDEX idx_accounts_subscription ON accounts(subscription_tier, subscription_status);

-- ============================================
-- ACCOUNT MEMBERS (Multi-User Tenants)
-- ============================================
CREATE TABLE account_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Role within the account
  member_role TEXT NOT NULL CHECK (
    member_role IN (
      'owner', 'admin', 'parent', 'child', 
      'employee', 'manager', 'teacher', 'student', 
      'staff', 'public_user'
    )
  ),
  
  -- Member metadata
  display_name TEXT,
  age INTEGER CHECK (age >= 0 AND age <= 150),
  avatar_url TEXT,
  member_metadata JSONB DEFAULT '{}'::jsonb,
  -- Example: {"department": "Engineering", "grade": "5th", "permissions": ["view_reports"]}
  
  -- Status
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'removed')),
  invited_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  joined_at TIMESTAMPTZ,
  last_active_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  -- Constraints
  CONSTRAINT unique_user_per_account UNIQUE(account_id, user_id)
);

CREATE INDEX idx_account_members_account ON account_members(account_id);
CREATE INDEX idx_account_members_user ON account_members(user_id);
CREATE INDEX idx_account_members_role ON account_members(account_id, member_role);

-- ============================================
-- DEVICES_UNIFIED (Updated with Account Link)
-- ============================================
ALTER TABLE devices_unified 
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS assigned_member_id UUID REFERENCES account_members(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_devices_account ON devices_unified(account_id);
CREATE INDEX IF NOT EXISTS idx_devices_member ON devices_unified(assigned_member_id);

-- ============================================
-- WIDGET LAYOUTS (Per-User Customization)
-- ============================================
CREATE TABLE widget_layouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Layout configuration
  layout_name TEXT DEFAULT 'default',
  widgets JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Example structure:
  -- [
  --   {
  --     "id": "device-status",
  --     "type": "device-status",
  --     "position": {"x": 0, "y": 0},
  --     "size": {"w": 2, "h": 2},
  --     "enabled": true,
  --     "config": {"show_offline": true, "refresh_interval": 30}
  --   }
  -- ]
  
  is_default BOOLEAN DEFAULT true,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  CONSTRAINT unique_layout_per_user UNIQUE(account_id, user_id, layout_name)
);

CREATE INDEX idx_widget_layouts_account_user ON widget_layouts(account_id, user_id);

-- ============================================
-- CARBON TRACKING TABLES
-- ============================================
CREATE TABLE carbon_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices_unified(device_id) ON DELETE CASCADE,
  member_id UUID REFERENCES account_members(id) ON DELETE SET NULL,
  
  -- Carbon metrics
  activity_type TEXT NOT NULL CHECK (
    activity_type IN (
      'screen_off', 'low_brightness', 'wifi_off', 
      'sleep_mode', 'cloud_sync_optimized', 'efficient_usage'
    )
  ),
  co2_saved_kg DECIMAL(10, 6) NOT NULL CHECK (co2_saved_kg >= 0),
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
  
  -- Context
  calculation_factors JSONB,
  -- Example: {"screen_off_factor": 0.05, "duration_hours": 2.5}
  
  logged_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_carbon_logs_account ON carbon_logs(account_id, logged_at DESC);
CREATE INDEX idx_carbon_logs_device ON carbon_logs(device_id, logged_at DESC);
CREATE INDEX idx_carbon_logs_member ON carbon_logs(member_id, logged_at DESC);

-- ============================================
-- CARBON STATS (Aggregated Metrics)
-- ============================================
CREATE TABLE carbon_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  member_id UUID REFERENCES account_members(id) ON DELETE CASCADE,
  device_id TEXT REFERENCES devices_unified(device_id) ON DELETE CASCADE,
  
  -- Aggregation period
  period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'yearly')),
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  
  -- Aggregated metrics
  total_co2_saved_kg DECIMAL(12, 6) NOT NULL DEFAULT 0,
  total_duration_seconds BIGINT NOT NULL DEFAULT 0,
  activity_breakdown JSONB DEFAULT '{}'::jsonb,
  -- Example: {"screen_off": 1.5, "low_brightness": 0.8, "sleep_mode": 2.3}
  
  efficiency_score INTEGER CHECK (efficiency_score >= 0 AND efficiency_score <= 100),
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  CONSTRAINT unique_carbon_stat UNIQUE(account_id, COALESCE(member_id::TEXT, 'null'), COALESCE(device_id, 'null'), period_type, period_start)
);

CREATE INDEX idx_carbon_stats_account ON carbon_stats(account_id, period_type, period_start DESC);
CREATE INDEX idx_carbon_stats_member ON carbon_stats(member_id, period_start DESC);

-- ============================================
-- NFT COLLECTION
-- ============================================
CREATE TABLE nft_collection (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  owner_member_id UUID NOT NULL REFERENCES account_members(id) ON DELETE CASCADE,
  
  -- NFT details
  nft_type TEXT NOT NULL CHECK (
    nft_type IN ('achievement_badge', 'premium_skin', 'power_up', 'carbon_credit')
  ),
  nft_id TEXT NOT NULL UNIQUE, -- Unique identifier (e.g., blockchain token ID)
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  rarity TEXT CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
  
  -- Metadata
  attributes JSONB DEFAULT '{}'::jsonb,
  -- Example: {"power_up_type": "extra_screen_time", "duration_hours": 2, "expiry": "2026-12-31"}
  
  -- Acquisition
  acquisition_type TEXT CHECK (
    acquisition_type IN ('earned', 'purchased', 'gifted', 'reward', 'airdrop')
  ),
  acquisition_date TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  purchase_price_eco_points INTEGER,
  
  -- Status
  is_equipped BOOLEAN DEFAULT false,
  equipped_at TIMESTAMPTZ,
  is_tradeable BOOLEAN DEFAULT true,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_nft_collection_account ON nft_collection(account_id);
CREATE INDEX idx_nft_collection_owner ON nft_collection(owner_member_id);
CREATE INDEX idx_nft_collection_type ON nft_collection(nft_type, rarity);

-- ============================================
-- ECO POINTS TRANSACTIONS
-- ============================================
CREATE TABLE eco_points_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES account_members(id) ON DELETE CASCADE,
  
  -- Transaction details
  transaction_type TEXT NOT NULL CHECK (
    transaction_type IN (
      'earned_carbon', 'earned_challenge', 'earned_achievement', 
      'spent_nft', 'spent_power_up', 'spent_offset', 
      'gifted', 'admin_adjustment'
    )
  ),
  points INTEGER NOT NULL, -- Positive for earned, negative for spent
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  
  -- Context
  description TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  -- Example: {"challenge_id": "xyz", "nft_id": "abc", "co2_kg": 1.5}
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_eco_points_account ON eco_points_transactions(account_id, created_at DESC);
CREATE INDEX idx_eco_points_member ON eco_points_transactions(member_id, created_at DESC);

-- ============================================
-- FAMILY CHALLENGES (Gamification)
-- ============================================
CREATE TABLE family_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  
  -- Challenge details
  challenge_type TEXT NOT NULL CHECK (
    challenge_type IN ('daily', 'weekly', 'monthly', 'special_event')
  ),
  challenge_name TEXT NOT NULL,
  challenge_description TEXT,
  
  -- Goals & rewards
  goal_type TEXT NOT NULL CHECK (
    goal_type IN ('screen_time_reduction', 'co2_saved', 'device_usage', 'app_blocking')
  ),
  goal_target JSONB NOT NULL,
  -- Example: {"target_hours": 2, "target_co2_kg": 5, "target_days": 7}
  
  reward_eco_points INTEGER NOT NULL DEFAULT 0,
  reward_nft_id TEXT REFERENCES nft_collection(nft_id) ON DELETE SET NULL,
  
  -- Status & progress
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired', 'cancelled')),
  progress JSONB DEFAULT '{}'::jsonb,
  -- Example: {"current_value": 1.5, "percentage": 30, "last_updated": "2026-09-01T12:00:00Z"}
  
  participants JSONB DEFAULT '[]'::jsonb,
  -- Example: [{"member_id": "uuid", "joined_at": "timestamp", "contribution": 0.5}]
  
  -- Timing
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_family_challenges_account ON family_challenges(account_id, status, start_date DESC);

-- ============================================
-- ONBOARDING SESSIONS (QR/PIN Tracking)
-- ============================================
CREATE TABLE onboarding_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Session type
  onboarding_method TEXT NOT NULL CHECK (
    onboarding_method IN ('qr_code', 'pin_code', 'deep_link', 'manual')
  ),
  
  -- Authentication
  session_token TEXT NOT NULL UNIQUE,
  pin_code TEXT, -- 6-digit PIN (only for pin_code method)
  qr_data TEXT, -- QR code payload (only for qr_code method)
  deep_link TEXT, -- Deep link URL (only for deep_link method)
  
  -- Target device info
  device_platform TEXT CHECK (
    device_platform IN ('windows', 'macos', 'linux', 'ios', 'android', 'smart_tv')
  ),
  device_metadata JSONB DEFAULT '{}'::jsonb,
  
  -- Status
  status TEXT DEFAULT 'pending' CHECK (
    status IN ('pending', 'active', 'completed', 'expired', 'cancelled')
  ),
  expires_at TIMESTAMPTZ NOT NULL, -- Default: 5 minutes for QR, 24 hours for PIN
  completed_at TIMESTAMPTZ,
  linked_device_id TEXT REFERENCES devices_unified(device_id) ON DELETE SET NULL,
  
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_onboarding_sessions_account ON onboarding_sessions(account_id, status);
CREATE INDEX idx_onboarding_sessions_token ON onboarding_sessions(session_token);
CREATE INDEX idx_onboarding_sessions_pin ON onboarding_sessions(pin_code) WHERE pin_code IS NOT NULL;
CREATE INDEX idx_onboarding_sessions_expires ON onboarding_sessions(expires_at) WHERE status = 'pending';
```

### 3.2 RLS Policies (Multi-Tenant Isolation)

```sql
-- ============================================
-- ENABLE RLS ON ALL TABLES
-- ============================================
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE widget_layouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE nft_collection ENABLE ROW LEVEL SECURITY;
ALTER TABLE eco_points_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_sessions ENABLE ROW LEVEL SECURITY;

-- ============================================
-- ACCOUNTS POLICIES
-- ============================================
-- Users can view accounts they own or are members of
CREATE POLICY "Users can view their accounts"
  ON accounts FOR SELECT
  USING (
    owner_id = auth.uid() OR
    id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Users can create accounts (they become the owner)
CREATE POLICY "Users can create accounts"
  ON accounts FOR INSERT
  WITH CHECK (owner_id = auth.uid());

-- Only account owners can update their accounts
CREATE POLICY "Owners can update accounts"
  ON accounts FOR UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Only account owners can delete their accounts
CREATE POLICY "Owners can delete accounts"
  ON accounts FOR DELETE
  USING (owner_id = auth.uid());

-- ============================================
-- ACCOUNT MEMBERS POLICIES
-- ============================================
-- Users can view members of accounts they belong to
CREATE POLICY "Users can view account members"
  ON account_members FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    ) OR
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    )
  );

-- Only account owners and admins can add members
CREATE POLICY "Owners and admins can add members"
  ON account_members FOR INSERT
  WITH CHECK (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() 
      AND member_role IN ('owner', 'admin', 'parent', 'manager', 'teacher')
      AND status = 'active'
    )
  );

-- Only account owners and admins can update members
CREATE POLICY "Owners and admins can update members"
  ON account_members FOR UPDATE
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() 
      AND member_role IN ('owner', 'admin', 'parent', 'manager', 'teacher')
      AND status = 'active'
    )
  );

-- ============================================
-- WIDGET LAYOUTS POLICIES
-- ============================================
-- Users can view their own widget layouts
CREATE POLICY "Users can view their widget layouts"
  ON widget_layouts FOR SELECT
  USING (user_id = auth.uid());

-- Users can create their own widget layouts
CREATE POLICY "Users can create widget layouts"
  ON widget_layouts FOR INSERT
  WITH CHECK (
    user_id = auth.uid() AND
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Users can update their own widget layouts
CREATE POLICY "Users can update their widget layouts"
  ON widget_layouts FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Users can delete their own widget layouts
CREATE POLICY "Users can delete their widget layouts"
  ON widget_layouts FOR DELETE
  USING (user_id = auth.uid());

-- ============================================
-- CARBON LOGS POLICIES
-- ============================================
-- Users can view carbon logs for their account
CREATE POLICY "Users can view account carbon logs"
  ON carbon_logs FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Device agents can insert carbon logs (using service role)
-- Web users cannot directly insert (done via API)
CREATE POLICY "Service role can insert carbon logs"
  ON carbon_logs FOR INSERT
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- CARBON STATS POLICIES
-- ============================================
-- Users can view carbon stats for their account
CREATE POLICY "Users can view account carbon stats"
  ON carbon_stats FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Only service role can insert/update carbon stats (done via API aggregation)
CREATE POLICY "Service role can manage carbon stats"
  ON carbon_stats FOR ALL
  USING (auth.jwt()->>'role' = 'service_role')
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- NFT COLLECTION POLICIES
-- ============================================
-- Users can view NFTs in their account
CREATE POLICY "Users can view account NFTs"
  ON nft_collection FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Service role can manage NFTs (done via API)
CREATE POLICY "Service role can manage NFTs"
  ON nft_collection FOR ALL
  USING (auth.jwt()->>'role' = 'service_role')
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- ECO POINTS POLICIES
-- ============================================
-- Users can view their own eco points transactions
CREATE POLICY "Users can view their eco points"
  ON eco_points_transactions FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM account_members WHERE user_id = auth.uid()
    )
  );

-- Service role can insert eco points (done via API)
CREATE POLICY "Service role can insert eco points"
  ON eco_points_transactions FOR INSERT
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- ============================================
-- FAMILY CHALLENGES POLICIES
-- ============================================
-- Users can view challenges for their account
CREATE POLICY "Users can view account challenges"
  ON family_challenges FOR SELECT
  USING (
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Account owners and admins can manage challenges
CREATE POLICY "Owners and admins can manage challenges"
  ON family_challenges FOR ALL
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE owner_id = auth.uid()
    ) OR
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() 
      AND member_role IN ('owner', 'admin', 'parent', 'manager', 'teacher')
      AND status = 'active'
    )
  );

-- ============================================
-- ONBOARDING SESSIONS POLICIES
-- ============================================
-- Users can view onboarding sessions they created
CREATE POLICY "Users can view their onboarding sessions"
  ON onboarding_sessions FOR SELECT
  USING (created_by_user_id = auth.uid());

-- Users can create onboarding sessions for their accounts
CREATE POLICY "Users can create onboarding sessions"
  ON onboarding_sessions FOR INSERT
  WITH CHECK (
    created_by_user_id = auth.uid() AND
    account_id IN (
      SELECT account_id FROM account_members 
      WHERE user_id = auth.uid() 
      AND member_role IN ('owner', 'admin', 'parent', 'manager', 'teacher')
      AND status = 'active'
    )
  );

-- Users can update their onboarding sessions
CREATE POLICY "Users can update their onboarding sessions"
  ON onboarding_sessions FOR UPDATE
  USING (created_by_user_id = auth.uid());
```

---

## 4. Component Architecture

### 4.1 Next.js App Structure

```
landing-next/
├── app/                                  # Next.js 14 App Router
│   ├── (auth)/                          # Auth layout group
│   │   ├── login/
│   │   ├── register/
│   │   └── onboarding/
│   │       ├── setup-account/           # Step 1: Choose account type
│   │       ├── add-members/             # Step 2: Add family/employees
│   │       └── add-devices/             # Step 3: QR/PIN onboarding
│   │
│   ├── (dashboard)/                     # Dashboard layout group
│   │   ├── layout.tsx                   # Shared dashboard shell
│   │   ├── page.tsx                     # Overview dashboard
│   │   ├── devices/
│   │   │   ├── page.tsx                 # Device list
│   │   │   └── [deviceId]/
│   │   │       └── page.tsx             # Device detail
│   │   │
│   │   ├── carbon/
│   │   │   ├── page.tsx                 # Carbon dashboard
│   │   │   ├── reports/                 # Historical reports
│   │   │   └── marketplace/             # Carbon offset marketplace
│   │   │
│   │   ├── marketplace/
│   │   │   ├── page.tsx                 # NFT marketplace
│   │   │   ├── collection/              # My NFTs
│   │   │   ├── browse/                  # Browse marketplace
│   │   │   └── trading/                 # P2P trading
│   │   │
│   │   ├── family/                      # Family-specific (conditional)
│   │   │   ├── children/
│   │   │   ├── challenges/
│   │   │   └── leaderboard/
│   │   │
│   │   ├── enterprise/                  # Enterprise-specific (conditional)
│   │   │   ├── employees/
│   │   │   ├── departments/
│   │   │   └── analytics/
│   │   │
│   │   ├── school/                      # School-specific (conditional)
│   │   │   ├── students/
│   │   │   ├── classrooms/
│   │   │   └── attendance/
│   │   │
│   │   └── settings/
│   │       ├── account/
│   │       ├── members/
│   │       ├── widgets/                 # Widget customization
│   │       ├── notifications/
│   │       └── billing/
│   │
│   ├── api/                             # API routes (Next.js API)
│   │   ├── dashboard/
│   │   │   ├── config/route.ts         # Get dashboard config
│   │   │   └── widgets/route.ts        # Save widget layout
│   │   ├── onboarding/
│   │   │   ├── generate-qr/route.ts    # Generate QR code
│   │   │   ├── generate-pin/route.ts   # Generate PIN
│   │   │   └── verify/route.ts         # Verify onboarding session
│   │   ├── carbon/
│   │   │   ├── stats/route.ts          # Get carbon stats
│   │   │   └── log/route.ts            # Log carbon activity
│   │   └── marketplace/
│   │       ├── nfts/route.ts           # Browse NFTs
│   │       └── purchase/route.ts       # Purchase NFT
│   │
│   └── manifest.ts                      # PWA manifest
│
├── components/
│   ├── dashboard/
│   │   ├── DashboardShell.tsx          # Main dashboard container (RSC)
│   │   ├── WidgetGrid.tsx              # Widget grid layout (RCC - drag & drop)
│   │   ├── WidgetContainer.tsx         # Individual widget wrapper (RCC)
│   │   │
│   │   └── widgets/                    # Widget components (all RCC)
│   │       ├── DeviceStatusWidget.tsx
│   │       ├── ScreenTimeWidget.tsx
│   │       ├── ActiveAppsWidget.tsx
│   │       ├── CarbonFootprintWidget.tsx
│   │       ├── NFTCollectionWidget.tsx
│   │       ├── ChildrenOverviewWidget.tsx
│   │       ├── EmployeesOverviewWidget.tsx
│   │       ├── HeatmapWidget.tsx
│   │       ├── WeeklyReportWidget.tsx
│   │       ├── RewardsWidget.tsx
│   │       └── LeaderboardWidget.tsx
│   │
│   ├── onboarding/
│   │   ├── QRCodeDisplay.tsx           # Display QR for scanning (RCC)
│   │   ├── PINDisplay.tsx              # Display PIN code (RCC)
│   │   ├── QRScanner.tsx               # Camera QR scanner (RCC)
│   │   └── OnboardingWizard.tsx        # Multi-step wizard (RCC)
│   │
│   ├── carbon/
│   │   ├── CO2Counter.tsx              # Real-time CO₂ counter (RCC)
│   │   ├── CarbonChart.tsx             # Historical chart (RCC)
│   │   ├── DeviceBreakdown.tsx         # Per-device breakdown (RCC)
│   │   └── OffsetMarketplace.tsx       # Carbon offset store (RCC)
│   │
│   ├── marketplace/
│   │   ├── NFTCard.tsx                 # NFT display card (RSC)
│   │   ├── NFTCarousel.tsx             # NFT carousel (RCC)
│   │   ├── MarketplaceBrowser.tsx      # Browse NFTs (RCC)
│   │   └── WalletConnect.tsx           # Wallet connection (RCC)
│   │
│   └── ui/                             # shadcn/ui components
│       ├── button.tsx
│       ├── card.tsx
│       ├── dialog.tsx
│       ├── toast.tsx
│       └── ...
│
├── lib/
│   ├── auth/
│   │   ├── supabase-client.ts          # Supabase client (browser)
│   │   ├── supabase-server.ts          # Supabase client (server)
│   │   └── session.ts                  # Session management
│   │
│   ├── api/
│   │   ├── dashboard-api.ts            # Dashboard API client
│   │   ├── carbon-api.ts               # Carbon API client
│   │   ├── marketplace-api.ts          # Marketplace API client
│   │   └── onboarding-api.ts           # Onboarding API client
│   │
│   ├── hooks/
│   │   ├── useWidget.ts                # Widget state management
│   │   ├── useRealtime.ts              # Real-time subscriptions
│   │   ├── useCarbonStats.ts           # Carbon data fetching
│   │   └── useMarketplace.ts           # Marketplace data fetching
│   │
│   ├── utils/
│   │   ├── carbon-calculator.ts        # CO₂ calculation logic
│   │   ├── widget-helpers.ts           # Widget layout helpers
│   │   ├── qr-generator.ts             # QR code generation
│   │   └── pin-generator.ts            # PIN generation
│   │
│   └── constants/
│       ├── widget-definitions.ts       # Widget metadata
│       ├── carbon-factors.ts           # CO₂ calculation factors
│       └── account-types.ts            # Account type configurations
│
├── public/
│   ├── service-worker.js               # PWA service worker
│   ├── icons/                          # PWA icons
│   ├── nft-assets/                     # NFT images
│   └── widgets/                        # Widget preview images
│
└── styles/
    ├── globals.css                     # Global styles + Tailwind
    ├── widget-themes.css               # Widget-specific styles
    └── glassmorphism.css               # Glassmorphism effects
```

### 4.2 Component Classification (RSC vs RCC)

**Server Components (RSC) - Default:**
- `DashboardShell.tsx` - Fetches initial dashboard config
- `NFTCard.tsx` - Static NFT display
- All layout components (`layout.tsx`)
- All page components (`page.tsx`) - Initial data fetching

**Client Components (RCC) - Interactive:**
- `WidgetGrid.tsx` - Drag & drop (react-grid-layout)
- `WidgetContainer.tsx` - Widget controls (minimize, maximize, remove)
- All widget components - Real-time updates, charts, interactions
- `QRCodeDisplay.tsx` - QR rendering (qrcode.react)
- `QRScanner.tsx` - Camera access (html5-qrcode)
- `CO2Counter.tsx` - Animated counter (framer-motion)
- `CarbonChart.tsx` - Interactive chart (recharts)
- `NFTCarousel.tsx` - Carousel interactions (embla-carousel)
- `MarketplaceBrowser.tsx` - Filtering, searching
- All form components - User input handling

**Hybrid Pattern:**
```typescript
// page.tsx (RSC)
export default async function DashboardPage() {
  const initialData = await fetchDashboardData();
  
  return (
    <DashboardShell data={initialData}>
      <WidgetGrid widgets={initialData.widgets} />
    </DashboardShell>
  );
}

// WidgetGrid.tsx (RCC)
'use client';

export function WidgetGrid({ widgets: initialWidgets }) {
  const [widgets, setWidgets] = useState(initialWidgets);
  const { realtimeUpdates } = useRealtime();
  
  useEffect(() => {
    // Subscribe to real-time updates
  }, []);
  
  return (
    <GridLayout onLayoutChange={handleLayoutChange}>
      {widgets.map(widget => (
        <WidgetContainer key={widget.id} widget={widget} />
      ))}
    </GridLayout>
  );
}
```

---

## 5. PWA Implementation

### 5.1 Service Worker Strategy

```typescript
// public/service-worker.js

const CACHE_NAME = 'byebut-dashboard-v1.0.0';
const RUNTIME_CACHE = 'byebut-runtime';
const ASSETS_CACHE = 'byebut-assets';

// Assets to cache on install
const PRECACHE_ASSETS = [
  '/',
  '/dashboard',
  '/offline',
  '/_next/static/css/*',
  '/_next/static/js/*',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

// Install event - precache essential assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS);
    })
  );
  self.skipWaiting();
});

// Activate event - cleanup old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME && name !== RUNTIME_CACHE)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch event - network-first strategy for API, cache-first for assets
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // API requests - network-first with cache fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Clone and cache successful responses
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Fallback to cache if network fails
          return caches.match(request).then((cachedResponse) => {
            return cachedResponse || new Response(
              JSON.stringify({ error: 'Offline', cached: true }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            );
          });
        })
    );
    return;
  }

  // Static assets - cache-first strategy
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.match(/\.(png|jpg|jpeg|svg|webp|css|js)$/)
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then((response) => {
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(ASSETS_CACHE).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        });
      })
    );
    return;
  }

  // Default - network-first for everything else
  event.respondWith(
    fetch(request).catch(() => {
      return caches.match(request).then((cachedResponse) => {
        return cachedResponse || caches.match('/offline');
      });
    })
  );
});

// Background sync - sync data when connection restored
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-carbon-logs') {
    event.waitUntil(syncCarbonLogs());
  }
  if (event.tag === 'sync-widget-layout') {
    event.waitUntil(syncWidgetLayout());
  }
});

// Push notifications
self.addEventListener('push', (event) => {
  const data = event.data.json();
  
  const options = {
    body: data.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    data: data.data,
    actions: data.actions || [],
  };
  
  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  const urlToOpen = event.notification.data?.url || '/dashboard';
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Focus existing window if available
        for (const client of clientList) {
          if (client.url === urlToOpen && 'focus' in client) {
            return client.focus();
          }
        }
        // Open new window if not found
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});

// Helper functions
async function syncCarbonLogs() {
  // Retrieve pending logs from IndexedDB
  const db = await openDB();
  const pendingLogs = await db.getAll('pending-carbon-logs');
  
  // Send to API
  for (const log of pendingLogs) {
    try {
      await fetch('/api/carbon/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(log),
      });
      await db.delete('pending-carbon-logs', log.id);
    } catch (error) {
      console.error('Failed to sync carbon log:', error);
    }
  }
}

async function syncWidgetLayout() {
  // Retrieve pending layout from IndexedDB
  const db = await openDB();
  const pendingLayout = await db.get('pending-widget-layout', 'latest');
  
  if (pendingLayout) {
    try {
      await fetch('/api/dashboard/widgets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingLayout),
      });
      await db.delete('pending-widget-layout', 'latest');
    } catch (error) {
      console.error('Failed to sync widget layout:', error);
    }
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('byebut-offline', 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('pending-carbon-logs')) {
        db.createObjectStore('pending-carbon-logs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('pending-widget-layout')) {
        db.createObjectStore('pending-widget-layout');
      }
    };
  });
}
```

### 5.2 PWA Manifest

```typescript
// app/manifest.ts

import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ByeBut Dashboard - Digital Wellness Platform',
    short_name: 'ByeBut',
    description: 'Multi-tenant dashboard for digital wellness, carbon tracking, and parental controls',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#0D1117',
    theme_color: '#10B981',
    orientation: 'portrait-primary',
    scope: '/',
    
    icons: [
      {
        src: '/icons/icon-72x72.png',
        sizes: '72x72',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-96x96.png',
        sizes: '96x96',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-128x128.png',
        sizes: '128x128',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-144x144.png',
        sizes: '144x144',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-152x152.png',
        sizes: '152x152',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-384x384.png',
        sizes: '384x384',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    
    categories: ['productivity', 'utilities', 'lifestyle', 'education'],
    
    shortcuts: [
      {
        name: 'Dashboard',
        url: '/dashboard',
        description: 'View dashboard overview',
        icons: [{ src: '/icons/shortcut-dashboard.png', sizes: '96x96' }],
      },
      {
        name: 'Carbon Footprint',
        url: '/dashboard/carbon',
        description: 'Track CO₂ savings',
        icons: [{ src: '/icons/shortcut-carbon.png', sizes: '96x96' }],
      },
      {
        name: 'Marketplace',
        url: '/dashboard/marketplace',
        description: 'Browse NFT marketplace',
        icons: [{ src: '/icons/shortcut-marketplace.png', sizes: '96x96' }],
      },
      {
        name: 'Add Device',
        url: '/dashboard/onboarding/add-devices',
        description: 'Quick device onboarding',
        icons: [{ src: '/icons/shortcut-add-device.png', sizes: '96x96' }],
      },
    ],
    
    screenshots: [
      {
        src: '/screenshots/dashboard-desktop.png',
        sizes: '1920x1080',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Dashboard Overview',
      },
      {
        src: '/screenshots/carbon-mobile.png',
        sizes: '750x1334',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Carbon Footprint Tracking',
      },
      {
        src: '/screenshots/marketplace-desktop.png',
        sizes: '1920x1080',
        type: 'image/png',
        form_factor: 'wide',
        label: 'NFT Marketplace',
      },
    ],
    
    related_applications: [
      {
        platform: 'play',
        url: 'https://play.google.com/store/apps/details?id=com.byebut.dashboard',
        id: 'com.byebut.dashboard',
      },
      {
        platform: 'itunes',
        url: 'https://apps.apple.com/app/byebut-dashboard/id123456789',
      },
    ],
    
    prefer_related_applications: false,
  };
}
```

### 5.3 QR/PIN Onboarding Flow

```mermaid
sequenceDiagram
    participant Parent as Parent Browser
    participant API as Express API
    participant DB as Supabase
    participant Child as Child Device
    participant Agent as Device Agent
    
    Note over Parent,Agent: Method 1: QR Code Onboarding
    
    Parent->>Parent: Click "Add Device"
    Parent->>API: POST /api/onboarding/generate-qr
    API->>DB: INSERT onboarding_session (status: pending, expires: 5min)
    DB-->>API: session_token + qr_data
    API->>API: Generate QR image (qrcode library)
    API-->>Parent: Return QR code image
    Parent->>Parent: Display QR modal with countdown
    
    Child->>Child: Open camera / QR scanner
    Child->>Child: Scan QR code
    Child->>API: POST /api/onboarding/verify {session_token}
    API->>DB: Validate session (not expired, status pending)
    API->>DB: UPDATE session status = active
    API-->>Child: Return device_agent_download_url + account_id
    
    Child->>Child: Download device agent
    Child->>Child: Install & launch agent
    Agent->>API: POST /devices/register {session_token, device_info}
    API->>DB: INSERT devices_unified (account_id, device_id)
    API->>DB: UPDATE session status = completed, linked_device_id
    API->>API: Generate device JWT
    API-->>Agent: device_jwt
    Agent->>Agent: Store JWT locally
    Agent->>API: POST /devices/heartbeat {device_jwt}
    API-->>Parent: WebSocket notification (device online)
    Parent->>Parent: Show success ✓ "Device connected!"
    
    Note over Parent,Agent: Method 2: PIN Code Onboarding
    
    Parent->>Parent: Click "Add Device (PIN)"
    Parent->>API: POST /api/onboarding/generate-pin
    API->>API: Generate 6-digit PIN (crypto-random)
    API->>DB: INSERT onboarding_session (pin_code, expires: 24h)
    DB-->>API: session_token + pin_code
    API-->>Parent: Return PIN "123-456"
    Parent->>Parent: Display PIN (large font)
    
    Child->>Child: Navigate to byebut.com/setup
    Child->>Child: Enter PIN "123456"
    Child->>API: POST /api/onboarding/verify {pin_code}
    API->>DB: Query session WHERE pin_code = ? AND status = pending
    API->>DB: UPDATE session status = active
    API-->>Child: Return device_agent_download_url + account_id
    
    Note over Child,Agent: (Same flow as QR method from here)
    
    Child->>Child: Download + install agent
    Agent->>API: POST /devices/register {session_token}
    API-->>Agent: device_jwt
    Agent->>API: POST /devices/heartbeat
    API-->>Parent: WebSocket notification
```

---

## 6. API Design (Express.js Backend)

### 6.1 API Endpoints


#### Dashboard API

```typescript
// GET /api/dashboard/config
// Returns: Dashboard configuration for current user
Response: {
  account: Account,
  members: AccountMember[],
  widgets: WidgetLayout,
  subscription: SubscriptionInfo,
  features: string[], // Enabled features based on tier
  navigation: NavigationItem[] // Account-type specific nav
}

// PUT /api/dashboard/widgets
// Updates widget layout for current user
Request: {
  widgets: WidgetConfig[],
  layout_name?: string
}
Response: {
  success: boolean,
  layout: WidgetLayout
}

// GET /api/dashboard/stats
// Returns: Dashboard overview statistics
Response: {
  devices: {
    total: number,
    online: number,
    restricted: number
  },
  screenTime: {
    today: number, // seconds
    weekly: number[],
    limit: number
  },
  carbon: {
    today_kg: number,
    weekly_kg: number,
    monthly_kg: number,
    trend: 'up' | 'down' | 'stable'
  },
  eco_points: {
    balance: number,
    earned_today: number,
    rank: number
  },
  alerts: Alert[]
}
```

#### Onboarding API

```typescript
// POST /api/onboarding/generate-qr
// Generates QR code for device onboarding
Request: {
  account_id: string,
  device_platform?: 'windows' | 'macos' | 'linux' | 'ios' | 'android' | 'smart_tv',
  member_id?: string // Assign device to specific member
}
Response: {
  session_token: string,
  qr_data: string, // JSON payload for QR
  qr_image_url: string, // Base64 data URI
  expires_at: string,
  expires_in_seconds: number // 300 (5 min)
}

// POST /api/onboarding/generate-pin
// Generates PIN code for device onboarding
Request: {
  account_id: string,
  device_platform?: string,
  member_id?: string
}
Response: {
  session_token: string,
  pin_code: string, // "123456" (6 digits)
  expires_at: string,
  expires_in_seconds: number // 86400 (24 hours)
}

// POST /api/onboarding/verify
// Verifies QR/PIN and returns onboarding details
Request: {
  session_token?: string,
  pin_code?: string
}
Response: {
  valid: boolean,
  account_id: string,
  member_id?: string,
  device_agent_download_url: string,
  platform_specific_instructions: string
}

// GET /api/onboarding/sessions
// List active onboarding sessions for account
Response: {
  sessions: OnboardingSession[]
}

// DELETE /api/onboarding/sessions/:session_id
// Cancel an onboarding session
Response: {
  success: boolean
}
```

#### Carbon Tracking API

```typescript
// POST /api/carbon/log
// Log carbon footprint activity (device agent)
Request: {
  device_id: string,
  activity_type: 'screen_off' | 'low_brightness' | 'wifi_off' | 'sleep_mode' | 'cloud_sync_optimized',
  duration_seconds: number,
  timestamp: string
}
Response: {
  success: boolean,
  co2_saved_kg: number,
  calculation_factors: object
}

// GET /api/carbon/stats
// Get carbon statistics
Query: {
  account_id: string,
  member_id?: string,
  device_id?: string,
  period: 'daily' | 'weekly' | 'monthly' | 'yearly',
  start_date?: string,
  end_date?: string
}
Response: {
  total_co2_saved_kg: number,
  total_duration_seconds: number,
  activity_breakdown: {
    [activity_type: string]: number
  },
  efficiency_score: number, // 0-100
  daily_data: {
    date: string,
    co2_saved_kg: number
  }[],
  device_breakdown: {
    device_id: string,
    device_name: string,
    co2_saved_kg: number
  }[],
  recommendations: string[]
}

// GET /api/carbon/leaderboard
// Get carbon savings leaderboard
Query: {
  account_id: string,
  scope: 'family' | 'global',
  period: 'weekly' | 'monthly' | 'all_time'
}
Response: {
  rankings: {
    rank: number,
    member_id: string,
    member_name: string,
    co2_saved_kg: number,
    avatar_url?: string
  }[],
  user_rank: number,
  user_co2_saved_kg: number
}

// POST /api/carbon/offset/purchase
// Purchase carbon offset credits
Request: {
  account_id: string,
  member_id: string,
  co2_kg: number,
  payment_method: 'eco_points' | 'nft_trade'
}
Response: {
  success: boolean,
  transaction_id: string,
  eco_points_spent: number,
  certificate_url: string
}
```

#### NFT Marketplace API

```typescript
// GET /api/marketplace/nfts
// Browse NFT marketplace
Query: {
  category?: 'achievement_badge' | 'premium_skin' | 'power_up' | 'carbon_credit',
  rarity?: 'common' | 'rare' | 'epic' | 'legendary',
  sort?: 'newest' | 'popular' | 'price_low' | 'price_high',
  page?: number,
  limit?: number
}
Response: {
  nfts: NFT[],
  total: number,
  page: number,
  total_pages: number
}

// GET /api/marketplace/nfts/:nft_id
// Get NFT details
Response: {
  nft: NFT,
  current_owner?: {
    member_id: string,
    display_name: string
  },
  marketplace_listing?: {
    price_eco_points: number,
    listed_at: string
  },
  transaction_history: {
    from: string,
    to: string,
    price: number,
    timestamp: string
  }[]
}

// POST /api/marketplace/purchase
// Purchase NFT from marketplace
Request: {
  account_id: string,
  member_id: string,
  nft_id: string,
  payment_method: 'eco_points'
}
Response: {
  success: boolean,
  transaction_id: string,
  nft: NFT,
  eco_points_spent: number,
  new_balance: number
}

// GET /api/marketplace/collection
// Get user's NFT collection
Query: {
  account_id: string,
  member_id: string
}
Response: {
  nfts: NFT[],
  total_value_eco_points: number,
  rarity_breakdown: {
    common: number,
    rare: number,
    epic: number,
    legendary: number
  }
}

// POST /api/marketplace/equip
// Equip an NFT (e.g., apply premium skin)
Request: {
  member_id: string,
  nft_id: string
}
Response: {
  success: boolean,
  equipped_nft: NFT,
  previous_nft?: NFT
}
```

#### Eco Points API

```typescript
// GET /api/eco-points/balance
// Get eco points balance
Query: {
  member_id: string
}
Response: {
  balance: number,
  earned_today: number,
  earned_week: number,
  earned_total: number
}

// GET /api/eco-points/transactions
// Get eco points transaction history
Query: {
  member_id: string,
  transaction_type?: string,
  page?: number,
  limit?: number
}
Response: {
  transactions: EcoPointsTransaction[],
  total: number,
  page: number
}

// POST /api/eco-points/transfer
// Transfer eco points between members (family accounts)
Request: {
  from_member_id: string,
  to_member_id: string,
  points: number,
  description?: string
}
Response: {
  success: boolean,
  transaction_id: string,
  from_balance: number,
  to_balance: number
}
```

#### Challenges API

```typescript
// GET /api/challenges
// Get active challenges for account
Query: {
  account_id: string,
  status?: 'active' | 'completed' | 'expired'
}
Response: {
  challenges: FamilyChallenge[]
}

// POST /api/challenges
// Create a new challenge
Request: {
  account_id: string,
  challenge_type: 'daily' | 'weekly' | 'monthly' | 'special_event',
  challenge_name: string,
  challenge_description: string,
  goal_type: 'screen_time_reduction' | 'co2_saved' | 'device_usage' | 'app_blocking',
  goal_target: object,
  reward_eco_points: number,
  start_date: string,
  end_date: string,
  participant_member_ids?: string[]
}
Response: {
  success: boolean,
  challenge: FamilyChallenge
}

// POST /api/challenges/:challenge_id/join
// Join a challenge
Request: {
  member_id: string
}
Response: {
  success: boolean,
  challenge: FamilyChallenge
}

// GET /api/challenges/:challenge_id/progress
// Get challenge progress
Response: {
  challenge: FamilyChallenge,
  progress: {
    member_id: string,
    member_name: string,
    current_value: number,
    target_value: number,
    percentage: number
  }[]
}
```

### 6.2 API Authentication & Authorization

```typescript
// middleware/auth.ts

import { Request, Response, NextFunction } from 'express';
import { verifySupabaseToken } from '../lib/supabase';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
  };
  account?: {
    id: string;
    type: string;
    member_role: string;
  };
}

// Verify Supabase JWT token
export async function authenticateUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid authorization header' });
    }
    
    const token = authHeader.substring(7);
    const { user, error } = await verifySupabaseToken(token);
    
    if (error || !user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Authentication failed' });
  }
}

// Verify account membership and role
export function requireAccountAccess(allowedRoles?: string[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { account_id } = req.params.account_id 
        ? req.params 
        : req.body;
      
      if (!account_id) {
        return res.status(400).json({ error: 'Account ID required' });
      }
      
      // Query account membership
      const { data: membership, error } = await supabase
        .from('account_members')
        .select('*, accounts(*)')
        .eq('account_id', account_id)
        .eq('user_id', req.user!.id)
        .eq('status', 'active')
        .single();
      
      if (error || !membership) {
        return res.status(403).json({ error: 'Access denied to this account' });
      }
      
      // Check role if specified
      if (allowedRoles && !allowedRoles.includes(membership.member_role)) {
        return res.status(403).json({ 
          error: `Requires role: ${allowedRoles.join(' or ')}` 
        });
      }
      
      req.account = {
        id: membership.account_id,
        type: membership.accounts.account_type,
        member_role: membership.member_role
      };
      
      next();
    } catch (error) {
      return res.status(500).json({ error: 'Authorization check failed' });
    }
  };
}

// Example usage in routes
app.get(
  '/api/dashboard/config',
  authenticateUser,
  requireAccountAccess(),
  getDashboardConfig
);

app.post(
  '/api/challenges',
  authenticateUser,
  requireAccountAccess(['owner', 'admin', 'parent', 'manager', 'teacher']),
  createChallenge
);
```

---

## 7. Real-Time Architecture (WebSocket + Supabase Realtime)

### 7.1 WebSocket Server (Rust Sidecar)

```rust
// rust-sidecar/src/websocket/mod.rs

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    response::IntoResponse,
    routing::get,
    Router,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{RwLock, broadcast};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RealtimeEvent {
    DeviceStatusUpdate {
        device_id: String,
        status: String,
        last_seen: String,
    },
    CarbonUpdate {
        account_id: String,
        member_id: Option<String>,
        co2_saved_kg: f64,
        activity_type: String,
    },
    ChallengeProgress {
        challenge_id: String,
        member_id: String,
        progress_percentage: f64,
    },
    NFTPurchased {
        account_id: String,
        member_id: String,
        nft_id: String,
        nft_name: String,
    },
    WidgetDataUpdate {
        widget_id: String,
        data: serde_json::Value,
    },
}

pub struct AppState {
    // Map: account_id -> broadcast channel
    pub account_channels: Arc<RwLock<HashMap<String, broadcast::Sender<RealtimeEvent>>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            account_channels: Arc::new(RwLock::new(HashMap::new())),
        }
    }
    
    pub async fn get_or_create_channel(
        &self,
        account_id: &str,
    ) -> broadcast::Sender<RealtimeEvent> {
        let mut channels = self.account_channels.write().await;
        
        channels
            .entry(account_id.to_string())
            .or_insert_with(|| {
                let (tx, _rx) = broadcast::channel(100);
                tx
            })
            .clone()
    }
    
    pub async fn broadcast_event(
        &self,
        account_id: &str,
        event: RealtimeEvent,
    ) -> Result<(), String> {
        let sender = self.get_or_create_channel(account_id).await;
        sender
            .send(event)
            .map_err(|e| format!("Failed to broadcast: {}", e))?;
        Ok(())
    }
}

pub async fn websocket_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(|socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: Arc<AppState>) {
    let (mut sender, mut receiver) = socket.split();
    
    // Wait for authentication message
    let auth_msg = match receiver.recv().await {
        Some(Ok(Message::Text(text))) => text,
        _ => {
            let _ = sender.send(Message::Text(
                r#"{"error": "Authentication required"}"#.to_string()
            )).await;
            return;
        }
    };
    
    #[derive(Deserialize)]
    struct AuthPayload {
        token: String,
        account_id: String,
    }
    
    let auth: AuthPayload = match serde_json::from_str(&auth_msg) {
        Ok(a) => a,
        Err(_) => {
            let _ = sender.send(Message::Text(
                r#"{"error": "Invalid auth payload"}"#.to_string()
            )).await;
            return;
        }
    };
    
    // Verify token (call Supabase or validate JWT)
    // ... token verification logic ...
    
    // Subscribe to account's broadcast channel
    let mut rx = state.get_or_create_channel(&auth.account_id).await.subscribe();
    
    // Send connection success
    let _ = sender.send(Message::Text(
        r#"{"status": "connected"}"#.to_string()
    )).await;
    
    // Spawn task to forward broadcast events to WebSocket
    let mut send_task = tokio::spawn(async move {
        while let Ok(event) = rx.recv().await {
            let json = serde_json::to_string(&event).unwrap();
            
            if sender.send(Message::Text(json)).await.is_err() {
                break;
            }
        }
    });
    
    // Handle incoming messages (heartbeat, ping, etc.)
    let mut recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = receiver.recv().await {
            match msg {
                Message::Text(text) => {
                    if text == "ping" {
                        // Handle ping (keep-alive)
                        continue;
                    }
                }
                Message::Close(_) => {
                    break;
                }
                _ => {}
            }
        }
    });
    
    // Wait for either task to finish
    tokio::select! {
        _ = (&mut send_task) => recv_task.abort(),
        _ = (&mut recv_task) => send_task.abort(),
    }
}

// HTTP endpoint to trigger broadcasts (called by Express API)
#[derive(Deserialize)]
pub struct BroadcastRequest {
    account_id: String,
    event: RealtimeEvent,
}

pub async fn broadcast_endpoint(
    State(state): State<Arc<AppState>>,
    axum::Json(payload): axum::Json<BroadcastRequest>,
) -> impl IntoResponse {
    match state.broadcast_event(&payload.account_id, payload.event).await {
        Ok(_) => axum::Json(serde_json::json!({"success": true})),
        Err(e) => axum::Json(serde_json::json!({"success": false, "error": e})),
    }
}

pub fn create_router() -> Router {
    let state = Arc::new(AppState::new());
    
    Router::new()
        .route("/ws", get(websocket_handler))
        .route("/broadcast", axum::routing::post(broadcast_endpoint))
        .with_state(state)
}
```

### 7.2 Frontend Real-Time Hook

```typescript
// lib/hooks/useRealtime.ts

'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from './useAuth';

export interface RealtimeEvent {
  type: 'device_status' | 'carbon_update' | 'challenge_progress' | 'nft_purchased' | 'widget_update';
  data: any;
  timestamp: string;
}

export interface UseRealtimeOptions {
  accountId: string;
  onEvent?: (event: RealtimeEvent) => void;
  autoReconnect?: boolean;
  reconnectInterval?: number; // milliseconds
}

export function useRealtime({
  accountId,
  onEvent,
  autoReconnect = true,
  reconnectInterval = 5000,
}: UseRealtimeOptions) {
  const { session } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const connect = useCallback(() => {
    if (!session?.access_token || !accountId) return;
    
    // Close existing connection
    if (wsRef.current) {
      wsRef.current.close();
    }
    
    const ws = new WebSocket('ws://localhost:8080/ws');
    wsRef.current = ws;
    
    ws.onopen = () => {
      console.log('[WebSocket] Connected');
      
      // Send authentication
      ws.send(JSON.stringify({
        token: session.access_token,
        account_id: accountId,
      }));
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.status === 'connected') {
          setIsConnected(true);
          console.log('[WebSocket] Authenticated');
          return;
        }
        
        if (data.error) {
          console.error('[WebSocket] Error:', data.error);
          return;
        }
        
        // Handle real-time event
        const realtimeEvent: RealtimeEvent = {
          type: data.type || 'widget_update',
          data: data,
          timestamp: new Date().toISOString(),
        };
        
        setLastEvent(realtimeEvent);
        onEvent?.(realtimeEvent);
      } catch (error) {
        console.error('[WebSocket] Failed to parse message:', error);
      }
    };
    
    ws.onerror = (error) => {
      console.error('[WebSocket] Error:', error);
      setIsConnected(false);
    };
    
    ws.onclose = () => {
      console.log('[WebSocket] Disconnected');
      setIsConnected(false);
      
      // Auto-reconnect
      if (autoReconnect) {
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('[WebSocket] Attempting to reconnect...');
          connect();
        }, reconnectInterval);
      }
    };
  }, [session, accountId, onEvent, autoReconnect, reconnectInterval]);
  
  useEffect(() => {
    connect();
    
    return () => {
      // Cleanup
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);
  
  const sendMessage = useCallback((message: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);
  
  return {
    isConnected,
    lastEvent,
    sendMessage,
    reconnect: connect,
  };
}
```

### 7.3 Widget Real-Time Update Example

```typescript
// components/dashboard/widgets/DeviceStatusWidget.tsx

'use client';

import { useEffect, useState } from 'react';
import { useRealtime } from '@/lib/hooks/useRealtime';
import { Card } from '@/components/ui/card';

interface Device {
  device_id: string;
  device_name: string;
  device_type: string;
  status: 'online' | 'offline' | 'restricted';
  last_seen: string;
}

export function DeviceStatusWidget({ accountId }: { accountId: string }) {
  const [devices, setDevices] = useState<Device[]>([]);
  
  const { isConnected, lastEvent } = useRealtime({
    accountId,
    onEvent: (event) => {
      if (event.type === 'device_status') {
        // Update specific device in local state
        setDevices((prev) =>
          prev.map((device) =>
            device.device_id === event.data.device_id
              ? { ...device, status: event.data.status, last_seen: event.data.last_seen }
              : device
          )
        );
      }
    },
  });
  
  useEffect(() => {
    // Initial fetch
    fetch(`/api/devices?account_id=${accountId}`)
      .then((res) => res.json())
      .then((data) => setDevices(data.devices));
  }, [accountId]);
  
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Device Status</h3>
        <div className={`h-2 w-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-gray-400'}`} />
      </div>
      
      <div className="space-y-2">
        {devices.map((device) => (
          <div key={device.device_id} className="flex items-center justify-between p-3 bg-gray-50 rounded">
            <div>
              <p className="font-medium">{device.device_name}</p>
              <p className="text-sm text-gray-500">{device.device_type}</p>
            </div>
            <div className="flex items-center gap-2">
              <div className={`px-2 py-1 rounded text-xs font-medium ${
                device.status === 'online' ? 'bg-green-100 text-green-700' :
                device.status === 'restricted' ? 'bg-yellow-100 text-yellow-700' :
                'bg-gray-100 text-gray-700'
              }`}>
                {device.status}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
```

---

## 8. Carbon Footprint Calculation Engine

### 8.1 CO₂ Calculation Factors

```typescript
// lib/constants/carbon-factors.ts

/**
 * CO₂ emission factors for device activities
 * Values in kg CO₂ per hour
 * 
 * Sources:
 * - IEA (International Energy Agency) 2024 data
 * - Average global carbon intensity: 475g CO₂/kWh
 * - Device power consumption estimates
 */

export const CARBON_FACTORS = {
  // Screen off = no display power consumption
  // Avg laptop display: 15W, desktop: 30W, phone: 5W
  // Weighted average: ~18W = 0.018 kWh
  // 0.018 kWh * 475g/kWh = 8.55g/hour ≈ 0.009 kg/hour
  screen_off: 0.009, // kg CO₂/hour saved
  
  // Low brightness = 50% reduction in display power
  // ~9W saved = 0.009 kWh
  // 0.009 * 475 = 4.28g ≈ 0.004 kg/hour
  low_brightness: 0.004,
  
  // WiFi off = no wireless radio power
  // WiFi chip: ~2W
  // 0.002 kWh * 475 = 0.95g ≈ 0.001 kg/hour
  wifi_off: 0.001,
  
  // Sleep mode = CPU + RAM + minimal components
  // Laptop sleep: ~5W vs active ~45W = 40W saved
  // 0.040 kWh * 475 = 19g ≈ 0.019 kg/hour
  sleep_mode: 0.019,
  
  // Cloud sync optimized = reduced network traffic
  // Estimated 30% reduction in background activity
  // Avg background: 3W, reduced: 2W, saved: 1W
  // 0.001 kWh * 475 = 0.48g ≈ 0.0005 kg/hour
  cloud_sync_optimized: 0.0005,
  
  // Efficient usage = combination of best practices
  // Lower CPU usage, optimized apps, scheduled tasks
  // Estimated 10% overall power reduction
  // Avg device: 50W, saved: 5W
  // 0.005 kWh * 475 = 2.38g ≈ 0.002 kg/hour
  efficient_usage: 0.002,
} as const;

// Device-specific multipliers
export const DEVICE_MULTIPLIERS = {
  phone: 0.3,      // Phones use ~30% of laptop power
  tablet: 0.4,     // Tablets ~40%
  computer: 1.0,   // Laptops baseline
  smart_tv: 1.5,   // Smart TVs ~50% more
  console: 1.8,    // Gaming consoles highest
} as const;

// Time-of-day multipliers (carbon intensity varies by grid mix)
export const TIME_MULTIPLIERS = {
  peak: 1.2,       // 6PM-9PM (highest carbon intensity)
  standard: 1.0,   // 9AM-6PM
  off_peak: 0.8,   // 9PM-9AM (more renewable energy)
} as const;
```

### 8.2 Calculation Service

```typescript
// server/services/carbonCalculator.ts

import { CARBON_FACTORS, DEVICE_MULTIPLIERS, TIME_MULTIPLIERS } from '../constants/carbon-factors';

export interface CarbonCalculationInput {
  activity_type: keyof typeof CARBON_FACTORS;
  duration_seconds: number;
  device_type: keyof typeof DEVICE_MULTIPLIERS;
  timestamp: Date;
}

export interface CarbonCalculationResult {
  co2_saved_kg: number;
  calculation_factors: {
    base_factor: number;
    device_multiplier: number;
    time_multiplier: number;
    duration_hours: number;
  };
  equivalent_trees_planted: number; // 1 tree absorbs ~21kg CO₂/year
  equivalent_km_not_driven: number; // Avg car: 0.12kg CO₂/km
}

export function calculateCarbonSaved(input: CarbonCalculationInput): CarbonCalculationResult {
  const { activity_type, duration_seconds, device_type, timestamp } = input;
  
  // Get base factor
  const baseFactor = CARBON_FACTORS[activity_type];
  
  // Get device multiplier
  const deviceMultiplier = DEVICE_MULTIPLIERS[device_type];
  
  // Get time-of-day multiplier
  const hour = timestamp.getHours();
  let timeMultiplier = TIME_MULTIPLIERS.standard;
  if (hour >= 18 && hour < 21) {
    timeMultiplier = TIME_MULTIPLIERS.peak;
  } else if (hour >= 21 || hour < 9) {
    timeMultiplier = TIME_MULTIPLIERS.off_peak;
  }
  
  // Calculate CO₂ saved
  const durationHours = duration_seconds / 3600;
  const co2SavedKg = baseFactor * deviceMultiplier * timeMultiplier * durationHours;
  
  // Calculate equivalents
  const equivalentTreesPlanted = co2SavedKg / (21 / 365); // Daily tree absorption
  const equivalentKmNotDriven = co2SavedKg / 0.12;
  
  return {
    co2_saved_kg: Math.round(co2SavedKg * 1000000) / 1000000, // 6 decimal precision
    calculation_factors: {
      base_factor: baseFactor,
      device_multiplier: deviceMultiplier,
      time_multiplier: timeMultiplier,
      duration_hours: durationHours,
    },
    equivalent_trees_planted: Math.round(equivalentTreesPlanted * 100) / 100,
    equivalent_km_not_driven: Math.round(equivalentKmNotDriven * 100) / 100,
  };
}

// Efficiency score calculation (0-100)
export function calculateEfficiencyScore(
  accountId: string,
  period: 'daily' | 'weekly' | 'monthly'
): Promise<number> {
  // Logic:
  // 1. Get total device active time
  // 2. Get total CO₂ saved
  // 3. Calculate CO₂ per hour
  // 4. Compare to benchmark (avg user: 0.01 kg/hour)
  // 5. Score = min(100, (user_rate / benchmark_rate) * 100)
  
  // Example: User saves 0.02 kg/hour, benchmark is 0.01
  // Score = (0.02 / 0.01) * 100 = 200 → capped at 100
  
  // Placeholder - implement with actual DB queries
  return Promise.resolve(75);
}

// AI Recommendations
export interface CarbonRecommendation {
  title: string;
  description: string;
  potential_savings_kg_per_day: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

export async function generateCarbonRecommendations(
  accountId: string
): Promise<CarbonRecommendation[]> {
  // Analyze usage patterns and suggest improvements
  // Example recommendations:
  
  return [
    {
      title: 'Enable Auto-Brightness',
      description: 'Devices with manual brightness could save 15% more CO₂ with automatic adjustment',
      potential_savings_kg_per_day: 0.05,
      difficulty: 'easy',
    },
    {
      title: 'Schedule Sleep Times',
      description: 'Set devices to sleep mode from 11PM to 7AM',
      potential_savings_kg_per_day: 0.12,
      difficulty: 'easy',
    },
    {
      title: 'Optimize Cloud Sync',
      description: 'Reduce background sync frequency during peak hours',
      potential_savings_kg_per_day: 0.03,
      difficulty: 'medium',
    },
    {
      title: 'Power Down Desktop Monitors',
      description: 'Desktop monitors left on 24/7 waste significant energy',
      potential_savings_kg_per_day: 0.25,
      difficulty: 'easy',
    },
  ];
}
```

---

## 9. NFT Marketplace Integration

### 9.1 NFT Type Definitions

```typescript
// lib/types/nft.ts

export type NFTType = 'achievement_badge' | 'premium_skin' | 'power_up' | 'carbon_credit';
export type NFTRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface NFT {
  id: string;
  nft_id: string; // Unique blockchain/internal ID
  account_id: string;
  owner_member_id: string;
  nft_type: NFTType;
  name: string;
  description: string;
  image_url: string;
  rarity: NFTRarity;
  attributes: {
    [key: string]: any;
  };
  acquisition_type: 'earned' | 'purchased' | 'gifted' | 'reward' | 'airdrop';
  acquisition_date: string;
  purchase_price_eco_points?: number;
  is_equipped: boolean;
  equipped_at?: string;
  is_tradeable: boolean;
  created_at: string;
  updated_at: string;
}

// Achievement Badge - Earned through milestones
export interface AchievementBadge extends NFT {
  nft_type: 'achievement_badge';
  attributes: {
    achievement_id: string;
    achievement_name: string;
    unlocked_at: string;
    milestone_value: number; // e.g., "10kg CO₂ saved"
  };
}

// Premium Skin - Customize dashboard appearance
export interface PremiumSkin extends NFT {
  nft_type: 'premium_skin';
  attributes: {
    theme_name: string;
    color_scheme: {
      primary: string;
      secondary: string;
      accent: string;
    };
    widget_style: 'glassmorphism' | 'neumorphism' | 'flat' | 'gradient';
    animation_effects: boolean;
  };
}

// Power-Up - Temporary benefits
export interface PowerUp extends NFT {
  nft_type: 'power_up';
  attributes: {
    power_up_type: 'extra_screen_time' | 'unlock_app' | 'skip_restriction';
    duration_hours: number;
    expiry_date: string;
    remaining_uses: number;
    max_uses: number;
  };
}

// Carbon Credit - Real offset certificates
export interface CarbonCredit extends NFT {
  nft_type: 'carbon_credit';
  attributes: {
    co2_offset_kg: number;
    certificate_id: string;
    issuer: string;
    project_name: string;
    project_location: string;
    verification_standard: string; // e.g., "Gold Standard", "Verra VCS"
    vintage_year: number;
  };
}
```

### 9.2 NFT Service

```typescript
// server/services/nftService.ts

import { supabase } from '../lib/supabase';
import { NFT, NFTType, NFTRarity } from '../types/nft';

export class NFTService {
  // Award achievement badge
  static async awardAchievementBadge(
    accountId: string,
    memberId: string,
    achievementId: string,
    achievementName: string,
    milestoneValue: number
  ): Promise<NFT> {
    const nftId = `badge-${achievementId}-${Date.now()}`;
    
    const { data, error } = await supabase
      .from('nft_collection')
      .insert({
        account_id: accountId,
        owner_member_id: memberId,
        nft_type: 'achievement_badge',
        nft_id: nftId,
        name: `Achievement: ${achievementName}`,
        description: `Unlocked for reaching ${milestoneValue} milestone`,
        image_url: `/nft-assets/badges/${achievementId}.png`,
        rarity: milestoneValue >= 100 ? 'epic' : milestoneValue >= 50 ? 'rare' : 'common',
        attributes: {
          achievement_id: achievementId,
          achievement_name: achievementName,
          unlocked_at: new Date().toISOString(),
          milestone_value: milestoneValue,
        },
        acquisition_type: 'earned',
        is_tradeable: false,
      })
      .select()
      .single();
    
    if (error) throw error;
    return data as NFT;
  }
  
  // Purchase NFT from marketplace
  static async purchaseNFT(
    accountId: string,
    memberId: string,
    nftId: string
  ): Promise<{ nft: NFT; transaction_id: string }> {
    // 1. Get NFT details and price
    const { data: nft, error: nftError } = await supabase
      .from('marketplace_listings')
      .select('*, nft_collection(*)')
      .eq('nft_id', nftId)
      .eq('status', 'active')
      .single();
    
    if (nftError || !nft) throw new Error('NFT not found or not available');
    
    const priceEcoPoints = nft.price_eco_points;
    
    // 2. Check buyer's eco points balance
    const { data: balance } = await supabase
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', memberId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    
    const currentBalance = balance?.balance_after || 0;
    
    if (currentBalance < priceEcoPoints) {
      throw new Error('Insufficient eco points');
    }
    
    // 3. Deduct eco points from buyer
    await supabase.from('eco_points_transactions').insert({
      account_id: accountId,
      member_id: memberId,
      transaction_type: 'spent_nft',
      points: -priceEcoPoints,
      balance_after: currentBalance - priceEcoPoints,
      description: `Purchased NFT: ${nft.nft_collection.name}`,
      metadata: { nft_id: nftId },
    });
    
    // 4. Add eco points to seller
    const { data: sellerBalance } = await supabase
      .from('eco_points_transactions')
      .select('balance_after')
      .eq('member_id', nft.seller_member_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    
    await supabase.from('eco_points_transactions').insert({
      account_id: nft.seller_account_id,
      member_id: nft.seller_member_id,
      transaction_type: 'earned_nft',
      points: priceEcoPoints,
      balance_after: (sellerBalance?.balance_after || 0) + priceEcoPoints,
      description: `Sold NFT: ${nft.nft_collection.name}`,
      metadata: { nft_id: nftId, buyer_member_id: memberId },
    });
    
    // 5. Transfer NFT ownership
    await supabase
      .from('nft_collection')
      .update({
        account_id: accountId,
        owner_member_id: memberId,
        updated_at: new Date().toISOString(),
      })
      .eq('nft_id', nftId);
    
    // 6. Mark marketplace listing as sold
    await supabase
      .from('marketplace_listings')
      .update({
        status: 'sold',
        sold_at: new Date().toISOString(),
        buyer_member_id: memberId,
      })
      .eq('nft_id', nftId);
    
    const transactionId = `txn-${Date.now()}`;
    
    return {
      nft: nft.nft_collection as NFT,
      transaction_id: transactionId,
    };
  }
  
  // Equip NFT (e.g., apply premium skin)
  static async equipNFT(memberId: string, nftId: string): Promise<NFT> {
    // 1. Get NFT
    const { data: nft, error } = await supabase
      .from('nft_collection')
      .select('*')
      .eq('nft_id', nftId)
      .eq('owner_member_id', memberId)
      .single();
    
    if (error || !nft) throw new Error('NFT not found or not owned by member');
    
    // 2. Unequip previous NFT of same type
    await supabase
      .from('nft_collection')
      .update({
        is_equipped: false,
        equipped_at: null,
      })
      .eq('owner_member_id', memberId)
      .eq('nft_type', nft.nft_type)
      .eq('is_equipped', true);
    
    // 3. Equip new NFT
    const { data: equipped, error: equipError } = await supabase
      .from('nft_collection')
      .update({
        is_equipped: true,
        equipped_at: new Date().toISOString(),
      })
      .eq('nft_id', nftId)
      .select()
      .single();
    
    if (equipError) throw equipError;
    
    return equipped as NFT;
  }
  
  // Generate carbon offset certificate
  static async generateCarbonCertificate(
    accountId: string,
    memberId: string,
    co2OffsetKg: number
  ): Promise<NFT> {
    const certificateId = `cert-${Date.now()}`;
    const nftId = `carbon-${certificateId}`;
    
    const { data, error } = await supabase
      .from('nft_collection')
      .insert({
        account_id: accountId,
        owner_member_id: memberId,
        nft_type: 'carbon_credit',
        nft_id: nftId,
        name: `Carbon Offset Certificate`,
        description: `Certificate for offsetting ${co2OffsetKg}kg of CO₂`,
        image_url: `/nft-assets/certificates/${certificateId}.png`,
        rarity: co2OffsetKg >= 100 ? 'legendary' : co2OffsetKg >= 50 ? 'epic' : co2OffsetKg >= 10 ? 'rare' : 'common',
        attributes: {
          co2_offset_kg: co2OffsetKg,
          certificate_id: certificateId,
          issuer: 'ByeBut Carbon Initiative',
          project_name: 'Renewable Energy Development',
          project_location: 'Global',
          verification_standard: 'Internal Standard',
          vintage_year: new Date().getFullYear(),
        },
        acquisition_type: 'purchased',
        is_tradeable: true,
      })
      .select()
      .single();
    
    if (error) throw error;
    return data as NFT;
  }
}
```

---

## 10. Cross-Platform Sync Strategy

### 10.1 Sync Architecture

```mermaid
graph TD
    Web[Web PWA] -->|REST API| Backend[Express Backend]
    Desktop[Desktop Apps] -->|REST API| Backend
    Mobile[Mobile Apps] -->|REST API| Backend
    Agent[Device Agent] -->|REST API| Backend
    
    Backend -->|Read/Write| DB[(Supabase Postgres)]
    Backend -->|Cache| Redis[(Redis)]
    Backend -->|Broadcast| WS[WebSocket Server]
    
    WS -->|Real-time| Web
    WS -->|Real-time| Desktop
    WS -->|Real-time| Mobile
    
    Web -->|Service Worker| Cache[Local Cache]
    Desktop -->|Local Storage| Cache
    Mobile -->|Local Storage| Cache
    
    Cache -.->|Background Sync| Backend
```

### 10.2 Sync Service

```typescript
// lib/services/syncService.ts

export interface SyncItem {
  id: string;
  type: 'widget_layout' | 'carbon_log' | 'device_status' | 'challenge_progress';
  data: any;
  timestamp: string;
  synced: boolean;
}

export class SyncService {
  private db: IDBDatabase | null = null;
  
  async init() {
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('byebut-sync', 1);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };
      
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        
        if (!db.objectStoreNames.contains('sync_queue')) {
          const store = db.createObjectStore('sync_queue', { keyPath: 'id' });
          store.createIndex('synced', 'synced', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
    });
  }
  
  async addToQueue(item: Omit<SyncItem, 'id' | 'synced'>): Promise<void> {
    if (!this.db) await this.init();
    
    const syncItem: SyncItem = {
      id: `${item.type}-${Date.now()}-${Math.random().toString(36)}`,
      ...item,
      synced: false,
    };
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['sync_queue'], 'readwrite');
      const store = transaction.objectStore('sync_queue');
      const request = store.add(syncItem);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
  
  async getUnsynced(): Promise<SyncItem[]> {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['sync_queue'], 'readonly');
      const store = transaction.objectStore('sync_queue');
      const index = store.index('synced');
      const request = index.getAll(false);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  
  async markSynced(id: string): Promise<void> {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['sync_queue'], 'readwrite');
      const store = transaction.objectStore('sync_queue');
      const getRequest = store.get(id);
      
      getRequest.onsuccess = () => {
        const item = getRequest.result;
        if (item) {
          item.synced = true;
          const updateRequest = store.put(item);
          updateRequest.onsuccess = () => resolve();
          updateRequest.onerror = () => reject(updateRequest.error);
        } else {
          resolve();
        }
      };
      
      getRequest.onerror = () => reject(getRequest.error);
    });
  }
  
  async syncAll(): Promise<{ synced: number; failed: number }> {
    const items = await this.getUnsynced();
    let synced = 0;
    let failed = 0;
    
    for (const item of items) {
      try {
        await this.syncItem(item);
        await this.markSynced(item.id);
        synced++;
      } catch (error) {
        console.error(`Failed to sync item ${item.id}:`, error);
        failed++;
      }
    }
    
    return { synced, failed };
  }
  
  private async syncItem(item: SyncItem): Promise<void> {
    switch (item.type) {
      case 'widget_layout':
        await fetch('/api/dashboard/widgets', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.data),
        });
        break;
        
      case 'carbon_log':
        await fetch('/api/carbon/log', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.data),
        });
        break;
        
      case 'device_status':
        await fetch('/api/devices/status', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.data),
        });
        break;
        
      case 'challenge_progress':
        await fetch('/api/challenges/progress', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.data),
        });
        break;
    }
  }
}

// Global sync service instance
export const syncService = new SyncService();
```

---

## 11. Design System & UI Components

### 11.1 Design Tokens

```css
/* styles/design-tokens.css */

:root {
  /* === Brand Colors === */
  --byebut-primary-blue: #3B82F6;
  --byebut-emerald: #10B981;
  --byebut-violet: #8B5CF6;
  
  /* === Wellness Palette === */
  --byebut-deep-black: #0D1117;
  --byebut-charcoal: #161B22;
  --byebut-slate-gray: #21262D;
  --byebut-medium-gray: #30363D;
  --byebut-soft-gray: #484F58;
  --byebut-muted-gray: #6E7681;
  --byebut-light-gray: #8B949E;
  
  --byebut-forest-green: #1A5F1A;
  --byebut-jade-green: #10B981;
  --byebut-mint-green: #34D399;
  
  --byebut-gold: #C9A227;
  --byebut-amber: #F59E0B;
  
  /* === Semantic Colors === */
  --color-success: #10B981;
  --color-warning: #F59E0B;
  --color-error: #EF4444;
  --color-info: #3B82F6;
  
  /* === Gradients === */
  --gradient-premium: linear-gradient(135deg, #0D1117 0%, #161B22 50%, #1A5F1A 100%);
  --gradient-fresh: linear-gradient(135deg, #1A5F1A 0%, #10B981 100%);
  --gradient-sky: linear-gradient(135deg, #3B82F6 0%, #8B5CF6 100%);
  --gradient-sunset: linear-gradient(135deg, #F59E0B 0%, #EF4444 100%);
  
  /* === Typography === */
  --font-display: 'Plus Jakarta Sans', -apple-system, system-ui, sans-serif;
  --font-body: 'Inter', -apple-system, system-ui, sans-serif;
  --font-mono: 'Fira Code', 'Courier New', monospace;
  
  --font-size-xs: 0.75rem;    /* 12px */
  --font-size-sm: 0.875rem;   /* 14px */
  --font-size-base: 1rem;     /* 16px */
  --font-size-lg: 1.125rem;   /* 18px */
  --font-size-xl: 1.25rem;    /* 20px */
  --font-size-2xl: 1.5rem;    /* 24px */
  --font-size-3xl: 1.875rem;  /* 30px */
  --font-size-4xl: 2.25rem;   /* 36px */
  --font-size-5xl: 3rem;      /* 48px */
  
  --font-weight-normal: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;
  --font-weight-extrabold: 800;
  
  --line-height-tight: 1.25;
  --line-height-normal: 1.5;
  --line-height-relaxed: 1.75;
  
  /* === Spacing === */
  --space-1: 0.25rem;   /* 4px */
  --space-2: 0.5rem;    /* 8px */
  --space-3: 0.75rem;   /* 12px */
  --space-4: 1rem;      /* 16px */
  --space-5: 1.25rem;   /* 20px */
  --space-6: 1.5rem;    /* 24px */
  --space-8: 2rem;      /* 32px */
  --space-10: 2.5rem;   /* 40px */
  --space-12: 3rem;     /* 48px */
  --space-16: 4rem;     /* 64px */
  --space-20: 5rem;     /* 80px */
  --space-24: 6rem;     /* 96px */
  
  /* === Border Radius === */
  --radius-sm: 0.25rem;   /* 4px */
  --radius-md: 0.5rem;    /* 8px */
  --radius-lg: 0.75rem;   /* 12px */
  --radius-xl: 1rem;      /* 16px */
  --radius-2xl: 1.5rem;   /* 24px */
  --radius-full: 9999px;
  
  /* === Shadows === */
  --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
  --shadow-xl: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
  --shadow-2xl: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
  
  /* === Glassmorphism === */
  --glass-bg: rgba(255, 255, 255, 0.08);
  --glass-border: rgba(255, 255, 255, 0.15);
  --glass-blur: 16px;
  
  /* === Z-Index Scale === */
  --z-base: 0;
  --z-dropdown: 1000;
  --z-sticky: 1020;
  --z-fixed: 1030;
  --z-modal-backdrop: 1040;
  --z-modal: 1050;
  --z-popover: 1060;
  --z-tooltip: 1070;
  
  /* === Transitions === */
  --transition-fast: 150ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-base: 200ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-slow: 300ms cubic-bezier(0.4, 0, 0.2, 1);
}
```

### 11.2 Glassmorphism Styles

```css
/* styles/glassmorphism.css */

.glass {
  backdrop-filter: blur(var(--glass-blur));
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-lg);
}

.glass-card {
  @apply glass rounded-xl p-6;
}

.glass-widget {
  @apply glass rounded-2xl p-8;
  transition: all var(--transition-base);
}

.glass-widget:hover {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.25);
  box-shadow: var(--shadow-2xl);
  transform: translateY(-2px);
}

.glass-nav {
  @apply glass fixed top-0 left-0 right-0 z-sticky;
  border-bottom: 1px solid var(--glass-border);
  border-left: none;
  border-right: none;
  border-top: none;
}

.glass-modal {
  @apply glass rounded-3xl p-10;
  max-width: 600px;
  margin: auto;
}

/* Glassmorphism variants */
.glass-subtle {
  backdrop-filter: blur(8px);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.glass-strong {
  backdrop-filter: blur(24px);
  background: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.25);
}

/* Dark mode glassmorphism */
.dark .glass {
  background: rgba(13, 17, 23, 0.85);
  border-color: rgba(255, 255, 255, 0.1);
}

.dark .glass-widget:hover {
  background: rgba(13, 17, 23, 0.95);
}
```

---

## 12. Security & Privacy

### 12.1 Security Measures

```typescript
// Security checklist implemented in the platform

export const SECURITY_MEASURES = {
  authentication: {
    user_auth: 'Supabase Auth with JWT',
    device_auth: 'Custom JWT signed with DEVICE_JWT_SECRET',
    token_rotation: 'Access token expires every 1 hour',
    refresh_tokens: 'Refresh token expires every 30 days',
    mfa_support: 'Optional 2FA via authenticator app',
  },
  
  authorization: {
    rls_policies: 'Row-Level Security on all tables',
    tenant_isolation: 'Complete account-level isolation',
    role_based_access: 'RBAC for account members',
    api_scoping: 'API endpoints validate account membership',
  },
  
  data_protection: {
    encryption_at_rest: 'Supabase Postgres encryption',
    encryption_in_transit: 'TLS 1.3 for all API calls',
    sensitive_fields: 'PII hashed/encrypted in JSONB',
    password_hashing: 'bcrypt with salt rounds = 12',
  },
  
  api_security: {
    rate_limiting: 'Redis-based rate limiting (100 req/min per user)',
    input_validation: 'Zod schemas on all endpoints',
    sql_injection_prevention: 'Parameterized queries only',
    xss_prevention: 'Content Security Policy + sanitization',
    csrf_protection: 'SameSite cookies + CSRF tokens',
  },
  
  device_security: {
    device_registration: 'Requires parent auth + onboarding session',
    device_jwt: 'Signed tokens with short expiry (7 days)',
    device_commands: 'Encrypted commands via secure channel',
    malware_scanning: 'Optional file scan before execution',
  },
  
  privacy: {
    gdpr_compliance: 'Data export + deletion tools',
    coppa_compliance: 'Parental consent for minors',
    data_minimization: 'Only collect necessary telemetry',
    anonymization: 'Analytics data anonymized',
    audit_logs: 'All sensitive actions logged',
  },
};
```

### 12.2 Security Implementation Examples

```typescript
// Rate limiting middleware
import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { redis } from '../lib/redis';

export const apiLimiter = rateLimit({
  store: new RedisStore({
    client: redis,
    prefix: 'rl:api:',
  }),
  windowMs: 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute
  message: 'Too many requests, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

export const strictLimiter = rateLimit({
  store: new RedisStore({
    client: redis,
    prefix: 'rl:strict:',
  }),
  windowMs: 60 * 1000,
  max: 10, // 10 requests per minute for sensitive operations
  message: 'Rate limit exceeded for this operation.',
});

// Input validation with Zod
import { z } from 'zod';

export const CreateAccountSchema = z.object({
  account_type: z.enum(['individual', 'family', 'enterprise', 'school', 'government']),
  account_name: z.string().min(3).max(100),
  subscription_tier: z.enum(['free', 'basic', 'premium', 'enterprise']).default('free'),
});

export const OnboardingSessionSchema = z.object({
  account_id: z.string().uuid(),
  onboarding_method: z.enum(['qr_code', 'pin_code', 'deep_link', 'manual']),
  device_platform: z.enum(['windows', 'macos', 'linux', 'ios', 'android', 'smart_tv']).optional(),
});

// Content Security Policy
export const CSP_HEADER = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.vercel-insights.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
    "connect-src 'self' wss://localhost:8080 https://*.supabase.co",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};
```

---

## 13. Performance Strategy

### 13.1 Performance Optimizations

```typescript
// Performance measures implemented

export const PERFORMANCE_STRATEGY = {
  frontend: {
    code_splitting: 'Next.js automatic code splitting',
    lazy_loading: 'Widgets lazy-loaded below fold',
    image_optimization: 'Next.js Image component with WebP',
    font_optimization: 'Self-hosted fonts with preload',
    bundle_size: 'Target: <200KB initial JS bundle',
    tree_shaking: 'Automatic with Next.js',
    minification: 'Terser for production builds',
  },
  
  caching: {
    redis_cache: 'Dashboard config cached 15min',
    service_worker: 'Static assets cached indefinitely',
    cdn: 'Vercel Edge Network for assets',
    query_caching: 'Supabase query results cached',
    stale_while_revalidate: 'SWR for widget data',
  },
  
  database: {
    indexes: 'Covering indexes on all foreign keys',
    materialized_views: 'Pre-aggregated carbon stats',
    connection_pooling: 'PgBouncer via Supabase',
    query_optimization: 'EXPLAIN ANALYZE on slow queries',
    partitioning: 'Time-series partitioning for logs',
  },
  
  api: {
    response_compression: 'gzip/brotli compression',
    pagination: 'Cursor-based pagination for large lists',
    field_selection: 'GraphQL-style field filtering',
    batch_requests: 'Multiple queries in single request',
    prefetching: 'Prefetch next page on scroll',
  },
  
  real_time: {
    websocket_pooling: 'Single WS connection per account',
    event_batching: 'Batch multiple events (100ms window)',
    delta_updates: 'Send only changed fields',
    compression: 'MessagePack for binary protocol',
  },
  
  monitoring: {
    web_vitals: 'LCP < 2.5s, FID < 100ms, CLS < 0.1',
    lighthouse_score: 'Target: 90+ on all metrics',
    bundle_analysis: 'webpack-bundle-analyzer in CI',
    apm: 'Vercel Analytics + custom metrics',
  },
};
```

### 13.2 Performance Monitoring

```typescript
// lib/monitoring/performance.ts

export function reportWebVitals(metric: any) {
  // Send to analytics
  if (metric.label === 'web-vital') {
    const vitals = {
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      delta: metric.delta,
      id: metric.id,
    };
    
    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.log('[Web Vital]', vitals);
    }
    
    // Send to analytics in production
    if (process.env.NODE_ENV === 'production') {
      fetch('/api/analytics/vitals', {
        method: 'POST',
        body: JSON.stringify(vitals),
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }
}

// Custom performance marks
export const performanceMarks = {
  dashboardRender: 'dashboard-render',
  widgetLoad: 'widget-load',
  carbonCalc: 'carbon-calculation',
  nftLoad: 'nft-load',
};

export function measurePerformance(name: string, startMark: string, endMark?: string) {
  if (typeof window === 'undefined') return;
  
  try {
    if (endMark) {
      performance.measure(name, startMark, endMark);
    } else {
      performance.measure(name, startMark);
    }
    
    const measure = performance.getEntriesByName(name)[0];
    console.log(`[Performance] ${name}: ${measure.duration.toFixed(2)}ms`);
    
    // Send to analytics if > threshold
    if (measure.duration > 1000) {
      fetch('/api/analytics/slow-operation', {
        method: 'POST',
        body: JSON.stringify({
          operation: name,
          duration: measure.duration,
          timestamp: new Date().toISOString(),
        }),
        headers: { 'Content-Type': 'application/json' },
      });
    }
  } catch (error) {
    console.error('[Performance] Measurement failed:', error);
  }
}
```

---

## 14. Testing Strategy

### 14.1 Testing Pyramid

```mermaid
graph TB
    E2E[E2E Tests<br/>10%<br/>Critical user flows]
    Integration[Integration Tests<br/>20%<br/>API + DB interactions]
    Unit[Unit Tests<br/>70%<br/>Business logic & utilities]
    
    E2E --> Integration
    Integration --> Unit
```

### 14.2 Test Coverage Requirements

```typescript
// Testing requirements per module

export const TEST_COVERAGE = {
  unit_tests: {
    target_coverage: '80%',
    critical_modules: [
      'lib/utils/carbon-calculator.ts → 100%',
      'server/services/carbonCalculator.ts → 100%',
      'lib/utils/qr-generator.ts → 95%',
      'lib/utils/pin-generator.ts → 95%',
      'server/middleware/auth.ts → 90%',
      'lib/services/syncService.ts → 85%',
    ],
    framework: 'vitest',
    test_files: '**/*.test.ts',
  },
  
  integration_tests: {
    target_coverage: '70%',
    critical_apis: [
      'POST /api/onboarding/generate-qr',
      'POST /api/onboarding/verify',
      'POST /api/carbon/log',
      'GET /api/carbon/stats',
      'POST /api/marketplace/purchase',
      'POST /api/challenges',
    ],
    framework: 'supertest + vitest',
    test_files: '**/*.integration.test.ts',
  },
  
  e2e_tests: {
    critical_flows: [
      '1. Account creation → Family setup → Device onboarding (QR)',
      '2. Dashboard load → Widget customization → Save layout',
      '3. Carbon tracking → View stats → Carbon offset purchase',
      '4. Marketplace browse → NFT purchase → Equip NFT',
      '5. Challenge creation → Member join → Progress tracking',
    ],
    framework: 'playwright',
    test_files: 'e2e/**/*.spec.ts',
    browsers: ['chromium', 'firefox', 'webkit'],
  },
  
  property_based_tests: {
    critical_properties: [
      'Carbon calculation always positive',
      'Eco points balance never negative',
      'Widget layout always serializable',
      'Device JWT always verifiable',
      'RLS policies always enforce isolation',
    ],
    framework: 'fast-check',
    test_files: '**/*.property.test.ts',
  },
  
  visual_regression: {
    framework: 'percy.io or chromatic',
    critical_pages: [
      'Dashboard overview',
      'Widget customization modal',
      'Carbon footprint page',
      'NFT marketplace',
      'Onboarding wizard',
    ],
  },
};
```

### 14.3 Example Test Cases

```typescript
// __tests__/carbon-calculator.test.ts

import { describe, it, expect } from 'vitest';
import { calculateCarbonSaved, CARBON_FACTORS } from '@/lib/utils/carbon-calculator';

describe('Carbon Calculator', () => {
  describe('calculateCarbonSaved', () => {
    it('should calculate CO₂ saved for screen off activity', () => {
      const result = calculateCarbonSaved({
        activity_type: 'screen_off',
        duration_seconds: 3600, // 1 hour
        device_type: 'computer',
        timestamp: new Date('2026-09-01T12:00:00Z'),
      });
      
      expect(result.co2_saved_kg).toBeCloseTo(0.009, 6); // base factor for 1 hour
      expect(result.calculation_factors.device_multiplier).toBe(1.0);
      expect(result.calculation_factors.time_multiplier).toBe(1.0); // standard time
      expect(result.calculation_factors.duration_hours).toBe(1);
    });
    
    it('should apply device multiplier correctly', () => {
      const phoneResult = calculateCarbonSaved({
        activity_type: 'screen_off',
        duration_seconds: 3600,
        device_type: 'phone',
        timestamp: new Date(),
      });
      
      const computerResult = calculateCarbonSaved({
        activity_type: 'screen_off',
        duration_seconds: 3600,
        device_type: 'computer',
        timestamp: new Date(),
      });
      
      // Phone should save ~30% of computer
      expect(phoneResult.co2_saved_kg).toBeCloseTo(computerResult.co2_saved_kg * 0.3, 6);
    });
    
    it('should apply time-of-day multiplier for peak hours', () => {
      const peakResult = calculateCarbonSaved({
        activity_type: 'sleep_mode',
        duration_seconds: 3600,
        device_type: 'computer',
        timestamp: new Date('2026-09-01T19:00:00Z'), // 7PM = peak
      });
      
      const standardResult = calculateCarbonSaved({
        activity_type: 'sleep_mode',
        duration_seconds: 3600,
        device_type: 'computer',
        timestamp: new Date('2026-09-01T12:00:00Z'), // noon = standard
      });
      
      // Peak should be 1.2x standard
      expect(peakResult.co2_saved_kg).toBeCloseTo(standardResult.co2_saved_kg * 1.2, 6);
    });
    
    it('should calculate equivalents correctly', () => {
      const result = calculateCarbonSaved({
        activity_type: 'screen_off',
        duration_seconds: 36000, // 10 hours
        device_type: 'computer',
        timestamp: new Date(),
      });
      
      // 10 hours * 0.009 kg/hour = 0.09 kg CO₂
      expect(result.co2_saved_kg).toBeCloseTo(0.09, 6);
      
      // Trees: 0.09 / (21/365) ≈ 1.56
      expect(result.equivalent_trees_planted).toBeCloseTo(1.56, 2);
      
      // Km: 0.09 / 0.12 = 0.75
      expect(result.equivalent_km_not_driven).toBeCloseTo(0.75, 2);
    });
  });
});

// __tests__/api/onboarding.integration.test.ts

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '@/server';
import { supabase } from '@/server/lib/supabase';

describe('Onboarding API', () => {
  let authToken: string;
  let accountId: string;
  
  beforeEach(async () => {
    // Setup: Create test user and account
    const { data: authData } = await supabase.auth.signUp({
      email: 'test@example.com',
      password: 'testpassword123',
    });
    authToken = authData.session!.access_token;
    
    const { data: account } = await supabase
      .from('accounts')
      .insert({
        owner_id: authData.user!.id,
        account_type: 'family',
        account_name: 'Test Family',
      })
      .select()
      .single();
    accountId = account.id;
  });
  
  afterEach(async () => {
    // Cleanup: Delete test data
    await supabase.from('accounts').delete().eq('id', accountId);
  });
  
  describe('POST /api/onboarding/generate-qr', () => {
    it('should generate QR code with valid session', async () => {
      const response = await request(app)
        .post('/api/onboarding/generate-qr')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          account_id: accountId,
          device_platform: 'windows',
        })
        .expect(200);
      
      expect(response.body).toHaveProperty('session_token');
      expect(response.body).toHaveProperty('qr_data');
      expect(response.body).toHaveProperty('qr_image_url');
      expect(response.body.expires_in_seconds).toBe(300); // 5 minutes
      
      // Verify session in database
      const { data: session } = await supabase
        .from('onboarding_sessions')
        .select('*')
        .eq('session_token', response.body.session_token)
        .single();
      
      expect(session).toBeDefined();
      expect(session.account_id).toBe(accountId);
      expect(session.onboarding_method).toBe('qr_code');
      expect(session.status).toBe('pending');
    });
    
    it('should reject without authentication', async () => {
      await request(app)
        .post('/api/onboarding/generate-qr')
        .send({ account_id: accountId })
        .expect(401);
    });
    
    it('should reject invalid account_id', async () => {
      await request(app)
        .post('/api/onboarding/generate-qr')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ account_id: 'invalid-uuid' })
        .expect(400);
    });
  });
  
  describe('POST /api/onboarding/verify', () => {
    it('should verify valid QR session', async () => {
      // Generate QR first
      const generateResponse = await request(app)
        .post('/api/onboarding/generate-qr')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ account_id: accountId })
        .expect(200);
      
      const { session_token } = generateResponse.body;
      
      // Verify session
      const verifyResponse = await request(app)
        .post('/api/onboarding/verify')
        .send({ session_token })
        .expect(200);
      
      expect(verifyResponse.body.valid).toBe(true);
      expect(verifyResponse.body.account_id).toBe(accountId);
      expect(verifyResponse.body).toHaveProperty('device_agent_download_url');
      
      // Session should be marked as active
      const { data: session } = await supabase
        .from('onboarding_sessions')
        .select('status')
        .eq('session_token', session_token)
        .single();
      
      expect(session.status).toBe('active');
    });
    
    it('should reject expired session', async () => {
      // Create expired session manually
      const { data: expiredSession } = await supabase
        .from('onboarding_sessions')
        .insert({
          account_id: accountId,
          created_by_user_id: (await supabase.auth.getUser()).data.user!.id,
          onboarding_method: 'qr_code',
          session_token: 'expired-token-123',
          qr_data: '{}',
          status: 'pending',
          expires_at: new Date(Date.now() - 1000).toISOString(), // expired 1 second ago
        })
        .select()
        .single();
      
      await request(app)
        .post('/api/onboarding/verify')
        .send({ session_token: expiredSession.session_token })
        .expect(400)
        .expect((res) => {
          expect(res.body.error).toContain('expired');
        });
    });
  });
});

// e2e/dashboard-onboarding.spec.ts

import { test, expect } from '@playwright/test';

test.describe('QR Code Onboarding Flow', () => {
  test('should complete full QR onboarding flow', async ({ page, context }) => {
    // 1. Parent logs in
    await page.goto('/login');
    await page.fill('input[name="email"]', 'parent@example.com');
    await page.fill('input[name="password"]', 'password123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/dashboard');
    
    // 2. Navigate to add device
    await page.click('text=Add Device');
    await expect(page).toHaveURL('/dashboard/onboarding/add-devices');
    
    // 3. Select QR method
    await page.click('button:has-text("QR Code")');
    
    // 4. QR code should be displayed
    await expect(page.locator('img[alt="QR Code"]')).toBeVisible();
    await expect(page.locator('text=Scan this QR code')).toBeVisible();
    
    // 5. Extract QR data
    const qrData = await page.locator('[data-qr-payload]').getAttribute('data-qr-payload');
    expect(qrData).toBeTruthy();
    
    // 6. Simulate child device scanning QR (open new tab)
    const childPage = await context.newPage();
    const qrPayload = JSON.parse(qrData!);
    
    // Navigate to verify endpoint with session token
    await childPage.goto(`/setup?token=${qrPayload.session_token}`);
    
    // 7. Child page should show download instructions
    await expect(childPage.locator('text=Download Device Agent')).toBeVisible();
    await expect(childPage.locator('button:has-text("Download")')).toBeVisible();
    
    // 8. Simulate agent registration (API call)
    const response = await childPage.request.post('/api/devices/register', {
      data: {
        session_token: qrPayload.session_token,
        device_name: 'Test Laptop',
        device_type: 'computer',
        platform: 'windows',
      },
    });
    expect(response.ok()).toBeTruthy();
    
    // 9. Parent page should show success notification
    await expect(page.locator('text=Device connected successfully')).toBeVisible({ timeout: 10000 });
    
    // 10. New device should appear in device list
    await page.goto('/dashboard/devices');
    await expect(page.locator('text=Test Laptop')).toBeVisible();
    await expect(page.locator('[data-status="online"]')).toBeVisible();
  });
  
  test('should handle QR expiration correctly', async ({ page }) => {
    await page.goto('/dashboard/onboarding/add-devices');
    await page.click('button:has-text("QR Code")');
    
    // QR code visible initially
    await expect(page.locator('img[alt="QR Code"]')).toBeVisible();
    
    // Wait for countdown to reach 0 (or mock time)
    await page.evaluate(() => {
      // Fast-forward time by 5 minutes
      const now = Date.now();
      Date.now = () => now + 5 * 60 * 1000;
    });
    
    // QR should show expired message
    await expect(page.locator('text=QR code expired')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button:has-text("Generate New QR")')).toBeVisible();
  });
});
```

---

## 15. Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Account Type Validation

*For any* account creation request, if the account_type is not one of the valid enum values (individual, family, enterprise, school, government), the request SHALL be rejected

**Validates: Requirements 1.2**

### Property 2: Account Owner Assignment

*For any* account creation, the creating user SHALL be assigned as the account owner with member_role = owner

**Validates: Requirements 1.3**

### Property 3: Multi-Tenant Query Isolation

*For any* database query executed by a user, all returned rows SHALL have an account_id that matches an account where the user is an active member

**Validates: Requirements 2.1, 2.2, 2.7, 2.8, 2.9**

### Property 4: Unauthorized Access Rejection

*For any* user attempting to access data from an account they are not a member of, the system SHALL return a 403 Forbidden error

**Validates: Requirements 2.3**

### Property 5: Onboarding Session Expiry Validation

*For any* onboarding session verification attempt, if current_time > expires_at, then the verification SHALL fail

**Validates: Requirements 4.3, 4.10**

### Property 6: Widget Layout Round-Trip Preservation

*For any* valid widget layout configuration, saving then loading the layout SHALL produce an equivalent configuration

**Validates: Requirements 5.4, 5.9**

### Property 7: Widget Rendering Based on Enabled Flag

*For any* widget in a layout, if widget.enabled = true, then the widget SHALL be rendered; if widget.enabled = false, then the widget SHALL NOT be rendered

**Validates: Requirements 5.6**

### Property 8: Carbon Calculation Consistency

*For any* carbon log input with identical activity_type, duration_seconds, device_type, and timestamp, the calculated co2_saved_kg SHALL be identical

**Validates: Requirements 6.1, 6.5**

### Property 9: Carbon Calculation Non-Negativity

*For any* carbon calculation, the resulting co2_saved_kg SHALL be greater than or equal to zero

**Validates: Requirements 6.5**

### Property 10: Carbon Equivalent Calculations

*For any* CO₂ value in kilograms, the equivalent trees planted SHALL equal co2_kg / (21/365), and equivalent kilometers not driven SHALL equal co2_kg / 0.12

**Validates: Requirements 6.10**

### Property 11: WebSocket Account Channel Isolation

*For any* WebSocket event broadcast, only clients connected with the matching account_id SHALL receive the event

**Validates: Requirements 7.3, 7.4, 7.5, 7.6, 7.7**

### Property 12: NFT Purchase Points Conservation

*For any* NFT purchase transaction, the buyer's eco_points balance SHALL decrease by the purchase price AND the seller's eco_points balance SHALL increase by the purchase price

**Validates: Requirements 8.4**

### Property 13: NFT Purchase Sufficient Balance Validation

*For any* NFT purchase attempt, if the buyer's current balance < purchase price, then the transaction SHALL fail

**Validates: Requirements 8.5**

### Property 14: Single Equipped NFT Per Type

*For any* member and NFT type, the count of NFTs where owner_member_id = M AND nft_type = T AND is_equipped = true SHALL be at most one

**Validates: Requirements 8.8, 8.9**

### Property 15: Eco Points Balance Non-Negativity

*For any* eco_points transaction, the balance_after value SHALL be greater than or equal to zero

**Validates: Requirements 9.4**

### Property 16: Challenge Progress Bounds

*For any* challenge participant, the contribution value SHALL be >= 0 AND <= goal_target

**Validates: Requirements 10.6, 10.7**

### Property 17: Challenge Completion Reward Distribution

*For any* challenge that reaches 100% completion, when status transitions to completed, all participants SHALL receive reward_eco_points proportional to their contribution

**Validates: Requirements 10.8, 10.9**

### Property 18: JWT Token Expiry Enforcement

*For any* user access token, if current_time > token.exp, then authentication SHALL fail with 401 Unauthorized

**Validates: Requirements 13.3**

### Property 19: Rate Limit Enforcement

*For any* user making API requests, if the request count exceeds 100 in a 60-second window, then subsequent requests SHALL be rejected with status 429 Too Many Requests

**Validates: Requirements 13.7**

### Property 20: Input Validation Schema Enforcement

*For any* API request, if the input does not conform to the Zod schema, then the request SHALL be rejected with status 400 and field-level error messages

**Validates: Requirements 13.9, 19.3**

### Property 21: Subscription Tier Device Limit

*For any* account with subscription_tier = free, the count of devices associated with that account SHALL be at most 5

**Validates: Requirements 17.2**

### Property 22: Data Export Completeness

*For any* data export request, the generated export SHALL include all of: account details, members, devices, carbon_logs, carbon_stats, nft_collection, eco_points_transactions, and family_challenges

**Validates: Requirements 18.2**

### Property 23: Device Offline Status Detection

*For any* device where last_seen < (NOW() - 5 minutes), the status SHALL be set to offline

**Validates: Requirements 20.6**

### Property 24: Storage Mode Local Telemetry Rejection

*For any* device with storage_mode = local, telemetry upload requests SHALL be rejected

**Validates: Requirements 20.10**

### Property 25: Storage Mode Cloud Immediate Persistence

*For any* device with storage_mode = cloud, telemetry data SHALL be immediately stored in Supabase upon receipt

**Validates: Requirements 20.11**

### Property 26: Carbon Stats Aggregation Consistency

*For any* period (daily, weekly, monthly, yearly) and account, SUM(carbon_logs.co2_saved_kg) for that period SHALL equal the corresponding carbon_stats.total_co2_saved_kg

**Validates: Requirements 6.7**

### Property 27: RLS Policy Universal Enforcement

*For any* query result row from any table with RLS enabled, the row.account_id SHALL match an account where the querying user is an active member

**Validates: Requirements 2.1, 2.6**

---

## 16. Dependencies & Tech Stack Summary

### Frontend Dependencies

```json
{
  "dependencies": {
    "next": "^14.2.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "@supabase/supabase-js": "^2.45.0",
    "@supabase/ssr": "^0.5.0",
    "react-hook-form": "^7.53.0",
    "zod": "^3.23.0",
    "@hookform/resolvers": "^3.9.0",
    "react-grid-layout": "^1.4.4",
    "framer-motion": "^11.5.0",
    "recharts": "^2.12.0",
    "qrcode.react": "^4.0.1",
    "html5-qrcode": "^2.3.8",
    "embla-carousel-react": "^8.3.0",
    "date-fns": "^4.1.0",
    "class-variance-authority": "^0.7.0",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.5.0",
    "lucide-react": "^0.446.0"
  },
  "devDependencies": {
    "typescript": "^5.6.0",
    "@types/react": "^18.3.0",
    "@types/node": "^22.7.0",
    "tailwindcss": "^3.4.0",
    "autoprefixer": "^10.4.0",
    "postcss": "^8.4.0",
    "vitest": "^2.1.0",
    "@playwright/test": "^1.47.0",
    "fast-check": "^3.22.0"
  }
}
```

### Backend Dependencies (Express)

```json
{
  "dependencies": {
    "express": "^4.21.0",
    "@supabase/supabase-js": "^2.45.0",
    "pg": "^8.13.0",
    "ioredis": "^5.4.0",
    "zod": "^3.23.0",
    "jsonwebtoken": "^9.0.2",
    "bcrypt": "^5.1.1",
    "winston": "^3.14.0",
    "express-rate-limit": "^7.4.0",
    "rate-limit-redis": "^4.2.0",
    "helmet": "^7.1.0",
    "cors": "^2.8.5",
    "dotenv": "^16.4.0"
  },
  "devDependencies": {
    "@types/express": "^5.0.0",
    "@types/jsonwebtoken": "^9.0.7",
    "@types/bcrypt": "^5.0.2",
    "typescript": "^5.6.0",
    "tsx": "^4.19.0",
    "supertest": "^7.0.0",
    "vitest": "^2.1.0"
  }
}
```

### Rust Sidecar Dependencies

```toml
[dependencies]
axum = "0.7"
tokio = { version = "1", features = ["full"] }
tower = "0.5"
tower-http = { version = "0.6", features = ["fs", "cors"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }
```

---

This completes the comprehensive Technical Design Document for the ByeBut Unified Platform Dashboard. The design covers all requested aspects including multi-tenant architecture, PWA implementation, widget system, carbon tracking, NFT marketplace, real-time sync, security, performance, and testing strategies.

