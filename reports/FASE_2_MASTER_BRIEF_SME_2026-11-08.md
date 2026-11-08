# MASTER BRIEF — FASE 2: REFERRAL B2P HYBRID + CONTENT LOCALIZATION

**Sistema de Marketing Autónomo Extraordinario — ByeBut Remix**

**Status**: 🚀 READY_FOR_AUTONOMOUS_DELEGATION  
**Date**: 2026-11-08T12:00:00Z  
**Executor**: rust-autonomous-sidecar (CodeCloneArmy + AutoRepairAgent + TestExecutionAgent)  
**Mode**: END_TO_END_AUTONOMOUS  
**Scope**: 2 major modules (Referral B2P Hybrid + Content Localization) — 6 weeks work, compressed to 2-3 weeks with parallelization

---

## I. EXECUTIVE SUMMARY

### What is being delegated?

Complete implementation of **FASE 2** of the Extraordinary Marketing Autonomous System:

**Module A: Referral B2P Hybrid System**

- Core referral logic with B2P (Business-to-Person) mechanics
- Referral tracking, attribution, and reward distribution
- Vesting schedules, bonus pools, and tier-based rewards
- Real-time referral metrics dashboard
- **Effort**: ~350 hours (Rust backend: 200h, TypeScript frontend: 100h, tests: 50h)

**Module B: Content Localization Pipeline**

- Multi-language content generation (ES, PT, EN, FR, DE)
- Cultural adaptation engine with domain-specific NLP
- Localization quality metrics (coverage, tone, accuracy)
- A/B testing framework for language variants
- **Effort**: ~280 hours (AI models: 120h, backend: 100h, frontend: 40h, tests: 20h)

**Module C: Integration & Quality Assurance**

- End-to-end testing (referral → content → publish in multiple languages)
- Performance benchmarking
- Production deployment strategy
- **Effort**: ~120 hours (integration tests: 60h, perf: 30h, deployment: 30h)

**Total Effort**: ~750 hours → ~3-4 weeks with parallelization (CodeCloneArmy + 3-4 parallel subagents)

### Why delegated now?

FASE 1 (Platform Connectors) is complete and production-ready:

- ✅ 5 platform connectors (X, LinkedIn, Instagram, YouTube, Email)
- ✅ 26 unit tests passing
- ✅ Full end-to-end pipeline (brief → content → publish)
- ✅ Real-time dashboard with Supabase subscriptions

FASE 2 builds on this foundation by adding:

1. **User retention** (referral mechanics drives engagement loops)
2. **Global reach** (localization unlocks 5 new language markets)
3. **Revenue acceleration** (B2P hybrid model enables affiliate monetization)

---

## II. PHASE 2 DETAILED ARCHITECTURE

### PHASE 2.A: REFERRAL B2P HYBRID SYSTEM

#### A.1 Core Data Model (Supabase)

**New Tables**:

```sql
CREATE TABLE referral_programs (
  id UUID PRIMARY KEY,
  tenant_id UUID REFERENCES auth.users(id),
  program_name VARCHAR(255),
  description TEXT,
  status VARCHAR(50), -- active, paused, archived
  referral_reward_tokens DECIMAL(18,8), -- $BYE tokens per referral
  referee_bonus_tokens DECIMAL(18,8), -- bonus for new user
  tier_thresholds JSONB, -- {bronze: 5, silver: 25, gold: 100}
  vesting_schedule JSONB, -- {period_days: 30, cliff_days: 7, tranches: 4}
  max_referrals_per_user INT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);

CREATE TABLE referral_links (
  id UUID PRIMARY KEY,
  program_id UUID REFERENCES referral_programs(id),
  referrer_id UUID REFERENCES auth.users(id),
  unique_code VARCHAR(50) UNIQUE,
  short_url VARCHAR(255),
  usage_count INT,
  creation_date TIMESTAMP,
  expiration_date TIMESTAMP
);

CREATE TABLE referral_conversions (
  id UUID PRIMARY KEY,
  program_id UUID REFERENCES referral_programs(id),
  referrer_id UUID REFERENCES auth.users(id),
  referee_id UUID REFERENCES auth.users(id),
  referral_link_id UUID REFERENCES referral_links(id),
  conversion_type VARCHAR(50), -- signup, purchase, subscription
  conversion_amount DECIMAL(18,2), -- USD value
  reward_tokens DECIMAL(18,8), -- $BYE tokens earned
  attribution_window_days INT,
  status VARCHAR(50), -- pending, confirmed, paid
  created_at TIMESTAMP,
  paid_at TIMESTAMP
);

CREATE TABLE referral_rewards (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  program_id UUID REFERENCES referral_programs(id),
  reward_type VARCHAR(50), -- referral_bonus, tier_bonus, milestone_bonus
  amount_tokens DECIMAL(18,8),
  vesting_amount DECIMAL(18,8),
  vesting_start_date TIMESTAMP,
  vesting_cliff_date TIMESTAMP,
  vesting_end_date TIMESTAMP,
  status VARCHAR(50), -- pending, vesting, vested, claimed
  created_at TIMESTAMP
);

CREATE TABLE referral_metrics (
  id UUID PRIMARY KEY,
  program_id UUID REFERENCES referral_programs(id),
  referrer_id UUID REFERENCES auth.users(id),
  metric_date DATE,
  referrals_count INT,
  conversions_count INT,
  conversion_rate DECIMAL(5,4), -- 0.25 = 25%
  total_reward_tokens DECIMAL(18,8),
  tier_level VARCHAR(50),
  created_at TIMESTAMP
);
```

