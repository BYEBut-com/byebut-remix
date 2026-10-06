/**
 * ByeBut Backend - Schools Routes
 * Segmento educativo: instituciones, aulas, sesiones de clase, enforcement
 *
 * Endpoints:
 *   POST   /api/schools/institutions                 - Crear institución
 *   GET    /api/schools/institutions/:id             - Obtener institución
 *   GET    /api/schools/institutions/:id/dashboard   - Dashboard administrativo
 *   POST   /api/schools/classrooms                   - Crear aula
 *   GET    /api/schools/classrooms/:id/devices       - Dispositivos del aula
 *   POST   /api/schools/sessions                     - Iniciar clase
 *   DELETE /api/schools/sessions/:id                 - Terminar clase
 *   GET    /api/schools/enforcement/:deviceId        - Polling del agente (público)
 *   GET    /api/schools/reports/:institutionId/weekly - Reporte semanal
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { deviceEnforcementRateLimiter } from '../middleware/rateLimiter.js';
import { logger } from '../services/logger.js';

const router = express.Router();

/**
 * POST /api/schools/institutions
 * Crear institución educativa (requiere auth)
 */
router.post('/institutions', requireAuth, async (req: Request, res: Response) => {
  try {
    const { name, country, studentCount, plan, contactEmail, contactPhone } = req.body || {};
    const userId = req.user!.id;

    if (!name || !country || !contactEmail) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Name, country, and contactEmail are required',
      });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('school_institutions')
      .insert({
        name: name.trim(),
        country,
        student_count: studentCount || 0,
        plan: plan || 'pilot',
        admin_user_id: userId,
        contact_email: contactEmail,
        contact_phone: contactPhone || null,
      })
      .select()
      .single();

    if (error) {
      logger.error('[Schools] Create institution error', { error });
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    res.status(201).json({ institution: data });
  } catch (error) {
    logger.error('[Schools] Create institution error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create institution' });
  }
});

/**
 * GET /api/schools/institutions/:id
 * Obtener institución (solo admin o docentes de la institución)
 */
router.get('/institutions/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Verificar acceso: admin de la institución o docente
    const { data: institution, error: instError } = await supabaseAdmin
      .from('school_institutions')
      .select('*')
      .eq('id', id)
      .single();

    if (instError || !institution) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    // Check si el usuario es admin
    const isAdmin = institution.admin_user_id === userId;

    // Check si es docente
    const { data: teacherData } = await supabaseAdmin
      .from('school_teachers')
      .select('id')
      .eq('institution_id', id)
      .eq('user_id', userId)
      .single();

    const isTeacher = !!teacherData;

    if (!isAdmin && !isTeacher) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    res.status(200).json({ institution, userRole: isAdmin ? 'school_admin' : 'school_teacher' });
  } catch (error) {
    logger.error('[Schools] Get institution error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get institution' });
  }
});

/**
 * GET /api/schools/institutions/:id/dashboard
 * Dashboard administrativo con métricas y aulas
 */
