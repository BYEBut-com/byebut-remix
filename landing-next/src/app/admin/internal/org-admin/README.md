# Organization Admin — Phase 8 Frontend

This directory contains the multi-tenant organization management frontend for ByeBut. The backend must implement the API contracts defined below.

## Architecture

### Components

- **OrgContext** (`src/lib/OrgContext.tsx`): Global organization state management + localStorage persistence
- **OrgSelector** (`src/components/OrgSelector.tsx`): Dropdown component for switching organizations
- **OrgHelpers** (`src/lib/orgHelpers.ts`): Utilities for role checks, plan limits, display formatting
- **Pages**:
  - `/admin/internal/org-admin`: Main organization settings page (admin/owner only)
  - `/admin/internal/org-admin/create`: Create new organization form

### Feature Flag

**Environment variable**: `NEXT_PUBLIC_ENABLE_MULTI_TENANT`

- `'true'`: Multi-tenant UI active (OrgContext enabled, links visible, API calls enabled)
- `'false'` or unset: Noop provider (all features disabled, no API calls)

---

## API Contracts

All endpoints require **authentication** via JWT (sent as Authorization header or cookie).

### 1. Get Current User's Organizations

```
GET /api/v1/organizations/my
Authorization: Bearer <user-jwt>

Response (200 OK):
{
  "organizations": [
    {
      "id": "uuid",
      "name": "Acme Corp",
      "slug": "acme-corp",
      "tier": "pro",           // "free" | "pro" | "enterprise"
      "role": "owner",         // "owner" | "admin" | "member" | "viewer"
      "owner_id": "uuid",
      "is_active": true,
      "created_at": "2026-10-15T10:00:00Z"
    }
  ]
}

Error responses:
- 401: Unauthorized (user not authenticated)
- 500: Server error
```

### 2. Create Organization

```
POST /api/v1/organizations/create
Authorization: Bearer <user-jwt>
Content-Type: application/json

Body:
{
  "name": "Acme Corporation",
  "tier": "free"  // or "pro" | "enterprise"
}

Response (201 Created):
{
  "organization": {
    "id": "uuid",
    "name": "Acme Corporation",
    "slug": "acme-corporation",
    "tier": "free",
    "role": "owner",          // creator always owner
    "owner_id": "<user-id>",
    "is_active": true,
    "created_at": "2026-10-15T10:00:00Z"
  }
}

Validation:
- name: 3–50 characters, required
- tier: must be valid tier

Error responses:
- 400: Bad request (validation error)
- 401: Unauthorized
- 422: Unprocessable Entity (e.g., slug already exists)
- 500: Server error
```

### 3. Get Organization Members

```
GET /api/v1/organizations/:org_id/members
Authorization: Bearer <user-jwt>

Response (200 OK):
{
  "members": [
    {
      "id": "uuid",
      "user_id": "uuid",
      "org_id": "uuid",
      "role": "owner",                     // "owner" | "admin" | "member" | "viewer"
      "user_email": "alice@example.com",
      "user_name": "Alice",                // optional
      "invited_at": "2026-10-15T10:00:00Z",
      "accepted_at": "2026-10-15T11:00:00Z" // null if pending
    }
  ],
  "pending_invites": [
    {
      "id": "uuid",
      "email": "pending@example.com",
      "role": "member",
      "created_at": "2026-10-15T10:00:00Z"
    }
  ]
}

Validation:
- User must belong to :org_id (RLS enforced by Supabase)

Error responses:
- 401: Unauthorized
- 403: Forbidden (user not member of org)
- 404: Organization not found
- 500: Server error
```

### 4. Invite Member to Organization

```
POST /api/v1/organizations/:org_id/invite
Authorization: Bearer <user-jwt>
Content-Type: application/json

Body:
{
  "email": "newmember@example.com",
  "role": "member"  // or "admin" (not "owner")
}

Response (200 OK / 201 Created):
{
  "invite": {
    "id": "uuid",
    "email": "newmember@example.com",
    "role": "member",
    "created_at": "2026-10-15T10:00:00Z"
  }
}

Validation:
- Caller must be admin or owner of org
- role must be "member" or "admin" (owner role only for transfer, separate endpoint)
- Email validation (RFC 5322)
- Prevent duplicate invites (same email + org)

Error responses:
- 400: Bad request (validation error)
- 401: Unauthorized
- 403: Forbidden (user not admin/owner of org)
- 404: Organization not found
- 409: Conflict (user already member, or pending invite exists)
- 422: Invalid email
- 500: Server error
```

