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
import crypto from 'crypto';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { createCheckoutPreference } from '../services/mercadoPago.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { deviceEnforcementRateLimiter } from '../middleware/rateLimiter.js';
import { logger } from '../services/logger.js';
import { getVcBridge, VcUnavailableError, VcTimeoutError } from '../services/vcBridge.js';
import { anchorOnChainAudited, getAnchor } from '../services/chainAnchor.js';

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

    // La institución se modela como account account_type='school' —
    // es lo que consumen /institutions/mine y /:id/dashboard.
    const { data: account, error } = await supabaseAdmin
      .from('accounts')
      .insert({
        account_type: 'school',
        account_name: name.trim(),
        owner_id: userId,
        subscription_tier: 'free',
        tenant_data: {
          country,
          student_count: studentCount || 0,
          plan: plan || 'pilot',
          contact_email: contactEmail,
          contact_phone: contactPhone || null,
        },
      })
      .select(
        'id, account_name, account_type, subscription_tier, tenant_data, owner_id, created_at'
      )
      .single();

    if (error) {
      logger.error('[Schools] Create institution error', { error });
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    const tenant = (account.tenant_data ?? {}) as Record<string, unknown>;
    // Bridge inmediato a organizations para reporting de carbono
    const carbonOrgId = await ensureOrgForInstitution(account);
    res.status(201).json({
      institution: {
        id: account.id,
        name: account.account_name,
        country: tenant.country,
        student_count: tenant.student_count,
        plan: tenant.plan,
        contact_email: tenant.contact_email,
        contact_phone: tenant.contact_phone,
        admin_user_id: account.owner_id,
        carbon_org_id: carbonOrgId,
        created_at: account.created_at,
      },
    });
  } catch (error) {
    logger.error('[Schools] Create institution error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create institution' });
  }
});

/**
 * Bridge escuela → organizations: las instituciones viven en `accounts`
 * (account_type='school') pero el reporting de carbono (Scope 1/2/3, EACs,
 * ESRS E1, forecast) opera sobre `organizations`/`organization_members`.
 * ensureOrgForInstitution crea (o reutiliza) la org espejo de forma
 * idempotente — settings.institution_account_id es la clave de vínculo.
 */
async function ensureOrgForInstitution(account: any): Promise<string | null> {
  try {
    const accountId = account?.id;
    if (!accountId) return null;

    const { data: existing } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('organization_type', 'school')
      .filter('settings->>institution_account_id', 'eq', accountId)
      .maybeSingle();
    if (existing?.id) return existing.id;

    const ownerId = account.owner_id;
    const tenant = (account.tenant_data ?? {}) as Record<string, unknown>;
    const slug = `school-${String(accountId).replace(/-/g, '').slice(0, 12)}`;

    const { data: org, error } = await supabaseAdmin
      .from('organizations')
      .insert({
        name: account.account_name,
        slug,
        owner_id: ownerId,
        owner_user_id: ownerId,
        organization_type: 'school',
        country: typeof tenant.country === 'string' ? tenant.country : null,
        settings: { institution_account_id: accountId },
      })
      .select('id')
      .single();

    if (error || !org) {
      logger.warn('[Schools] ensureOrgForInstitution insert failed', {
        account_id: accountId,
        error: error?.message,
      });
      return null;
    }

    const { error: memberError } = await supabaseAdmin.from('organization_members').insert({
      org_id: org.id,
      user_id: ownerId,
      role: 'owner',
      invited_at: new Date().toISOString(),
      accepted_at: new Date().toISOString(),
    });
    if (memberError) {
      logger.warn('[Schools] ensureOrgForInstitution owner member failed', {
        org_id: org.id,
        error: memberError.message,
      });
    }
    return org.id;
  } catch (e) {
    logger.warn('[Schools] ensureOrgForInstitution error', { error: String(e) });
    return null;
  }
}