router.get('/institutions/:id/dashboard', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Verificar acceso: admin de la institución
    const { data: institution, error: instError } = await supabaseAdmin
      .from('school_institutions')
      .select('*')
      .eq('id', id)
      .single();

    if (instError || !institution) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    if (institution.admin_user_id !== userId) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied - admin only' });
      return;
    }

    // Obtener aulas de la institución
    const { data: classrooms, error: classroomsError } = await supabaseAdmin
      .from('school_classrooms')
      .select(
        `
        *,
        school_teachers!inner(name),
        classroom_sessions!left(
          id,
          is_active,
          started_at,
          ended_at
        )
      `
      )
      .eq('institution_id', id)
      .order('name', { ascending: true });

    if (classroomsError) {
      logger.error('[Schools] Get classrooms error', { error: classroomsError });
    }

    // Procesar datos de aulas
    const classroomSummaries = (classrooms || []).map((classroom: any) => {
      const activeSession = classroom.classroom_sessions?.find((s: any) => s.is_active);
      return {
        id: classroom.id,
        name: classroom.name,
        teacherName: classroom.school_teachers?.name || 'Sin asignar',
        activeSession: !!activeSession,
        sessionStartedAt: activeSession?.started_at || null,
        devicesOnline: 0, // Se calcularía desde classroom_devices
        devicesTotal: 0, // Se calcularía desde classroom_devices
      };
    });

    // Calcular reporte semanal (últimos 7 días)
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const { data: sessionsData, error: sessionsError } = await supabaseAdmin
      .from('classroom_sessions')
      .select('started_at, ended_at')
      .gte('started_at', weekAgo.toISOString())
      .in(
        'classroom_id',
        (classrooms || []).map((c: any) => c.id)
      );

    const totalSessions = sessionsData?.length || 0;
    const totalMinutes =
      sessionsData?.reduce((sum: number, s: any) => {
        if (s.ended_at) {
          const duration = new Date(s.ended_at).getTime() - new Date(s.started_at).getTime();
          return sum + Math.floor(duration / 60000);
        }
        return sum;
      }, 0) || 0;

    // Obtener dispositivos totales
    const { data: devicesData, error: devicesError } = await supabaseAdmin
      .from('classroom_devices')
      .select('id')
      .in(
        'classroom_id',
        (classrooms || []).map((c: any) => c.id)
      );

    const totalDevices = devicesData?.length || 0;

    // Obtener alertas pendientes (simulado para MVP)
    const pendingAlerts = 0; // Se implementaría con una tabla de alerts

    res.status(200).json({
      institution: {
        id: institution.id,
        name: institution.name,
        studentCount: institution.student_count,
        country: institution.country,
        plan: institution.plan,
      },
      classrooms: classroomSummaries,
      weeklyReport: {
        totalSessions,
        totalMinutes,
        totalDevices,
        period: {
          from: weekAgo.toISOString(),
          to: new Date().toISOString(),
        },
      },
      pendingAlerts,
    });
  } catch (error) {
    logger.error('[Schools] Get dashboard error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get dashboard data' });
  }
});

/**
 * POST /api/schools/classrooms
 * Crear aula (requiere ser docente o admin)
 */
router.post('/classrooms', requireAuth, async (req: Request, res: Response) => {
  try {
    const { institutionId, name, grade, subject } = req.body || {};
    const userId = req.user!.id;

    if (!institutionId || !name) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'InstitutionId and name are required' });
      return;
    }

    // Verificar que el usuario es docente en esa institución
    const { data: teacherData, error: teacherError } = await supabaseAdmin
      .from('school_teachers')
      .select('id')
      .eq('institution_id', institutionId)
      .eq('user_id', userId)
      .single();

    if (teacherError || !teacherData) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You must be a teacher in this institution' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('school_classrooms')
      .insert({
        institution_id: institutionId,
        teacher_id: teacherData.id,
        name: name.trim(),
        grade: grade || null,
        subject: subject || null,
      })
      .select()
      .single();

    if (error) {
      logger.error('[Schools] Create classroom error', { error });
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    res.status(201).json({ classroom: data });
  } catch (error) {
    logger.error('[Schools] Create classroom error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create classroom' });
  }
});

/**
 * GET /api/schools/classrooms/:id/devices
 * Obtener dispositivos del aula
 */
