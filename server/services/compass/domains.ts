/**
 * Compass Domains — el compás multi-dominio.
 *
 * El Compass v1 medía salud del SISTEMA (los 4 campos). Esta capa
 * extiende la misma filosofía a los DOMINIOS del portfolio: cada
 * vertical de ByeBut tiene un "pulso" derivado del estado real de su
 * backing service — sin probes extra (reusa snap.services + infra).
 *
 * Honestidad: por ahora el pulso mide la salud del backing
 * (sidecar/Express/Supabase), NO métricas de uso por vertical
 * (esos necesitan instrumentación por dominio — roadmap). El `note`
 * lo declara explícitamente.
 */

import type { CompassDomain, NetworkSnapshot, ProbeStatus } from './types.js';

interface DomainSpec {
  id: string;
  label: string;
  /** Servicios que respaldan el dominio (nombres en snap.services). */
  backing_services: string[];
  /** Infra adicional requerida (nombres en snap.infra). */
  backing_infra?: string[];
  note: string;
}

const DOMAINS: DomainSpec[] = [
  {
    id: 'ai-swarm',
    label: 'Swarm de agentes (dev)',
    backing_services: ['rust-autonomous-sidecar', 'rust-llm-sidecar'],
    note: 'Motor del propio Compass — siempre debería estar activo.',
  },
  {
    id: 'video-studio',
    label: 'Video Studio / Media',
    backing_services: ['rust-media-sidecar'],
    note: 'Generación de imagen/video (BSRE). Dormible por governor.',
  },
  {
    id: 'casino-gaming',
    label: 'Casino / Gaming',
    backing_services: ['rust-game-dev-sidecar'],
    note: 'Motor de juegos play-money (RNG provably-fair).',
  },
  {
    id: 'carbon-esg',
    label: 'Carbon / ESG',
    backing_services: ['rust-sidecar-core'],
    note: 'CO2 tracker + ESG reporting (superpoderes en :8091).',
  },
  {
    id: 'web3-blockchain',
    label: 'Web3 / Blockchain',
    backing_services: ['byebut-sidecar'],
    note: 'L1 blockchain + UDLP (:8080).',
  },
  {
    id: 'product-verticals',
    label: 'Verticales de producto (families, school, enterprise…)',
    backing_services: ['express', 'landing-next'],
    backing_infra: ['supabase'],
    note: 'Salud del edge compartido; métricas de uso por vertical pendientes de instrumentación.',
  },
];

function statusFromServices(
  snap: NetworkSnapshot,
  names: string[]
): { status: ProbeStatus; detail: string } {
  const svcs = names
    .map((n) => snap.services.find((s) => s.service === n))
    .filter((s): s is NonNullable<typeof s> => !!s);
  if (svcs.length === 0) return { status: 'unknown', detail: 'sin backing conocido' };

  const down = svcs.filter((s) => s.state === 'down');
  const asleep = svcs.filter((s) => s.state === 'asleep');
  const degraded = svcs.filter(
    (s) => s.state === 'standby' || s.state === 'waking' || s.healthy === false
  );

  if (down.length === svcs.length) {
    return { status: 'down', detail: down.map((s) => s.service).join(', ') };
  }
  if (asleep.length === svcs.length) {
    return { status: 'asleep', detail: `dormido: ${asleep.map((s) => s.service).join(', ')}` };
  }
  if (down.length > 0 || degraded.length > 0 || asleep.length > 0) {
    const parts = [
      ...(down.length ? [`down: ${down.map((s) => s.service).join(',')}`] : []),
      ...(asleep.length ? [`asleep: ${asleep.map((s) => s.service).join(',')}`] : []),
      ...(degraded.length ? [`degraded: ${degraded.map((s) => s.service).join(',')}`] : []),
    ];
    return { status: 'degraded', detail: parts.join(' · ') };
  }
  return { status: 'ok', detail: svcs.map((s) => s.service).join(', ') };
}

function infraStatus(snap: NetworkSnapshot, name: string): ProbeStatus | null {
  const n = snap.infra.find((i) => i.name === name);
  return n ? n.status : null;
}

export function collectDomains(snap: NetworkSnapshot): CompassDomain[] {
  return DOMAINS.map((d) => {
    const svc = statusFromServices(snap, d.backing_services);
    let status = svc.status;
    const infraNotes: string[] = [];

    for (const inf of d.backing_infra ?? []) {
      const st = infraStatus(snap, inf);
      if (st === 'down') {
        status = status === 'ok' ? 'degraded' : status;
        infraNotes.push(`${inf}=down`);
      } else if (st === 'degraded' || st === 'unknown') {
        infraNotes.push(`${inf}=${st}`);
      }
    }

    return {
      id: d.id,
      label: d.label,
      status,
      backing: [...d.backing_services, ...(d.backing_infra ?? [])].join(' + '),
      detail: [svc.detail, ...infraNotes].filter(Boolean).join(' · '),
      note: d.note,
    } satisfies CompassDomain;
  });
}