/**
 * GET /api/schools/institutions/mine
 * Institución/es del usuario autenticado (admin). Debe registrarse ANTES de
 * /institutions/:id para que 'mine' no matchee como id.
 */
router.get('/institutions/mine', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // Las instituciones escolares se modelan como accounts con account_type='school'
    // (las tablas school_institutions/classrooms nunca existieron en el schema real).
    const { data: memberships, error } = await supabaseAdmin
      .from('account_members')
      .select(
        `account_id,
         member_role,
         account:accounts!inner(id, account_name, account_type, subscription_tier, tenant_data, owner_id)`
      )
      .eq('user_id', userId)
      .eq('status', 'active');

    if (error) {
      logger.error('[Schools] List my institutions error', { error });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list institutions' });
      return;
    }

    // Incluir también cuentas school propias aunque el owner no tenga fila en account_members
    const { data: ownedAccounts, error: ownedError } = await supabaseAdmin
      .from('accounts')
      .select('id, account_name, account_type, subscription_tier, tenant_data, owner_id')
      .eq('owner_id', userId)
      .eq('account_type', 'school');

    if (ownedError) {
      logger.error('[Schools] List owned institutions error', { error: ownedError });
    }

    const seen = new Set<string>();
    const institutions: any[] = [];
    const accountByInstitution = new Map<string, any>();

    const pushAccount = (account: any) => {
      if (!account || account.account_type !== 'school' || seen.has(account.id)) return;
      seen.add(account.id);
      accountByInstitution.set(account.id, account);
      const tenant = (account.tenant_data ?? {}) as Record<string, unknown>;
      institutions.push({
        id: account.id,
        name: account.account_name,
        country: typeof tenant.country === 'string' ? tenant.country : undefined,
        student_count: typeof tenant.student_count === 'number' ? tenant.student_count : undefined,
        plan: account.subscription_tier ?? undefined,
        contact_email: typeof tenant.contact_email === 'string' ? tenant.contact_email : undefined,
        created_at: undefined,
      });
    };

    for (const m of memberships ?? []) {
      pushAccount((m as any).account);
    }
    for (const a of ownedAccounts ?? []) {
      pushAccount(a);
    }

    // Lazy-provisioning del puente a organizations (idempotente): cada
    // institución expone carbon_org_id para el reporting Scope/ESRS.
    for (const inst of institutions) {
      const carbonOrgId = await ensureOrgForInstitution(accountByInstitution.get(inst.id));
      if (carbonOrgId) inst.carbon_org_id = carbonOrgId;
    }

    res.status(200).json({ institutions });
  } catch (error) {
    logger.error('[Schools] List my institutions error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list institutions' });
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

    // La institución es un account con account_type='school'
    const { data: account, error: instError } = await supabaseAdmin
      .from('accounts')
      .select(
        'id, account_name, account_type, subscription_tier, tenant_data, owner_id, created_at'
      )
      .eq('id', id)
      .maybeSingle();

    if (instError) {
      logger.error('[Schools] Get institution error', { error: instError });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get institution' });
      return;
    }
    if (!account || account.account_type !== 'school') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    // Acceso: owner/admin de la cuenta, miembro activo o docente registrado
    const isAdmin = account.owner_id === userId;
    let isMember = false;
    if (!isAdmin) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('id')
        .eq('account_id', id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      isMember = !!membership;
    }

    const { data: teacherData } = await supabaseAdmin
      .from('school_teachers')
      .select('id')
      .eq('institution_id', id)
      .eq('user_id', userId)
      .maybeSingle();

    const isTeacher = !!teacherData;

    if (!isAdmin && !isMember && !isTeacher) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    const tenant = (account.tenant_data ?? {}) as Record<string, unknown>;
    res.status(200).json({
      institution: {
        id: account.id,
        name: account.account_name,
        country: tenant.country,
        student_count: tenant.student_count,
        plan: tenant.plan ?? account.subscription_tier,
        contact_email: tenant.contact_email,
        contact_phone: tenant.contact_phone,
        admin_user_id: account.owner_id,
        created_at: account.created_at,
      },
      userRole: isAdmin || isMember ? 'school_admin' : 'school_teacher',
    });
  } catch (error) {
    logger.error('[Schools] Get institution error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get institution' });
  }
});

