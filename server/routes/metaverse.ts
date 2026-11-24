/**
 * Metaverse Parenting Routes
 *
 * Endpoints for 3D parenting interface and time-space management
 *
 * Endpoints:
 *   GET    /api/metaverse/hologram/:childId        - Get child 3D state hologram
 *   POST   /api/metaverse/timespace/:childId       - Explore time-space parenting
 *   POST   /api/metaverse/command                 - Execute spatial command
 *   GET    /api/metaverse/environment/:childId     - Get digital environment
 *   POST   /api/metaverse/settings/:childId        - Update metaverse settings
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { auditLog, extractIp } from '../services/auditLogger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/metaverse/hologram/:childId
 * Get child 3D state hologram
 */
router.get(
  '/hologram/:childId',
  validateParams([rules.uuid('childId')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { childId } = req.params as Record<string, string>;

    try {
      // Verify parent-child relationship
      const { data: childProfile, error: childError } = await supabaseAdmin
        .from('child_profiles')
        .select('id, name, avatar_url, parent_user_id')
        .eq('id', childId)
        .eq('parent_user_id', userId)
        .single();

      if (childError || !childProfile) {
        return res
          .status(404)
          .json({ error: 'CHILD_NOT_FOUND', message: 'Child profile not found or access denied' });
      }

      // Get child's current activity state
      const { data: devices } = await supabaseAdmin
        .from('child_devices')
        .select('id, device_name, device_type, is_active, current_app')
        .eq('child_profile_id', childId);

      // Get screen time data
      const { data: screenTime } = await supabaseAdmin
        .from('screen_time_logs')
        .select('date, minutes, app_breakdown')
        .eq('user_id', childId)
        .order('date', { ascending: false })
        .limit(7);

      // Get active device rules
      const { data: activeRules } = await supabaseAdmin
        .from('device_rules')
        .select('rule_type, rule_config, is_active')
        .in('child_device_id', devices?.map((d) => d.id) || [])
        .eq('is_active', true);

      // Calculate screen time today
      const todayScreenTime =
        screenTime?.find((log) => log.date === new Date().toISOString().split('T')[0])?.minutes ||
        0;

      // Determine mood based on activity
      const mood = todayScreenTime > 120 ? 'moderate' : todayScreenTime > 180 ? 'poor' : 'good';

      // Build 3D state
      const child3DState = {
        id: childProfile.id,
        name: childProfile.name,
        avatar: {
          position: [0, 1, 0] as [number, number, number],
          rotation: [0, 0, 0] as [number, number, number],
          scale: 1,
          color: '#4F46E5',
          expression: mood === 'good' ? 'happy' : mood === 'moderate' ? 'neutral' : 'focused',
        },
        currentActivity: devices?.find((d) => d.is_active)?.current_app || 'idle',
        screenTimeToday: todayScreenTime,
        screenTimeLimit: 120, // Default limit
        mood: mood as 'excellent' | 'good' | 'moderate' | 'poor' | 'critical',
        energyLevel: Math.max(0, 100 - todayScreenTime / 2),
        blockedApps:
          activeRules
            ?.filter((r) => r.rule_type === 'app_category_block')
            .map((r) => r.rule_config.blocked_categories)
            .flat() || [],
        allowedApps:
          activeRules
            ?.filter((r) => r.rule_type === 'app_category_block')
            .map((r) => r.rule_config.exceptions)
            .flat() || [],
      };

      // Build digital environment — sin fuente real de posiciones:
      // position null + simulated:true (antes Math.random).
      const digitalEnvironment = {
        simulated: true,
        devices:
          devices?.map((device) => ({
            id: device.id,
            type: device.device_type,
            position: null as [number, number, number] | null,
            active: device.is_active,
            currentApp: device.current_app,
          })) || [],
        apps: [],
        blockedAreas: [],
        activityZones: [],
      };

      res.status(200).json({
        child: child3DState,
        environment: digitalEnvironment,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch hologram data' });
    }

    return;
  })
);

/**
 * POST /api/metaverse/timespace/:childId
 * Explore time-space parenting (view past/future data)
 */
router.post(
  '/timespace/:childId',
  validateParams([rules.uuid('childId')]),
  validateBody([
    rules.number('temporal_offset', true, -24, 24), // -24 to +24 hours
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { childId } = req.params as Record<string, string>;
    const { temporal_offset } = req.body;

    try {
      // Verify parent-child relationship
      const { data: childProfile, error: childError } = await supabaseAdmin
        .from('child_profiles')
        .select('id, parent_user_id')
        .eq('id', childId)
        .eq('parent_user_id', userId)
        .single();

      if (childError || !childProfile) {
        return res
          .status(404)
          .json({ error: 'CHILD_NOT_FOUND', message: 'Child profile not found or access denied' });
      }

      // Calculate target date based on offset
      const targetDate = new Date();
      targetDate.setHours(targetDate.getHours() + temporal_offset);
      const targetDateStr = targetDate.toISOString().split('T')[0];

      // Get screen time data for target date
      const { data: screenTime } = await supabaseAdmin
        .from('screen_time_logs')
        .select('date, minutes, app_breakdown')
        .eq('user_id', childId)
        .eq('date', targetDateStr)
        .single();

      // Get activity logs for target date
      const { data: activityLogs } = await supabaseAdmin
        .from('device_updates')
        .select('created_at, update_type, metadata')
        .eq('child_profile_id', childId)
        .gte('created_at', `${targetDateStr}T00:00:00`)
        .lte('created_at', `${targetDateStr}T23:59:59`);

      res.status(200).json({
        temporal_offset,
        target_date: targetDateStr,
        screen_time: screenTime || { date: targetDateStr, minutes: 0, app_breakdown: {} },
        activities: activityLogs || [],
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to explore time-space' });
    }

    return;
  })
);

/**
 * POST /api/metaverse/command
 * Execute spatial command (block/allow app, pause device, etc.)
 */
router.post(
  '/command',
  validateBody([
    rules.string('type', true),
    rules.string('target', true),
    rules.string('gesture', false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { type, target, gesture, position } = req.body;

    try {
      // Validate command type
      const validTypes = ['block', 'allow', 'pause', 'resume', 'message'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({ error: 'INVALID_COMMAND', message: 'Invalid command type' });
      }

      // 'message' no tiene canal de entrega real al dispositivo todavía:
      // preferimos 501 honesto antes que un éxito falso.
      if (type === 'message') {
        return res.status(501).json({
          error: 'COMMAND_NOT_IMPLEMENTED',
          message: 'Metaverse message command is not implemented (no device delivery channel)',
        });
      }

      // Resolver dispositivos objetivo. 'device-<id>' apunta a un dispositivo
      // concreto; cualquier otro target (app/zona) aplica a TODOS los
      // dispositivos del padre.
      const isDeviceTarget = typeof target === 'string' && target.startsWith('device-');
      let deviceIds: string[] = [];

      if (isDeviceTarget) {
        const { data: device } = await supabaseAdmin
          .from('child_devices')
          .select('id, child_profile_id, parent_user_id')
          .eq('id', target.replace('device-', ''))
          .eq('parent_user_id', userId)
          .single();

        if (!device) {
          return res
            .status(404)
            .json({ error: 'DEVICE_NOT_FOUND', message: 'Device not found or access denied' });
        }
        deviceIds = [device.id];
      } else {
        // pause/resume sobre "todo" sería un efecto masivo no intencional:
        // exigimos target explícito de dispositivo.
        if (type === 'pause' || type === 'resume') {
          return res.status(400).json({
            error: 'DEVICE_TARGET_REQUIRED',
            message: 'pause/resume commands require a device-<id> target',
          });
        }

        const { data: devices, error: devicesError } = await supabaseAdmin
          .from('child_devices')
          .select('id')
          .eq('parent_user_id', userId);

        if (devicesError) {
          return res
            .status(400)
            .json({ error: 'DEVICE_QUERY_FAILED', message: devicesError.message });
        }

        deviceIds = (devices ?? []).map((d) => d.id);
        if (deviceIds.length === 0) {
          return res
            .status(404)
            .json({ error: 'DEVICE_NOT_FOUND', message: 'No devices found for this parent' });
        }
      }

      // Ejecutar comando persistiendo reglas reales en device_rules
      // (las consume device-agent vía GET /api/v1/device-agent/rules).
      let result;
      switch (type) {
        case 'block':
          result = await executeBlockCommand(deviceIds, target, isDeviceTarget, gesture);
          break;
        case 'allow':
          result = await executeAllowCommand(deviceIds, target, isDeviceTarget, gesture);
          break;
        case 'pause':
          result = await executePauseCommand(deviceIds, target);
          break;
        case 'resume':
          result = await executeResumeCommand(deviceIds, target);
          break;
        default:
          return res
            .status(400)
            .json({ error: 'INVALID_COMMAND', message: 'Command not implemented' });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'metaverse_command_executed',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { type, target, gesture, devices_affected: deviceIds.length },
      });

      res.status(200).json({
        message: 'Command executed successfully',
        command: { type, target, gesture },
        result,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to execute command' });
    }

    return;
  })
);

/**
 * GET /api/metaverse/environment/:childId
 * Get digital environment (devices, apps, zones)
 */
router.get(
  '/environment/:childId',
  validateParams([rules.uuid('childId')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { childId } = req.params as Record<string, string>;

    try {
      // Verify parent-child relationship
      const { data: childProfile, error: childError } = await supabaseAdmin
        .from('child_profiles')
        .select('id, parent_user_id')
        .eq('id', childId)
        .eq('parent_user_id', userId)
        .single();

      if (childError || !childProfile) {
        return res
          .status(404)
          .json({ error: 'CHILD_NOT_FOUND', message: 'Child profile not found or access denied' });
      }

      // Get devices
      const { data: devices } = await supabaseAdmin
        .from('child_devices')
        .select('id, device_name, device_type, is_active, current_app')
        .eq('child_profile_id', childId);

      // Get active rules for blocked areas
      const { data: rules } = await supabaseAdmin
        .from('device_rules')
        .select('id, rule_type, rule_config')
        .in('child_device_id', devices?.map((d) => d.id) || [])
        .eq('is_active', true);

      // NOTA: no existe fuente real de posiciones espaciales ni de zonas de
      // actividad — `position` es null (honesto) en vez de Math.random.
      // `simulated: true` marca que el layout 3D es placeholder hasta que el
      // device-agent reporte telemetría espacial.
      const digitalEnvironment = {
        simulated: true,
        devices:
          devices?.map((device) => ({
            id: device.id,
            type: device.device_type,
            position: null as [number, number, number] | null,
            active: device.is_active,
            currentApp: device.current_app,
          })) || [],
        apps: [],
        blockedAreas:
          rules
            ?.filter((r) => r.rule_type === 'website_filter')
            .map((r) => ({
              id: `blocked-${r.id}`,
              name: 'Blocked Content',
              position: null as [number, number, number] | null,
              size: [2, 2, 2] as [number, number, number],
              color: '#EF4444',
              opacity: 0.5,
            })) || [],
        activityZones: [],
      };

      res.status(200).json({
        environment: digitalEnvironment,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch environment' });
    }

    return;
  })
);

/**
 * POST /api/metaverse/settings/:childId
 * Update metaverse settings for a child
 */
router.post(
  '/settings/:childId',
  validateParams([rules.uuid('childId')]),
  validateBody([
    rules.boolean('vr_enabled', false),
    rules.boolean('hologram_enabled', false),
    rules.object('display_settings', false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { childId } = req.params as Record<string, string>;
    const { vr_enabled, hologram_enabled, display_settings } = req.body;

    try {
      // Verify parent-child relationship
      const { data: childProfile, error: childError } = await supabaseAdmin
        .from('child_profiles')
        .select('id, parent_user_id, metadata')
        .eq('id', childId)
        .eq('parent_user_id', userId)
        .single();

      if (childError || !childProfile) {
        return res
          .status(404)
          .json({ error: 'CHILD_NOT_FOUND', message: 'Child profile not found or access denied' });
      }

      // Update metadata with metaverse settings
      const currentMetadata = childProfile.metadata || {};
      const updatedMetadata = {
        ...currentMetadata,
        metaverse: {
          ...currentMetadata.metaverse,
          vr_enabled:
            vr_enabled !== undefined ? vr_enabled : currentMetadata.metaverse?.vr_enabled || false,
          hologram_enabled:
            hologram_enabled !== undefined
              ? hologram_enabled
              : currentMetadata.metaverse?.hologram_enabled || false,
          display_settings: display_settings || currentMetadata.metaverse?.display_settings || {},
        },
      };

      const { data: updatedProfile, error } = await supabaseAdmin
        .from('child_profiles')
        .update({ metadata: updatedMetadata })
        .eq('id', childId)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
      }

      res.status(200).json({
        message: 'Metaverse settings updated successfully',
        profile: updatedProfile,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update settings' });
    }

    return;
  })
);

// Helper functions for command execution.
// Todos persisten en public.device_rules — la tabla real que consume el
// device-agent (GET /api/v1/device-agent/rules) para enforcement en el
// dispositivo del niño. Antes devolvían éxito sin persistir nada.

const METAVERSE_RULE_PRIORITY = 90;

function metaverseRuleBase(childDeviceId: string, ruleType: string, ruleConfig: object) {
  return {
    child_device_id: childDeviceId,
    rule_type: ruleType,
    rule_config: { ...ruleConfig, source: 'metaverse_command' },
    priority: METAVERSE_RULE_PRIORITY,
    is_active: true,
    is_enforced: true,
  };
}

/**
 * block: target 'device-<id>' → regla block_all (deviceAgent → block_all);
 * target app/zona → regla app_block con { apps: [target] } en todos los
 * dispositivos del padre.
 */
async function executeBlockCommand(
  deviceIds: string[],
  target: string,
  isDeviceTarget: boolean,
  gesture?: string
): Promise<any> {
  const ruleType = isDeviceTarget ? 'block_all' : 'app_block';
  const ruleConfig = isDeviceTarget
    ? { gesture: gesture ?? null }
    : { apps: [target.replace(/^app-/, '')], gesture: gesture ?? null };

  const rows = deviceIds.map((id) => metaverseRuleBase(id, ruleType, ruleConfig));
  const { data, error } = await supabaseAdmin.from('device_rules').insert(rows).select('id');

  if (error) {
    throw new Error(`Failed to persist block rule: ${error.message}`);
  }

  return {
    blocked: true,
    target,
    gesture,
    devices_affected: deviceIds.length,
    rules_created: data?.length ?? 0,
  };
}

/**
 * allow: desactiva las reglas activas que cubren el target
 * (block_all/pause/app_block para dispositivo; app_block que incluya la app).
 */
async function executeAllowCommand(
  deviceIds: string[],
  target: string,
  isDeviceTarget: boolean,
  gesture?: string
): Promise<any> {
  const appName = target.replace(/^app-/, '');

  let query = supabaseAdmin
    .from('device_rules')
    .select('id, rule_type, rule_config')
    .in('child_device_id', deviceIds)
    .eq('is_active', true);

  query = isDeviceTarget
    ? query.in('rule_type', ['block_all', 'pause', 'app_block'])
    : query.eq('rule_type', 'app_block');

  const { data: existing, error: fetchError } = await query;
  if (fetchError) {
    throw new Error(`Failed to fetch rules to deactivate: ${fetchError.message}`);
  }

  const toDeactivate = isDeviceTarget
    ? (existing ?? [])
    : (existing ?? []).filter((r) => {
        const cfg = (r.rule_config ?? {}) as Record<string, unknown>;
        const apps = cfg.apps ?? cfg.blocked_apps ?? [];
        return Array.isArray(apps) && apps.includes(appName);
      });

  if (toDeactivate.length > 0) {
    const { error: updateError } = await supabaseAdmin
      .from('device_rules')
      .update({ is_active: false, is_enforced: false, updated_at: new Date().toISOString() })
      .in(
        'id',
        toDeactivate.map((r) => r.id)
      );

    if (updateError) {
      throw new Error(`Failed to deactivate rules: ${updateError.message}`);
    }
  }

  return {
    allowed: true,
    target,
    gesture,
    devices_affected: deviceIds.length,
    rules_deactivated: toDeactivate.length,
  };
}

/**
 * pause: inserta regla 'pause' (deviceAgent la mapea a block_all →
 * enforcement_status 'paused'). Requiere target device-<id> (validado arriba).
 */
async function executePauseCommand(deviceIds: string[], target: string): Promise<any> {
  const rows = deviceIds.map((id) => metaverseRuleBase(id, 'pause', {}));
  const { data, error } = await supabaseAdmin.from('device_rules').insert(rows).select('id');

  if (error) {
    throw new Error(`Failed to persist pause rule: ${error.message}`);
  }

  return {
    paused: true,
    target,
    devices_affected: deviceIds.length,
    rules_created: data?.length ?? 0,
  };
}

/**
 * resume: desactiva las reglas 'pause' activas de los dispositivos.
 */
async function executeResumeCommand(deviceIds: string[], target: string): Promise<any> {
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from('device_rules')
    .select('id')
    .in('child_device_id', deviceIds)
    .eq('rule_type', 'pause')
    .eq('is_active', true);

  if (fetchError) {
    throw new Error(`Failed to fetch pause rules: ${fetchError.message}`);
  }

  if (existing && existing.length > 0) {
    const { error: updateError } = await supabaseAdmin
      .from('device_rules')
      .update({ is_active: false, is_enforced: false, updated_at: new Date().toISOString() })
      .in(
        'id',
        existing.map((r) => r.id)
      );

    if (updateError) {
      throw new Error(`Failed to deactivate pause rules: ${updateError.message}`);
    }
  }

  return {
    resumed: true,
    target,
    devices_affected: deviceIds.length,
    rules_deactivated: existing?.length ?? 0,
  };
}

export default router;
