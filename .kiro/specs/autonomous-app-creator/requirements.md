# Requirements: Autonomous App Creator for ByeBut Rust Agent

**Feature Name**: `autonomous-app-creator`  
**Owner**: Rust Sidecar (Autonomous Development Agent)  
**Date**: 2026-09-28  
**Status**: Requirements Phase

---

## 1. Overview

The Rust Sidecar must autonomously create **complete, production-ready ByeBut apps** (Wellness, Parental Control, CO2, ESG, Security Sentry) without leaving technical debt.

**Goal**: Capture the complete **end-to-end app creation workflow** as a reproducible, verifiable checklist that the Rust Agent follows, diagnoses obstacles, fixes mechanical errors, and validates completion with embedded tests.

---

## 2. Problem Statement

**Current State**:

- App Generator (generatorEngine.ts) creates 43-47 files per app
- User must manually verify:
  - Landing copy exists
  - Template in generator mounted
  - Backend endpoints live (not 500)
  - DB migration applied
  - Dashboard UI renders
  - No broken imports or dead code
  - No validation gaps

**Gap**:

- No single source of truth for "what makes an app complete"
- No automated diagnostic for obstáculo detection
- No embedded tests to verify end-to-end flow
- Rust Agent lacks checklist to work autonomously

**Desired State**:

- Rust Agent receives "Create Wellness App" request
- Agent follows checklist → diagnoses issues → auto-fixes mechanical errors → reports architectural issues → validates with tests
- Result: Zero dead flags, zero 500s, zero missing imports, zero broken DB schema

---

## 3. Acceptance Criteria

### 3.1 Core: Checklist is Complete

The spec must define **every step** required for an app to be production-ready:

- Landing page copy (public marketing)
- Template definition (generator config)
- Template scaffolding (43-47 files)
- Backend endpoints (health, data, auth)
- Database migration (tables + indexes + RLS)
- Dashboard UI (listing + create + download)
- E2E validation (no 500s, no broken imports)

### 3.2 Core: Obstacles are Diagnosed Automatically

When the Rust Agent encounters an error:

- **Mechanical errors** (missing import, typo, syntax): Auto-fix attempted + reinit
- **Architectural issues** (endpoint mismatch, schema incompatible): Report with diagnosis
- **Up to 3 retries** before reporting failure
- **Fallback**: Graceful abort + user report (not silent fail)

### 3.3 Core: Verification is Embedded

Tests accompany each critical step:

- Unit tests: Types correct, imports resolve, exports exist
- E2E tests: Frontend renders, API responds, DB queries return data
- Smoke tests: No 500s, no console errors, no linting failures

### 3.4 Core: Workflow is Hybrid (Core-Linear + Modular Details)

- **Linear core**: Landing → Generator Mount → Backend Live → DB Migration → Dashboard Render
- **Modular details**: UI polish, tests, docs run in parallel or after core
- **If core fails**: Agent aborts and reports which module is broken
- **If details fail**: Agent continues; warns user about incomplete quality

### 3.5 Core: No Deuda Técnica

Every generated app must pass:

- `npm run type-check` (zero TypeScript errors)
- `npm run lint` (zero linting violations)
- No console errors (browser + server)
- No dead imports or unused exports
- No hardcoded secrets or test data in production code
- All database queries have proper error handling

---

## 4. Scope (In)

✅ **In Scope**:

- Checklist for creating ONE new app type (template)
- Diagnostic flowchart (decision tree for common errors)
- Unit + E2E test suite embedded in spec
- Automation script to run tests (bash/js)
- Auto-fix logic for mechanical errors (imports, types, syntax)
- Architectural diagnosis (report-only, no auto-fix)
- Verification command: `npm run verify:app -- --template wellness`

❌ **Out of Scope**:

- Actual app generation (already done by generatorEngine.ts)
- CI/CD integration (user configures)
- Deployment automation (user deploys to Vercel/Railway)
- User authentication logic (already in auth middleware)
- Advanced features (OAuth, API integrations)