**RLS Policies**:

```sql
-- Users can only view their own referral data
-- Admins can view all referral data
-- Program owners can view program-specific data
```

#### A.2 Rust Backend Implementation (rust-autonomous-sidecar)

**New Module**: `rust-autonomous-sidecar/src/subagents/referral_engine.rs`

```rust
pub struct ReferralEngine {
    supabase: SupabaseClient,
    token_engine: TokenEngine,
    metrics_cache: Arc<DashMap<String, ReferralMetrics>>,
}

impl ReferralEngine {
    // Core referral lifecycle
    pub async fn create_referral_link(
        &self,
        program_id: Uuid,
        referrer_id: Uuid,
        custom_params: Option<serde_json::Value>,
    ) -> Result<ReferralLink>;

    pub async fn track_referral_conversion(
        &self,
        referral_link_id: Uuid,
        referee_id: Uuid,
        conversion_type: ConversionType,
        amount_usd: Decimal,
    ) -> Result<ReferralConversion>;

    // Reward distribution
    pub async fn calculate_rewards(
        &self,
        program_id: Uuid,
        conversion: &ReferralConversion,
    ) -> Result<RewardDistribution>;

    pub async fn distribute_rewards(
        &self,
        rewards: &[ReferralReward],
    ) -> Result<DistributionBatch>;

    // Vesting management
    pub async fn apply_vesting_schedule(
        &self,
        reward_id: Uuid,
        schedule: &VestingSchedule,
    ) -> Result<VestingPlan>;

    pub async fn process_vesting_tranches(
        &self,
    ) -> Result<ProcessedTranches>;

    // Tier management (B2P mechanics)
    pub async fn evaluate_tier_upgrade(
        &self,
        referrer_id: Uuid,
        program_id: Uuid,
    ) -> Result<Option<TierUpgrade>>;

    pub async fn apply_tier_bonuses(
        &self,
        referrer_id: Uuid,
        new_tier: TierLevel,
    ) -> Result<TierBonus>;

    // Metrics & analytics
    pub async fn get_referrer_metrics(
        &self,
        referrer_id: Uuid,
        program_id: Uuid,
        start_date: NaiveDate,
        end_date: NaiveDate,
    ) -> Result<ReferralMetrics>;

    pub async fn get_program_metrics(
        &self,
        program_id: Uuid,
    ) -> Result<ProgramMetrics>;
}

pub struct B2PHybridEngine {
    referral_engine: ReferralEngine,
    marketplace: MarketplaceEngine, // Business partners
    user_engagement: UserEngagementEngine, // Person engagement tracking
}

impl B2PHybridEngine {
    // B2P hybrid: Business referrer rewards, Person referee growth
    pub async fn match_business_referrer(
        &self,
        user_id: Uuid,
    ) -> Result<Vec<BusinessPartner>>;

    pub async fn create_b2p_campaign(
        &self,
        business_id: Uuid,
        target_audience: Audience,
    ) -> Result<B2PCampaign>;

    pub async fn track_b2p_engagement(
        &self,
        campaign_id: Uuid,
        user_id: Uuid,
        engagement_event: EngagementEvent,
    ) -> Result<()>;
}
```

**Express Routes** (`server/routes/referral.ts`):

