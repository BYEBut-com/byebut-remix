# BYEGlyph Protocol — Credenciales Visuales Densas

**Estado**: v0.1 implementado (backend interno + delegación swarm)
**Fecha**: 2026-12-10
**Registro IP**: pendiente — ver `docs/IP_REGISTRY_INDEX.md` (#29 propuesta)

## 1. Qué es un Glyph

Un **glyph** es un string compacto `BYG1.<payload>.<firma>` que porta una
credencial verificable de forma autocontenida. La imagen/código **es** el
significado: no hace falta "abrir" nada para saber qué dice, quién lo emitió
y si es válido — igual que un QR, pero con firma criptográfica, capas de
fidelidad y política de consumo.

```
BYG1.<base64url(claims_json)>.<base64url(ed25519_sig)>
```

- `claims_json`: objeto JSON con los claims del glifo (ver §3).
- `ed25519_sig`: firma Ed25519 del segmento payload (tweetnacl/node:crypto).
  El firmante se identifica por `issuer` (nodeId = sha256(pubkey)[:16]).

Un glyph típico mide **200-600 bytes** en texto — entra en un QR versión
5-10, en una línea de log, en un evento Nervio, o en un manual code.

## 2. Capas de fidelidad

| Capa | Contenido | Dónde vive | Costo |
|---|---|---|---|
| **0 — header** | magic `BYG1`, versión, firma | dentro del string | siempre presente |
| **1 — resumen** | `sm` (summary legible), `kind`, `scope`, `issuer`, `iat/exp` | claims del glyph | ~140 chars, siempre presente |
| **2 — payload** | datos completos | `p` inline (≤384B) o `pr:'store'` + `ph` (sha256) | lazy: solo si el consumidor lo pide |

Regla de oro: **el glyph nunca obliga a transferir el payload**. Quien
recibe un glyph puede verificar autenticidad e intención con la capa 1;
la capa 2 se materializa vía `POST /api/v1/glyphs/payload` solo cuando
hace falta (page fault de la "Agent RAM").

## 3. Claims (schema v1)

```jsonc
{
  "v": 1,              // versión del formato
  "id": "<32hex>",     // sha256(claims con id="0"*32) — determinístico, offline
  "kind": "delegation",// delegation|credential|attestation|payment_auth|presence
  "scope": "subagents:execute", // ámbito de autorización
  "issuer": "<nodeId>",// sha256(pubkey)[:16] del emisor
  "iat": 1765330000,   // unix seconds — emitido
  "exp": 1765330900,   // unix seconds — expira (0 = sin expiración)
  "su": true,          // single_use: requiere burn witness para consumirse
  "sm": "autoriza X",  // summary capa 1 (≤140 chars)
  "ph": "<64hex>",     // sha256 del payload serializado (si hay payload)
  "p":  {...},         // payload inline (solo ≤384 bytes)
  "pr": "store",       // payload remoto → getPayload(id)
  "cp": "<glyph_id>"   // chain_prev — glifo anterior (rotación encadenada)
}
```

**Regla del `id`**: `id = sha256(base64url(JSON.stringify(claims con
id="000…0")))[:32]`. Cualquiera puede recomputarlo offline — es la prueba
de que el id no fue reasignado.

## 4. Políticas por `kind`

| kind | single_use default | TTL default | Uso |
|---|---|---|---|
| `delegation` | sí | 15 min | autorizar UNA acción de un agente/swarm |
| `payment_auth` | sí | 10 min | autorizar un pago (futuro rail ByeBut Chain) |
| `presence` | sí | 5 min | prueba de co-presencia física (escaneo por cámara) |
| `attestation` | **no** | 24 h | declaración firmada de un hecho (evidencia reusable) |
| `credential` | **no** | 90 días | certificado/badge reutilizable (lectura libre) |

Un mismo glyph puede ser **lectura libre + ejecución única**: `verify`
funciona siempre; `consume` solo quema si `su:true`. El certificado lo
escanea cualquiera mil veces; el glyph que *autoriza* se consume una vez.

## 5. Single-use: el testigo

Un código de un solo uso **solo existe si hay un testigo que diga "ya se
usó"**. En ByeBut:

- **Redis**: `SET byebut:glyph:burn:<id> 1 EX <ttl> NX` — atómico, multi-
  instancia. El burn y el registro `byebut:glyph:consumed:<id>` (actor+ts)
  conviven; `isConsumed` mira ambos.
- **Fallback memoria** (sin Redis): `Set` de proceso — single-use real
  solo en single-process. Documentado: NO es single-use multi-instancia.
- Todo consume queda en `audit_log` (`route: glyph_consume`) — evidencia.

## 6. Rotación

Dos mecanismos, ambos en spec:

- **Ventana temporal** (`iat`/`exp` cortos): un glyph "rotating" se emite
  por ventana (p.ej. 30s); el verificador solo acepta la ventana vigente.
  Análogo a TOTP pero **asimétrico**: no hay seed compartido que robar —
  el emisor firma, el receptor verifica contra pubkey.
- **Cadena** (`cp`): cada glifo encadena `id` del anterior — mismo patrón
  que el evolution ledger / hash_chain. Permite auditar la secuencia
  completa de credenciales emitidas.

## 7. API (Express, montada en `/api/v1/glyphs`)

| Endpoint | Auth | Qué hace |
|---|---|---|
| `POST /issue` | admin o `x-glyph-key: GLYPH_ISSUE_KEY/CONSUME_KEY` | emite `{glyph, claims}` |
| `POST /verify` | público (rate-limited) | verifica string → `{valid, claims, consumed, expired}` |
| `POST /consume` | admin o `x-glyph-key: GLYPH_CONSUME_KEY` | burn single-use → 200 / 409 already_consumed / 403 |
| `POST /payload` | público (rate-limited, verifica antes) | capa 2: inline `p` o store por `pr` |
| `GET /pubkey` | público | `{node_id, public_key_pem}` del emisor |
| `GET /issuers` | público | directorio de emisores confiables (local + `GLYPH_TRUSTED_PUBKEYS`) |
| `GET /:id` | público (rate-limited) | metadata sin payload ni firma |
| `GET /rotating/current?scope=&window=&kind=` | issuer (admin/x-glyph-key) | glyph de la ventana vigente, `cp` → head del scope |

## 8. Identidad del emisor

Par Ed25519 en `.agents/data/glyph/issuer-key.json` (gitignored, se
genera solo — patrón idéntico a `threat-mesh/node-key.json`). `nodeId` =
sha256(pubkey)[:16]. La pubkey se expone en `GET /pubkey` para que
verificadores externos (frontend `/g/[glyph]`, terceros) validen sin
conocer la clave privada.

**Emisores de terceros**: `verifyGlyph` acepta glifos cuyo `issuer`
matchee una entrada de `GLYPH_TRUSTED_PUBKEYS`
(`{"<nodeId>":"<publicKeyPem>"}`, patrón `THREAT_MESH_PUBKEYS`). Vacío =
solo glifos de este nodo verifican.

## 9. Wiring swarm

`POST /api/v1/subagents/execute`:

- **`GLYPH_AUTO_ISSUE` (default on, `off` desactiva)**: si el caller no
  presenta glyph, Express emite uno `delegation` single-use
  (`scope:'subagents:execute'`, payload con agent/task + nonce), lo
  inyecta en `parameters.glyph`, lo verifica y **lo quema antes de
  proxear**. La respuesta incluye `delegation_glyph_id` para auditoría
  (`GET /api/v1/glyphs/:id`). Si la emisión falla → fail-open (agentVc
  sigue siendo el gate real).
- **Caller con `parameters.glyph`**: debe ser `BYG1.*` válido,
  `kind:'delegation'` y `scope:'subagents:execute'` → verify + burn;
  re-uso → 409, scope/kind incorrecto → 403.

`avatarCode /auto-execute` bypasea el proxy (va directo al sidecar):
emite y quema un glyph `delegation` local por intento y expone
`delegation_glyph_id` en la respuesta.

Panel admin: `/admin/internal/glyphs` (emisión manual + rotatoria con
QR, copiar string, link a `/g/…`).

## 10. Casos de uso

- **Delegación swarm**: un orquestador emite glyph `delegation` por tarea;
  el ejecutor lo consume — una delegación = una ejecución, auditada.
- **Certificados** (ESG, agro attestations): glyph `credential` reusable
  con `ph` apuntando al payload — el QR del certificado verifica sin
  descargar el PDF.
- **Pagos** (futuro): `payment_auth` de vida corta para autorizar un
  cargo en rail ByeBut Chain — MP queda como proveedor, no como protocolo.
- **Presencia física**: TV/mural muestra glyph `presence`; el celu del
  usuario lo escanea → prueba de co-presencia sin CAPTCHA.
- **Agent RAM**: eventos Nervio llevan glyph capa-1; el contexto completo
  (capa 2) se fetchea solo si el receptor lo necesita.

## 11. Prior art honesto

- **QR genérico**: transporte, sin semántica ni firma.
- **TOTP/HOTP (RFC 6238)**: rotación simétrica con seed compartido.
  Glyph rota asimétrico (firma) + ventana + cadena opcional.
- **ISO 18013-5 (mdoc/mDL)**: el QR es solo bootstrap de sesión; la
  credencial viaja por canal cifrado posterior. Glyph = la imagen ES la
  credencial (asincrónico, offline, sin device del holder).
- **eIDAS 2.0 / EUDI**: SD-JWT VC + mdoc, identidad de persona, perfiles
  ETSI. Glyph = credenciales de dominio/agentes, formato denso propio.
- **AP2/x402**: mandatos JSON-LD/ECDSA online para pagos agénticos.
  Glyph puede ser el "Trusted Surface" visual del mandato.
- **Capability tokens / Macaroons**: mismo concepto (bearer + atenuación),
  pero Glyph agrega representación visual densa + burn witness + cadena.

Lo nuevo y candidato a patente: **formato unificado visual+cripto+capas+
política de consumo con witness de burn y rotación por cadena**, en un
solo string de <1KB. Las partes existen; la combinación no.

## 12. Archivos

- `server/services/glyphService.ts` — issue/verify/consume/stores
- `server/routes/glyphs.ts` — API REST
- `server/routes/subagents.ts` — auto-issue + enforcement en `/execute`
- `server/routes/avatarCode.ts` — emit+consume en `/auto-execute`
- `server/services/glyphService.test.ts` — tests vitest
- `landing-next/src/app/g/[glyph]/` — página pública de resolución
- `landing-next/src/app/admin/internal/glyphs/` — panel de emisión
- Identidad: `.agents/data/glyph/issuer-key.json` (auto-generada)
- `server/scripts/glyph-smoke.ts` — smoke E2E a nivel servicio
  (`npx tsx server/scripts/glyph-smoke.ts` desde la raíz)
- Análisis E2E: `docs/GLYPH_E2E_ANALYSIS_2026-12-10.md`
- Env: `GLYPH_ISSUE_KEY`, `GLYPH_CONSUME_KEY` (service keys),
  `GLYPH_AUTO_ISSUE` (default on), `GLYPH_TRUSTED_PUBKEYS` (JSON
  nodeId→pubkeyPem para glifos de terceros)
