# Privacy and Data Residency Contract

## Purpose

This contract defines what ByeBut actually guarantees for minor telemetry. A consent checkbox does not change the technical destination of data; the selected storage mode and the configured providers do.

## Modes

| Mode     | Minor telemetry leaves the device? | What the current code does                                                                                                                                                                |
| -------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `local`  | No                                 | Stores telemetry in the device agent's SQLite database and does not send telemetry heartbeat data. Device registration metadata and authentication remain separate control-plane traffic. |
| `cloud`  | Yes                                | Sends telemetry to the configured ByeBut backend, which can persist it through Supabase. This is not zero-knowledge encryption.                                                           |
| `hybrid` | Yes, selectively                   | Stores a local queue and later sends queued telemetry batches to the configured backend. This is not a guarantee of national residency.                                                   |

## Consent gate

Remote telemetry (`cloud` and `hybrid`) requires active records for:

- `privacy_policy`
- `terms_of_service`
- `parental_consent`
- `data_sharing`

If the consent lookup fails, the application fails closed and keeps `local` mode. Missing user configuration also resolves to `local`; `cloud` is never an implicit fallback.

## Residency boundary

Consent authorizes a processing purpose. It does not prove where Supabase, Redis, logs, analytics, payment providers, email providers, or support systems process data. A public-sector or school deployment must have a provider-region allowlist and a data-processing agreement before enabling `cloud` or `hybrid` for minor telemetry.

## Current claims that are not allowed

The product must not claim any of the following until the implementation and an independent test prove it:

- “ByeBut cannot access cloud telemetry.”
- “Cloud or hybrid data stays in Uruguay.”
- “Hybrid mode is local-only.”
- “End-to-end or zero-knowledge encryption protects all telemetry.”

The current code sends readable telemetry to the backend in `cloud` and `hybrid`. A future zero-knowledge design must encrypt on the device, keep keys outside the backend trust boundary, define recovery and deletion behavior, and add a test that proves the backend cannot decrypt a captured payload.

## Evidence checks

1. `local`: inspect the agent heartbeat path and assert no telemetry POST is made.
2. `cloud`: capture the backend request and verify the configured provider path.
3. `hybrid`: create a local queue entry, run sync, and verify the batch destination and consent requirement.
4. Revoke any required consent and assert that switching to `cloud` or `hybrid` returns `409 CONSENT_REQUIRED`.
5. Verify provider regions and subprocessors separately; application tests cannot prove contractual residency.
