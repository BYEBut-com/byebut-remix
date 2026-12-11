# Custody Scan-Chain — Diseño del dominio logística (2026-12-10)

> Objetivo: convertir `/dashboard/logistics` de CRUD genérico (`vertical_hub_items`) en un **sistema de custodia por eventos de escaneo** — el loop del Correo Uruguayo como servicio licenciado para couriers, depósitos, aduanas y flotas. Cada escaneo es un evento inmutable, hash-chain, verificable públicamente, medido para billing y auto-reportado en CO2.
>
> **Principio rector**: nadie confía en el transportista — confía en la cadena de eventos. El PDF/guía es la vista; la cadena de custodia es la verdad.

## 1. Modelo de dominio (Supabase — migración nueva)

```sql
-- shipments: la pieza/envío tracked
create table shipments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  tracking_number text not null,
  kind text not null default 'package',        -- package|letter|pallet|document|vehicle
  description text,
  origin jsonb,                                 -- {name, address, geo}
  destination jsonb,
  mode text not null default 'road',            -- road|air|sea|rail|courier
  carrier_id uuid references carriers(id),
  status text not null default 'created',       -- state machine §2
  weight_kg numeric, volume_m3 numeric,
  declared_value numeric, currency text default 'UYU',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, tracking_number)
);

-- carriers: transportistas/depósitos/aduanas clientes
create table carriers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text not null,
  kind text not null default 'courier',         -- courier|postal|customs|warehouse|fleet
  api_key_id uuid,                              -- FK a api_keys (publicApi)
  config jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- custody_events: CADA escaneo/traspaso — corazón del sistema
create table custody_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references shipments(id) on delete cascade,
  seq int not null,                             -- secuencia por shipment (1,2,3...)
  event_type text not null,                     -- §3 catálogo
  actor_type text not null,                     -- device|user|api_key|webhook|system
  actor_id text not null,                       -- device_id | user_id | api_key_id
  location jsonb,                               -- {name, address, geo, zone}
  section text,                                 -- sección del Correo: reception|sorting|dispatch|customs|last_mile
  quantity numeric,                             -- unidades movidas (el "chequea cantidad" del Correo)
  condition text,                               -- ok|damaged|sealed|opened
  notes text,
  payload_hash text not null,                   -- sha256 del contenido canónico del evento
  prev_hash text,                               -- hash del evento anterior del shipment (chain por shipment)
  event_hash text not null,                     -- sha256(prev_hash + payload_hash + seq + ts)
  l1_anchor text,                               -- ref del anclaje blockchain (blockchain_l1)
  created_at timestamptz not null default now(),
  unique (shipment_id, seq)
);
create index on custody_events (shipment_id, seq);
create index on custody_events (event_hash);

-- scan_devices: lectores/handhelds registrados (reusa patrón devices)
-- → puede vivir en devices existentes con kind='scanner'; evaluar en implementación.

-- co2_legs: emisión calculada por tramo
create table co2_legs (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references shipments(id) on delete cascade,
  from_event_id uuid references custody_events(id),
  to_event_id uuid references custody_events(id),
  mode text not null,
  distance_km numeric not null,
  co2_kg numeric not null,
  factor_source text not null,                  -- versión de la tabla de factores
  created_at timestamptz not null default now()
);
```

## 2. State machine del shipment

```
created → accepted_origin → in_transit → hub_arrival → customs_hold? → out_for_delivery → delivered
                 │              │              │                                    │
                 └── exception ─┴── exception ──┴────────── exception ───────────────┘
exception → (resolución: returned|re_routed|delivered_tardío)
```

Reglas duras (validación server-side, no solo UI):
- `delivered` es terminal (salvo `returned`).
- No se puede `out_for_delivery` sin `hub_arrival` previo.
- `customs_hold` solo desde `in_transit`/`hub_arrival` con `section='customs'`.
- Todo evento debe tener `seq = max(seq)+1` del shipment — anti-replay.

## 3. Catálogo de `event_type` (el loop del Correo)

| event_type | section típica | Quién lo genera |
|---|---|---|
| `created` | — | emisor (POST /shipments) |
| `received` | reception | scanner/device al ingresar |
| `sorted` | sorting | scanner en cinta/clasificador |
| `dispatch_confirmed` | dispatch | escaneo de salida + cantidad |
| `linehaul_loaded` | transit | device en planta/vehículo |
| `hub_arrival` | hub | scanner recepción en hub |
| `customs_scan` | customs | aduana/declarante |
| `out_for_delivery` | last_mile | repartidor/device |
| `delivered` | last_mile | POD (firma/foto/OTP) |
| `exception` | cualquiera | cualquier actor con motivo |
| `custody_transfer` | cualquiera | traspaso explícito responsable→responsable |

## 4. Endpoints (`server/routes/custody.ts` — router nuevo)

```
POST   /api/v1/shipments                      crear envío (auth org)
GET    /api/v1/shipments/:id                  detalle + eventos (auth org)
GET    /api/v1/shipments/:id/events           timeline (auth org | api_key del carrier)
POST   /api/v1/shipments/:id/events           ingestar evento de escaneo  ★ corazón
POST   /api/v1/shipments/:id/custody-transfer traspaso de custodia formal
GET    /api/v1/track/:tracking_number         ★ PÚBLICO — timeline sin login (rate-limited)
GET    /api/v1/track/:tracking_number/verify  verifica event_hash + L1 anchor
POST   /api/v1/carriers                       alta de carrier
GET    /api/v1/carriers/:id/shipments         vista del carrier
```

