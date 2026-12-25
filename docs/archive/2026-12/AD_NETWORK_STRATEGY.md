> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ByeBut Ad Network — Estrategia de red publicitaria soberana con medición verificada

> Fecha: 2026-11-24. Estado: estrategia + diseño. Complementa
> `docs/BEDS_OUTBOUND_PLAYBOOK.md` (GTM) y `docs/TV_ENGINE_STRATEGY.md`.
> Tesis central: **las marcas no compran espacio — compran métricas
> verificadas**. Nadie en el mundo prueba que un anuncio se mostró;
> nosotros podemos probarlo con la misma telemetría que prueba la energía.

## 1. La tesis en una frase

Google y Meta venden _targeting_ (a quién mostrarle). VIOOH/Hivestack venden
_inventario programático_ (qué pantalla). **Nadie vende proof-of-play
verificable**: la certeza criptográfica de que un anuncio específico
estuvo en pantalla X, durante Y segundos, en modo Z, con su huella de
energía y carbono adjunta. Eso es lo que una multinacional pagaría premium.

## 2. Por qué TODAS las marcas son el mercado (no solo casinos)

El usuario listó el universo correcto: Pantene, L'Oréal, J&J, Coca-Cola,
Pepsi, Nike, Puma, Reebok, VW, Chevrolet, Mercado Libre, Amazon, Google,
WhatsApp, Meta, YouTube, Supabase, Vercel, GitHub, Railway, Microsoft,
X, Instagram, Apple, HP, Nvidia — y cualquier marca que haga publicidad.

El insight: **el anunciante no necesita que su marca sea "eco" para
comprar esto**. Necesita _medición_. Tres argumentos que cierran con
cualquier CMO:

1. **"Por fin sé que mi anuncio se mostró"** — hoy el 30-50% del spend DOOH
   es fraudulento o no verificable (plays reportados por el CMS, no
   medidos). Proof-of-play criptográfico = el fin del fraude publicitario
   en pantallas físicas.
2. **"Mis métricas son auditables"** — cada campaña genera un reporte con
   hash SHA-256 anclado en nuestra L1: qué creativo, qué pantalla, qué
   duración, qué modo energético. El CMO lo presenta a su board como
   evidencia, no como estimación.
3. **"Mi campaña tiene huella de carbono reportada"** — bonus que ningún
   competidor ofrece: cada impresión viene con su kWh y CO₂e. Para
   marcas con compromisos ESG (todas las listadas tienen Science Based
   Targets o CSRD), el anuncio mismo es un activo de reporte.

## 3. Arquitectura del producto (todo existe o es extensión directa)

```
DEMAND SIDE (anunciantes)                    SUPPLY SIDE (pantallas)
┌─────────────────────────┐                 ┌──────────────────────────┐
│ Advertiser Dashboard     │                 │ devices_unified (TVs,    │
│ - Campaign brief         │   Ad Server     │  DOOH, kioscos, futuro)  │
│ - Creative upload        │ ──────────────► │  agentes BEDS reportan   │
│ - Targeting contextual   │  asignación +   │  qué se muestra + watts  │
│   (geo del device,       │  scheduling     │                          │
│    horario, vertical)    │                 │                          │
│ - Budget/pre-auth hold   │                 │                          │
└─────────────────────────┘                 └──────────────────────────┘
         │                                          │
         ▼                                          ▼
┌─────────────────────────┐                 ┌──────────────────────────┐
│ Verified Report          │◄────────────────│ smart_tv_sessions +      │
│ - impressions PROBADAS   │  proof-of-play │  dedup_key + hash L1     │
│ - watch-time real        │  (no estimado) │  anchor                  │
│ - energy/carbon per ad   │                 │                          │
│ - ESRS-ready export      │                 │                          │
└─────────────────────────┘                 └──────────────────────────┘
         │
         ▼
   Settlement: wallet L1 / stablecoin / invoice B2B
```

### Piezas que YA existen en el repo

| Componente                | Activo                                                                            |
| ------------------------- | --------------------------------------------------------------------------------- |
| Inventario                | `devices_unified` + smart_tv_devices view + fleet endpoint                        |
| Medición                  | `smart_tv_sessions` (dedup_key, watts, methodology)                               |
| Distribución de contenido | `smart_tv_commands` queue + `poll-commands` (el agente `/tv` ya ejecuta comandos) |
| Prueba criptográfica      | atestación SHA-256 + anclaje L1 (blockchain sidecar :8080)                        |
| Dinero                    | wallet + marketplace + CarbonCredits mint/transfer/retire                         |
| Creatividades             | media_generation (26 módulos) + video studio + brand engine                       |
| Métricas dashboard        | `/dashboard/tv-fleet` + org reporting + ESRS export                               |
| Orgánico                  | marketing.ts campaigns + publish-queue + connectors                               |

### Lo que hay que construir (en orden)

1. **`ad_campaigns` + `ad_creatives` tables** — brief, targeting
   contextual, budget, estado (draft→pending_approval→live→ended).
2. **Ad server mínimo**: `POST /api/v1/ads/campaigns` + scheduler que
   convierte campaña → comandos `show_ad` en `smart_tv_commands` de las
   pantallas targeteadas (reusa la cola existente — el agente `/tv` ya
   sabe ejecutar comandos; agregar tipo `show_ad` con payload {creative_id,
   duration_s, cta_url}).
3. **Proof-of-play**: cuando el agente reporta `session` con el ad
   activo, registrar `ad_impressions` {campaign_id, device_id, started_at,
   ended_at, dedup_key} → hash → anclaje L1. Esto ES la métrica vendida.
