/**
 * Bridge-side harness guard.
 * El frontend no habla con el sidecar. Node es el único que conoce RUST_SIDECAR_URL.
 * Este guard evita que el bridge despache un comando "a mano" sin correlation_id
 * ni respetar AutonomyLevel.
 */

export type AutonomyLevel = 'off' | 'shadow' | 'assisted' | 'full';
export type Gate = 'observe' | 'record_only' | 'needs_approval' | 'execute' | 'block';

export interface BridgeCommand {
  deviceId: string;
  tenantId: string;
  action: string;
  correlationId: string;
  autonomy: AutonomyLevel;
}

export interface BridgeDecision {
  allowProxy: boolean;
  gate: Gate;
  why: string;
}

const ACTIONS = new Set(['pause', 'resume', 'set_curfew', 'unlock', 'clear_all']);

export function beforeProxy(cmd: BridgeCommand): BridgeDecision {
  if (!cmd.correlationId) {
    return { allowProxy: false, gate: 'block', why: 'missing correlationId' };
  }
  if (!ACTIONS.has(cmd.action)) {
    return { allowProxy: false, gate: 'block', why: `scope: ${cmd.action}` };
  }
  switch (cmd.autonomy) {
    case 'off':
      return { allowProxy: true, gate: 'observe', why: 'autonomy=off' };
    case 'shadow':
      return { allowProxy: true, gate: 'record_only', why: 'autonomy=shadow' };
    case 'assisted':
      return { allowProxy: true, gate: 'needs_approval', why: 'autonomy=assisted' };
    case 'full':
      return { allowProxy: true, gate: 'execute', why: 'autonomy=full' };
    default:
      return { allowProxy: false, gate: 'block', why: 'unknown autonomy' };
  }
}
