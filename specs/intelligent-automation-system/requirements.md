# Requirements Document: Intelligent Automation System

## Introduction

The Intelligent Automation System enables ByeBut to automatically adjust device security configurations in response to external security events (e.g., CVE publications, security advisories). The system operates without Large Language Models (LLMs), using rule-based logic and pattern matching to trigger predefined automation workflows.

## Glossary

- **IAS**: Intelligent Automation System - the entire automation subsystem
- **Event_Collector**: Component that polls external security feeds (RSS, webhooks, APIs)
- **Pattern_Matcher**: Component that applies predefined rules to incoming events
- **Automation_Engine**: Component that executes security policy changes on registered devices
- **Training_Module**: Component that allows administrators to create and test automation rules
- **Audit_Logger**: Component that records all automation executions and outcomes
- **Dashboard_Service**: Backend API service exposing automation metrics and logs
- **Security_Event**: External notification (CVE, advisory, threat intelligence) processed by IAS
- **Automation_Rule**: User-defined pattern with associated actions (e.g., "IF CVE affects Chrome THEN block Chrome")
- **Device_Policy**: Security configuration stored in `devices_unified` metadata (blocked apps, time limits, content filters)
- **Admin_User**: Parent or IT administrator with permission to configure automation rules

## Requirements

### Requirement 1: Event Collection

**User Story:** As an Admin_User, I want IAS to continuously monitor external security feeds, so that critical security events are captured in real-time.

#### Acceptance Criteria

1.1. THE Event_Collector SHALL poll configured RSS feeds every 5 minutes  
1.2. WHEN a webhook notification is received, THE Event_Collector SHALL process it within 2 seconds  
1.3. THE Event_Collector SHALL support at least three feed types: RSS, REST API, and webhook  
1.4. WHEN a feed is unreachable for 15 minutes, THE Event_Collector SHALL log a warning and continue polling  
1.5. THE Event_Collector SHALL store raw event data in Supabase table `security_events` with columns: `id`, `source`, `event_type`, `payload`, `received_at`, `processed`  
1.6. THE Event_Collector SHALL deduplicate events based on source identifier within a 24-hour window

### Requirement 2: Pattern Matching

**User Story:** As an Admin_User, I want IAS to automatically match incoming events against my predefined rules, so that relevant events trigger appropriate actions without manual intervention.

#### Acceptance Criteria

2.1. WHEN a Security_Event is stored, THE Pattern_Matcher SHALL evaluate all active Automation_Rules within 3 seconds  
2.2. THE Pattern_Matcher SHALL support rule conditions based on: event source, CVE ID pattern, affected software name, severity level  
2.3. IF multiple rules match a single event, THEN THE Pattern_Matcher SHALL execute all matching rules in order of creation timestamp  
2.4. THE Pattern_Matcher SHALL use regex-based text matching for software name detection (no LLM inference)  
2.5. WHEN no rules match an event, THE Pattern_Matcher SHALL log the event as unmatched and take no action  
2.6. THE Pattern_Matcher SHALL complete evaluation of 100 rules against a single event in under 500ms

### Requirement 3: Automation Execution

**User Story:** As an Admin_User, I want IAS to apply security policy changes to affected devices when rules trigger, so that my family members are protected without delay.

#### Acceptance Criteria

3.1. WHEN a rule matches, THE Automation_Engine SHALL identify affected devices from `devices_unified` based on rule scope (user_id, device_type)  
3.2. THE Automation_Engine SHALL update Device_Policy in `devices_unified.metadata` JSONB field  
3.3. THE Automation_Engine SHALL support policy actions: block application, enable content filter, set time limit, trigger alert  
3.4. IF a device is offline during policy update, THEN THE Automation_Engine SHALL queue the change in Redis with TTL of 7 days  
3.5. WHEN a device sends a heartbeat, THE Automation_Engine SHALL deliver queued policy changes within 2 seconds  
3.6. THE Automation_Engine SHALL validate policy changes against Zod schema before persisting to database  
3.7. THE Automation_Engine SHALL complete policy update for 50 devices in under 10 seconds

### Requirement 4: Training and Rule Management

**User Story:** As an Admin_User, I want to create, test, and modify automation rules through a UI, so that I can customize IAS behavior without writing code.

#### Acceptance Criteria

