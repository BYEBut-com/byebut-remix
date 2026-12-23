# IP Trust Layer — notice & takedown verificable

**Estado**: implementado (MVP) · **Fecha**: 2026-12-21
**Inspiración**: teardown de la política de PI de Temu (`docs/` — análisis de sesión 2026-12-21), mejorado con la infraestructura propia: swarm, hash chain, anclaje L1 y ZKP.

## Qué resuelve

ByeBut aloja contenido y (a futuro) listings de terceros. Se necesita el equivalente a un "Portal de PI": reporte de infracción → revisión → decisión → contranotificación → strikes, **pero con evidencia verificable** en vez de "confía en nosotros".

## Arquitectura

```
Usuario ──POST /api/v1/ip-trust/reports──▶ ip_reports (Supabase)
                                              │
              auto-triage fire-and-forget    ▼
                                    ipTrustTriage (3 lentes en paralelo)
                                    ├─ doc_verify (:8087 factcheck)
                                    ├─ research_web (WebSearchAgent)
                                    └─ compliance (encuadre legal)
                                              │
                                    ip_report_events (hash chain sha256)
                                              │
Admin ──POST /admin/reports/:id/triage?deep──▶ + duo_facts (proposer↔verifier)
Admin ──POST /admin/reports/:id/decision─────▶ status + strike + anclaje L1
Accused ──POST /reports/:id/counter──────────▶ ip_counter_notices (+ZKP opcional)
GET /score/:actorHash ───────────────────────▶ trust score público
```

## Archivos

| Pieza | Archivo |
|---|---|
| Migración | `supabase/migrations/20261221010000_ip_trust.sql` |
| Router | `server/routes/ipTrust.ts` (montado `/api/v1/ip-trust`) |
| Evidencia/score | `server/services/ipTrust.ts` |
| Triage swarm | `server/services/ipTrustTriage.ts` |
| Política pública | `landing-next/IP_POLICY.md` → `/legal/ip-policy` |
| Formulario | `landing-next/src/app/report-ip/page.tsx` |

## Endpoints

Públicos (rate-limit + honeypot):
- `POST /api/v1/ip-trust/reports` — denuncia (good-faith jurado requerido). Devuelve `tracking_token` **una sola vez**.
- `GET /api/v1/ip-trust/reports/:id?token=` — estado del caso.
- `POST /api/v1/ip-trust/reports/:id/withdraw` — retiro (token).
- `POST /api/v1/ip-trust/reports/:id/counter` — contranotificación (valida `accused.email`; ZKP opcional verificado contra :8091).
- `GET /api/v1/ip-trust/score/:actorHash` — trust score (sha256 del email del actor).

Admin (`requireAdmin`):
- `GET /admin/reports` — lista con filtros.
- `GET /admin/reports/:id` — detalle + eventos + contranotices.
- `GET /admin/reports/:id/evidence` — evidence pack (cadena verificada localmente).
- `POST /admin/reports/:id/triage` — `{deep:true}` agrega debate `duo_facts`.
- `POST /admin/reports/:id/decision` — `{decision: taken_down|dismissed|countered_upheld, note}` → strike si confirma + anclaje L1.
- `GET /admin/anchor/:hash` — verifica attestation L1.

## Reglas anti-abuso (costo de evidencia ≈ 0)

- **Evidencia barata**: el expediente se produce leyendo filas hasheadas + sha256 local (O(n), sin LLM ni red). Nadie puede "demandar" trabajo caro: el pack no invoca agentes.
- **Auto-triage acotado**: 3 lentes baratos con cap diario global (`IP_TRUST_TRIAGE_DAILY_CAP`, default 10) y kill switch `IP_TRUST_TRIAGE=off`.
- **Duo solo manual**: la revisión profunda (duo_facts = N agentes × rondas LLM) jamás es automática — un flood de reportes no puede quemar el swarm.
- **Contranotificación sin triage automático**: el counter-notice solo cambia estado a `countered` y espera humano — no dispara nuevo gasto de agentes.
- **Honeypot + rate limit**: 5 reportes/10min por IP; bots que rellenan `website` reciben 201 falso sin persistir.
- **Sin baneo automático**: 3 strikes → flag; la suspensión de capacidad de publicar es decisión admin.

## Cadena de evidencia

Cada evento: `hash = sha256(prev_hash | canonicalJson({seq, event_type, actor, payload}))`. Genesis = `0×64`. `canonicalJson` ordena keys recursivamente — **requisito**: Postgres JSONB no preserva orden de keys y sin canonicalización el hash escrito no verifica al releer (bug detectado y corregido en verificación E2E). `buildEvidencePack` re-camina la cadena y reporta `chain_valid` — cualquier edición rompe el hash. El veredicto final se ancla on-chain vía `chainAnchor` (kind `ip_report_decision`), best-effort: si el sidecar L1 está caído la decisión no se bloquea.

## Diferenciales vs Temu

| Temu | ByeBut |
|---|---|
| Reportes por portal web, revisión opaca | Evidencia hasheada auditable + anclaje L1 verificable |
| Contranotificación en texto plano | Acepta prueba ZK (cero-conocimiento) vía core sidecar |
| Score de vendedor oculto | Trust score público con fórmula transparente |
| Moderación humana a escala | Swarm triage paralelo + debate duo solo cuando vale la pena |
| 3 strikes → rescisión | 3 strikes → revisión humana (nunca baneo automático) |

## Pendientes / roadmap

- [ ] UI admin `/admin/internal/ip-trust` (hoy solo endpoints).
- [ ] Magic link / auth más fuerte para contranotificaciones (hoy: match de `accused.email`).
- [ ] Verifier_mode del fact-checker (:8087) como lens adicional.
- [ ] Publicar head_hash del evidence pack en página pública de verificación.
- [ ] Integrar trust score en listings/vendedores cuando existan marketplaces de terceros.
- [ ] Notificaciones email al denunciante en cambio de estado (hoy: solo token+GET).
