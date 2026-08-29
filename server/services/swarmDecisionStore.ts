/**
 * In-memory Swarm decision store (per tenant).
 * Merges with Rust sidecar decisions so the family dashboard
 * always has honest data even when the sidecar is offline.
 */

export interface StoredSwarmDecision {
  decision_id: string;
  tenant_id: string;
  agent_role: string;
  action_proposed: string;
  rationale: string;
  confidence: number;
  explanation?: {
    summary: string;
    reasoning_steps: string[];
    threshold_used: number;
    threshold_source: string;
    autonomy_mode: string;
    requires_approval: boolean;
  } | undefined;
  autonomy_level: string;
  was_executed: boolean;
  pending_approval: boolean;
  requires_user_approval: boolean;
  approved: boolean;
  created_at_ms: number;
}

const store = new Map<string, StoredSwarmDecision[]>();
const MAX_DECISIONS_PER_TENANT = 50;

function normalizeDecision(raw: Record<string, unknown>, tenantId: string): StoredSwarmDecision | null {
  const decisionId = raw['decision_id'] as string | undefined;
  if (!decisionId) return null;

  const explanation = raw['explanation'] as Record<string, unknown> | undefined;
  const decision: StoredSwarmDecision = {
    decision_id: decisionId,
    tenant_id: (raw['tenant_id'] as string) || tenantId,
    agent_role: String(raw['agent_role'] || 'CurfewAgent'),
    action_proposed: String(raw['action_proposed'] || ''),
    rationale: String(raw['rationale'] || ''),
    confidence: Number(raw['confidence'] ?? 0.9),
    autonomy_level: String(raw['autonomy_level'] || 'shadow'),
    was_executed: Boolean(raw['was_executed']),
    pending_approval: Boolean(raw['pending_approval']),
    requires_user_approval: Boolean(raw['requires_user_approval']),
    approved: Boolean(raw['approved']),
    created_at_ms: Number(raw['created_at_ms'] || Date.now()),
  };

  if (explanation) {
    decision.explanation = {
      summary: String(explanation['summary'] || ''),
      reasoning_steps: Array.isArray(explanation['reasoning_steps'])
        ? explanation['reasoning_steps'].map(String)
        : [],
      threshold_used: Number(explanation['threshold_used'] ?? 1),
      threshold_source: String(explanation['threshold_source'] || 'policy'),
      autonomy_mode: String(explanation['autonomy_mode'] || raw['autonomy_level'] || 'shadow'),
      requires_approval: Boolean(explanation['requires_approval']),
    };
  }

  return decision;
}

export function appendDecisions(tenantId: string, decisions: unknown[]): StoredSwarmDecision[] {
  const normalized = decisions
    .map(d => normalizeDecision(d as Record<string, unknown>, tenantId))
    .filter((d): d is StoredSwarmDecision => d !== null);

  if (normalized.length === 0) return [];

  const existing = store.get(tenantId) || [];
  const byId = new Map(existing.map(d => [d.decision_id, d]));

  for (const decision of normalized) {
    const existingDecision = byId.get(decision.decision_id);
    
    // Check if this is a newly executed LOCK_DEVICE decision
    const isNewlyExecutedLock = 
      isLockDeviceDecision(decision) && 
      decision.was_executed && 
      (!existingDecision || !existingDecision.was_executed);

    // Check if this is a newly executed RESUME decision
    const isNewlyExecutedResume = 
      isResumeDeviceDecision(decision) && 
      decision.was_executed && 
      (!existingDecision || !existingDecision.was_executed);

    byId.set(decision.decision_id, decision);

    // If this is a newly executed LOCK_DEVICE decision, invalidate the token
    if (isNewlyExecutedLock) {
      const deviceId = extractDeviceIdFromDecision(decision);
      if (deviceId) {
        // Fire and forget - don't block the append operation
        onLockDeviceDecisionExecuted(tenantId, deviceId).catch(err => {
          console.error(`[SwarmDecisionStore] Failed to invalidate token on append:`, err);
        });
      }
    }

    // If this is a newly executed RESUME decision, issue a new token
    if (isNewlyExecutedResume) {
      const deviceId = extractDeviceIdFromDecision(decision);
      if (deviceId) {
        // Fire and forget - don't block the append operation
        onResumeDeviceDecisionExecuted(tenantId, deviceId).catch(err => {
          console.error(`[SwarmDecisionStore] Failed to issue token on resume:`, err);
        });
      }
    }
  }

  const merged = Array.from(byId.values())
    .sort((a, b) => b.created_at_ms - a.created_at_ms)
    .slice(0, MAX_DECISIONS_PER_TENANT);

  store.set(tenantId, merged);
  return normalized;
}

export function getDecisions(tenantId: string): StoredSwarmDecision[] {
  return store.get(tenantId) || [];
}