4.1. THE Training_Module SHALL provide REST API endpoint `POST /automation/rules` accepting rule definition in JSON format  
4.2. THE Training_Module SHALL validate rule syntax using Zod schema before storage  
4.3. THE Training_Module SHALL store Automation_Rules in Supabase table `automation_rules` with RLS enforcing user_id ownership  
4.4. WHERE Admin_User provides test event payload, THE Training_Module SHALL simulate rule execution without affecting live devices  
4.5. THE Training_Module SHALL return simulation results including matched rules, affected devices count, and proposed policy changes  
4.6. WHEN a rule is deactivated, THE Training_Module SHALL preserve historical execution logs but exclude the rule from Pattern_Matcher evaluation  
4.7. THE Training_Module SHALL support rule versioning with columns: `rule_id`, `version`, `active`, `created_at`, `updated_at`

### Requirement 5: Audit and Compliance

**User Story:** As an Admin_User, I want complete visibility into automation actions, so that I can review what changes were made and when.

#### Acceptance Criteria

5.1. WHEN an Automation_Rule executes, THE Audit_Logger SHALL record entry in `automation_audit` table with columns: `id`, `rule_id`, `event_id`, `device_ids`, `action_taken`, `executed_at`, `success`  
5.2. THE Audit_Logger SHALL capture complete before/after policy state for each device in JSONB column `policy_diff`  
5.3. THE Audit_Logger SHALL retain audit logs for at least 365 days  
5.4. WHERE an automation action fails, THE Audit_Logger SHALL record error message and stack trace  
5.5. THE Audit_Logger SHALL tag each audit entry with `user_id` for RLS filtering  
5.6. THE Audit_Logger SHALL complete log write within 100ms of action completion

### Requirement 6: Dashboard and Monitoring

**User Story:** As an Admin_User, I want to view automation statistics and recent actions in the parent dashboard, so that I understand IAS activity without reading raw logs.

#### Acceptance Criteria

6.1. THE Dashboard_Service SHALL expose REST API endpoint `GET /automation/stats` returning: total_events_processed, total_rules_triggered, total_devices_updated, last_24h_activity  
6.2. THE Dashboard_Service SHALL expose REST API endpoint `GET /automation/recent` returning last 20 automation executions with pagination  
6.3. WHEN Admin_User requests audit details, THE Dashboard_Service SHALL return policy_diff and event_payload for specified audit entry  
6.4. THE Dashboard_Service SHALL enforce RLS, returning only data for authenticated user's devices  
6.5. THE Dashboard_Service SHALL respond to stat queries in under 200ms using Redis cache  
6.6. THE Dashboard_Service SHALL refresh cached stats every 60 seconds

### Requirement 7: Performance Under Load

**User Story:** As a system operator, I want IAS to handle high event volumes during security incidents, so that the service remains available for all users.

#### Acceptance Criteria

7.1. THE IAS SHALL process 100 concurrent Security_Events without exceeding 5-second latency for Pattern_Matcher evaluation  
7.2. THE IAS SHALL handle 500 Automation_Rule evaluations per second sustained for 10 minutes  
7.3. WHEN event volume exceeds processing capacity, THE Event_Collector SHALL drop oldest unprocessed events and log warning  
7.4. THE IAS SHALL use Redis job queue for Automation_Engine execution to prevent database connection exhaustion  
7.5. THE IAS SHALL limit concurrent policy updates to 10 database transactions to prevent lock contention

### Requirement 8: Data Integrity and Idempotency

**User Story:** As a system operator, I want IAS to handle failures gracefully without corrupting device policies, so that users are not locked out or left unprotected.

#### Acceptance Criteria

8.1. WHEN Automation_Engine updates Device_Policy, THE IAS SHALL use PostgreSQL advisory locks to prevent concurrent modifications  
8.2. IF policy update transaction fails, THEN THE IAS SHALL rollback all changes and log error without retrying  
8.3. THE IAS SHALL assign unique `execution_id` to each automation run for idempotency verification  
8.4. WHEN duplicate event is detected, THE IAS SHALL skip processing and reference original execution_id in audit log  
8.5. THE IAS SHALL validate Device_Policy JSONB structure after every update using Zod schema

### Requirement 9: Security and Authorization

**User Story:** As an Admin_User, I want to ensure that only I can configure automation rules for my devices, so that other users cannot interfere with my policies.

