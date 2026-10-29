import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const foreignParentId = '550e8400-e29b-41d4-a716-446655440002';
const rowId = '550e8400-e29b-41d4-a716-446655440010';

type FamilyRow = {
  id: string;
  parent_user_id: string;
  title: string;
  [key: string]: unknown;
};

const { authenticatedParentId, mockFrom, rows } = vi.hoisted(() => ({
  authenticatedParentId: '550e8400-e29b-41d4-a716-446655440001',
  mockFrom: vi.fn(),
  rows: {} as Record<string, FamilyRow | null>,
}));

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: mockFrom },
}));

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: Request, _res: Response, next: NextFunction) => {
    Object.assign(req, { user: { id: authenticatedParentId } });
    next();
  },
}));

import familyCalendarRoutes from './familyCalendar.js';
import familyAgreementsRoutes from './familyAgreements.js';

function makeMutationQuery(table: string) {
  let operation: 'update' | 'delete' | null = null;
  let updates: Record<string, unknown> = {};
  const filters: Array<[string, string]> = [];
  const executeMutation = async () => {
    const row = rows[table];
    const matchesOwnerAndId = Boolean(row && filters.every(([column, value]) => row[column] === value));

    if (!matchesOwnerAndId || !row) return { data: null, error: null };
    if (operation === 'update') {
      rows[table] = { ...row, ...updates };
      return { data: rows[table], error: null };
    }
    if (operation === 'delete') {
      rows[table] = null;
      return { data: { id: row.id }, error: null };
    }
    return { data: null, error: null };
  };
  const query = {
    update: vi.fn((values: Record<string, unknown>) => {
      operation = 'update';
      updates = values;
      return query;
    }),
    delete: vi.fn(() => {
      operation = 'delete';
      return query;
    }),
    eq: vi.fn((column: string, value: string) => {
      filters.push([column, value]);
      return query;
    }),
    select: vi.fn(() => query),
    single: vi.fn(executeMutation),
    maybeSingle: vi.fn(executeMutation),
  };
  return query;
}

function makeApp(router: typeof familyCalendarRoutes) {
  const app = express();
  app.use(express.json());
  app.use('/', router);
  return app;
}

describe('family mutation ownership', () => {
  beforeEach(() => {
    rows.family_calendar = {
      id: rowId,
      parent_user_id: foreignParentId,
      title: 'Evento de otra familia',
    };
    rows.family_agreements = {
      id: rowId,
      parent_user_id: foreignParentId,
      title: 'Acuerdo de otra familia',
    };
    mockFrom.mockReset().mockImplementation((table: string) => makeMutationQuery(table));
  });

  it('does not update another parent’s calendar event and returns a safe 404', async () => {
    const response = await request(makeApp(familyCalendarRoutes))
      .put(`/${rowId}`)
      .send({ title: 'Cambio no autorizado' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'UPDATE_FAILED', message: 'Resource not found' });
    expect(rows.family_calendar).toEqual({
      id: rowId,
      parent_user_id: foreignParentId,
      title: 'Evento de otra familia',
    });
  });

  it('does not delete another parent’s calendar event and returns a safe 404', async () => {
    const response = await request(makeApp(familyCalendarRoutes)).delete(`/${rowId}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'DELETE_FAILED', message: 'Resource not found' });
    expect(rows.family_calendar).toEqual({
      id: rowId,
      parent_user_id: foreignParentId,
      title: 'Evento de otra familia',
    });
  });

  it('does not update another parent’s agreement and returns a safe 404', async () => {
    const response = await request(makeApp(familyAgreementsRoutes))
      .put(`/${rowId}`)
      .send({ title: 'Cambio no autorizado' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'UPDATE_FAILED', message: 'Resource not found' });
    expect(rows.family_agreements).toEqual({
      id: rowId,
      parent_user_id: foreignParentId,
      title: 'Acuerdo de otra familia',
    });
  });

  it('does not allow a parent to transfer ownership through an update body', async () => {
    rows.family_calendar = {
      id: rowId,
      parent_user_id: authenticatedParentId,
      title: 'Evento propio',
    };

    const response = await request(makeApp(familyCalendarRoutes))
      .put(`/${rowId}`)
      .send({ title: 'Evento actualizado', parent_user_id: foreignParentId });

    expect(response.status).toBe(200);
    expect(rows.family_calendar).toEqual({
      id: rowId,
      parent_user_id: authenticatedParentId,
      title: 'Evento actualizado',
    });
  });

  it('keeps agreement ownership bound to the authenticated parent', async () => {
    rows.family_agreements = {
      id: rowId,
      parent_user_id: authenticatedParentId,
      title: 'Acuerdo propio',
    };

    const response = await request(makeApp(familyAgreementsRoutes))
      .put(`/${rowId}`)
      .send({ title: 'Acuerdo actualizado', parent_user_id: foreignParentId });

    expect(response.status).toBe(200);
    expect(rows.family_agreements).toEqual({
      id: rowId,
      parent_user_id: authenticatedParentId,
      title: 'Acuerdo actualizado',
    });
  });
});