router.get('/classrooms/:id/devices', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Verificar que el usuario tiene acceso al aula
    const { data: classroomData, error: classroomError } = await supabaseAdmin
      .from('school_classrooms')
      .select(
        `
        *,
        school_teachers!inner(user_id, institution_id)
      `
      )
      .eq('id', id)
      .single();

    if (classroomError || !classroomData) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Classroom not found' });
      return;
    }

    // Verificar acceso
    const teacherUserId = (classroomData as any).school_teachers.user_id;
    const institutionId = (classroomData as any).school_teachers.institution_id;

    // Check si es el docente o admin
    const { data: instData } = await supabaseAdmin
      .from('school_institutions')
      .select('admin_user_id')
      .eq('id', institutionId)
      .single();

    const isAdmin = instData?.admin_user_id === userId;
    const isTeacher = teacherUserId === userId;

    if (!isAdmin && !isTeacher) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    // Obtener dispositivos
    const { data: devices, error } = await supabaseAdmin
      .from('classroom_devices')
      .select('*')
      .eq('classroom_id', id)
      .order('student_name', { ascending: true });

    if (error) {
      logger.error('[Schools] Get devices error', { error });
      res.status(400).json({ error: 'QUERY_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ devices: devices || [] });
  } catch (error) {
    logger.error('[Schools] Get devices error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get devices' });
  }
});

/**
 * POST /api/schools/sessions
 * Iniciar sesión de clase (requiere ser docente)
 */
router.post('/sessions', requireAuth, async (req: Request, res: Response) => {
  try {
    const { classroomId, enforcementRules } = req.body || {};
    const userId = req.user!.id;

    if (!classroomId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'ClassroomId is required' });
      return;
    }

    // Verificar que el usuario es docente del aula
    const { data: classroomData, error: classroomError } = await supabaseAdmin
      .from('school_classrooms')
      .select(
        `
        *,
        school_teachers!inner(id, user_id, name)
      `
      )
      .eq('id', classroomId)
      .single();

    if (classroomError || !classroomData) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Classroom not found' });
      return;
    }

    const teacher = (classroomData as any).school_teachers;

    if (teacher.user_id !== userId) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only the classroom teacher can start a session' });
      return;
    }

    // Verificar si ya hay sesión activa
    const { data: activeSession } = await supabaseAdmin
      .from('class_sessions')
      .select('id')
      .eq('classroom_id', classroomId)
      .eq('is_active', true)
      .single();

    if (activeSession) {
      res.status(400).json({
        error: 'SESSION_EXISTS',
        message: 'There is already an active session for this classroom',
      });
      return;
    }

    // Crear sesión
    const { data, error } = await supabaseAdmin
      .from('class_sessions')
      .insert({
        classroom_id: classroomId,
        teacher_id: teacher.id,
        teacher_name: teacher.name,
        enforcement_rules: enforcementRules || { blockAll: true },
      })
      .select()
      .single();

    if (error) {
      logger.error('[Schools] Create session error', { error });
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    res.status(201).json({ session: data });
  } catch (error) {
    logger.error('[Schools] Create session error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create session' });
  }
});

/**
 * DELETE /api/schools/sessions/:id
 * Terminar sesión de clase
 */
router.delete('/sessions/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Verificar que el usuario es el docente de la sesión
    const { data: sessionData, error: sessionError } = await supabaseAdmin
      .from('class_sessions')
      .select(
        `
        *,
        school_teachers!inner(user_id)
      `
      )
      .eq('id', id)
      .single();

    if (sessionError || !sessionData) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
      return;
    }

    const teacherUserId = (sessionData as any).school_teachers.user_id;

    if (teacherUserId !== userId) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only the teacher can end this session' });
      return;
    }

    // Terminar sesión
    const { data, error } = await supabaseAdmin
      .from('class_sessions')
      .update({
        is_active: false,
        ended_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      logger.error('[Schools] End session error', { error });
      res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ session: data });
  } catch (error) {
    logger.error('[Schools] End session error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to end session' });
  }
});

/**
 * GET /api/schools/enforcement/:deviceId
 * Polling del agente - obtener reglas activas (requiere autenticación de dispositivo)
 */