#### Acceptance Criteria

9.1. THE Training_Module SHALL require valid Supabase Auth JWT for all API requests  
9.2. THE Training_Module SHALL verify `user_id` from JWT matches `user_id` in Automation_Rule before any write operation  
9.3. THE Dashboard_Service SHALL apply RLS policies ensuring Admin_User sees only their own automation_audit entries  
9.4. THE IAS SHALL NOT expose raw Security_Event payloads to frontend clients (audit logs only)  
9.5. WHERE Admin_User attempts to create rule affecting other user's devices, THE Training_Module SHALL reject request with 403 status  
9.6. THE IAS SHALL validate all JSON inputs against Zod schemas to prevent injection attacks

### Requirement 10: Integration with Existing Infrastructure

**User Story:** As a developer, I want IAS to integrate seamlessly with ByeBut's current architecture, so that deployment requires minimal changes to existing services.

#### Acceptance Criteria

10.1. THE IAS SHALL run as Express.js routes mounted at `/automation/*` in existing `server/` backend  
10.2. THE IAS SHALL use existing `pg` client connection pool for all database operations  
10.3. THE IAS SHALL use existing Redis client (`ioredis`) for job queue and caching  
10.4. THE IAS SHALL log using existing Winston/Pino logger instance  
10.5. THE IAS SHALL reuse existing Supabase Auth middleware for JWT validation  
10.6. THE IAS SHALL NOT require new environment variables beyond `AUTOMATION_FEEDS_CONFIG` JSON string  
10.7. THE IAS SHALL run on existing backend port (3002) without requiring additional processes

### Requirement 11: Configuration and Deployment

**User Story:** As a system operator, I want to deploy IAS to production without database downtime, so that existing ByeBut features remain available during rollout.

#### Acceptance Criteria

11.1. THE IAS SHALL provide Supabase migration scripts creating tables: `security_events`, `automation_rules`, `automation_audit`  
11.2. THE migration SHALL include RLS policies for user_id-based isolation on all IAS tables  
11.3. THE migration SHALL add indexes on: `security_events(processed, received_at)`, `automation_rules(active, user_id)`, `automation_audit(user_id, executed_at)`  
11.4. WHERE `AUTOMATION_FEEDS_CONFIG` is not set, THE Event_Collector SHALL default to empty feed list and log info message  
11.5. THE IAS SHALL provide health check endpoint `GET /automation/health` returning 200 if database and Redis are reachable  
11.6. THE IAS SHALL include TypeScript types and Zod schemas in `server/types/automation.ts`

### Requirement 12: Error Handling and Observability

**User Story:** As a system operator, I want clear error messages and logs when IAS components fail, so that I can diagnose and fix issues quickly.

#### Acceptance Criteria

12.1. WHEN Event_Collector fails to fetch a feed, THE IAS SHALL log error with feed URL, HTTP status, and error message  
12.2. WHEN Pattern_Matcher encounters invalid regex in rule, THE IAS SHALL log error, skip rule, and continue evaluation  
12.3. WHEN Automation_Engine fails to update policy, THE IAS SHALL log device_id, rule_id, error type, and stack trace  
12.4. THE IAS SHALL emit metrics to stdout in JSON format for collection by external monitoring (Prometheus, Datadog)  
12.5. THE IAS SHALL include request_id in all log entries for distributed tracing  
12.6. IF Redis is unavailable, THEN THE IAS SHALL log warning and continue using synchronous policy updates without queue

### Requirement 13: Testing and Validation

**User Story:** As a developer, I want automated tests for IAS components, so that changes do not introduce regressions.

#### Acceptance Criteria

13.1. THE IAS SHALL include unit tests for Pattern_Matcher covering: exact match, regex match, no match, multiple match scenarios  
13.2. THE IAS SHALL include integration tests for Automation_Engine covering: successful update, offline device queueing, policy validation failure  
13.3. THE IAS SHALL include API tests for Training_Module covering: rule creation, simulation, activation, deactivation  
13.4. THE IAS SHALL achieve at least 80% code coverage for all automation modules  
13.5. THE IAS SHALL provide test fixtures for Security_Event payloads in `server/tests/fixtures/security_events.json`  
13.6. THE IAS SHALL run smoke test suite verifying: database schema exists, endpoints respond, sample rule executes correctly

## Non-Functional Requirements