```typescript
// Referral program management
POST /api/v1/referral/programs
GET  /api/v1/referral/programs/:programId
PUT  /api/v1/referral/programs/:programId
DELETE /api/v1/referral/programs/:programId

// Referral link generation
POST /api/v1/referral/links
GET  /api/v1/referral/links/:referrerId
GET  /api/v1/referral/links/:code/redirect (short URL redirect)

// Conversion tracking
POST /api/v1/referral/conversions/track
POST /api/v1/referral/conversions/:conversionId/confirm

// Reward distribution
GET  /api/v1/referral/rewards/:userId
POST /api/v1/referral/rewards/distribute
POST /api/v1/referral/rewards/:rewardId/claim

// Vesting
GET  /api/v1/referral/vesting/:userId
POST /api/v1/referral/vesting/process-tranches

// Metrics
GET  /api/v1/referral/metrics/:userId
GET  /api/v1/referral/metrics/program/:programId
GET  /api/v1/referral/metrics/program/:programId/leaderboard

// B2P hybrid
POST /api/v1/referral/b2p/campaigns
GET  /api/v1/referral/b2p/campaigns/:campaignId
POST /api/v1/referral/b2p/campaigns/:campaignId/engagement
```

#### A.3 Frontend Implementation (landing-next)

**New Components**:

- `ReferralDashboard.tsx` — Main dashboard with stats, leaderboard, tier progress
- `CreateReferralLink.tsx` — Generate shareable referral links
- `RewardTracker.tsx` — View earned rewards and vesting schedule
- `ReferralHistory.tsx` — Track all conversions and rewards
- `LeaderboardView.tsx` — Top referrers by tier and earnings
- `B2PPartnerWidget.tsx` — Partner recommendations and campaigns

**Key Features**:

- Real-time reward updates (Supabase Realtime subscriptions)
- Social sharing (X, LinkedIn, WhatsApp with tracking)
- Reward redemption UI
- Vesting schedule visualization (gantt-style timeline)
- Tier progress indicator with milestone badges

#### A.4 Testing Strategy (Rust)

**Unit Tests** (`rust-autonomous-sidecar/tests/referral_engine_tests.rs`):

- Referral link creation and validity
- Conversion tracking accuracy
- Reward calculation correctness (with various amounts)
- Vesting schedule application
- Tier evaluation logic
- B2P matching algorithm

**Integration Tests**:

- Supabase RLS policy verification
- End-to-end referral flow (link → click → signup → conversion → reward → vesting)
- Concurrent reward distribution
- Metrics accuracy

**Performance Tests**:

- Reward distribution latency < 100ms
- Metrics query latency < 200ms (with 100k+ records)
- Concurrent link generation throughput

---

### PHASE 2.B: CONTENT LOCALIZATION PIPELINE

#### B.1 Localization Data Model (Supabase)

**New Tables**:

```sql
CREATE TABLE content_localizations (
  id UUID PRIMARY KEY,
  campaign_id UUID REFERENCES marketing_campaigns(id),
  base_language VARCHAR(2), -- en
  target_language VARCHAR(2), -- es, pt, fr, de
  base_content_id UUID,
  localized_content_id UUID,
  localization_status VARCHAR(50), -- pending, processing, completed, published
  quality_score DECIMAL(3,2), -- 0.00-1.00
  cultural_adaptation_score DECIMAL(3,2),
  tone_match_score DECIMAL(3,2),
  created_at TIMESTAMP,
  completed_at TIMESTAMP
);

CREATE TABLE localization_metrics (
  id UUID PRIMARY KEY,
  campaign_id UUID REFERENCES marketing_campaigns(id),
  target_language VARCHAR(2),
  metric_date DATE,
  engagement_rate DECIMAL(5,4),
  conversion_rate DECIMAL(5,4),
  click_through_rate DECIMAL(5,4),
  content_quality_score DECIMAL(3,2),
  cultural_adaptation_feedback DECIMAL(3,2),
  ab_test_variant VARCHAR(50),
  created_at TIMESTAMP
);

CREATE TABLE localization_glossary (
  id UUID PRIMARY KEY,
  tenant_id UUID REFERENCES auth.users(id),
  term_en VARCHAR(255),
  language VARCHAR(2),
  translation VARCHAR(255),
  context_examples JSONB,
  cultural_notes TEXT,
  approved BOOLEAN,
  created_at TIMESTAMP
);

CREATE TABLE language_ab_tests (
  id UUID PRIMARY KEY,
  campaign_id UUID REFERENCES marketing_campaigns(id),
  base_content_id UUID,
  variant_a_language VARCHAR(2),
  variant_b_language VARCHAR(2),
  variant_a_conversions INT,
  variant_b_conversions INT,
  winner_language VARCHAR(2),
  confidence_score DECIMAL(3,2),
  created_at TIMESTAMP,
  completed_at TIMESTAMP
);
```

