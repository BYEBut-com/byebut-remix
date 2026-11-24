/**
 * ByeBut Backend - Device Agent Contract Routes
 *
 * Endpoints canónicos para el device-agent instalado en dispositivos de
 * menores (screen-time enforcement, curfew, domain/app blocking).
 *
 * Namespace propio `/api/v1/device-agent/*` — NO usar `/api/agent/*`
 * (ese namespace es del IDE interno y requiere admin en producción).
 *
 * Auth: requireDeviceAuth (JWT de dispositivo emitido por
 * POST /api/auth/device-token tras el enrollment).
 *
 * Rutas:
 *   GET  /api/v1/device-agent/rules    — enforcement rules para el device
 *   GET  /api/v1/device-agent/version  — manifest de auto-update
 */

import { Router, Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { logger } from '../services/logger.js';

const router = Router();

// ─── Enforcement Rules ─────────────────────────────────────────────────────

interface DeviceRuleRow {
  id: string;
  rule_type: string;
  rule_config: Record<string, unknown> | null;
  schedule: Record<string, unknown> | null;
  is_active: boolean;
  priority: number;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/**
 * GET /api/v1/device-agent/rules
 *
 * Devuelve las reglas de enforcement activas del dispositivo en el shape
 * que consume device-agent/main.py::check_and_apply_enforcement:
 *   { enforcement_status, rules: { block_all, allowed_domains,
 *     blocked_domains, blocked_apps, curfew_start, curfew_end } }
 *
 * Mapeo desde public.device_rules (rule_type + rule_config jsonb):
 *   - curfew                → curfew_start/curfew_end
 *   - domain_filter/block   → blocked_domains / allowed_domains
 *   - app_category_block    → blocked_apps
 *   - block_all/pause       → block_all + enforcement_status
 */
router.get('/rules', requireDeviceAuth, async (req: Request, res: Response) => {
  try {
    const deviceId = req.device?.device_id;
    if (!deviceId) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Device token required' });
    }

    const { data: rules, error } = await supabaseAdmin
      .from('device_rules')
      .select('id, rule_type, rule_config, schedule, is_active, priority')
      .eq('child_device_id', deviceId)
      .eq('is_active', true)
      .order('priority', { ascending: false });

    if (error) {
      logger.error('[device-agent] rules query failed', { deviceId, error: error.message });
      return res.status(500).json({ error: 'RULES_QUERY_FAILED' });
    }

    const out = {
      block_all: false,
      allowed_domains: [] as string[],
      blocked_domains: [] as string[],
      blocked_apps: [] as string[],
      curfew_start: undefined as string | undefined,
      curfew_end: undefined as string | undefined,
    };
    let paused = false;

    for (const rule of (rules ?? []) as DeviceRuleRow[]) {
      const cfg = (rule.rule_config ?? {}) as Record<string, unknown>;
      const sched = (rule.schedule ?? {}) as Record<string, unknown>;

      switch (rule.rule_type) {
        case 'block_all':
        case 'pause':
        case 'emergency_pause':
          out.block_all = true;
          paused = true;
          break;
        case 'domain_filter':
        case 'domain_block':
        case 'website_block':
          out.blocked_domains.push(
            ...strArray(cfg.domains ?? cfg.blocked_domains ?? cfg.urls)
          );
          out.allowed_domains.push(...strArray(cfg.allowed_domains ?? cfg.whitelist));
          break;
        case 'app_category_block':
        case 'app_block':
        case 'application_block':
          out.blocked_apps.push(
            ...strArray(cfg.apps ?? cfg.blocked_apps ?? cfg.executables ?? cfg.paths)
          );
          break;
        case 'curfew':
        case 'bedtime':
          out.curfew_start =
            str(cfg.start ?? cfg.curfew_start ?? sched.start ?? sched.curfew_start) ??
            out.curfew_start;
          out.curfew_end =
            str(cfg.end ?? cfg.curfew_end ?? sched.end ?? sched.curfew_end) ?? out.curfew_end;
          break;
        default:
          // screen_time_limit y otros tipos no se traducen a enforcement de red;
          // el agente los recibe vía screen-time/commands por separado.
          break;
      }
    }

    return res.json({
      enforcement_status: paused ? 'paused' : 'active',
      rules: out,
      device_id: deviceId,
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('[device-agent] rules endpoint failed', { error: String(error) });
    return res.status(500).json({ error: 'INTERNAL_ERROR' });
  }
});

// ─── Update Manifest ───────────────────────────────────────────────────────

/**
 * GET /api/v1/device-agent/version
 *
 * Manifest de auto-update para device-agent. Público a nivel auth de
 * dispositivo (el agente lo consulta antes de tener token en algunos flujos,
 * pero lo consume con token cuando ya está enrolado).
 *
 * Config vía env (todos opcionales — sin config devuelve "no update"):
 *   BYEBUT_AGENT_LATEST_VERSION   — ej. "1.2.0" (default: la versión embebida)
 *   BYEBUT_AGENT_DOWNLOAD_URL     — URL del instalador/paquete
 *   BYEBUT_AGENT_CHECKSUM_SHA256  — checksum del paquete
 *   BYEBUT_AGENT_RELEASE_DATE     — fecha del release
 *   BYEBUT_AGENT_CHANGELOG        — texto de changelog
 *   BYEBUT_AGENT_UPDATE_MANDATORY — "true" para forzar update
 *   BYEBUT_AGENT_SIGNATURE        — firma Ed25519 del manifest (si existe)
 */
router.get('/version', async (_req: Request, res: Response) => {
  const latest = process.env.BYEBUT_AGENT_LATEST_VERSION;
  if (!latest) {
    // Sin manifest configurado: respuesta honesta "sin updates".
    return res.json({
      version: null,
      update_available: false,
      message: 'No agent release manifest configured',
    });
  }

  return res.json({
    version: latest,
    release_date: process.env.BYEBUT_AGENT_RELEASE_DATE || new Date().toISOString(),
    download_url: process.env.BYEBUT_AGENT_DOWNLOAD_URL || '',
    checksum: process.env.BYEBUT_AGENT_CHECKSUM_SHA256 || '',
    size_bytes: Number(process.env.BYEBUT_AGENT_SIZE_BYTES || 0),
    changelog: process.env.BYEBUT_AGENT_CHANGELOG || '',
    signature: process.env.BYEBUT_AGENT_SIGNATURE || '',
    mandatory: process.env.BYEBUT_AGENT_UPDATE_MANDATORY === 'true',
    platform: 'windows',
  });
});

export default router;