### NFR-1: Scalability

THE IAS SHALL support up to 10,000 active Automation_Rules across all users without degradation in Pattern_Matcher latency.

### NFR-2: Availability

THE IAS SHALL operate with 99.5% uptime measured over monthly intervals, excluding planned maintenance windows.

### NFR-3: Data Retention

THE IAS SHALL archive security_events older than 90 days to cold storage table `security_events_archive` to maintain query performance.

### NFR-4: Resource Limits

THE Event_Collector SHALL consume at most 512MB RAM and 10% CPU during sustained operation on a 2-core server.

### NFR-5: Compatibility

THE IAS SHALL function correctly with Node.js 18+ and PostgreSQL 14+.

## Technical Constraints

### TC-1: No LLM Dependency

THE IAS SHALL NOT use any Large Language Model APIs or inference engines. All pattern matching must use deterministic rule evaluation (regex, exact string match, numerical comparison).

### TC-2: Stack Compliance

THE IAS SHALL use only approved technologies: Express.js (backend), Supabase Postgres (database), Redis (cache/queue), Zod (validation), Winston/Pino (logging).

### TC-3: Port Reuse

THE IAS SHALL run on port 3002 as part of the existing Express.js backend. No additional ports may be allocated.

### TC-4: Migration Safety

THE IAS SHALL provide rollback migration scripts for all database changes to enable safe production deployment.

### TC-5: Environment Variables

THE IAS SHALL reuse existing environment variables where possible. New variables must be documented in `.env.example`.

## Use Cases

### UC-1: CVE Published for Chrome → Auto-block Chrome on Kids' Devices

1. Event_Collector receives CVE notification from NVD RSS feed
2. Pattern_Matcher evaluates rule: "IF event contains 'Chrome' AND severity >= HIGH THEN block Chrome on all child devices"
3. Automation_Engine identifies 3 devices with device_type='tablet' belonging to user's children
4. Automation_Engine updates each device's metadata.blocked_apps array to include "chrome.exe"
5. Audit_Logger records action with before/after policy state
6. Next heartbeat from each device receives updated policy
7. Device agent applies block and confirms via telemetry

### UC-2: Admin Creates and Tests New Rule

1. Admin opens parent dashboard automation section
2. Admin uses form to create rule: "IF source='CERT' AND event contains 'TikTok' THEN enable content filter level 3"
3. Frontend calls `POST /automation/rules` with rule payload
4. Training_Module validates rule syntax using Zod
5. Training_Module stores rule in `automation_rules` table with active=false
6. Admin provides test Security_Event payload via UI
7. Frontend calls `POST /automation/simulate` with rule_id and test payload
8. Training_Module executes dry-run, returns matched devices (2) and proposed policy changes
9. Admin reviews simulation results and activates rule
10. Frontend calls `PATCH /automation/rules/:id` setting active=true

### UC-3: Review Automation History After Incident

1. Admin notices unusual device behavior (apps blocked unexpectedly)
2. Admin opens automation audit dashboard
3. Dashboard_Service calls `GET /automation/recent` returning last 20 actions
4. Admin identifies suspicious automation execution from 2 hours ago
5. Admin clicks detail view, Dashboard_Service returns full audit entry including policy_diff
6. Admin sees rule X triggered by event Y, affecting device Z
7. Admin reviews Security_Event payload to confirm legitimacy
8. Admin decides to deactivate rule X via Training_Module

## Acceptance Criteria Summary

The Intelligent Automation System is considered complete and ready for production when:

1. All database migrations execute successfully without errors
2. Event_Collector successfully polls at least one configured RSS feed
3. Pattern_Matcher correctly evaluates 10 test rules against 10 test events with 100% accuracy
4. Automation_Engine applies policy change to test device and change persists after heartbeat
5. Training_Module API endpoints pass integration tests for CRUD operations
6. Dashboard_Service returns correct stats and audit logs for authenticated user
7. All unit tests pass with minimum 80% code coverage
8. Smoke test suite executes end-to-end scenario (ingest event → match rule → update device → verify audit log)
9. Health check endpoint returns 200 with valid JSON payload
10. Documentation includes: API reference, rule syntax guide, deployment runbook, troubleshooting guide

---

**Document Version:** 1.0  
**Last Updated:** 2026-01-09  
**Review Status:** Draft - Pending stakeholder approval
