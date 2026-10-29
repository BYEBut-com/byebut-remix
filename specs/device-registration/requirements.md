# Requirements Document

## Introduction

Device registration is the foundational feature that enables any device (smartphone, tablet, laptop, smart TV, console) to securely connect to the ByeBut platform. This feature handles the secure registration of devices into the unified `devices_unified` table in Supabase Postgres, with proper authentication, authorization, and RLS policies to ensure users can only manage their own devices.

## Glossary

- **System**: ByeBut Backend - Express.js server managing device registration, authentication, and lifecycle
- **devices_unified**: Single source of truth table for all device types in Supabase Postgres
- **device_id**: Client-generated unique identifier for a device (UUID or custom string)
- **owner_id**: Foreign key reference to auth.users table (Supabase Auth user)
- **storage_mode**: Privacy control setting (local | cloud | hybrid) for the device
- **device_type**: Categorical enum defining device category (phone, tablet, computer, smart_tv, console)
- **RLS**: Row Level Security - PostgreSQL feature ensuring users only see their own data
- **JWT**: JSON Web Token used for device authentication (signed with DEVICE_JWT_SECRET)
- **Supabase Admin Client**: Service role client with RLS bypass for backend operations

## Requirements

### Requirement 1: Device Registration Endpoint

**User Story:** As a device agent (Python or Rust), I want to register my device with the platform, so that it can receive commands and heartbeat updates.

#### Acceptance Criteria

1. WHEN a POST request is received at `/api/v1/devices/register`, THE System SHALL validate the request body and register the device in `devices_unified`
2. WHEN device registration succeeds, THE System SHALL return HTTP 201 Created with the complete device record
3. IF device_id already exists for a different owner, THEN THE System SHALL return HTTP 409 Conflict with error code `DEVICE_OWNERSHIP_CONFLICT`
4. IF device_id already exists for the same owner, THEN THE System SHALL return HTTP 200 OK with updated device record (upsert behavior)
5. WHILE registration is processing, THE System SHALL maintain atomicity of the database transaction

#### Dependencies

- Supabase Postgres connection with RLS disabled (service_role context)
- Valid JWT token in Authorization header (user authentication required)
- Device agent must provide valid UUID format for device_id

#### Out of Scope

- Device pairing via QR code (handled separately in pairing flow)
- Automatic device discovery (requires network scanning)

### Requirement 2: Ownership Validation

**User Story:** As a parent/user, I want to ensure only I can register devices under my account, so that no other user can claim ownership of my devices.

#### Acceptance Criteria

1. WHEN registering a device, THE System SHALL require exactly one of: `owner_user_id`, `organization_id`, or `child_id` to be present
2. IF `owner_user_id` is not provided, THEN THE System SHALL automatically assign it to the authenticated user's ID from the JWT token
3. IF a device with the same `device_id` exists and belongs to a different `owner_user_id`, THEN THE System SHALL reject registration with HTTP 409 Conflict
4. WHEN ownership validation fails, THEN THE System SHALL return error object with `error: "DEVICE_OWNERSHIP_CONFLICT"` and descriptive message

#### Dependencies

- Supabase Auth JWT validation
- devices_unified table with proper foreign key constraints

#### Out of Scope

- Multi-tenancy across organizations (future enterprise feature)

### Requirement 3: Device Type Validation

**User Story:** As a platform maintainer, I want to ensure device_type values are constrained to known categories, so that data remains consistent for analytics and feature flags.

#### Acceptance Criteria

1. WHEN registering a device, THE System SHALL validate device_type against enum: `phone | tablet | computer | smart_tv | console`
2. IF device_type is not in allowed list, THEN THE System SHALL return HTTP 400 Bad Request with error code `INVALID_DEVICE_TYPE`
3. WHEN device_type is omitted, THEN THE System SHALL default to `other` and store in metadata for later classification
4. IF device_type contains invalid characters or format, THEN THE System SHALL return HTTP 400 Bad Request

#### Dependencies

- Zod schema validation layer
- Enum definition in service layer

#### Out of Scope

- Custom device types per organization (requires schema migration)

### Requirement 4: Storage Mode Configuration

**User Story:** As a user, I want to specify how my device stores data (local only, cloud sync, or hybrid), so that I can control privacy and data residency.

#### Acceptance Criteria