---

## 5. Non-Functional Requirements

| Requirement                  | Target                     | Rationale                                     |
| ---------------------------- | -------------------------- | --------------------------------------------- |
| **Checklist execution time** | <2 min                     | Agent must complete verification quickly      |
| **Diagnostic accuracy**      | >95%                       | Must catch real issues; <5% false positives   |
| **Auto-fix success rate**    | >90% for mechanical errors | Reinit should resolve most import/type issues |
| **Test coverage**            | >80% of critical paths     | Tests must cover landing, API, DB, UI         |
| **Zero manual intervention** | For happy path             | Agent must not ask user for mechanical fixes  |

---

## 6. Constraints

| Constraint                           | Impact    | Why                                           |
| ------------------------------------ | --------- | --------------------------------------------- |
| Must not break existing apps         | Critical  | Running apps continue working                 |
| Must use same tech stack             | Critical  | Consistency with existing 5 apps              |
| Must respect RLS policies            | Critical  | User isolation in Supabase                    |
| Must auto-fix only mechanical errors | Important | Architecture decisions require human judgment |
| Tests must be runnable offline       | Important | No external API dependency required           |

---

## 7. Definition of Done

✅ A spec is "done" when an engineer reads it and can:

1. **Explain the linear core** (landing → generator → backend → DB → dashboard)
2. **Identify the diagnostic decision tree** (if X error, then Y check)
3. **Run the embedded tests** and see PASS/FAIL for each step
4. **Implement auto-fix logic** (what to do when import is missing)
5. **Know when to abort** (report if issue is architectural, not mechanical)
6. **Verify completion** with a single command

---

## 8. Key Terminology

| Term                    | Definition                                                        |
| ----------------------- | ----------------------------------------------------------------- |
| **App**                 | A generated fullstack instance (Wellness, Parental, etc.)         |
| **Template**            | The type/category of app (wellness, parental, co2, etc.)          |
| **Checklist**           | Step-by-step list of validations required for app to be complete  |
| **Obstacle**            | Error preventing app from being production-ready                  |
| **Mechanical Error**    | Import missing, typo, syntax error → auto-fixable                 |
| **Architectural Issue** | Design mismatch, schema incompatibility → requires human decision |
| **Embedded Test**       | Test included in spec → demonstrates step completion              |
| **Verification**        | Running all tests and checks to confirm app is done               |

---

## 9. Success Metrics

✅ **Spec is successful if**:

- Rust Agent can read it and create 5 new app types without human help
- Spec catches 95%+ of common errors (missing imports, typos, DB issues)
- All generated apps pass `npm run type-check && npm run test`
- No app has 500 errors or dead code
- Verification time <2 minutes per app
- New team member can use spec to create app without asking questions

---

## 10. Open Questions Resolved

- **Q: How detailed should the checklist be?**  
  **A**: Detailed enough that a developer can follow it step-by-step. Each step has acceptance criteria.

- **Q: Should tests be unit or E2E?**  
  **A**: Both. Unit tests validate structure (imports, types); E2E tests validate behavior (API responds, UI renders).

- **Q: What if auto-fix fails?**  
  **A**: Agent retries up to 3 times, then reports issue with diagnosis (not silent fail).

- **Q: Can the spec be reused for other app types?**  
  **A**: Yes. Spec is template-agnostic; concrete examples use Wellness as reference.

---

## 11. Related Documents

- `.harness/steering/tech-stack.md` — stack details
- `.harness/steering/product-truth.md` — DB schema, auth contracts
- `GENERATOR_GUIDE.md` — existing generator docs
- `GENERATOR_IMPLEMENTATION_STATUS.md` — implementation checklist (reference)
- `server/services/generatorEngine.ts` — code generator (reference)

---

**Next Phase**: Design (silent) → Tasks (silent) → Review (with user)
