/**
 * RUTAS UNIFICADAS DE DISPOSITIVOS
 * 
 * Este archivo consolida TODOS los endpoints de dispositivos:
 * - /api/v1/devices/*  (endpoints generales)
 * - /api/v1/child-devices/* (backward compatibility para agentes Python)
 * - /api/v1/smart-tv/* (backward compatibility para smart TVs)
 * 
 * TODOS apuntan a la misma tabla: devices_unified
 */

import express, { Request, Response } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

// ============================================================================
// SCHEMAS DE VALIDACIÓN ZOD
// ============================================================================

const DeviceCategorySchema = z.enum(['laptop', 'smartphone', 'tablet', 'smart_tv', 'desktop', 'other']);
const DeviceTypeSchema = z.enum([
  'windows', 'macos', 'linux',
  'android', 'ios',
  'tizen', 'webos', 'android_tv', 'fire_tv', 'apple_tv', 'roku'
]);
const DeviceStatusSchema = z.enum(['online', 'offline', 'paired', 'pairing', 'error']);

const RegisterDeviceSchema = z.object({
  device_id: z.string().uuid('device_id debe ser un UUID válido'),
  name: z.string().min(1).max(100).optional(),
  device_category: DeviceCategorySchema,
  device_type: DeviceTypeSchema,
  
  // Ownership (exactamente uno debe estar presente)
  owner_user_id: z.string().uuid().optional(),
  organization_id: z.string().uuid().optional(),
  child_id: z.string().uuid().optional(),
  
  // Configuraciones opcionales
  enforcement_enabled: z.boolean().optional(),
  enforcement_config: z.record(z.string(), z.any()).optional(),
  smart_tv_config: z.record(z.string(), z.any()).optional(),
  public_key: z.string().optional(),
  settings: z.record(z.string(), z.any()).optional(),
});

const HeartbeatSchema = z.object({
  device_id: z.string().uuid(),
  status: DeviceStatusSchema.optional(),
  last_seen_ip: z.string().regex(/^(\d{1,3}\.){3}\d{1,3}$/, 'Invalid IP address').optional(),
  os_version: z.string().optional(),
  app_version: z.string().optional(),
  hardware_info: z.record(z.string(), z.any()).optional(),
});

// ============================================================================
// HELPER: MAPEO DE CAMPOS LEGACY
// ============================================================================

/**
 * Convierte campos legacy de child_devices a devices_unified
 */
function mapLegacyChildDeviceFields(body: any) {
  return {
    device_id: body.device_id,
    child_id: body.child_id || body.childId,
    device_category: body.device_category || body.deviceCategory,
    device_type: body.os_type || body.osType || body.device_type,
    name: body.name || body.device_name || 'Dispositivo de niño',
    enforcement_enabled: body.enforcement_enabled ?? true,
    enforcement_config: body.enforcement_config || {},
    public_key: body.public_key || body.publicKey,
  };
}

/**
 * Convierte campos legacy de smart_tv_devices a devices_unified
 */
function mapLegacySmartTVFields(body: any) {
  return {
    device_id: body.device_id || body.tv_id,
    owner_user_id: body.owner_user_id || body.user_id,
    device_category: 'smart_tv',
    device_type: body.platform || body.device_type || 'tizen',
    name: body.name || body.tv_name || 'Smart TV',
    smart_tv_config: {
      model: body.model,
      manufacturer: body.manufacturer,
      screen_size: body.screen_size,
      ...body.smart_tv_config
    },
    settings: body.settings || {},
  };
}

// ============================================================================
// ENDPOINTS PRINCIPALES
// ============================================================================

/**
 * POST /api/v1/devices/register
 * Registrar un nuevo dispositivo
 */
