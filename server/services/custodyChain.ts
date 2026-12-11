/**
 * Custody Scan-Chain — núcleo criptográfico y de dominio.
 *
 * Diseño: docs/CUSTODY_SCAN_CHAIN_DESIGN.md
 *
 * Módulo PURO (sin dependencias de Express/Supabase) para que la máquina de
 * estados, el hashing de la cadena y las reglas de anomalía sean testeables
 * aislados. El router (`server/routes/custody.ts`) solo hace I/O.
 *
 * Cadena POR SHIPMENT: cada evento encadena con el event_hash del anterior.
 *   payload_hash = sha256(canonical(event fields))
 *   event_hash   = sha256(prev_hash ‖ payload_hash ‖ seq ‖ iso_ts ‖ actor)
 * Genesis: prev_hash = sha256("GENESIS" ‖ shipment_id ‖ tracking_number)
 */

import { createHash } from 'crypto';

// ─── Tipos ──────────────────────────────────────────────────────────────────

export const EVENT_TYPES = [
  'created',
  'received',
  'sorted',
  'dispatch_confirmed',
  'linehaul_loaded',
  'hub_arrival',
  'customs_scan',
  'out_for_delivery',
  'delivered',
  'exception',
  'custody_transfer',
  'returned',
] as const;
export type CustodyEventType = (typeof EVENT_TYPES)[number];

export const SECTIONS = [
  'reception',
  'sorting',
  'dispatch',
  'transit',
  'hub',
  'customs',
  'last_mile',
] as const;
export type CustodySection = (typeof SECTIONS)[number];

export const SHIPMENT_STATUSES = [
  'created',
  'accepted_origin',
  'in_transit',
  'customs_hold',
  'out_for_delivery',
  'delivered',
  'returned',
  'exception',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export interface CustodyEventInput {
  event_type: CustodyEventType;
  actor_type: 'device' | 'user' | 'api_key' | 'webhook' | 'system';
  actor_id: string;
  location?: Record<string, unknown> | null;
  section?: CustodySection | null;
  quantity?: number | null;
  condition?: string | null;
  notes?: string | null;
  occurred_at?: string; // ISO — si falta, el server usa now()
}

export interface ChainEvent {
  seq: number;
  event_type: string;
  section: string | null;
  actor_type: string;
  actor_id: string;
  payload_hash: string;
  prev_hash: string | null;
  event_hash: string;
  created_at: string;
  quantity?: number | null;
}

// ─── Hashing ────────────────────────────────────────────────────────────────

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** JSON canónico: keys ordenadas recursivamente, sin undefined. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

function sortKeysDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeysDeep);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      const val = (v as Record<string, unknown>)[k];
      if (val !== undefined) out[k] = sortKeysDeep(val);
    }
    return out;
  }
  return v;
}

/** Hash del contenido canónico del evento (todo menos los hashes mismos). */
export function computePayloadHash(
  shipmentId: string,
  input: CustodyEventInput,
  occurredAt: string
): string {
  const canonical = canonicalJson({
    shipment_id: shipmentId,
    event_type: input.event_type,
    actor_type: input.actor_type,
    actor_id: input.actor_id,
    location: input.location ?? null,
    section: input.section ?? null,
    quantity: input.quantity ?? null,
    condition: input.condition ?? null,
    notes: input.notes ?? null,
    occurred_at: occurredAt,
  });
  return sha256Hex(canonical);
}

/** Genesis hash de un shipment (prev_hash del evento seq=1). */
export function genesisHash(shipmentId: string, trackingNumber: string): string {
  return sha256Hex(`GENESIS|${shipmentId}|${trackingNumber}`);
}

/** event_hash = sha256(prev_hash ‖ payload_hash ‖ seq ‖ ts ‖ actor). */
export function computeEventHash(
  prevHash: string,
  payloadHash: string,
  seq: number,
  occurredAt: string,
  actorId: string
): string {
  return sha256Hex(`${prevHash}|${payloadHash}|${seq}|${occurredAt}|${actorId}`);
}