1. WHEN registering a device, THE System SHALL accept optional storage_mode field
2. IF storage_mode is omitted, THEN THE System SHALL default to `cloud` (not `local` as current schema shows)
3. WHEN storage_mode is provided, THE System SHALL validate against enum: `local | cloud | hybrid`
4. IF storage_mode is invalid, THEN THE System SHALL return HTTP 400 Bad Request with error code `INVALID_STORAGE_MODE`
5. AFTER successful registration, THE System SHALL store storage_mode in devices_unified.storage_mode column

#### Dependencies

- devices_unified table has storage_mode column (migration 20260827000001)
- Supabase check constraint on storage_mode

#### Out of Scope

- Per-device storage mode toggling (requires separate PATCH endpoint)

### Requirement 5: Metadata Capture

**User Story:** As a device agent, I want to send device-specific metadata during registration, so that the platform can store OS version, hardware info, and agent configuration.

#### Acceptance Criteria

1. WHEN registering a device, THE System SHALL accept optional metadata JSONB object
2. IF metadata is provided, THE System SHALL merge it with default metadata (device_id, created_at, agent_version)
3. WHEN metadata contains unsupported fields, THEN THE System SHALL store them without validation (flexible schema)
4. AFTER registration, THE System SHALL store metadata in devices_unified.metadata column as JSONB

#### Dependencies

- Supabase Postgres JSONB column support
- No schema migration required for metadata field

#### Out of Scope

- Metadata validation schema (future security feature)

### Requirement 6: RLS Policy Enforcement

**User Story:** As a security requirement, I want to ensure users can only see and manage their own devices, so that data isolation is maintained.

#### Acceptance Criteria

1. WHEN querying devices_unified, THE System SHALL apply RLS policies that restrict results to owner_id = auth.uid()
2. WHEN attempting to register a device with a different owner_id, THEN THE System SHALL return HTTP 403 Forbidden
3. IF RLS is disabled for service_role operations, THEN THE System SHALL bypass RLS using supabaseAdmin client
4. WHEN listing devices, THE System SHALL return only devices where owner_id matches authenticated user's ID

#### Dependencies

- RLS policy "users_select_own_devices" active on devices_unified (migration 20260827000001)
- Supabase Auth integration

#### Out of Scope

- Organization-level RLS policies (future enterprise feature)

### Requirement 7: Idempotent Registration

**User Story:** As a device agent with unreliable network, I want to retry registration without creating duplicates, so that I can ensure reliable device onboarding.

#### Acceptance Criteria

1. WHEN a device with existing device_id attempts registration, THEN THE System SHALL perform upsert instead of insert
2. IF the existing device belongs to the same owner, THEN THE System SHALL update last_heartbeat and return HTTP 200
3. IF the existing device belongs to a different owner, THEN THE System SHALL return HTTP 409 Conflict
4. THE System SHALL NOT create duplicate rows with same device_id under different owners

#### Dependencies

- UNIQUE constraint on devices_unified.device_id (migration 20260827000001)
- ON CONFLICT DO UPDATE clause in SQL upsert

#### Out of Scope

- Device migration between owners (requires manual intervention)

### Requirement 8: Authentication Flow

**User Story:** As a security requirement, I want all registration requests to be authenticated, so that only valid users can register devices.

#### Acceptance Criteria

1. WHEN a request to `/api/v1/devices/register` lacks Authorization header, THEN THE System SHALL return HTTP 401 Unauthorized
2. WHEN the JWT token is invalid or expired, THEN THE System SHALL return HTTP 401 Unauthorized with code `INVALID_TOKEN`
3. WHEN the JWT token is valid, THEN THE System SHALL extract user_id from token payload and use it for ownership assignment
4. IF the JWT audience does not match expected value, THEN THE System SHALL return HTTP 403 Forbidden

#### Dependencies

- Supabase Auth JWT verification
- DEVICE_JWT_SECRET environment variable configured
- requireAuth middleware (middleware/auth.ts)

#### Out of Scope

- Device-only JWT (signed with DEVICE_JWT_SECRET) for agent-to-server auth (future feature)

### Requirement 9: Error Handling and Logging

**User Story:** As a developer, I want clear error responses and comprehensive logging, so that I can debug registration issues.

#### Acceptance Criteria