/**
 * GET /api/schools/institutions/:id/teachers
 * Listar docentes de la institución
 */
router.get('/institutions/:id/teachers', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const { data: teachers, error } = await supabaseAdmin
      .from('school_teachers')
      .select('id, user_id, name, role, status, created_at')
      .eq('institution_id', id)
      .order('created_at', { ascending: true });

    if (error) {
      logger.error('[Schools] List teachers error', { error });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list teachers' });
      return;
    }

    // Acceso: owner, miembro activo o docente de la institución
    const { data: account } = await supabaseAdmin
      .from('accounts')
      .select('owner_id, account_type')
      .eq('id', id)
      .maybeSingle();

    if (!account || account.account_type !== 'school') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    let hasAccess = account.owner_id === userId;
    if (!hasAccess) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('id')
        .eq('account_id', id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      hasAccess = !!membership;
    }
    if (!hasAccess) {
      const isTeacher = (teachers ?? []).some((t: any) => t.user_id === userId);
      hasAccess = isTeacher;
    }

    if (!hasAccess) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    res.status(200).json({ teachers: teachers ?? [] });
  } catch (error) {
    logger.error('[Schools] List teachers error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list teachers' });
  }
});

/**
 * POST /api/schools/institutions/:id/teachers
 * Agregar docente (solo owner/admin de la cuenta institucional)
 * Body: { user_id } o { email, name? }
 */