export function approveDecision(tenantId: string, decisionId: string): StoredSwarmDecision | null {
  const decisions = store.get(tenantId);
  if (!decisions) return null;

  const idx = decisions.findIndex(d => d.decision_id === decisionId);
  if (idx === -1) return null;

  const decision = decisions[idx];
  if (!decision) return null;
  const updated: StoredSwarmDecision = {
    decision_id: decision.decision_id,
    tenant_id: decision.tenant_id,
    agent_role: decision.agent_role,
    action_proposed: decision.action_proposed,
    rationale: decision.rationale,
    confidence: decision.confidence,
    explanation: decision.explanation,
    autonomy_level: decision.autonomy_level,
    was_executed: true,
    pending_approval: false,
    requires_user_approval: decision.requires_user_approval,
    approved: true,
    created_at_ms: decision.created_at_ms,
  };
  decisions[idx] = updated;
  store.set(tenantId, decisions);

  // If this is a LOCK_DEVICE decision, invalidate the unlock token
  if (isLockDeviceDecision(updated)) {
    const deviceId = extractDeviceIdFromDecision(updated);
    if (deviceId) {
      // Fire and forget - don't block the approval
      onLockDeviceDecisionExecuted(tenantId, deviceId).catch(err => {
        console.error(`[SwarmDecisionStore] Failed to invalidate token on approval:`, err);
      });
    }
  }

  // If this is a RESUME decision, issue a new unlock token
  if (isResumeDeviceDecision(updated)) {
    const deviceId = extractDeviceIdFromDecision(updated);
    if (deviceId) {
      // Fire and forget - don't block the approval
      onResumeDeviceDecisionExecuted(tenantId, deviceId).catch(err => {
        console.error(`[SwarmDecisionStore] Failed to issue token on approval:`, err);
      });
    }
  }

  return updated;
}

export function createParentDeviceDecision(
  tenantId: string,
  params: {
    deviceId: string;
    deviceName: string;
    action: 'parent_pause' | 'parent_resume';
    autonomyLevel?: string;
  }
): StoredSwarmDecision {
  const autonomy = (params.autonomyLevel || 'shadow').toLowerCase();
  const isPause = params.action === 'parent_pause';
  const actionLabel = isPause
    ? `Pausar internet en ${params.deviceName}`
    : `Reanudar internet en ${params.deviceName}`;

  const decision: StoredSwarmDecision = {
    decision_id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tenant_id: tenantId,
    agent_role: 'CurfewAgent',
    action_proposed: actionLabel,
    rationale: isPause
      ? `El tutor solicitó pausar ${params.deviceName}. CurfewAgent validó la acción parental.`
      : `El tutor reanudó ${params.deviceName}. CurfewAgent registró el cambio de estado.`,
    confidence: 0.94,
    explanation: {
      summary: isPause
        ? `Pausa parental aplicada en ${params.deviceName}.`
        : `Dispositivo ${params.deviceName} reactivado por el tutor.`,
      reasoning_steps: [
        `1. Evento recibido: ${params.action}`,
        `2. Dispositivo: ${params.deviceId}`,
        '3. CurfewAgent procesó la solicitud del panel familiar',
        autonomy === 'shadow'
          ? '4. Modo Shadow: el Swarm registra lo que hubiera hecho, sin ejecutar solo'
          : autonomy === 'assisted'
          ? '4. Modo Assisted: la acción queda pendiente de aprobación explícita'
          : autonomy === 'full'
          ? '4. Modo Full: acción ejecutada automáticamente'
          : '4. Modo Off: solo observación, sin ejecución',
      ],
      threshold_used: 1.0,
      threshold_source: 'parent_action',
      autonomy_mode: autonomy,
      requires_approval: autonomy === 'assisted',
    },
    autonomy_level: autonomy,
    was_executed: autonomy === 'full' || (autonomy !== 'assisted' && autonomy !== 'shadow' && isPause),
    pending_approval: autonomy === 'assisted' && isPause,
    requires_user_approval: autonomy === 'assisted',
    approved: autonomy === 'full',
    created_at_ms: Date.now(),
  };

  appendDecisions(tenantId, [decision]);
  return decision;
}

export function mergeDecisionLists(
  tenantId: string,
  remoteDecisions: unknown[]
): StoredSwarmDecision[] {
  appendDecisions(tenantId, remoteDecisions);
  return getDecisions(tenantId);
}

/**
 * Check if there's an active LOCK_DEVICE decision for a specific device
 * @param tenantId - The tenant/user ID
 * @param deviceId - The device ID to check
 * @returns True if there's an active LOCK_DEVICE decision
 */