#### B.2 Rust Backend Implementation

**New Module**: `rust-autonomous-sidecar/src/subagents/content_localization_engine.rs`

```rust
pub struct ContentLocalizationEngine {
    ollama_client: OllamaClient,
    supabase: SupabaseClient,
    glossary_cache: Arc<DashMap<String, LocalizationGlossary>>,
    quality_metrics: Arc<QualityMetricsEngine>,
}

impl ContentLocalizationEngine {
    // Core localization workflow
    pub async fn localize_content(
        &self,
        content: &ContentBrief,
        target_languages: Vec<String>,
        cultural_context: CulturalContext,
    ) -> Result<LocalizationBatch>;

    pub async fn generate_localized_variant(
        &self,
        base_content: &ContentBrief,
        target_language: &str,
        glossary: &LocalizationGlossary,
        cultural_params: &CulturalParams,
    ) -> Result<LocalizedContent>;

    // Cultural adaptation
    pub async fn adapt_cultural_references(
        &self,
        content: &str,
        source_culture: &str,
        target_culture: &str,
    ) -> Result<AdaptedContent>;

    pub async fn evaluate_cultural_fit(
        &self,
        original: &str,
        adapted: &str,
        target_language: &str,
    ) -> Result<CulturalFitScore>;

    // Quality assurance
    pub async fn evaluate_localization_quality(
        &self,
        original: &str,
        localized: &str,
        language: &str,
    ) -> Result<QualityMetrics>;

    pub async fn detect_tone_mismatch(
        &self,
        original: &str,
        localized: &str,
        language: &str,
    ) -> Result<ToneMismatch>;

    // Glossary management
    pub async fn build_campaign_glossary(
        &self,
        campaign_id: Uuid,
        domains: Vec<String>,
    ) -> Result<CampaignGlossary>;

    pub async fn add_glossary_term(
        &self,
        term_en: &str,
        translation: &str,
        language: &str,
        context: Option<Vec<String>>,
    ) -> Result<()>;

    // A/B testing framework
    pub async fn create_language_ab_test(
        &self,
        campaign_id: Uuid,
        base_content: &str,
        languages: Vec<String>,
    ) -> Result<ABTest>;

    pub async fn track_ab_test_engagement(
        &self,
        test_id: Uuid,
        language: &str,
        event: EngagementEvent,
    ) -> Result<()>;

    pub async fn determine_winning_language(
        &self,
        test_id: Uuid,
    ) -> Result<LanguageWinner>;
}

pub struct MultiLanguageContentGenerator {
    localization_engine: ContentLocalizationEngine,
    ollama_client: OllamaClient,
}

impl MultiLanguageContentGenerator {
    pub async fn generate_multilingual_campaign(
        &self,
        brief: &ContentBrief,
        target_markets: Vec<TargetMarket>, // {language, region, audience}
    ) -> Result<MultilingualCampaign>;

    pub async fn optimize_for_seo_multilingual(
        &self,
        content: &str,
        language: &str,
        region: &str,
    ) -> Result<SEOOptimizedContent>;
}
```

**Supported Languages**: ES, PT, EN, FR, DE (extensible)

**Quality Metrics**:

- Lexical similarity (original ↔ localized): target >= 0.85
- Tone consistency: target >= 0.80
- Cultural appropriateness: target >= 0.75
- SEO optimization score: target >= 0.70

#### B.3 Localization Workflow

```
1. Source Content Generation (FASE 1 pipeline)
   ↓
2. Glossary & Cultural Context Preparation (B2B)
   ↓
3. Initial Localization (Ollama `byebut-mistral` + few-shot from canonical RAG)
   ↓
4. Quality Evaluation (tone + cultural fit)
   ↓
5. Manual Review Gate (if quality_score < threshold)
   ↓
6. Publishing to Platforms (multi-language feeds)
   ↓
7. A/B Testing & Engagement Tracking
   ↓
8. Metrics Collection & Optimization Loop
```

#### B.4 Express Routes (`server/routes/localization.ts`)

```typescript
// Localization campaigns
POST /api/v1/localization/campaigns
GET  /api/v1/localization/campaigns/:campaignId
POST /api/v1/localization/campaigns/:campaignId/localize

// Content localization
POST /api/v1/localization/content/translate
POST /api/v1/localization/content/:contentId/adapt-cultural
GET  /api/v1/localization/content/:contentId/quality-metrics

// Glossary management
POST /api/v1/localization/glossary/terms
GET  /api/v1/localization/glossary/terms?language=es
GET  /api/v1/localization/glossary/terms/:termId

// A/B testing
POST /api/v1/localization/ab-tests
GET  /api/v1/localization/ab-tests/:testId
POST /api/v1/localization/ab-tests/:testId/track-engagement
GET  /api/v1/localization/ab-tests/:testId/winner

// Metrics
GET  /api/v1/localization/metrics/:campaignId?language=es
GET  /api/v1/localization/metrics/:campaignId/by-language
```