1. WHEN any validation fails, THEN THE System SHALL return HTTP 400 with specific error code (e.g., `INVALID_DEVICE_ID`, `INVALID_DEVICE_TYPE`)
2. WHEN database operation fails, THEN THE System SHALL return HTTP 500 with generic error message and log detailed error
3. WHEN registration succeeds, THEN THE System SHALL log audit event with event_type: `device_register`
4. IF an unexpected exception occurs, THEN THE System SHALL return HTTP 500 with `INTERNAL_ERROR` code and log stack trace

#### Dependencies

- Winston logger (already configured in Express server)
- Audit logging service (auditLogger.ts)
- Centralized error handler (errorHandler.ts)

#### Out of Scope

- Rate limiting on registration endpoint (handled by global rate limiter)

### Requirement 10: Backward Compatibility

**User Story:** As a maintainer, I want legacy endpoints to continue working during migration, so that existing device agents don't break.

#### Acceptance Criteria

1. WHEN a POST request is received at `/api/v1/child-devices/register`, THE System SHALL map legacy fields to devices_unified and register successfully
2. WHEN a POST request is received at `/api/v1/smart-tv/pair`, THE System SHALL map legacy fields and register successfully
3. IF both legacy and unified endpoints receive the same device_id, THEN THE System SHALL detect conflict and return HTTP 409
4. THE System SHALL log deprecation warnings for legacy endpoint usage

#### Dependencies

- devices-unified.ts route file (routes/devices-unified.ts)
- Mapping functions: mapLegacyChildDeviceFields, mapLegacySmartTVFields

#### Out of Scope

- Automatic migration of legacy devices table data (requires separate migration script)

## Technical Constraints

### Database Schema

- **Table**: `devices_unified` (Supabase Postgres)
- **Primary Key**: `id` (UUID)
- **Unique Constraint**: `device_id` (TEXT)
- **Foreign Key**: `owner_id` → `auth.users(id)` ON DELETE CASCADE
- **Required Columns**: `device_id`, `device_type`, `owner_id`
- **Optional Columns**: `device_name`, `storage_mode`, `metadata`, `agent_version`, `os_info`, `hardware_info`
- **Enum Constraints**:
  - `device_type`: 'laptop', 'tv', 'tablet', 'phone', 'other' (per current migration)
  - `storage_mode`: 'local', 'cloud', 'hybrid'
  - `status`: 'online', 'offline', 'locked', 'suspended'

### Authentication

- **Middleware**: `requireAuth` (middleware/auth.ts)
- **Token Source**: Authorization header (Bearer token) or `byebut_session` httpOnly cookie
- **JWT Validation**: Supabase Auth getUser() via service_role client
- **User ID Extract**: `req.user.id` after middleware processing

### Error Responses

All error responses follow this format:

```json
{
  "error": "ERROR_CODE",
  "message": "Human-readable description"
}
```

Common error codes:

- `UNAUTHORIZED`: Missing or invalid JWT token
- `INVALID_DEVICE_ID`: device_id not in valid UUID format
- `INVALID_DEVICE_TYPE`: device_type not in allowed enum
- `DEVICE_OWNERSHIP_CONFLICT`: device_id already registered to another user
- `DEVICE_ALREADY_EXISTS`: Device exists for same user (upsert case)
- `INTERNAL_ERROR`: Unexpected server error

### Performance Requirements

- Registration endpoint must complete within 500ms (p95)
- RLS policy check adds < 10ms overhead
- Upsert operation must be atomic (single SQL statement)

### Security Requirements

- Device registration must use service_role client (bypass RLS for insert)
- Device listing must use authenticated user context (RLS enforced)
- Device_id must be validated for UUID format or safe regex pattern
- No sensitive data (passwords, API keys) stored in metadata

### Deployment Constraints

- Redis connection required at startup (production only)
- PostgreSQL connection pool must be initialized
- Supabase URL and SERVICE_ROLE_KEY must be configured in environment
- RLS policies must be active before deploying device registration

## Future Enhancements

- Device pairing via QR code (separate feature)
- Device migration between users/owners
- Automatic device classification based on metadata
- Device health score calculation
- Bulk device registration for organizations

## Revision History

| Date       | Version | Author        | Changes                       |
| ---------- | ------- | ------------- | ----------------------------- |
| 2026-08-28 | 1.0     | Spec Workflow | Initial requirements document |