router.get(
  '/enforcement/:deviceId',
  deviceEnforcementRateLimiter,
  requireDeviceAuth,
  async (req: Request, res: Response) => {
    try {
      const { deviceId } = req.params;

      // Verificar que el deviceId del token coincida con el deviceId de la ruta
      if (req.device?.device_id !== deviceId) {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Device ID mismatch - token does not match requested device',
        });
        return;
      }

      // Buscar dispositivo en classroom_devices
      const { data: deviceData, error: deviceError } = await supabaseAdmin
        .from('classroom_devices')
        .select('classroom_id')
        .eq('device_id', deviceId)
        .single();

      if (deviceError || !deviceData) {
        // Dispositivo no registrado - sin enforcement
        res.status(200).json({
          isBlocked: false,
          message: 'Device not registered',
        });
        return;
      }

      // Actualizar last_seen_at
      await supabaseAdmin
        .from('classroom_devices')
        .update({
          last_seen_at: new Date().toISOString(),
          status: 'online',
        })
        .eq('device_id', deviceId);

      // Buscar sesión activa para el aula
      const { data: sessionData, error: sessionError } = await supabaseAdmin
        .from('class_sessions')
        .select('*')
        .eq('classroom_id', deviceData.classroom_id)
        .eq('is_active', true)
        .single();

      if (sessionError || !sessionData) {
        // No hay clase activa
        res.status(200).json({
          isBlocked: false,
          message: 'No active class session',
        });
        return;
      }

      // Hay clase activa - aplicar enforcement
      res.status(200).json({
        isBlocked: true,
        sessionId: sessionData.id,
        teacherName: sessionData.teacher_name,
        startedAt: sessionData.started_at,
        enforcementRules: sessionData.enforcement_rules,
        message: `Clase en curso - ${sessionData.teacher_name}`,
      });
    } catch (error) {
      logger.error('[Schools] Enforcement polling error', { error });
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to get enforcement status' });
    }
  }
);

/**
 * GET /api/schools/reports/:institutionId/weekly
 * Obtener reporte semanal de la institución
 */
router.get('/reports/:institutionId/weekly', requireAuth, async (req: Request, res: Response) => {
  try {
    const { institutionId } = req.params;
    const userId = req.user!.id;

    // Verificar acceso
    const { data: institution, error: instError } = await supabaseAdmin
      .from('school_institutions')
      .select('admin_user_id')
      .eq('id', institutionId)
      .single();

    if (instError || !institution) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    if (institution.admin_user_id !== userId) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only the institution admin can view reports' });
      return;
    }

    // Calcular fecha de hace 7 días
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    // Obtener sesiones de la última semana
    const { data: sessions, error: sessionsError } = await supabaseAdmin
      .from('class_sessions')
      .select(
        `
        id,
        teacher_name,
        started_at,
        ended_at,
        school_classrooms!inner(
          name,
          institution_id
        )
      `
      )
      .eq('school_classrooms.institution_id', institutionId)
      .gte('started_at', weekAgo.toISOString())
      .order('started_at', { ascending: false });

    if (sessionsError) {
      logger.error('[Schools] Weekly report error', { error: sessionsError });
      res.status(400).json({ error: 'QUERY_FAILED', message: sessionsError.message });
      return;
    }

    // Calcular estadísticas
    const totalSessions = sessions?.length || 0;
    const totalMinutes = (sessions || []).reduce((acc, session) => {
      if (session.ended_at) {
        const duration =
          new Date(session.ended_at).getTime() - new Date(session.started_at).getTime();
        return acc + duration / 1000 / 60;
      }
      return acc;
    }, 0);

    // Obtener dispositivos activos
    const { data: devices } = await supabaseAdmin
      .from('classroom_devices')
      .select(
        `
        id,
        school_classrooms!inner(institution_id)
      `
      )
      .eq('school_classrooms.institution_id', institutionId);

    res.status(200).json({
      report: {
        period: {
          from: weekAgo.toISOString(),
          to: new Date().toISOString(),
        },
        totalSessions,
        totalMinutes: Math.round(totalMinutes),
        totalDevices: devices?.length || 0,
        sessions: sessions || [],
      },
    });
  } catch (error) {
    logger.error('[Schools] Weekly report error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate weekly report' });
  }
});

export default router;