export function hasActiveLockDeviceDecision(tenantId: string, deviceId: string): boolean {
  const decisions = store.get(tenantId) || [];
  
  // Look for recent LOCK_DEVICE decisions that were executed or approved
  const lockDecisions = decisions.filter(d => 
    d.action_proposed.toLowerCase().includes('lock') &&
    d.action_proposed.toLowerCase().includes('device') &&
    (d.was_executed || d.approved) &&
    d.created_at_ms > Date.now() - 5 * 60 * 1000 // Only consider decisions from last 5 minutes
  );
  
  // Check if any of these decisions mention the specific device
  return lockDecisions.some(d => 
    d.rationale.toLowerCase().includes(deviceId.toLowerCase()) ||
    d.action_proposed.toLowerCase().includes(deviceId.toLowerCase())
  );
}

/**
 * Check if a decision is a LOCK_DEVICE decision
 */
function isLockDeviceDecision(decision: StoredSwarmDecision): boolean {
  const action = decision.action_proposed.toLowerCase();
  const rationale = decision.rationale.toLowerCase();
  return (
    (action.includes('lock') && action.includes('device')) ||
    (rationale.includes('lock') && rationale.includes('device'))
  );
}

/**
 * Check if a decision is a RESUME/UNLOCK device decision
 */
function isResumeDeviceDecision(decision: StoredSwarmDecision): boolean {
  const action = decision.action_proposed.toLowerCase();
  const rationale = decision.rationale.toLowerCase();
  return (
    (action.includes('resume') || action.includes('unlock') || action.includes('reanudar')) ||
    (rationale.includes('resume') || rationale.includes('unlock') || rationale.includes('reanudar'))
  );
}

/**
 * Extract device ID from a LOCK_DEVICE decision
 * This looks for device_id in the rationale or action_proposed
 */
function extractDeviceIdFromDecision(decision: StoredSwarmDecision): string | null {
  // Try to match after action commands (LOCK_DEVICE, RESUME, UNLOCK, PAUSE) in action_proposed or rationale
  const actionCmdMatch = decision.action_proposed.match(/(?:LOCK_DEVICE|RESUME|UNLOCK|PAUSE)\s+([a-zA-Z0-9_-]+)/i);
  if (actionCmdMatch && actionCmdMatch[1]) {
    return actionCmdMatch[1].trim();
  }

  const rationaleCmdMatch = decision.rationale.match(/(?:LOCK_DEVICE|RESUME|UNLOCK|PAUSE)\s+([a-zA-Z0-9_-]+)/i);
  if (rationaleCmdMatch && rationaleCmdMatch[1]) {
    return rationaleCmdMatch[1].trim();
  }

  // Fallback: match full device token containing 'device'
  const fallbackMatch = (decision.action_proposed + ' ' + decision.rationale).match(/[a-zA-Z0-9_-]*device[a-zA-Z0-9_-]*/i);
  if (fallbackMatch) {
    return fallbackMatch[0].trim();
  }

  return null;
}

/**
 * Invalidate unlock token when a LOCK_DEVICE decision is executed
 * This should be called when a LOCK_DEVICE decision is approved/executed
 * @param tenantId - The tenant/user ID
 * @param deviceId - The device ID
 */
export async function onLockDeviceDecisionExecuted(tenantId: string, deviceId: string): Promise<void> {
  // Import here to avoid circular dependency
  const { invalidateToken } = await import('./unlockTokenService.js');
  
  try {
    await invalidateToken(deviceId, tenantId, 'LOCK_DEVICE decision executed');
    console.log(`[SwarmDecisionStore] Invalidated unlock token for device ${deviceId} due to LOCK_DEVICE decision`);
  } catch (error) {
    console.error(`[SwarmDecisionStore] Failed to invalidate token for device ${deviceId}:`, error);
  }
}

/**
 * Issue new unlock token when a RESUME decision is executed
 * This should be called when a RESUME decision is approved/executed
 * @param tenantId - The tenant/user ID
 * @param deviceId - The device ID
 */
export async function onResumeDeviceDecisionExecuted(tenantId: string, deviceId: string): Promise<void> {
  // Import here to avoid circular dependency
  const { issueUnlockToken } = await import('./unlockTokenService.js');
  const { resolveUnifiedPk } = await import('../utils/resolveUnifiedPk.js');
  
  try {
    // Resolve device_id (TEXT) to id (UUID) for FK lookup
    const deviceUuid = await resolveUnifiedPk(deviceId, tenantId);
    if (!deviceUuid) {
      console.warn(`[SwarmDecisionStore] Device ${deviceId} not found for tenant ${tenantId}`);
      return;
    }
    
    await issueUnlockToken(deviceUuid, 60, tenantId); // 60 seconds TTL, pass UUID
    console.log(`[SwarmDecisionStore] Issued new unlock token for device ${deviceId} (uuid: ${deviceUuid}) due to RESUME decision`);
  } catch (error) {
    console.error(`[SwarmDecisionStore] Failed to issue token for device ${deviceId}:`, error);
  }
}