router.post('/institutions/:id/teachers', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const { user_id: targetUserId, email, name, role } = req.body || {};

    // Solo owner o miembro activo con rol admin/owner
    const { data: account } = await supabaseAdmin
      .from('accounts')
      .select('owner_id, account_type')
      .eq('id', id)
      .maybeSingle();

    if (!account || account.account_type !== 'school') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    let isAdmin = account.owner_id === userId;
    if (!isAdmin) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('member_role')
        .eq('account_id', id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      isAdmin = !!membership && ['owner', 'admin'].includes(membership.member_role);
    }

    if (!isAdmin) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only institution admins can add teachers' });
      return;
    }

    // Resolver user_id: directo o por email vía auth admin
    let resolvedUserId: string | null = targetUserId || null;
    if (!resolvedUserId && email) {
      const { data: usersPage } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const match = usersPage?.users?.find(
        (u) => u.email?.toLowerCase() === String(email).toLowerCase()
      );
      resolvedUserId = match?.id ?? null;
    }

    if (!resolvedUserId) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Provide user_id or a registered email',
      });
      return;
    }

    const { data: teacher, error } = await supabaseAdmin
      .from('school_teachers')
      .upsert(
        {
          institution_id: id,
          user_id: resolvedUserId,
          name: name || null,
          role: role || 'teacher',
          status: 'active',
        },
        { onConflict: 'institution_id,user_id' }
      )
      .select('id, user_id, name, role, status, created_at')
      .single();

    if (error) {
      logger.error('[Schools] Add teacher error', { error });
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    res.status(201).json({ teacher });
  } catch (error) {
    logger.error('[Schools] Add teacher error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to add teacher' });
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

    // La institución es un account con account_type='school'
    const { data: account, error: accountError } = await supabaseAdmin
      .from('accounts')
      .select('id, account_name, account_type, subscription_tier, tenant_data, owner_id')
      .eq('id', id)
      .maybeSingle();

    if (accountError) {
      logger.error('[Schools] Get institution account error', { error: accountError });
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get institution' });
      return;
    }
    if (!account || account.account_type !== 'school') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    // Acceso: owner de la cuenta o miembro activo
    let hasAccess = account.owner_id === userId;
    if (!hasAccess) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('id')
        .eq('account_id', id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      hasAccess = !!membership;
    }
    if (!hasAccess) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    const tenant = (account.tenant_data ?? {}) as Record<string, unknown>;

    // Miembros de la cuenta (docentes/admins/students según member_role)
    const { count: memberCount } = await supabaseAdmin
      .from('account_members')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', id)
      .eq('status', 'active');

    // Dispositivos vinculados a la cuenta (aulas/dispositivos usan devices_unified.account_id)
    const { count: deviceCount } = await supabaseAdmin
      .from('devices_unified')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', id);

    const { count: onlineCount } = await supabaseAdmin
      .from('devices_unified')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', id)
      .eq('status', 'online');

    // Aulas reales (school_classrooms) con nombre del docente
    const { data: classroomRowsRaw } = await supabaseAdmin
      .from('school_classrooms')
      .select('id, name, grade, subject, teacher_id, school_teachers(name)')
      .eq('institution_id', id)
      .order('created_at', { ascending: true });

    const classroomRows = (classroomRowsRaw ?? []).map((c: any) => ({
      id: c.id,
      name: c.name,
      grade: c.grade ?? null,
      subject: c.subject ?? null,
      teacherName: c.school_teachers?.name ?? null,
    }));

    // Sesión activa y dispositivos por aula (classroom_devices + class_sessions)
    const classroomIds = classroomRows.map((c) => c.id);
    const deviceStats = new Map<string, { total: number; online: number }>();
    const activeSessionByClassroom = new Map<string, string>();
    let classroomDevicesTotal = 0;
    let classroomDevicesOnline = 0;
    if (classroomIds.length > 0) {
      const [devicesResult, sessionsResult] = await Promise.all([
        supabaseAdmin
          .from('classroom_devices')
          .select('classroom_id, status')
          .in('classroom_id', classroomIds),
        supabaseAdmin
          .from('class_sessions')
          .select('classroom_id, started_at')
          .in('classroom_id', classroomIds)
          .eq('is_active', true)
          .is('ended_at', null),
      ]);
      for (const d of devicesResult.data ?? []) {
        const cur = deviceStats.get(d.classroom_id) ?? { total: 0, online: 0 };
        cur.total += 1;
        if (d.status === 'online') cur.online += 1;
        deviceStats.set(d.classroom_id, cur);
        classroomDevicesTotal += 1;
        if (d.status === 'online') classroomDevicesOnline += 1;
      }
      for (const s of sessionsResult.data ?? []) {
        if (!activeSessionByClassroom.has(s.classroom_id)) {
          activeSessionByClassroom.set(s.classroom_id, s.started_at);
        }
      }
    }

    const classrooms = classroomRows.map((c) => {
      const stats = deviceStats.get(c.id);
      return {
        ...c,
        activeSession: activeSessionByClassroom.has(c.id),
        sessionStartedAt: activeSessionByClassroom.get(c.id) ?? null,
        devicesOnline: stats?.online ?? 0,
        devicesTotal: stats?.total ?? 0,
      };
    });

    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    // Sesiones de clase de la última semana (vía classrooms de la institución)
    const { data: sessions } = await supabaseAdmin
      .from('class_sessions')
      .select('id, started_at, ended_at, classroom_id, school_classrooms!inner(institution_id)')
      .eq('school_classrooms.institution_id', id)
      .gte('started_at', weekAgo.toISOString());

    const totalSessions = sessions?.length ?? 0;
    const totalMinutes = (sessions ?? []).reduce((acc: number, s: any) => {
      if (s.ended_at) {
        return acc + (new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 60000;
      }
      return acc;
    }, 0);

    res.status(200).json({
      institution: {
        id: account.id,
        name: account.account_name,
        studentCount:
          typeof tenant.student_count === 'number'
            ? tenant.student_count
            : (memberCount ?? undefined),
        country: typeof tenant.country === 'string' ? tenant.country : undefined,
        plan: account.subscription_tier ?? undefined,
      },
      classrooms,
      weeklyReport: {
        totalSessions,
        totalMinutes: Math.round(totalMinutes),
        totalDevices: deviceCount ?? 0,
        devicesOnline: onlineCount ?? 0,
        classroomDevicesTotal: classroomDevicesTotal || (deviceCount ?? 0),
        classroomDevicesOnline: classroomDevicesOnline,
        totalMembers: memberCount ?? 0,
        period: {
          from: weekAgo.toISOString(),
          to: new Date().toISOString(),
        },
      },
      pendingAlerts: 0,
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

    // Verificar acceso a la institución: owner, miembro activo o docente
    const { data: account } = await supabaseAdmin
      .from('accounts')
      .select('id, owner_id')
      .eq('id', institutionId)
      .eq('account_type', 'school')
      .maybeSingle();

    if (!account) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    let hasAccess = account.owner_id === userId;
    if (!hasAccess) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('id')
        .eq('account_id', institutionId)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      hasAccess = !!membership;
    }
    if (!hasAccess) {
      const { data: teacherCheck } = await supabaseAdmin
        .from('school_teachers')
        .select('id')
        .eq('institution_id', institutionId)
        .eq('user_id', userId)
        .maybeSingle();
      hasAccess = !!teacherCheck;
    }

    if (!hasAccess) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'You must belong to this institution' });
      return;
    }

    // Auto-provisionar fila de docente si el usuario aún no la tiene
    // (el admin que crea su primer aula queda como docente de la misma)
    let { data: teacherData } = await supabaseAdmin
      .from('school_teachers')
      .select('id, name')
      .eq('institution_id', institutionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!teacherData) {
      const { data: member } = await supabaseAdmin
        .from('account_members')
        .select('display_name')
        .eq('account_id', institutionId)
        .eq('user_id', userId)
        .maybeSingle();

      const { data: created, error: teacherErr } = await supabaseAdmin
        .from('school_teachers')
        .insert({
          institution_id: institutionId,
          user_id: userId,
          name: member?.display_name || 'Docente',
          role: 'teacher',
        })
        .select('id, name')
        .single();

      if (teacherErr || !created) {
        logger.error('[Schools] Auto-provision teacher error', { error: teacherErr });
        res.status(400).json({ error: 'CREATE_FAILED', message: 'Failed to register teacher' });
        return;
      }
      teacherData = created;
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

    // Check si es el docente o admin de la cuenta institucional
    const { data: account } = await supabaseAdmin
      .from('accounts')
      .select('owner_id')
      .eq('id', institutionId)
      .maybeSingle();

    const isAdmin = account?.owner_id === userId;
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

    // Verificar acceso: la institución es un account account_type='school'
    const { data: account, error: instError } = await supabaseAdmin
      .from('accounts')
      .select('id, owner_id, account_type')
      .eq('id', institutionId)
      .maybeSingle();

    if (instError) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get institution' });
      return;
    }
    if (!account || account.account_type !== 'school') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Institution not found' });
      return;
    }

    // Admin de la cuenta o miembro activo
    let isAdmin = account.owner_id === userId;
    if (!isAdmin) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('member_role')
        .eq('account_id', institutionId)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      isAdmin = !!membership;
    }

    if (!isAdmin) {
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

// ============================================================================
// SCHOOL CREDENTIALS (diplomas → verifiable credentials + chain anchor)
// ============================================================================

/**
 * POST /api/schools/credentials
 * Emite un diploma como Verifiable Credential (W3C VC) y lo ancla en
 * ByeBut Chain L1. El solicitante debe ser owner o miembro activo de la
 * institución (account_type='school').
 *
 * Body:
 *   institution_id  string (required) — cuenta school
 *   student_ref     string (required) — id/referencia del estudiante
 *   student_name    string (optional)
 *   course_id       string (required)
 *   course_name     string (optional)
 *   grade           string (optional) — calificación final
 *   completion_date string (optional, ISO) — default now
 */
router.post('/credentials', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const {
      institution_id,
      student_ref,
      student_name,
      course_id,
      course_name,
      grade,
      completion_date,
    } = req.body || {};

    if (!institution_id || !student_ref || !course_id) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'institution_id, student_ref and course_id are required',
      });
      return;
    }

    // Verify requester belongs to the institution (owner or active member)
    const { data: account } = await supabaseAdmin
      .from('accounts')
      .select('id, account_name, owner_id')
      .eq('id', institution_id)
      .eq('account_type', 'school')
      .maybeSingle();

    if (!account) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'School institution not found' });
      return;
    }

    const isOwner = account.owner_id === userId;
    if (!isOwner) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('id')
        .eq('account_id', institution_id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      if (!membership) {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Not a member of this institution',
        });
        return;
      }
    }

    const issuedAt = completion_date || new Date().toISOString();
    // CredentialSubject (Rust) requiere id/type/issued_date; el resto de los
    // claims del diploma viajan en `extra` (serde flatten) dentro del VC.
    const credentialSubject = {
      id: `did:byebut:student:${student_ref}`,
      type: 'Diploma',
      issued_date: issuedAt,
      student_ref,
      student_name: student_name || null,
      course_id,
      course_name: course_name || null,
      institution_id,
      institution_name: account.account_name,
      grade: grade || null,
      completion_date: issuedAt,
      credential_type: 'Diploma',
      issuer: 'ByeBut School',
    };

    let vcResult: any;
    try {
      // organization_id stays undefined: verifiable_credentials.organization_id
      // has an FK to `organizations`, while schools live in `accounts`.
      // The institution is carried inside credentialSubject.institution_id.
      vcResult = await getVcBridge().issueCredential(
        userId,
        undefined,
        'Diploma',
        credentialSubject
      );
    } catch (vcError) {
      if (vcError instanceof VcUnavailableError || vcError instanceof VcTimeoutError) {
        res.status(503).json({
          error: 'VC_UNAVAILABLE',
          message: 'Verifiable credential service temporarily unavailable',
        });
        return;
      }
      throw vcError;
    }

    const vcId: string = vcResult?.vc_id;
    if (!vcId) {
      res.status(502).json({ error: 'VC_ISSUE_FAILED', message: 'VC engine did not return vc_id' });
      return;
    }

    // Persist in verifiable_credentials (same shape as /api/vc/carbon).
    // organization_id is NULL: FK points to `organizations`, schools are
    // `accounts` — the institution lives in credentialSubject.institution_id.
    const { error: dbError } = await supabaseAdmin.from('verifiable_credentials').insert({
      vc_id: vcId,
      user_id: userId,
      vc_type: 'Diploma',
      credential_json: vcResult.verifiable_credential,
      issuer_did: vcResult.verifiable_credential?.issuer ?? null,
      issuance_date: vcResult.issued_at ?? issuedAt,
      expiration_date: vcResult.verifiable_credential?.expiration_date ?? null,
      status: 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (dbError) {
      logger.error('[Schools] VC persist error', { error: dbError });
      res.status(500).json({ error: 'DB_ERROR', message: 'Failed to store credential' });
      return;
    }

    // Anchor on-chain — best-effort, audited, never blocks the response.
    const anchor = await anchorOnChainAudited(
      {
        kind: 'diploma',
        ref_id: vcId,
        userId,
        payload: {
          vc_id: vcId,
          vc_type: 'Diploma',
          student_ref,
          student_name: student_name || null,
          course_id,
          course_name: course_name || null,
          institution_id,
          institution_name: account.account_name,
          grade: grade || null,
          completion_date: issuedAt,
          credential_json: vcResult.verifiable_credential,
        },
      },
      req
    );

    res.status(201).json({
      credential: {
        vc_id: vcId,
        vc_type: 'Diploma',
        student_ref,
        course_id,
        institution_id,
        issued_at: vcResult.issued_at ?? issuedAt,
        verifiable_credential: vcResult.verifiable_credential,
      },
      chain_anchor: anchor
        ? {
            anchor_id: anchor.attestation.anchor_id,
            hash: anchor.attestation.hash,
            verify_url: `/api/v1/blockchain-l1/anchor/diploma/${vcId}`,
          }
        : null,
    });
  } catch (error) {
    logger.error('[Schools] Issue credential error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to issue credential' });
  }
});