#### B.5 Frontend Implementation (landing-next)

**New Components**:

- `LocalizationDashboard.tsx` — Overview of localization campaigns
- `ContentLocalizer.tsx` — UI to upload content and select target languages
- `QualityReviewer.tsx` — Manual review of quality metrics before publishing
- `GlossaryManager.tsx` — Manage domain-specific glossary terms
- `ABTestDashboard.tsx` — View and manage language variant A/B tests
- `LocalizationMetrics.tsx` — Engagement by language, conversion rates

#### B.6 Testing Strategy

**Unit Tests**:

- Content translation accuracy (semantic preservation)
- Cultural adaptation correctness
- Quality metric calculations
- Glossary term resolution
- A/B test winner determination

**Integration Tests**:

- End-to-end localization workflow (content → translate → review → publish)
- Multi-language campaign publishing
- Metrics tracking across languages
- A/B test lifecycle

---

### PHASE 2.C: INTEGRATION & QUALITY ASSURANCE

#### C.1 End-to-End Testing

**Scenario 1: Referral-Driven Localized Campaign**

```
1. User A (Referrer) creates referral program
2. User A generates referral link
3. User B (Referee) clicks link and signs up
4. System tracks conversion and distributes tokens to User A
5. User A's tier upgrades (bronze → silver)
6. User A receives tier bonus
7. Campaign is published in 5 languages
8. A/B test runs on language variants
9. Winner language is identified and scaled
```

**Scenario 2: Multi-Region B2P Campaign**

```
1. Business partner creates B2P campaign targeting ES + PT markets
2. Content is localized to ES + PT (with cultural adaptation)
3. Referral links are generated for each market
4. Referrers in each market earn region-specific rewards
5. Metrics track language-specific engagement
```

#### C.2 Performance Benchmarks

| Operation                 | Target                    | Method                                  |
| ------------------------- | ------------------------- | --------------------------------------- |
| Referral link generation  | < 50ms                    | Load test with 1000 concurrent requests |
| Reward calculation        | < 100ms                   | 10k+ conversions/sec                    |
| Content localization      | < 5s per item             | Ollama inference time                   |
| Quality metric evaluation | < 2s per item             | Model inference                         |
| Metrics aggregation       | < 500ms for 100k+ records | DB query optimization                   |

#### C.3 Deployment Strategy

**Staging Phase** (1 week):

- Deploy to staging environment
- Run full integration test suite
- Load testing with production-like volumes
- Security audit (RLS, OAuth2, token handling)

**Production Phase** (1 week):

- Canary deployment (5% of users)
- Monitor error rates, latency, conversion impact
- Gradual rollout to 100%
- Post-deployment validation

---

## III. TECHNICAL SPECIFICATIONS

### Technology Stack

| Layer                   | Technology                                  | Version |
| ----------------------- | ------------------------------------------- | ------- |
| Backend (Orchestration) | rust-autonomous-sidecar                     | —       |
| Backend (Core Logic)    | Rust + Tokio                                | 1.0+    |
| API Framework           | Actix-web                                   | 4.4+    |
| Database                | Supabase (PostgreSQL)                       | 15+     |
| LLM Inference           | Ollama + byebut-mistral                     | 0.1.5+  |
| Frontend                | Next.js + React                             | 14+     |
| Frontend Styling        | TailwindCSS                                 | 3.3+    |
| Real-time               | Supabase Realtime (WebSocket)               | —       |
| Token Management        | EcosystemFusionEngine + SupabaseTokenEngine | —       |

### Module Dependencies

**Referral B2P**:

- Supabase (auth, database, RLS)
- EcosystemFusionEngine (token minting/distribution)
- MetricsEngine (analytics)
- NEXUS (task orchestration)

**Content Localization**:

- Ollama + byebut-mistral (LLM inference)
- CanonicalRAG (few-shot examples for localization)
- QualityMetricsEngine (evaluation)
- DIANA (debt/quality scoring)

**Integration**:

- Referral → Localization: Referrers can create localized campaigns
- Localization → Publishing: Multi-language content flows to connectors
- Metrics → Learning: Results feed back into model training

