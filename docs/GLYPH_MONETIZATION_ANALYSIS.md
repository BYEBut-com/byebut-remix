# GLYPH — Análisis de Monetización

> Fecha: 2026-12-10 · Estado: ✅ análisis completo, decisión pendiente
> Contexto: BYEGlyph v0.1 implementado (spec: `GLYPH_PROTOCOL.md`, IP: `IP_REGISTRATION_GLYPH_DENSE_VISUAL_CREDENTIAL_2026-12-10.md`)

## Tesis

El glyph no crea un mercado nuevo — se monta sobre tres que ya existen:

| Mercado | Tamaño 2026 → 2032-34 | Fuente |
|---|---|---|
| Verifiable Credentials | ~$1.1-1.4B → $4.8-6.2B (CAGR ~24-27%) | Mordor Intelligence, Stratistics |
| Pagos/autorización agéntica (AP2, x402, MPP) | pre-revenue masivo, máxima atención VC | protocolos 2025-2026 |
| MFA/identity verification + QR payments LatAm | ~$20B+ (MFA); QR payments ya masivo (Pix, Mercado Pago QR) | mercado general |

Driver regulatorio clave: **eIDAS 2.0** exige wallets con presentación QR (Implementing Regulation EU 2026/1731); ISO/IEC 18013-5 (mDL) usa QR como bootstrap. Nadie tiene un formato visual denso propio.

## Vías de monetización

### Vía A — Verificación como servicio (B2B) · recomendada primero

Empresas emiten glifos (entradas, certificados, attestations agro/ESG/energy que ya existen); ByeBut cobra emisión + verify + registry.

- Modelo: tiers $49-499/mes + overage por verificación (comparable: Twilio Verify ~$0.05/verificación, Dock/cheqd enterprise $10-100K/año).
- Reusa infra existente: billing (apiKeys credits, planes), `GLYPH_TRUSTED_PUBKEYS` para emisores externos, `GET /:id` + `/verify` como API pública.
- Escenario: 500 clientes × $99/mes = ~$600K ARR; o 10M verificaciones × $0.005 = $50K/mes.
- **Riesgo**: bajo. Es SaaS normal sobre infra ya construida.

### Vía B — Licencia del protocolo/IP

Si el formato pega como estándar (o el competidor grande quiere interop), cobrar license.

- Requiere: patente/registro IP (hecho: registro #29) + spec pública estable + implementación referencia (hecha: este repo).
- Target: wallets, govtechs, procesadores, otros SaaS de credenciales.
- Escenario: $10-100K/año por license enterprise; valuación seed-A $5-25M si hay tracción de 3+ emisores externos.
- **Riesgo**: alto. Depende de adopción externa que hoy es cero.

### Vía C — Take rate en transacciones agénticas

Glyph como mandato de pago/autorización agéntico (compatible con AP2/x402 como settlement, ByeBut Chain como rail propio — no Mercado Pago).

- Modelo: bps por transacción autorizada por glyph (red de tarjetas cobra 5-30 bps; take rate de protocolo similar).
- Escenario: si la economía agéntica procesa $1B/año y capturás 0.1% = $1M ARR solo en take rate.
- **Riesgo**: muy alto / lejano. Necesita volumen de agentes pagando — hoy casi nulo. Es el upside, no el plan.

## Comparables de valuación

| Escenario | Valor estimado |
|---|---|
| Piso (feature interno + SaaS verificación) | $0.5-3M ARR en 3-5 años |
| Medio (protocolo licenciado) | $5-25M seed-A con tracción |
| Techo (estándar + take rate agéntico) | $50-500M pre-revenue en narrativa; solo si la economía agéntica explota |

**Traducción**: el código vale poco; el estándar vale mucho. Por eso el registro IP no es burocracia — es el activo.

## Hueco competitivo (verificado contra estado del arte)

- **ISO/IEC 18013-5 (mdoc/mDL)**: su QR es solo bootstrap de sesión (~cientos de bytes); la credencial viaja después por canal seguro y exige device del holder. No cubre: offline puro, portador sin smartphone, contextos de agentes, attestations de dominio.
- **eIDAS 2.0 / EUDI wallet**: atado a identidad de persona (PID/QEAA); sin formato para credenciales de agentes/tareas/dominio.
- **AP2/x402**: mandatos JSON-LD/ECDSA online, sin representación visual ni co-presencia física.
- **Dock/cheqd/SpruceID/didit**: usan JSON-LD/W3C VC pesados; ninguno tiene formato visual compacto multicapa con burn witness.

El Glyph ocupa: **credencial visual autocontenida, asincrónica, bearer con política de consumo (single-use/rotatoria/reusable), verificable offline, con prueba de co-presencia por cámara**. Complementario a mdoc (que es canal presencial), no competidor.

## Amenazas

- Google/Apple/Microsoft pueden meter "verifiable presentation" nativo en wallets con QR (ISO 18013-5 ya lo hace Apple/Google Wallet parcialmente). Defensa: formato más denso, offline-first, LatAm-first donde los gigantes van lento, y verticales que los estándares no cubren (agentes, agro/ESG attestations).
- Estándares abiertos (W3C VC) pueden absorber el concepto. Defensa: la patente + el burn witness + rotación por cadena cp como diferenciadores técnicos.

## Kill criteria

Si en 12 meses no hay **3+ emisores externos** usando el formato BYG1, es un feature, no un protocolo → pivotar a Vía A pura (SaaS interno).

## Recomendación

1. **Ahora**: Vía A como primera fuente de revenue realista — empaquetar `/issue` + `/verify` como API para verticales existentes (agro attestations, ESG certificates, event tickets).
2. **En paralelo**: mantener spec pública + implementación referencia para habilitar Vía B si aparece demanda.
3. **Upside**: diseñar `payment_auth` kind ya existe en el enum; cuando ByeBut Chain madure, Vía C se enchufa sin cambiar el formato.