/**
 * GET /api/schools/credentials/:vcId
 * Devuelve el diploma (VC) + estado de anclaje on-chain.
 * Acceso: el VC queda visible para el emisor (owner/miembro) — el endpoint
 * de verificación pública es /api/v1/blockchain-l1/anchor/diploma/:vcId.
 */
router.get('/credentials/:vcId', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const vcId = String(req.params.vcId);

    const { data: vc, error } = await supabaseAdmin
      .from('verifiable_credentials')
      .select('*')
      .eq('vc_id', vcId)
      .maybeSingle();

    if (error || !vc) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Credential not found' });
      return;
    }

    // Resolve the issuing institution from the VC subject (organization_id
    // column is NULL for diplomas — schools are `accounts`, not `organizations`).
    const subject = (vc.credential_json as any)?.credentialSubject ?? {};
    const institutionId = (subject.institution_id as string | undefined) ?? vc.organization_id;

    const isOwner = vc.user_id === userId;
    if (!isOwner && institutionId) {
      const { data: account } = await supabaseAdmin
        .from('accounts')
        .select('owner_id')
        .eq('id', institutionId)
        .maybeSingle();

      const ownerMatch = account?.owner_id === userId;
      if (!ownerMatch) {
        const { data: membership } = await supabaseAdmin
          .from('account_members')
          .select('id')
          .eq('account_id', institutionId)
          .eq('user_id', userId)
          .eq('status', 'active')
          .maybeSingle();
        if (!membership) {
          res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
          return;
        }
      }
    } else if (!isOwner) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied' });
      return;
    }

    const anchor = await getAnchor('diploma', vcId);

    res.status(200).json({
      credential: vc,
      chain_anchor: anchor && anchor.count > 0 ? anchor.attestations[0] : null,
    });
  } catch (error) {
    logger.error('[Schools] Get credential error', { error });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch credential' });
  }
});