---

## IV. DELIVERABLES

### A. Code Deliverables

**Rust Crates**:

- ✅ rust-autonomous-sidecar: +2 new subagents (ReferralEngine, LocalizationEngine)
- ✅ rust-shared-modules: B2PHybridEngine, MultiLanguageContentGenerator
- ✅ Tests: >= 80 new unit tests + 30 integration tests

**TypeScript/JavaScript**:

- ✅ server/routes: +2 route files (referral.ts, localization.ts)
- ✅ landing-next: +8 new React components (see B.3 above)
- ✅ Tests: >= 40 E2E tests (Cypress/Playwright)

**Database**:

- ✅ supabase/migrations: +5 migration files (tables + RLS)
- ✅ docs: schema documentation + RLS policy explanations

### B. Documentation Deliverables

- ✅ `docs/REFERRAL_SYSTEM_DESIGN.md` — Architecture, data model, workflows
- ✅ `docs/LOCALIZATION_SYSTEM_DESIGN.md` — Localization architecture, quality metrics
- ✅ `docs/PHASE_2_INTEGRATION_GUIDE.md` — How to use referral + localization together
- ✅ `docs/API_REFERENCE_PHASE_2.md` — Complete API documentation
- ✅ `docs/DEPLOYMENT_GUIDE_PHASE_2.md` — Deployment & rollout strategy

### C. Testing Deliverables

- ✅ Test coverage >= 80% (code coverage tools)
- ✅ E2E test suite with 50+ scenarios
- ✅ Performance benchmarks (published in reports/)
- ✅ Load testing results (stress test up to 10k req/sec)

### D. Verification Report

- ✅ `reports/FASE_2_COMPLETION_REPORT.md` — Status of all tasks, metrics, verification
- ✅ `reports/FASE_2_QUALITY_METRICS.md` — Code quality, test coverage, performance
- ✅ `reports/FASE_2_READY_FOR_PHASE_3.md` — Go/no-go decision for Phase 3

---

## V. TASK DECOMPOSITION & PARALLELIZATION

### Module A: Referral B2P (350 hours)

**Task A.1**: Data model + RLS (30h)

- Supabase schema creation
- RLS policy development
- Migration files
- **Owner**: AutoRepairAgent

**Task A.2**: Rust backend - referral_engine.rs (120h)