router.post(
  '/register',
  requireAuth,
  async (req: Request, res: Response) => {
    try {
      const userId = req.user?.id;
      const deviceData = req.body;

      // Validar ownership exclusion
      const ownershipFields = [
        deviceData.owner_user_id,
        deviceData.organization_id,
        deviceData.child_id
      ].filter(Boolean);

      if (ownershipFields.length !== 1) {
        return res.status(400).json({
          error: 'Debe especificar exactamente uno: owner_user_id, organization_id o child_id'
        });
      }

      // Si no se especifica owner, asignar al usuario autenticado
      if (!deviceData.owner_user_id && !deviceData.organization_id && !deviceData.child_id) {
        deviceData.owner_user_id = userId;
      }

      const { data, error } = await supabaseAdmin
        .from('devices_unified')
        .insert({
          ...deviceData,
          status: 'paired',
          is_verified: false,
        })
        .select()
        .single();

      if (error) {
        logger.error('Error registering device', { error, userId, device_id: deviceData.device_id });
        return res.status(500).json({ error: 'Error al registrar dispositivo' });
      }

      logger.info('Device registered successfully', {
        userId,
        device_id: data.device_id,
        category: data.device_category
      });

      res.status(201).json(data);
    } catch (error) {
      logger.error('Unexpected error in device registration', { error });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }
);

/**
 * POST /api/v1/devices/:deviceId/heartbeat
 * Actualizar heartbeat y estado del dispositivo
 */
router.post(
  '/:deviceId/heartbeat',
  requireAuth,
  async (req: Request, res: Response) => {
    try {
      const { deviceId } = req.params;
      const heartbeatData = req.body;

      const { data, error } = await supabaseAdmin
        .from('devices_unified')
        .update({
          last_heartbeat: new Date().toISOString(),
          status: heartbeatData.status || 'online',
          last_seen_ip: heartbeatData.last_seen_ip,
          os_version: heartbeatData.os_version,
          app_version: heartbeatData.app_version,
          hardware_info: heartbeatData.hardware_info,
        })
        .eq('device_id', deviceId)
        .select()
        .single();

      if (error || !data) {
        return res.status(404).json({ error: 'Dispositivo no encontrado' });
      }

      res.json({ success: true, last_heartbeat: data.last_heartbeat });
    } catch (error) {
      logger.error('Error updating heartbeat', { error, deviceId: req.params.deviceId });
      res.status(500).json({ error: 'Error al actualizar heartbeat' });
    }
  }
);

/**
 * GET /api/v1/devices
 * Listar dispositivos del usuario autenticado
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    console.log('[GET /devices] userId:', userId);

    let data, error;
    try {
      const response = await supabaseAdmin
        .from('devices_unified')
        .select('id, device_id, device_name, device_type, status, last_heartbeat, created_at')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false });
      data = response.data;
      error = response.error;
    } catch (queryError) {
      console.error('[GET /devices] Query error:', queryError);
      throw queryError;
    }

    if (error) {
      console.error('[GET /devices] Supabase error:', error);
      logger.error('Error fetching devices', { error, userId });
      return res.status(500).json({ error: 'Error al obtener dispositivos', details: error });
    }

    // Map column names to API response format
    // DTO: id, device_id, created_at, last_heartbeat_at
    // DevicesList: key (device_id), fecha (created_at), online (status)
    const mapped = (data || []).map((d: any) => ({
      id: d.id,
      device_id: d.device_id,
      name: d.device_name,
      platform: d.device_type,
      status: d.status,
      created_at: d.created_at,
      last_heartbeat_at: d.last_heartbeat,
      // DevicesList metadata
      key: d.device_id,
      fecha: d.created_at,
      online: d.status === 'online',
    })) || [];

    res.json({ devices: mapped });
  } catch (error) {
    console.error('[GET /devices] Unexpected error:', error);
    logger.error('Unexpected error fetching devices', { error });
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * PATCH /api/v1/devices/:id/storage-mode
 * Actualizar storage_mode del dispositivo (local | cloud | hybrid)
 * Solo el propietario puede cambiar el storage mode
 */
router.patch(
  '/:id/storage-mode',
  requireAuth,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      const { storage_mode } = req.body;

      // 1. Validar storage_mode
      if (!storage_mode) {
        return res.status(400).json({
          error: 'storage_mode es requerido'
        });
      }

      if (!['local', 'cloud', 'hybrid'].includes(storage_mode)) {
        return res.status(400).json({
          error: 'storage_mode inválido. Debe ser: local, cloud o hybrid'
        });
      }

      // 2. Verificar que el dispositivo existe y pertenece al usuario
      const { data: existingDevice, error: getError } = await supabaseAdmin
        .from('devices_unified')
        .select('*')
        .eq('id', id)
        .single();

      if (getError || !existingDevice) {
        return res.status(404).json({ error: 'Dispositivo no encontrado' });
      }

      // 3. Verificar pertenencia
      if (existingDevice.owner_id !== userId && existingDevice.owner_user_id !== userId) {
        return res.status(403).json({ error: 'No tienes permiso para modificar este dispositivo' });
      }

      // 4. Actualizar storage_mode
      const { data, error } = await supabaseAdmin
        .from('devices_unified')
        .update({ storage_mode })
        .eq('id', id)
        .select()
        .single();

      if (error || !data) {
        logger.error('Error updating storage mode', { error, id, userId });
        return res.status(500).json({ error: 'Error al actualizar storage mode' });
      }

      logger.info('Storage mode updated', {
        device_id: data.device_id,
        storage_mode,
        userId
      });

      res.json({ ok: true, storage_mode: data.storage_mode, device: data });
    } catch (error) {
      logger.error('Unexpected error updating storage mode', { error });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }
);