// ─── Self-serve checkout B2B ────────────────────────────────────────────────
//
// POST /api/v1/schools/checkout { plan? }
//
// Único plan self-serve: 'pilot' (SCHOOL_PRICING.pilot — $1.000 USD, 60 días,
// hasta 100 alumnos). Los planes por alumno (basic/institutional) y on-premise
// quedan venta asistida vía /contact: el precio depende del student_count y
// no hay pasarela recurrente configurada para ese modelo todavía.
//
// Flujo: preference MP one-time (USD) → webhook `payment` con external_reference
// `schoolsub_<accountId>_<rand>` → rama schoolsub_ de mercadoPago.ts.
//
// OJO schema: accounts.subscription_tier tiene CHECK ('free','basic','premium',
// 'enterprise') — 'pilot' NO es un tier válido. El pilot se mapea a
// subscription_tier='premium' (100 devices/50 members ≈ límites del pilot) y
// el plan real + vencimiento viven en tenant_data.plan / plan_expires_at,
// que es lo que leen las rutas de schools para mostrar el plan.
// subscriptionTier.ts (middleware de límites) degrada a 'free' cuando
// plan_expires_at venció.
//
// NO se crea fila en `subscriptions` (esa tabla es el billing del USUARIO;
// el tier de la institución vive en accounts).