/** Construye el evento completo listo para persistir. */
export function buildChainEvent(
  shipment: { id: string; tracking_number: string },
  prevEvent: ChainEvent | null,
  input: CustodyEventInput,
  occurredAt: string
): {
  seq: number;
  payload_hash: string;
  prev_hash: string;
  event_hash: string;
  occurred_at: string;
} {
  const seq = (prevEvent?.seq ?? 0) + 1;
  const prevHash = prevEvent?.event_hash ?? genesisHash(shipment.id, shipment.tracking_number);
  const payloadHash = computePayloadHash(shipment.id, input, occurredAt);
  const eventHash = computeEventHash(prevHash, payloadHash, seq, occurredAt, input.actor_id);
  return {
    seq,
    payload_hash: payloadHash,
    prev_hash: prevHash,
    event_hash: eventHash,
    occurred_at: occurredAt,
  };
}

// ─── State machine ──────────────────────────────────────────────────────────

/**
 * Transiciones válidas de status del shipment.
 * `exception` es un estado paraguas: cualquier status puede entrar, y desde
 * exception solo se puede salir a delivered/returned/in_transit.
 */
const STATUS_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  created: ['accepted_origin', 'in_transit', 'exception'],
  accepted_origin: ['in_transit', 'out_for_delivery', 'delivered', 'returned', 'exception'],
  in_transit: ['customs_hold', 'out_for_delivery', 'delivered', 'exception'],
  customs_hold: ['in_transit', 'out_for_delivery', 'exception'],
  out_for_delivery: ['delivered', 'returned', 'exception'],
  delivered: ['returned'], // solo devolución post-entrega
  returned: [],
  exception: ['in_transit', 'out_for_delivery', 'delivered', 'returned', 'accepted_origin'],
};

/** Sección mínima requerida antes de poder declarar `out_for_delivery`. */
const REQUIRED_SECTIONS_BEFORE_OUT = new Set(['hub', 'sorting', 'dispatch']);

export interface StateCheck {
  ok: boolean;
  newStatus: ShipmentStatus;
  errors: string[];
}

/**
 * Valida si un evento puede aceptarse dado el status actual y el historial.
 * `events` = eventos previos del shipment (para reglas de sección/orden).
 */
export function checkEventTransition(
  currentStatus: ShipmentStatus,
  input: CustodyEventInput,
  priorEvents: ChainEvent[]
): StateCheck {
  const errors: string[] = [];
  const et = input.event_type;

  // Mapeo event_type → status resultante
  let newStatus: ShipmentStatus = currentStatus;
  switch (et) {
    case 'created':
      newStatus = 'created';
      break;
    case 'received':
      newStatus = currentStatus === 'created' ? 'accepted_origin' : currentStatus;
      break;
    case 'sorted':
    case 'dispatch_confirmed':
    case 'linehaul_loaded':
      newStatus = currentStatus === 'created' ? 'accepted_origin' : 'in_transit';
      break;
    case 'hub_arrival':
      newStatus = 'in_transit';
      break;
    case 'customs_scan':
      newStatus = 'customs_hold';
      break;
    case 'out_for_delivery':
      newStatus = 'out_for_delivery';
      break;
    case 'delivered':
      newStatus = 'delivered';
      break;
    case 'returned':
      newStatus = 'returned';
      break;
    case 'custody_transfer':
    case 'exception':
      newStatus = et === 'exception' ? 'exception' : currentStatus;
      break;
  }

  // Reglas duras
  if (currentStatus === 'delivered' && newStatus !== 'returned') {
    errors.push('shipment_ya_entregado');
  }
  if (currentStatus === 'returned') {
    errors.push('shipment_devuelto_es_terminal');
  }
  if (et === 'delivered' && currentStatus === 'created') {
    errors.push('no_se_puede_entregar_sin_recepcion_previa');
  }
  if (et === 'out_for_delivery') {
    // Exige evidencia de clasificación/despacho previa
    const hasSection = priorEvents.some(
      (e) => e.section && REQUIRED_SECTIONS_BEFORE_OUT.has(e.section)
    );
    const hasDispatch = priorEvents.some(
      (e) => e.event_type === 'dispatch_confirmed' || e.event_type === 'hub_arrival'
    );
    if (!hasSection && !hasDispatch) {
      errors.push('out_for_delivery_requiere_clasificacion_o_hub_previo');
    }
  }
  if (et === 'customs_scan' && currentStatus === 'created') {
    errors.push('customs_requiere_transito_previo');
  }
  // Salto de sección imposible: delivered sin NINGÚN evento intermedio de tránsito
  if (et === 'delivered' && priorEvents.length === 0) {
    errors.push('delivered_sin_historial');
  }

  // Transición de status inválida — `exception` es paraguas: entra desde
  // cualquier estado sin restricción.
  if (errors.length === 0 && newStatus !== currentStatus && (et as string) !== 'exception') {
    const allowed = STATUS_TRANSITIONS[currentStatus] ?? [];
    if (!allowed.includes(newStatus)) {
      errors.push(`transicion_invalida:${currentStatus}->${newStatus}`);
    }
  }

  return { ok: errors.length === 0, newStatus, errors };
}