4. **Advertiser dashboard** `/dashboard/ads`: crear campaña, subir
   creativo (imagen/video vía media_generation), ver report en tiempo
   real, descargar reporte verificado.
5. **Publisher side** (dueños de pantalla): ya tienen fleet dashboard —
   agregar "tus ingresos por ads" cuando el modelo de revenue share
   esté definido.

## 4. Modelos de revenue (todas las vías)

| Modelo                 | Cómo funciona                                                                     | Referencia de mercado                                    |
| ---------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------- |
| CPM verificado         | $X por mil impresiones PROBADAS (más caro que DOOH normal porque es evidencia)    | DOOH programático $5-15 CPM; verificado puede ser $15-40 |
| Flat por pantalla-hora | El casino vende su horario premium directo                                        | Espectáculos/pantallas premium                           |
| Revenue share          | 70/30 anunciante/plataforma, o 50/50 con dueño de pantalla                        | Marketplaces estándar                                    |
| SaaS medición          | Las marcas pagan por el REPORT, no solo por el espacio ("attention intelligence") | Nielsen/DoubleVerify cobran por medición                 |
| Tokenizado (Fase 3)    | Impression credits en L1, settlement en crypto                                    | Nadie lo hace en DOOH                                    |

**La jugada de pricing**: no competir por precio con VIOOH — competir por
_certeza_. "El CPM más caro del mercado es el que viene con prueba
criptográfica" — las marcas pagan premium por eliminar el fraude y por el
reporte ESG adjunto.

## 4.5 Diferenciador triple (lo que ningún competidor puede igualar)

Un anuncio en una pantalla BEDS reporta TRES cosas a la vez:

1. **Que se mostró** (proof-of-play criptográfico — ya explicado).
2. **Cuánta energía consumió y cuántas emisiones evitó** (BEDS — el
   anuncio corre en eco-mode y reporta su propia huella; para marcas con
   Science Based Targets esto es un anexo ESG del creativo).
3. **En qué contexto físico** (ubicación del device, horario, vertical —
   contextual sin tracking personal, GDPR/COPPA-friendly por diseño).

Ningún ad network del mundo une las tres. Google no tiene pantallas
físicas; VIOOH no tiene MRV criptográfico; los carbon APIs no tienen
inventario publicitario.

## 5. Go-to-market por fases

**Fase A — Inventario cautivo (meses 1-6)**: las pantallas de nuestros
pilotos BEDS (casinos, hoteles, DOOH) son el supply inicial. No necesitamos
convencer a nadie de instalar nada — ya está. Campañas semilla: las
propias marcas del ecosistema + early adopters que ya confían en la
evidencia.

**Fase B — Anunciantes self-serve (meses 6-12)**: dashboard de campañas,
creativos auto-generados (media_generation), reporte verificado
exportable. Pitch a agencias de medios y a los departamentos de marketing
de las marcas listadas — el primer target no es Coca-Cola enterprise
(ciclo de venta largo) sino las **agencias locales** que manejan pymes y
que hoy no tienen acceso a inventario DOOH medido.

**Fase C — Red abierta (año 2+)**: cualquier dueño de pantalla se registra
(device agent), cualquier marca compra. La L1 tokeniza la atención.

## 6. Riesgos honestos

- **Cold start**: sin inventario no hay demanda. Mitigación: empezar con
  las pantallas que YA están en la red BEDS (no hay que convencer a
  nadie).
- **Scale del inventario**: miles de pantallas ≠ billones de impresiones
  digitales. El mercado DOOH global es ~$10B — es un negocio real pero no
  un Google. El upside está en la CAPA DE MEDICIÓN licensable a otros
  networks ("audita tu inventario DOOH con nuestro proof-of-play").
- **Legal/publicidad**: cada jurisdicción regula ads ( España CNMC,
  Uruguay URSEC/DGPC, Brasil CONAR). El contenido necesita aprobación —
  el `pending_approval` state del campaign es legalmente necesario.
- **Privacidad**: no hacer profiling personal — la defensa ES el
  contextual físico. No tentar replicar el modelo de surveillance de
  Meta: ese modelo es regulatoriamente tóxico y no es nuestro foso.
- **Fraude inverso**: si el proof-of-play es muy bueno, los competidores
  lo copian. Defensa: la red + la L1 + el dataset de dispositivos es el
  foso, no el protocolo solo (mismo argumento que BEDS).

## 7. IP y naming

- El mecanismo "proof-of-play criptográfico sobre device fabric con
  doble reporte energía+atención" es materia de IP nueva — registrar como
  extensión de BEDS o IP-V4-233 cuando haya código.
- Naming provisional: "**ByeBut Verified Attention Network (BVAN)**" o
  "**Attention Layer**". El estándar BEDS ya es la capa de medición —
  la red es el marketplace encima.

## 8. Primer build concreto (checklist)

1. `ad_campaigns`/`ad_creatives`/`ad_impressions` migrations.
2. `show_ad` command type en el agente `/tv` (payload creative).
3. `POST /api/v1/ads/campaigns` + scheduler → smart_tv_commands.
4. `ad_impressions` capture en recordTvSession + hash + L1 anchor.
5. `/dashboard/ads` advertiser dashboard (crear, monitorear, reporte).
6. Landing `/ads` para anunciantes ("La única publicidad con prueba
   criptográfica").
7. Pilot campaign: una marca del ecosistema BEDS en las pantallas del
   primer casino piloto — el caso de éxito que vende la red.