const SCHOOL_PILOT_PRICE_USD = 1000;
const SCHOOL_PILOT_DAYS = 60;
/** tenant_data.plan values que implican acceso pago vigente. */
const SCHOOL_PAID_PLANS = new Set(['pilot', 'basic', 'institutional', 'onpremise']);

router.post('/checkout', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const plan = typeof req.body?.plan === 'string' ? req.body.plan : 'pilot';

    if (plan !== 'pilot') {
      res.status(400).json({
        error: 'PLAN_NOT_SELF_SERVE',
        message:
          'Solo el plan Pilot ($1.000 USD / 60 días) tiene checkout self-serve. ' +
          'Para planes por alumno escribinos a contact@byebut.com.',
      });
      return;
    }

    // La institución del caller: la cuenta school más reciente que posee.
    const { data: account, error: accountError } = await supabaseAdmin
      .from('accounts')
      .select('id, account_name, subscription_tier, tenant_data')
      .eq('owner_id', userId)
      .eq('account_type', 'school')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (accountError) throw accountError;
    if (!account) {
      res.status(404).json({
        error: 'NO_SCHOOL_ACCOUNT',
        message:
          'No tenés una institución registrada. Creala primero en el onboarding de escuelas.',
        redirect: '/onboarding/school',
      });
      return;
    }

    const tenant = (account.tenant_data ?? {}) as Record<string, unknown>;
    const planName = typeof tenant.plan === 'string' ? tenant.plan : null;
    const expiresAt = typeof tenant.plan_expires_at === 'string' ? tenant.plan_expires_at : null;
    const tier = (account.subscription_tier as string) || 'free';
    const stillValid = expiresAt ? new Date(expiresAt).getTime() > Date.now() : false;
    // Plan pago vigente: tenant_data.plan pago con expiry futura, o un tier
    // pago del CHECK sin expiry (venta asistida no setea plan_expires_at).
    const hasPaidPlan =
      (planName !== null && SCHOOL_PAID_PLANS.has(planName) && stillValid) ||
      (planName === null && ['basic', 'premium', 'enterprise'].includes(tier));
    if (hasPaidPlan) {
      res.status(409).json({
        error: 'ALREADY_SUBSCRIBED',
        message: `La institución ya tiene el plan ${planName ?? tier} vigente${expiresAt ? ` hasta ${expiresAt}` : ''}.`,
      });
      return;
    }

    const payerEmail = req.user!.email;
    if (!payerEmail) {
      res.status(400).json({ error: 'payer_email_required' });
      return;
    }

    const externalReference = `schoolsub_${account.id}_${crypto.randomUUID().slice(0, 8)}`;
    const baseUrl = process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com';

    const preference = await createCheckoutPreference({
      items: [
        {
          title: `ByeBut School Pilot — ${account.account_name} (60 días, hasta 100 alumnos)`,
          quantity: 1,
          unitPrice: SCHOOL_PILOT_PRICE_USD,
          currencyId: 'USD',
        },
      ],
      payerEmail,
      externalReference,
      backUrls: {
        success: `${baseUrl}/dashboard/school?payment_status=approved`,
        failure: `${baseUrl}/dashboard/school?payment_status=failure`,
        pending: `${baseUrl}/dashboard/school?payment_status=pending`,
      },
      autoReturn: 'approved',
    });

    logger.info('[Schools] checkout created', {
      account_id: account.id,
      user_id: userId,
      externalReference,
    });

    res.status(200).json({
      success: true,
      checkout_url: preference.initPoint,
      external_reference: externalReference,
      plan: {
        id: 'school-pilot',
        price_usd: SCHOOL_PILOT_PRICE_USD,
        duration_days: SCHOOL_PILOT_DAYS,
        max_students: 100,
      },
    });
  } catch (error) {
    logger.error('[Schools] checkout failed', { error });
    res.status(500).json({
      error: 'checkout_failed',
      message: error instanceof Error ? error.message : 'Failed to create checkout',
    });
  }
});

export default router;