// ─── Anomalías ──────────────────────────────────────────────────────────────

export type AnomalySeverity = 'info' | 'warn' | 'crit';

export interface Anomaly {
  rule: string;
  severity: AnomalySeverity;
  detail: Record<string, unknown>;
}

const DOUBLE_SCAN_WINDOW_MS = 30_000;
/**
 * Detecta anomalías comparando el nuevo evento contra el historial.
 * No bloquea el evento — genera flags para revisión (el evento queda en la
 * cadena igual: la cadena es testigo, no juez).
 */
export function detectAnomalies(
  shipment: { mode?: string | null },
  input: CustodyEventInput,
  priorEvents: ChainEvent[],
  occurredAt: string
): Anomaly[] {
  const anomalies: Anomaly[] = [];
  const et = input.event_type;

  // 1. Doble escaneo: mismo tipo+sección del mismo actor en <30s
  const last = priorEvents.at(-1);
  if (last) {
    const lastTs = new Date(last.created_at).getTime();
    const newTs = new Date(occurredAt).getTime();
    if (
      Number.isFinite(lastTs) &&
      Number.isFinite(newTs) &&
      Math.abs(newTs - lastTs) < DOUBLE_SCAN_WINDOW_MS &&
      last.actor_id === input.actor_id &&
      last.event_type === et &&
      (last.section ?? null) === (input.section ?? null)
    ) {
      anomalies.push({
        rule: 'double_scan',
        severity: 'warn',
        detail: { window_ms: DOUBLE_SCAN_WINDOW_MS, actor_id: input.actor_id },
      });
    }
  }

  // NOTA teleport (F3): la velocidad implícita requiere geo histórico por
  // evento — ChainEvent no lo carga para mantener la verificación barata.
  // MAX_SPEED_KMH queda disponible para la variante con rows completas.

  // 3. Cantidad: received vs dispatched no cierra (solo informativo, requiere quantities)
  const receivedQty = priorEvents
    .filter((e) => e.event_type === 'received')
    .reduce((acc, e) => acc + (e.quantity ?? 0), 0);
  const dispatchedQty = priorEvents
    .filter((e) => e.event_type === 'dispatch_confirmed')
    .reduce((acc, e) => acc + (e.quantity ?? 0), 0);
  if (et === 'delivered' && receivedQty > 0 && dispatchedQty > 0 && receivedQty !== dispatchedQty) {
    anomalies.push({
      rule: 'quantity_mismatch',
      severity: 'warn',
      detail: { received: receivedQty, dispatched: dispatchedQty },
    });
  }

  // 4. Salto de sección: delivered sin pasar por last_mile/transit
  if (et === 'delivered' && priorEvents.length > 0) {
    const sections = new Set(priorEvents.map((e) => e.section).filter(Boolean));
    const hasTransitEvidence =
      sections.has('transit') ||
      sections.has('hub') ||
      sections.has('last_mile') ||
      priorEvents.some(
        (e) => e.event_type === 'out_for_delivery' || e.event_type === 'linehaul_loaded'
      );
    if (!hasTransitEvidence) {
      anomalies.push({
        rule: 'section_jump',
        severity: 'crit',
        detail: { prior_sections: [...sections] },
      });
    }
  }

  // 5. customs_scan sin section='customs' declarado
  if (et === 'customs_scan' && input.section && input.section !== 'customs') {
    anomalies.push({
      rule: 'customs_section_mismatch',
      severity: 'info',
      detail: { declared_section: input.section },
    });
  }

  return anomalies;
}