/**
 * DELETE /api/v1/devices/:deviceId
 * Eliminar un dispositivo
 */
router.delete('/:deviceId', requireAuth, async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.params;
    const userId = req.user?.id;

    const { error } = await supabaseAdmin
      .from('devices_unified')
      .delete()
      .eq('device_id', deviceId)
      .eq('owner_user_id', userId);

    if (error) {
      logger.error('Error deleting device', { error, deviceId, userId });
      return res.status(500).json({ error: 'Error al eliminar dispositivo' });
    }

    logger.info('Device deleted', { deviceId: deviceId as string, userId });
    res.json({ success: true });
  } catch (error) {
    logger.error('Unexpected error deleting device', { error });
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// ============================================================================
// ENDPOINTS DE BACKWARD COMPATIBILITY (Child Devices)
// ============================================================================

/**
 * POST /api/v1/child-devices/register
 * LEGACY: Endpoint para agentes Python que ya están desplegados
 * Mapea a devices_unified con child_id
 */
router.post('/child-devices/register', requireAuth, async (req: Request, res: Response) => {
  try {
    const mappedData = mapLegacyChildDeviceFields(req.body);
    
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .insert({
        ...mappedData,
        status: 'paired',
        is_verified: false,
      })
      .select()
      .single();

    if (error) {
      logger.error('Error registering child device (legacy)', { error, body: req.body });
      return res.status(500).json({ error: 'Error al registrar dispositivo de niño' });
    }

    logger.info('Child device registered via legacy endpoint', {
      device_id: data.device_id,
      child_id: data.child_id
    });

    res.status(201).json(data);
  } catch (error) {
    logger.error('Unexpected error in legacy child device registration', { error });
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * POST /api/v1/child-devices/:id/heartbeat
 * LEGACY: Heartbeat para agentes Python
 */
router.post('/child-devices/:id/heartbeat', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .update({
        last_heartbeat: new Date().toISOString(),
        status: 'online',
      })
      .eq('device_id', id)
      .select()
      .single();

    if (error || !data) {
      return res.status(404).json({ error: 'Dispositivo no encontrado' });
    }

    res.json({ success: true, last_heartbeat: data.last_heartbeat });
  } catch (error) {
    logger.error('Error updating child device heartbeat (legacy)', { error });
    res.status(500).json({ error: 'Error al actualizar heartbeat' });
  }
});

/**
 * GET /api/v1/child-devices/list
 * LEGACY: Listar dispositivos de niños
 */
router.get('/child-devices/list', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    // Obtener children del usuario
    const { data: children } = await supabaseAdmin
      .from('children')
      .select('id')
      .eq('parent_user_id', userId);

    if (!children || children.length === 0) {
      return res.json([]);
    }

    const childIds = children.map(c => c.id);

    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .in('child_id', childIds);

    if (error) {
      logger.error('Error fetching child devices', { error, userId });
      return res.status(500).json({ error: 'Error al obtener dispositivos' });
    }

    res.json(data);
  } catch (error) {
    logger.error('Unexpected error fetching child devices', { error });
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// ============================================================================
// ENDPOINTS DE BACKWARD COMPATIBILITY (Smart TV)
// ============================================================================

/**
 * POST /api/v1/smart-tv/pair
 * LEGACY: Emparejar Smart TV
 */
router.post('/smart-tv/pair', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const mappedData = mapLegacySmartTVFields({ ...req.body, owner_user_id: userId });
    
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .insert({
        ...mappedData,
        status: 'pairing',
      })
      .select()
      .single();

    if (error) {
      logger.error('Error pairing smart TV (legacy)', { error });
      return res.status(500).json({ error: 'Error al emparejar Smart TV' });
    }

    res.status(201).json(data);
  } catch (error) {
    logger.error('Unexpected error pairing smart TV', { error });
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

export default router;
