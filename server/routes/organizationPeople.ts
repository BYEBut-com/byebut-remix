import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

/**
 * ByeBut Backend - Organization People Routes
 * Empleados y departamentos por organización (enterprise segment).
 *
 * Montado en /api/v1/organizations (mismo middleware chain que organizations.ts).
 *
 * Endpoints:
 *   GET    /:orgId/employees?department_id=   - Listar empleados
 *   POST   /:orgId/employees                  - Crear empleado
 *   PATCH  /:orgId/employees/:employeeId      - Actualizar empleado
 *   DELETE /:orgId/employees/:employeeId      - Eliminar empleado
 *   GET    /:orgId/departments                - Listar departamentos
 *   POST   /:orgId/departments                - Crear departamento
 *   DELETE /:orgId/departments/:deptId        - Eliminar departamento
 */

const router = Router({ mergeParams: true });

const EmployeeSchema = z.object({
  full_name: z.string().min(1).max(255),
  email: z.string().email().optional(),
  job_title: z.string().max(255).optional(),
  department_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  status: z.enum(['active', 'inactive', 'invited']).optional(),
  hired_at: z.string().optional(),
});

const EmployeePatchSchema = EmployeeSchema.partial();

const DepartmentSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
});

/** Rol del caller en la org (owner|admin|member) o null si no pertenece. */
async function getOrgRole(orgId: string, userId: string): Promise<string | null> {
  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('owner_id, owner_user_id')
    .eq('id', orgId)
    .maybeSingle();
  if (!org) return null;
  if (org.owner_id === userId || org.owner_user_id === userId) return 'owner';
  const { data: member } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .maybeSingle();
  return member?.role ?? null;
}

function userId(req: Request): string | null {
  return (req as any).user?.id ?? null;
}

// ─── Employees ────────────────────────────────────────────────────────────────

router.get('/:orgId/employees', async (req: Request<{ orgId: string }>, res: Response) => {
  const uid = userId(req);
  const { orgId } = req.params;
  if (!uid) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const role = await getOrgRole(orgId, uid);
    if (!role) return res.status(403).json({ error: 'Forbidden' });

    let query = supabaseAdmin
      .from('organization_employees')
      .select('*, organization_departments(name)')
      .eq('org_id', orgId)
      .order('full_name', { ascending: true });

    const deptId = req.query.department_id as string | undefined;
    if (deptId) query = query.eq('department_id', deptId);

    const { data, error } = await query;
    if (error) {
      logger.error('[OrgPeople] list employees failed', { error: error.message, orgId });
      return res.status(500).json({ error: 'Failed to list employees' });
    }

    const employees = (data ?? []).map((e: any) => ({
      ...e,
      department_name: e.organization_departments?.name ?? null,
      organization_departments: undefined,
    }));

    res.json({ data: employees });
  } catch (error) {
    logger.error('[OrgPeople] list employees exception', { error, orgId });
    res.status(500).json({ error: 'Failed to list employees' });
  }

  return;
});

router.post('/:orgId/employees', async (req: Request<{ orgId: string }>, res: Response) => {
  const uid = userId(req);
  const { orgId } = req.params;
  if (!uid) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const parsed = EmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'validation_error', issues: parsed.error.issues });
    }
    const body = parsed.data;

    const role = await getOrgRole(orgId, uid);
    if (role !== 'owner' && role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can add employees' });
    }

    const { data, error } = await supabaseAdmin
      .from('organization_employees')
      .insert({
        org_id: orgId,
        full_name: body.full_name,
        email: body.email ?? null,
        job_title: body.job_title ?? null,
        department_id: body.department_id ?? null,
        user_id: body.user_id ?? null,
        status: body.status ?? 'active',
        hired_at: body.hired_at ?? null,
      })
      .select('*, organization_departments(name)')
      .single();

    if (error) {
      logger.error('[OrgPeople] create employee failed', { error: error.message, orgId });
      return res.status(400).json({ error: 'Failed to create employee' });
    }

    res.status(201).json({ employee: data });
  } catch (error) {
    logger.error('[OrgPeople] create employee exception', { error, orgId });
    res.status(500).json({ error: 'Failed to create employee' });
  }

  return;
});

