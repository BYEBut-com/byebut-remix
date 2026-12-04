# zkTLS Roadmap — ByeBut Sovereign Identity

> Estado: 2026-12-04. Este documento es la hoja de ruta honesta para llevar las
> atestaciones web de "fetch + claims" a zkTLS real (prueba de que el dato vino
> de una respuesta TLS auténtica, sin confiar en el servidor que la trajo).

## Qué existe hoy (real, no simulado)

`rust-sidecar/src/modules/web_attestation.rs` implementa el pipeline completo
**excepto la prueba criptográfica TLS**:

1. Render de URL desde template (`github_public`, `domain_verified`,
   `npm_downloads`).
2. Fetch HTTPS real con `reqwest` (TLS validado por rustls).
3. Extracción de claims vía JSON path + transforms.
4. `source_hash` determinístico (SHA-256 del body canónico).
5. Emisión de VC Ed25519 firmada (`issue_web_attestation_vc`) con los claims,
   source_url, source_hash, fetched_at y http_status.

Esto prueba "el servidor vio estos bytes en este momento" — pero **no prueba
que los bytes vinieron de github.com por TLS auténtico**. Cualquiera podría
replay un response viejo o MITM-ear.

## Qué NO existe (y no hay que simular)

- No hay notario TLS, ni prueba de handshake, ni verificación de transcript.
- El `source_hash` es integridad de datos, no prueba de origen TLS.
- Nada de esto debe presentarse como "zkTLS" en UI pública hasta la fase 2.

## Fases

### Fase 1 — Atestación web server-side (HECHO)

Fetch real + VC firmada. Valor inmediato: claims frescos y con timestamp,
firmados por el issuer ByeBut. Integrado en `/dashboard/identity` y
`/api/v1/identity/me/attest/web`.

### Fase 2 — zkTLS real via Reclaim Protocol (IMPLEMENTADO, pendiente credenciales)

Integración server-side con `@reclaimprotocol/js-sdk` (Express, nunca en el
browser — el proof vuelve por callback HTTP firmado por los attestors):

- `server/services/reclaimBridge.ts` — sesiones con replay protection
  (sessionId single-use, TTL, Map en memoria), `verifyProof` + extracción de
  claims, emisión de VC `ZkTLSAttestation` vía Rust.
- `POST /api/v1/identity/me/attest/reclaim/session` (auth) → URL de witness.
- `POST /api/v1/identity/reclaim/callback` (público) → verifyProof + VC.
- `POST /api/v1/identity/reclaim/cancel-callback` + `GET .../status`.
- `IdentityEngine::issue_reclaim_vc` en Rust (Ed25519, `proof_type:
  "Reclaim zkTLS"`, incluye `session_id`, `provider_id`, `proof_hash`,
  `attestor_addresses`).
- UI: card "Atestación zkTLS" en `/dashboard/identity` — degrada a mensaje
  explicativo si falta config.
- Envs: `RECLAIM_APP_ID`, `RECLAIM_APP_SECRET`, `RECLAIM_CALLBACK_URL`,
  `RECLAIM_REDIRECT_URL` (documentadas en `.env.example`).

**Bloqueo para producción**: las credenciales del portal Reclaim Developer
son del usuario; además el callback debe ser alcanzable públicamente
(túnel en dev: ngrok/cloudflared). Sin eso `reclaimConfigured()` = false y
la UI muestra el estado honestamente.

Criterio de salida de fase 2: un verificador externo puede validar la prueba
sin confiar en ByeBut. ✅ cumplido arquitectónicamente — falta correr un
attestation real con credenciales para la prueba E2E.

### Fase 3 — Selective disclosure sobre atestaciones

Combinar con presentations: el holder presenta solo `isRegisteredDeveloper`
sin revelar el URL fetch ni el username. El nullifier del auth-request
ya existe (`/api/identity/presentations/verify`).

## Casos de uso prioritarios

- `isRegisteredDeveloper` (GitHub) → ByeBut Studio onboarding de devs.
- `domainVerified` → vertical Enterprise (dominio corporativo).
- `npmDownloads`/`packageExists` → credenciales de software supply-chain.
- Solvencia/bancario: requiere partnership o zkTLS sobre portal — fase 2+.

## Deuda honesta

- ~~`attest_templates` catálogo hardcodeado~~ → resuelto 2026-12-04:
  `WebAttestationEngine::list_templates()` ordenado alfabéticamente.
- ~~Sin cap de tamaño~~ → resuelto 2026-12-04: `MAX_BODY_BYTES` = 2 MiB
  (content-length + bytes reales, error `BodyTooLarge`).
- ~~Sin rate limiting~~ → resuelto 2026-12-04: 10 req/min por usuario en
  `POST /api/v1/identity/me/attest/web` (Express, en memoria).
- Pendiente: redirects no limitados ni validación de content-type; el
  rate limit es por proceso (multi-instancia requeriría store compartido).
- Pendiente fase 2: sesiones Reclaim en memoria (multi-instancia requeriría
  store compartido); falta E2E real con credenciales del portal.
