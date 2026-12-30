# @byebut/contracts

Shared runtime Zod schemas and derived TypeScript types for high-traffic ByeBut boundaries:

- `auth`: `AuthRoleSchema`, `AuthSessionUserSchema`, `AuthSessionSchema`
- `org`: `OrgMemberRoleSchema`, `OrgOptionSchema`, `SessionOrgSchema`, `OrgMembershipSchema`
- `verticalHub`: `VerticalHubStatusSchema`, `VerticalHubItemSchema`, `VerticalHubCreateItemSchema`, `VerticalHubUpdateItemSchema`, `VerticalHubStatsSchema`
- `nicheProbe`: `NicheProbeStatusSchema`, `NicheProbeRequestSchema`, `NicheProbeResultSchema`
- `studio3d`: `Studio3DUnitSchema`, `Studio3DFormatSchema`, `Studio3DExportOptionsSchema`

## Scripts

```bash
npm --prefix packages/contracts run build
npm --prefix packages/contracts run type-check
npm --prefix packages/contracts run test
```