router.patch(
  '/:orgId/employees/:employeeId',
  async (req: Request<{ orgId: string; employeeId: string }>, res: Response) => {
    const uid = userId(req);
    const { orgId, employeeId } = req.params;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const parsed = EmployeePatchSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'validation_error', issues: parsed.error.issues });
      }

      const role = await getOrgRole(orgId, uid);
      if (role !== 'owner' && role !== 'admin') {
        return res.status(403).json({ error: 'Only admins can update employees' });
      }

      const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
      for (const [k, v] of Object.entries(parsed.data)) {
        if (v !== undefined) update[k] = v;
      }

      const { data, error } = await supabaseAdmin
        .from('organization_employees')
        .update(update)
        .eq('id', employeeId)
        .eq('org_id', orgId)
        .select()
        .maybeSingle();

      if (error) {
        logger.error('[OrgPeople] update employee failed', { error: error.message });
        return res.status(500).json({ error: 'Failed to update employee' });
      }
      if (!data) return res.status(404).json({ error: 'Employee not found' });

      res.json({ employee: data });
    } catch (error) {
      logger.error('[OrgPeople] update employee exception', { error });
      res.status(500).json({ error: 'Failed to update employee' });
    }

    return;
  }
);

router.delete(
  '/:orgId/employees/:employeeId',
  async (req: Request<{ orgId: string; employeeId: string }>, res: Response) => {
    const uid = userId(req);
    const { orgId, employeeId } = req.params;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const role = await getOrgRole(orgId, uid);
      if (role !== 'owner' && role !== 'admin') {
        return res.status(403).json({ error: 'Only admins can remove employees' });
      }

      const { error } = await supabaseAdmin
        .from('organization_employees')
        .delete()
        .eq('id', employeeId)
        .eq('org_id', orgId);

      if (error) {
        logger.error('[OrgPeople] delete employee failed', { error: error.message });
        return res.status(500).json({ error: 'Failed to delete employee' });
      }

      res.status(204).send();
    } catch (error) {
      logger.error('[OrgPeople] delete employee exception', { error });
      res.status(500).json({ error: 'Failed to delete employee' });
    }

    return;
  }
);

// ─── Departments ──────────────────────────────────────────────────────────────

router.get('/:orgId/departments', async (req: Request<{ orgId: string }>, res: Response) => {
  const uid = userId(req);
  const { orgId } = req.params;
  if (!uid) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const role = await getOrgRole(orgId, uid);
    if (!role) return res.status(403).json({ error: 'Forbidden' });

    const { data: departments, error } = await supabaseAdmin
      .from('organization_departments')
      .select('id, org_id, name, description, created_at')
      .eq('org_id', orgId)
      .order('name', { ascending: true });

    if (error) {
      logger.error('[OrgPeople] list departments failed', { error: error.message, orgId });
      return res.status(500).json({ error: 'Failed to list departments' });
    }

    // Employee count por departamento
    const { data: employees } = await supabaseAdmin
      .from('organization_employees')
      .select('department_id')
      .eq('org_id', orgId);

    const counts = new Map<string, number>();
    for (const e of employees ?? []) {
      if (e.department_id) counts.set(e.department_id, (counts.get(e.department_id) ?? 0) + 1);
    }

    res.json({
      data: (departments ?? []).map((d: any) => ({
        ...d,
        employee_count: counts.get(d.id) ?? 0,
      })),
    });
  } catch (error) {
    logger.error('[OrgPeople] list departments exception', { error, orgId });
    res.status(500).json({ error: 'Failed to list departments' });
  }

  return;
});

router.post('/:orgId/departments', async (req: Request<{ orgId: string }>, res: Response) => {
  const uid = userId(req);
  const { orgId } = req.params;
  if (!uid) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const parsed = DepartmentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'validation_error', issues: parsed.error.issues });
    }

    const role = await getOrgRole(orgId, uid);
    if (role !== 'owner' && role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can create departments' });
    }

    const { data, error } = await supabaseAdmin
      .from('organization_departments')
      .insert({
        org_id: orgId,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
      })
      .select()
      .single();

    if (error) {
      logger.error('[OrgPeople] create department failed', { error: error.message, orgId });
      return res.status(400).json({ error: 'Failed to create department' });
    }

    res.status(201).json({ department: data });
  } catch (error) {
    logger.error('[OrgPeople] create department exception', { error, orgId });
    res.status(500).json({ error: 'Failed to create department' });
  }

  return;
});

router.delete(
  '/:orgId/departments/:deptId',
  async (req: Request<{ orgId: string; deptId: string }>, res: Response) => {
    const uid = userId(req);
    const { orgId, deptId } = req.params;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const role = await getOrgRole(orgId, uid);
      if (role !== 'owner' && role !== 'admin') {
        return res.status(403).json({ error: 'Only admins can delete departments' });
      }

      const { error } = await supabaseAdmin
        .from('organization_departments')
        .delete()
        .eq('id', deptId)
        .eq('org_id', orgId);

      if (error) {
        logger.error('[OrgPeople] delete department failed', { error: error.message });
        return res.status(500).json({ error: 'Failed to delete department' });
      }

      res.status(204).send();
    } catch (error) {
      logger.error('[OrgPeople] delete department exception', { error });
      res.status(500).json({ error: 'Failed to delete department' });
    }

    return;
  }
);

export default router;
