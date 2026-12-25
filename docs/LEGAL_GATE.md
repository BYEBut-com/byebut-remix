# Legal Gate — Checklist por vertical antes de publicar

> Creado: 2026-12-24 · Fuente machine-readable: `.harness/legal-gate.json`
> Verificador: `npm run legal:check` (`scripts/legal/legal-check.mjs`)

## Regla de oro

**Ninguna vertical se publica como producto terminado si tiene riesgos
regulatorios declarados sin cobertura.** Un dashboard puede existir en estado
`dev`/`demo`, pero el copy público no puede venderlo como terminado hasta que
`legal:check` lo marque `covered` o `partial` con plan.

Esto complementa al claims ledger (`docs/CLAIMS_LEDGER.md`): el claim dice
*qué* se promete; el legal gate dice *si se puede prometer*.

## Riesgos y sus requisitos

| Riesgo | Cuándo aplica | Requisitos |
|---|---|---|
| `minors` | family, school, devices infantiles | Página COPPA, consentimiento parental verificable, análisis GDPR-kids marco uruguayo (Ley 19.670 + Decreto 414/009), política de retención de datos de menores |
| `casino` | casino, gaming con dinero | Juego responsable publicado, límites/autoexclusión, exclusión de menores, claims no engañosos (sin "ganar dinero") |
| `crypto` | wallet, zkp, nft, tokens | `CRYPTO_RISK_DISCLOSURE` (existe, experimental), ToS de tokens/mints, decisión BCU/IEDE sobre P2P, cero promesas de inversión |
| `esg` | carbon, esg, eco-timing | Claims ambientales con MRV (medición-verificación-reporting), metodología pública, cero greenwashing |
| `health` | healthcare | Disclaimers no-médicos, cero diagnóstico, datos de salud = categoría sensible GDPR/Ley 19.670 |
| `payments` | billing, fintech, checkout | Refund policy (existe), términos de cobro claros, facturación MP válida, readiness chargeback |
| `energy` | energy, tv-fleet, beds | Claims de eficiencia verificables contra norma (BEDS-2026), normativa local UY si aplica |

## Decisiones legales globales abiertas (de PENDIENTES.md)

1. **ToS de mints/creaciones** — qué adquiere legalmente el usuario al pagar
   por un mint/avatar. El hash-chain ya prueba existencia; falta el contrato.
   → Abogado.
2. **P2P de $BYE** — `POST /api/v1/layer2/transfer` permite transfers P2P
   entre usuarios; la spec de pagos decidió BYE = utility token SIN P2P
   (riesgo IEDE/BCU). Decidir: desactivar, aceptar riesgo, o reformular
   (solo hacia Treasury).
3. **Validación legal profesional UY** (~USD 300) antes de ByeBut Pay prod.
4. **Patente provisional** — decisión + pago pendiente.
5. **Auditoría de seguridad externa** — pentest o SOC2/ISO27001 nunca hecha.

## Cómo usar el gate

```bash
npm run legal:check          # matriz vertical → riesgo → cobertura
npm run legal:check -- --json
npm run legal:check -- --strict   # exit 1 si hay pending/missing → no publicar
```

- **Al crear vertical nueva**: agregar entrada en `.harness/legal-gate.json`
  con sus `risks` inferidos o explícitos y `status` honesto.
- **Al cambiar un claim**: si el claim toca un riesgo (p.ej. "ganá dinero con
  NFTs"), el legal gate debe estar `covered` antes de publicar.
- **`checked_at`**: fecha de la última evaluación humana/legal real — sin
  fecha es sospechoso por defecto (misma regla que docs).

## Cómo bajar el copy de una vertical pending

Mecanismo implementado (2026-12-25): `VerticalLegalNotice`
(`landing-next/src/components/legal/VerticalLegalNotice.tsx`) + el set
`PENDING_VERTICALS` de `landing-next/src/lib/legal-gate-status.ts` (espejo
manual de este JSON — actualizarlo al cambiar estados). El banner "Acceso
anticipado" ya está cableado en `DashboardShell` (todos los
`/dashboard/<vertical>`), `VerticalLandingTemplate` (landings por segmento)
y las páginas públicas `/energy`, `/energy-discovery`, `/games`,
`/games/casino`. Si una vertical sale de `pending`, sacarla del set.

## Dónde corre automáticamente

| Punto | Qué hace |
|---|---|
| `npm run legal:check` | matriz completa (humano/JSON/strict) |
| `session:check` | línea `legal-gate` con conteos + bloqueantes (warn) |
| `session:next` | bloqueos legales entran al plan priorizado (P3) |
| deploy orchestrator | warn en cada deploy que toca web/api (nunca bloquea — los pending son deuda conocida) |

## Estado actual (2026-12-24)

- `covered`: solo `legal` (las páginas legales existen).
- `partial`: family, school, devices, billing, factcheck, video-studio,
  identity, carbon, esg.
- `pending`: casino, wallet, zkp, nft, fintech, healthcare, government,
  esg-certificates, eco-timing, energy, tv-fleet.
- Las pendientes más sensibles para salir a vender: **crypto** (wallet/zkp/nft)
  y **minors** (family/school) — ambas tocan decisiones legales abiertas.
