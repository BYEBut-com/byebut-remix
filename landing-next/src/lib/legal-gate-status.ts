/**
 * Legal gate status — espejo de `.harness/legal-gate.json` (fuente de verdad).
 *
 * Regla (docs/LEGAL_GATE.md): una vertical con status `pending` NO puede
 * venderse como producto terminado — el copy público muestra aviso de
 * "acceso anticipado / en evaluación regulatoria" hasta que legal:check
 * la marque `covered` o `partial` con plan.
 *
 * Este archivo es el puente estático hacia el bundle de Next.js (el JSON
 * de .harness no se puede importar desde el cliente). Si cambiás
 * legal-gate.json, actualizá este set — `npm run docs:verify` no lo
 * cubre, revisar a mano.
 */

/** Verticales con status `pending` en .harness/legal-gate.json (2026-12-25). */
const PENDING_VERTICALS = new Set([
  'casino',
  'eco-timing',
  'energy',
  'esg-certificates',
  'fintech',
  'government',
  'healthcare',
  'nft',
  'tv-fleet',
  'wallet',
  'zkp',
]);

/**
 * Aliases: nombres de segmento/ruta públicos → id de vertical del gate.
 * - `games` y el segmento `casino` de landings mapean al vertical casino.
 * - `web3` es marketing cripto (wallet/zkp/nft están pending).
 * - `tv` (PWA pairing) y `energy-discovery` pertenecen a energy/tv-fleet.
 */
const ALIASES: Record<string, string> = {
  games: 'casino',
  casino: 'casino',
  web3: 'wallet',
  tv: 'tv-fleet',
  'energy-discovery': 'energy',
};

export type LegalGateStatus = 'pending' | 'clear';

/**
 * Devuelve 'pending' si la vertical/segmento tiene riesgos regulatorios
 * sin evaluación legal; 'clear' en caso contrario (partial/covered/exempt
 * son publicables según docs/LEGAL_GATE.md).
 */
export function legalGateStatus(vertical?: string | null): LegalGateStatus {
  if (!vertical) return 'clear';
  const id = ALIASES[vertical] ?? vertical;
  return PENDING_VERTICALS.has(id) ? 'pending' : 'clear';
}