### 5. Update Member Role

```
PATCH /api/v1/organizations/:org_id/members/:member_id
Authorization: Bearer <user-jwt>
Content-Type: application/json

Body:
{
  "role": "admin"  // "admin" | "member" | "viewer" (not "owner")
}

Response (200 OK):
{
  "member": {
    "id": "uuid",
    "user_id": "uuid",
    "org_id": "uuid",
    "role": "admin",
    "user_email": "alice@example.com",
    "invited_at": "2026-10-15T10:00:00Z",
    "accepted_at": "2026-10-15T11:00:00Z"
  }
}

Validation:
- Caller must be owner of org
- Cannot change owner role via this endpoint
- role must be one of: "admin", "member", "viewer"

Error responses:
- 400: Bad request (validation error)
- 401: Unauthorized
- 403: Forbidden (caller not owner of org)
- 404: Organization or member not found
- 500: Server error
```

### 6. Remove Member from Organization

```
DELETE /api/v1/organizations/:org_id/members/:member_id
Authorization: Bearer <user-jwt>

Response (204 No Content)

Validation:
- Caller must be admin or owner of org
- Cannot remove owner (separate transfer endpoint needed)

Error responses:
- 401: Unauthorized
- 403: Forbidden (caller not admin/owner)
- 404: Organization or member not found
- 500: Server error
```

### 7. Revoke Pending Invitation

```
DELETE /api/v1/organizations/:org_id/invites/:invite_id
Authorization: Bearer <user-jwt>

Response (204 No Content)

Validation:
- Caller must be admin or owner of org
- Invite must be pending (not yet accepted)

Error responses:
- 401: Unauthorized
- 403: Forbidden (caller not admin/owner)
- 404: Organization or invite not found
- 500: Server error
```

---

## Rate Limiting (Future)

Mentioned in original spec but not yet implemented. Candidates:

- Invite: 10 per minute per org
- Create org: 1 per user per day (free tier)
- Member changes: 100 per minute per org

---

## RLS Policies

The Supabase schema (`supabase/migrations/20261015000003_biological_phase8_multi_tenant.sql`) includes RLS policies for:

- `organizations`: Users see orgs they own or belong to
- `organization_members`: Users see members of orgs they belong to
- `biological_metrics_history`, `biological_alerts`, `biological_audit_log`: Tenant isolation + legacy single-tenant mode

**Important**: Backend must **validate org membership in application layer** before performing mutations. RLS is a safety net, not the only defense.

---

## Error Handling

All endpoints should return **consistent error responses**:

```typescript
// Success (implicit)
// 2xx status codes (200, 201, 204)

// Error
{
  "error": "INVALID_ORG_ID",           // machine-readable error code
  "message": "Organization not found",  // human-readable message
  "status": 404
}
```

Recommended error codes:

- `UNAUTHORIZED`: 401
- `FORBIDDEN`: 403
- `NOT_FOUND`: 404
- `CONFLICT`: 409
- `VALIDATION_ERROR`: 422
- `INTERNAL_ERROR`: 500

---

## Testing Checklist

**Unit tests** (backend):

- [ ] RLS policies enforce org isolation
- [ ] Invalid orgs return 404
- [ ] Unauthorized users blocked (403)
- [ ] Validation errors return 422 with message

**E2E tests** (frontend):

- [ ] Create org flow (form → success → redirect)
- [ ] OrgSelector populated from API
- [ ] Switch orgs → localStorage updated
- [ ] Invite member (pending → accepted)
- [ ] Remove member (confirmation dialog)
- [ ] Role dropdown changes role
- [ ] Error handling & toast display

**Manual testing**:

- [ ] Multi-tenant OFF → UI hidden
- [ ] Multi-tenant ON → UI visible
- [ ] Mobile view (responsive selector)
- [ ] Dark mode (all components)

---

## Next Steps

1. **Backend implementation** (`server/routes/organizations.ts`):
   - Implement all 7 endpoints above
   - Add org_id validation middleware
   - Write unit tests for RLS policies

2. **Integration tests**:
   - Create org → invite → accept → verify data consistency
   - Quota enforcement (free tier: 3 members max)

3. **Phase 8+ features**:
   - SAML/SSO integration
   - Audit trails per org
   - Billing per org (Stripe subscriptions)
   - Org settings (branding, notification preferences)
   - Custom domain support

---

**Frontend completed**: 2026-10-15
**Backend status**: ⏳ Not yet implemented
**Estimated backend effort**: 8–12 hours (7 endpoints + tests + integration)