// ─── Verificación de cadena (público) ───────────────────────────────────────

export interface VerifyResult {
  valid: boolean;
  checked: number;
  broken_at_seq: number | null;
  errors: string[];
}

/**
 * Re-verifica una cadena completa de eventos (para /track/:id/verify).
 * `events` debe venir ordenado por seq asc.
 *
 * Verificación REAL: recomputa payload_hash desde los campos almacenados
 * (event_type, actor, location, section, quantity, condition, notes,
 * occurred_at) y luego event_hash — cualquier alteración de contenido rompe
 * la cadena aunque el atacante no toque los hashes.
 */
export function verifyChain(
  shipment: { id: string; tracking_number: string },
  events: Array<{
    seq: number;
    event_type: string;
    actor_type: string;
    actor_id: string;
    location: unknown;
    section: string | null;
    quantity: number | null;
    condition: string | null;
    notes: string | null;
    occurred_at: string;
    payload_hash: string;
    prev_hash: string | null;
    event_hash: string;
  }>
): VerifyResult {
  const errors: string[] = [];
  let expectedPrev = genesisHash(shipment.id, shipment.tracking_number);

  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e) break;
    const expectedSeq = i + 1;
    if (e.seq !== expectedSeq) {
      errors.push(`seq_roto_en_${e.seq}_esperaba_${expectedSeq}`);
      return { valid: false, checked: i, broken_at_seq: e.seq, errors };
    }
    const expectedPrevHash = i === 0 ? expectedPrev : events[i - 1]!.event_hash;
    if ((e.prev_hash ?? null) !== expectedPrevHash && !(i === 0 && e.prev_hash === expectedPrev)) {
      errors.push(`prev_hash_roto_en_seq_${e.seq}`);
      return { valid: false, checked: i, broken_at_seq: e.seq, errors };
    }

    // Normalizar timestamp: PostgREST devuelve timestamptz como "+00:00" pero
    // el hash se computó con toISOString() ("Z") — sin esto todo verifica mal.
    const occurredIso = new Date(e.occurred_at).toISOString();

    // 1) Recomputar payload_hash desde el contenido almacenado
    const recomputedPayload = computePayloadHash(
      shipment.id,
      {
        event_type: e.event_type as CustodyEventType,
        actor_type: e.actor_type as CustodyEventInput['actor_type'],
        actor_id: e.actor_id,
        location: (e.location as Record<string, unknown>) ?? null,
        section: (e.section as CustodyEventInput['section']) ?? null,
        quantity: e.quantity,
        condition: e.condition,
        notes: e.notes,
      },
      occurredIso
    );
    if (recomputedPayload !== e.payload_hash) {
      errors.push(`payload_hash_roto_en_seq_${e.seq}`);
      return { valid: false, checked: i, broken_at_seq: e.seq, errors };
    }

    // 2) Recomputar event_hash encadenado
    const recomputed = computeEventHash(
      e.prev_hash ?? expectedPrev,
      e.payload_hash,
      e.seq,
      occurredIso,
      e.actor_id
    );
    if (recomputed !== e.event_hash) {
      errors.push(`event_hash_roto_en_seq_${e.seq}`);
      return { valid: false, checked: i, broken_at_seq: e.seq, errors };
    }
    expectedPrev = e.event_hash;
  }
  return { valid: errors.length === 0, checked: events.length, broken_at_seq: null, errors };
}