- ReferralEngine struct + core methods
- B2PHybridEngine implementation
- Token integration
- **Owner**: CodeCloneArmy (parallel subagent #1)

**Task A.3**: Rust backend - tests + integration (50h)

- Unit tests (40 tests)
- Integration tests (20 tests)
- **Owner**: TestExecutionAgent

**Task A.4**: Express routes + middleware (80h)

- API endpoint implementation
- Auth middleware integration
- Error handling
- **Owner**: AutoRepairAgent

**Task A.5**: Frontend components (60h)

- 6 React components (ReferralDashboard, CreateReferralLink, etc.)
- Styling with TailwindCSS
- Supabase Realtime integration
- **Owner**: CodeCloneArmy (parallel subagent #2)

**Task A.6**: Frontend tests + E2E (10h)

- Component tests
- E2E workflows
- **Owner**: TestExecutionAgent

### Module B: Content Localization (280 hours)

**Task B.1**: Data model + glossary (20h)

- Supabase schema
- Glossary seed data
- **Owner**: AutoRepairAgent

**Task B.2**: Rust backend - localization_engine.rs (140h)

- ContentLocalizationEngine
- MultiLanguageContentGenerator
- Cultural adaptation logic
- Quality evaluation
- **Owner**: CodeCloneArmy (parallel subagent #3)

**Task B.3**: Ollama integration + prompts (50h)

- Localization prompts (5 languages × 3 prompt templates)
- Few-shot examples in canonical RAG
- **Owner**: AutoRepairAgent

**Task B.4**: Rust backend - tests (30h)

- Unit tests (30 tests)
- Integration tests (10 tests)
- **Owner**: TestExecutionAgent

**Task B.5**: Express routes + quality review UI (30h)

- API endpoints
- Manual review workflow
- **Owner**: AutoRepairAgent

**Task B.6**: Frontend - localization UI (10h)

- 6 React components
- **Owner**: CodeCloneArmy (parallel subagent #4)

### Module C: Integration & QA (120 hours)

**Task C.1**: End-to-end testing (50h)

- Referral → Localization workflows
- Multi-language campaign scenarios
- **Owner**: TestExecutionAgent

**Task C.2**: Performance benchmarking (30h)

- Load testing
- Metrics aggregation queries
- **Owner**: TestExecutionAgent

**Task C.3**: Documentation (30h)

- API reference
- Deployment guide
- Architecture docs
- **Owner**: DocumentationAgent (or AutoRepairAgent)

**Task C.4**: Deployment planning (10h)

- Staging rollout plan
- Production canary strategy
- **Owner**: NexusAgent

### Parallelization Strategy

```
Week 1:
  A.1 (DataModel) ──→ Complete day 1
  B.1 (DataModel) ──→ Complete day 1
  A.2 (ReferralEngine, 120h) ├── SubAgent #1
  B.2 (LocalizationEngine, 140h) ├── SubAgent #3 (in parallel)
  A.3 (Tests, 50h) ├── TestExecutionAgent (running tests, not blocking)
  B.3 (Ollama, 50h) ├── SubAgent #1 after A.2 starts (can overlap)

Week 2:
  A.4 (ExpressRoutes) ├── AutoRepairAgent
  B.4 (Tests) ├── TestExecutionAgent
  A.5 (Frontend, 60h) ├── SubAgent #2
  B.6 (Frontend) ├── SubAgent #4 (parallel with #2)
  B.5 (Routes) ├── AutoRepairAgent after A.4

Week 3:
  C.1 (E2E Testing) ├── TestExecutionAgent (full harness)
  C.2 (Performance) ├── TestExecutionAgent
  C.3 (Documentation) ├── DocumentationAgent
  C.4 (Deployment) ├── NexusAgent (planning)
```

**Parallelization Factor**: 4 subagents running in parallel = ~3-4 weeks wall-clock time

---

## VI. SUCCESS CRITERIA

### Compilation

- ✅ rust-autonomous-sidecar: `cargo build --release` succeeds with 0 errors
- ✅ rust-shared-modules: `cargo build --release` succeeds with 0 errors
- ✅ server: `npm run build` succeeds
- ✅ landing-next: `npm run build` succeeds

### Testing

- ✅ Unit tests: >= 110 tests passing (80 Rust + 30 TypeScript)
- ✅ Integration tests: >= 30 tests passing
- ✅ E2E tests: >= 50 tests passing
- ✅ Code coverage: >= 80% (measured by code coverage tool)

### Functionality

- ✅ Referral links: Generated, trackable, redeemable
- ✅ Reward distribution: Accurate calculation, vesting respected
- ✅ B2P mechanics: Tier upgrades working, bonuses distributed
- ✅ Content localization: 5 languages supported, quality metrics >= 0.75
- ✅ A/B testing: Language variant winner determined correctly
- ✅ Metrics: Real-time updates, < 200ms query latency

### API Compliance

- ✅ All endpoints: Follow REST conventions
- ✅ Auth: OAuth2/JWT validation on all protected routes
- ✅ RLS: Supabase RLS policies enforce data isolation
- ✅ Error handling: Proper HTTP status codes + error messages
- ✅ Rate limiting: Implemented on high-traffic endpoints

### Performance

- ✅ Referral link generation: < 50ms
- ✅ Reward calculation: < 100ms
- ✅ Content localization: < 5s per item
- ✅ Quality metrics: < 2s per item
- ✅ Metrics aggregation: < 500ms for 100k+ records

### Documentation

- ✅ System design documents completed
- ✅ API reference published
- ✅ Deployment guide ready
- ✅ Code comments >= 80% of functions

---

## VII. AGENT DISPATCH MAP

| Agent                                    | Tasks Assigned            | Effort   |
| ---------------------------------------- | ------------------------- | -------- |
| **CodeCloneArmy (4 parallel subagents)** | A.2, A.5, B.2, B.6        | 290h     |
| **AutoRepairAgent**                      | A.1, A.4, B.1, B.3, B.5   | 230h     |
| **TestExecutionAgent**                   | A.3, A.6, B.4, C.1, C.2   | 170h     |
| **DocumentationAgent**                   | C.3                       | 30h      |
| **NexusAgent**                           | C.4, overall coordination | 10h      |
| **DebtTrackerAgent**                     | Code quality review       | 20h      |
| **Total**                                | —                         | **750h** |

---

## VIII. DECISION GATES & CHECKPOINTS

### Gate 2A.1: Data Model Complete

- **Requirement**: All Supabase migrations applied successfully
- **Verification**: `supabase status` shows tables created, RLS policies active
- **Action**: CONTINUE → Rust backend work

### Gate 2A.2: Referral Engine Complete

- **Requirement**: ReferralEngine + B2PHybridEngine compiles, core tests pass >= 90%
- **Verification**: `cargo test referral_engine` passes all 40 tests
- **Action**: CONTINUE → Express routes integration

### Gate 2B.1: Localization Engine Complete

- **Requirement**: ContentLocalizationEngine compiles, core tests pass >= 90%
- **Verification**: `cargo test localization_engine` passes all 30 tests
- **Action**: CONTINUE → Ollama integration

### Gate 2.1: Module A + B Both Complete

- **Requirement**: Both engines pass integration tests, API endpoints live
- **Verification**: E2E test suite runs successfully (50 scenarios)
- **Action**: CONTINUE → Performance testing + documentation

### Gate 2.2: Performance & Quality Validated

- **Requirement**: All benchmarks met, code coverage >= 80%
- **Verification**: Performance test report generated, coverage report published
- **Action**: CONTINUE → Deployment preparation

### Gate 2.3: Ready for Production

- **Requirement**: All documentation complete, deployment plan approved
- **Verification**: Staging environment passes full test suite
- **Action**: PROCEED → Phase 3 (or re-evaluate if Gate fails)

---

## IX. FALLBACK STRATEGIES

| Scenario                                  | Fallback Action                                       |
| ----------------------------------------- | ----------------------------------------------------- |
| Ollama localization quality too low       | Use OpenAI API as fallback (env var config)           |
| Concurrent reward distribution bottleneck | Implement async batch processing with queue           |
| Supabase RLS policy too restrictive       | Audit + adjust per-table policies                     |
| Frontend A/B test implementation blocked  | Manual variant selection (defer automated logic)      |
| Vesting calculation complexity            | Simplified vesting model (linear instead of tranches) |

---

## X. ESTIMATED TIMELINE

| Phase                       | Duration | Wall-Clock         | Start          | Target         |
| --------------------------- | -------- | ------------------ | -------------- | -------------- |
| Module A (Referral B2P)     | 350h     | 2 weeks (parallel) | Day 1          | Day 14         |
| Module B (Localization)     | 280h     | 2 weeks (parallel) | Day 1          | Day 14         |
| Module C (Integration + QA) | 120h     | 1 week             | Day 15         | Day 21         |
| **TOTAL**                   | **750h** | **3 weeks**        | **2026-11-08** | **2026-11-28** |

---

## XI. NEXT ACTIONS FOR AUTONOMOUS AGENTS

### Immediate (Agent Action)

1. ✅ **SUBMIT ALL TASKS** to NexusAgent
   - Task IDs: phase_2_task_a_1 through phase_2_task_c_4
   - Parallelization: 4 subagents (CodeCloneArmy instances)
   - Dependency chain: A.1/B.1 → A.2/B.2 → A.3/B.3 → C.1/C.2 → Completion

2. ✅ **INITIALIZE SUPABASE MIGRATIONS**
   - Schema creation (referral tables + localization tables)
   - RLS policy deployment
   - Seed data (glossary, cultural contexts)

3. ✅ **SCAFFOLD RUST MODULES**
   - Create: `referral_engine.rs`, `localization_engine.rs` in rust-autonomous-sidecar
   - Create: `b2p_hybrid.rs`, `content_localization.rs` in rust-shared-modules
   - Update: Cargo.toml dependencies (if needed)

4. ✅ **BEGIN PARALLEL WORK**
   - CodeCloneArmy #1: ReferralEngine (A.2)
   - CodeCloneArmy #2: Frontend (A.5)
   - CodeCloneArmy #3: LocalizationEngine (B.2)
   - CodeCloneArmy #4: Frontend localization (B.6)

### Weekly Checkpoints (Human Review)

- **Week 1 End**: Gate 2A.1 + 2B.1 complete (both engines compiling)
- **Week 2 End**: Gate 2A.2 complete (E2E referral flow works)
- **Week 3 End**: Gate 2.1 + 2.2 complete (ready for Phase 3)

---

## XII. DELEGATION AUTHORITY

**Authorized by**: Kiro IDE (Human Operator)  
**Delegated to**: rust-autonomous-sidecar (NexusAgent + CodeCloneArmy + SubAgents)  
**Scope**: END_TO_END_AUTONOMOUS (FASE 2 implementation)  
**Rollback**: ENABLED (git reset capability preserved)  
**Approval threshold**: Gate approval required at checkpoints (implicit in task stream review)

---

**Document Generated**: 2026-11-08T12:00:00Z  
**Status**: 🚀 READY_FOR_AUTONOMOUS_DELEGATION  
**Last Updated**: 2026-11-08T12:05:00Z