**Autenticación del ingest**: triple vía — (a) `x-api-key` de `publicApi` para couriers integrados, (b) device token de `devices-unified`/`deviceAgent` para scanners handheld, (c) JWT de org para usuarios. El `actor_type`/`actor_id` queda registrado en cada evento — eso ES la custodia.

## 5. Pipeline de cada evento de escaneo (el "sello" por escaneo)

```
POST /events {event_type, location, quantity, condition, device_sig?}
  → valida state machine + seq
  → canonicaliza payload → payload_hash = sha256(canonical)
  → prev_hash = event_hash del seq-1 (o genesis del shipment)
  → event_hash = sha256(prev_hash ‖ payload_hash ‖ seq ‖ ts ‖ actor)
  → insert custody_events (chain por shipment, no global — cada envío es su propia cadena)
  → si event_type ∈ {delivered, customs_scan, dispute_relevant}: anclar en L1 vía blockchain_l1
  → metering: api_keys_usage_metering +1 evento (billing por uso real)
  → CO2: si el evento cierra un tramo (hub→hub, hub→delivery), calcular co2_leg
  → realtime: push por ws-server a suscriptores del tracking_number
  → anomalías: reglas §6 → Nervio/swarm alerta si corresponde
```

**Decisión de diseño — chain por shipment vs global**: chain por shipment (prev_hash dentro del envío). Escala mejor, verificación pública simple (`/track/:id/verify` recorre la cadena del envío), y el anclaje L1 periódico del head hash da timestamp externo sin anclar cada evento on-chain (costo).

## 6. Motor de anomalías (el "sistema engorroso" del Correo, pero automático)

| Regla | Detección |
|---|---|
| Salto de sección imposible | `reception` → `delivered` sin sorting/dispatch intermedios |
| Doble escaneo | mismo `event_type`+`section` en <N segundos del mismo actor |
| Tiempo inconsistente | tránsito imposible (distancia/tiempo < velocidad física) |
| Cantidad no cierra | Σ received ≠ Σ dispatched (faltante/sobrante) |
| Retroceso de estado | evento que viola la máquina de estados |
| Actor desconocido | device/api_key no enrolado o revocado |

Implementación: función pura `validate_event(shipment, events, new_event) -> Vec<Anomaly>` en `server/services/custodyRules.ts` — testeable, sin LLM. Las anomalías se guardan como `exception` events o en tabla `custody_flags` para revisión.

## 7. Piezas existentes que se enchufan (verificado en disco)

| Necesidad | Pieza | Dónde |
|---|---|---|
| Auth API de terceros + metering | `publicApi.ts` API keys, `api_keys_usage_metering` | `server/routes/publicApi.ts` |
| Devices/scanners handheld | `devices-unified.ts`, `deviceAgent.ts`, `deviceEnrollment.ts` | `server/routes/` |
| Hash chain genérico | `rust-shared-modules` hash_chain + provenance | crate compartido |
| Anclaje L1 + verify público | `api/blockchain_l1.rs`, `/verify/[kind]/[ref]` | rust-sidecar + landing |
| POD verificable | `verifiable_credentials.ts`, `zkp.ts`, schnorr | `server/routes/`, `lib/zkp/` |
| CO2 por org | `carbonOrg.ts`, `carbon_org_activities` | `server/routes/` |
| Tiempo real | `useRealtime.ts`, ws-server :8085 | frontend + ws |
| Webhooks entrantes de couriers | `webhooks.ts` HMAC | `server/routes/` |
| Agentes vigilando envíos | Nervio/swarm (anomalías, ETA, demoras) | rust-sidecar crates |
| ETA/costos | prediction sidecar :8087, dominio Transportation | `ForecastPanel` |
| Geocoding | `/api/v1/external/geocode` (Nominatim) | server |
| Emisiones | factores CO2 por modo → tabla `co2_factors` (nueva, sembrar con DEFRA/ICAO) | migración |

## 8. Frontend

- `/dashboard/logistics` → reemplaza CRUD por vista real: shipments table + timeline por envío + mapa (geo de eventos).
- `/track/[tracking_number]` → **página pública** (sin login): estado actual, timeline de eventos, botón "verificar autenticidad" → `/verify/custody/[event_hash]` muestra cadena + anchor L1.
- Panel carrier (si el carrier tiene api_key): sus shipments, sus escaneos, billing de eventos.

## 9. Fases de implementación

- **F1 — Dominio + ingest**: migración SQL, `custody.ts` router, state machine + seq, `POST /events` con chain, `/track/:id` público. ~endpoints 4-6.
- **F2 — Tracking público + verify**: página `/track/[id]`, verify de cadena, anclaje L1 de heads.
- **F3 — Inteligencia**: co2_legs + factores, anomaly rules → Nervio, ETA por prediction sidecar, POD con VC+ZKP.
- **F4 — Billing por uso**: packs por volumen de eventos, marketplace de carriers.

## 10. Relación con IP

- La **custody chain por shipment con seq + prev_hash + payload_hash** es el claim central — registrar con `patent-forge scan server/routes/custody.ts` cuando F1 esté en producción.
- PDF verificable = mismo pipeline: el PDF se genera, se hashea, el hash entra como `payload_hash` de un `document_issued` event → QR apunta a `/track` o `/verify`. **Un solo sistema sirve para logística Y para todos los verticales documentales** (seguros, escribanía, contaduría) — esa es la tesis del roadmap.
