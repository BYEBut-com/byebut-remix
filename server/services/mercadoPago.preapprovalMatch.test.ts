import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Tests para la reconciliación preapproval ↔ subscriptions:
 *  - selectAuthorizedPreapproval: matching por external_reference y por
 *    preapproval_plan_id (link verificable cuando MP no propaga la ref).
 *  - handlePreapprovalEvent (vía processWebhook): lookup con fallback de
 *    keys e idempotencia (webhook + attemptAutoCharge convergen).
 *
 * FORCE_SIMULATION_MODE=true en .env.test → el handler lee los datos del
 * preapproval desde event.simulation (mismo patrón que handlePaymentEvent).
 */

const mocks = vi.hoisted(() => ({
  preapprovalGet: vi.fn(),
  supabaseFrom: vi.fn(),
  processWithIdempotency: vi.fn(
    async (_id: string, _topic: string, _resource: string, processor: () => Promise<unknown>) =>
      processor()
  ),
}));

vi.mock('mercadopago', () => ({
  MercadoPagoConfig: class {},
  PreApproval: class {
    get = mocks.preapprovalGet;
    search = vi.fn();
  },
  PreApprovalPlan: class {},
  Preference: class {},
  Payment: class {
    get = vi.fn();
    search = vi.fn();
  },
  MerchantOrder: class {},
  Order: class {},
}));

vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.supabaseFrom },
}));

vi.mock('./webhookIdempotency.js', () => ({
  webhookIdempotency: { processWithIdempotency: mocks.processWithIdempotency },
}));

vi.mock('./dunningService.js', () => ({
  initializeDunningState: vi.fn(),
  updateDunningAfterRetry: vi.fn(),
}));

vi.mock('./revenueService.js', () => ({
  recordBillingLedgerEntry: vi.fn(),
}));

const { selectAuthorizedPreapproval, processWebhook } =
  await vi.importActual<typeof import('./mercadoPago.js')>('./mercadoPago.js');

describe('selectAuthorizedPreapproval', () => {
  const results = [
    {
      id: 'pre-fc',
      status: 'authorized',
      external_reference: 'fcsub_pro_u1_x',
      preapproval_plan_id: 'plan-fc',
    },
    {
      id: 'pre-fam',
      status: 'authorized',
      external_reference: '',
      preapproval_plan_id: 'plan-fam',
    },
    {
      id: 'pre-other',
      status: 'authorized',
      external_reference: 'signup-u2-family-9.99-9',
      preapproval_plan_id: 'plan-other',
    },
  ];

  it('matches by exact external_reference first', () => {
    const match = selectAuthorizedPreapproval(results, 'fcsub_pro_u1_x', 'plan-fam');
    expect(match?.id).toBe('pre-fc');
  });

  it('falls back to preapproval_plan_id when external_reference does not match (MP may not propagate it)', () => {
    // pre-fam tiene external_reference vacío — el caso real del flujo
    // init_point donde el plan no documenta external_reference.
    const match = selectAuthorizedPreapproval(results, 'signup-u1-family-9.99-1', 'plan-fam');
    expect(match?.id).toBe('pre-fam');
  });

  it('returns null when neither key matches (avoids cross-product false positives)', () => {
    expect(selectAuthorizedPreapproval(results, 'signup-u1-x', 'plan-unknown')).toBeNull();
  });

  it('accepts a single authorized preapproval only when no keys are given', () => {
    expect(selectAuthorizedPreapproval([results[0]])).toMatchObject({ id: 'pre-fc' });
    expect(selectAuthorizedPreapproval(results)).toBeNull();
  });
});

describe('handlePreapprovalEvent (via processWebhook)', () => {
  let subscriptionRow: any;

  beforeEach(() => {
    vi.clearAllMocks();
    subscriptionRow = {
      id: 'sub-1',
      user_id: 'user-1',
      status: 'trial',
      mp_preapproval_id: null,
      external_reference: 'signup-user-1-family-9.99-1',
      mercado_pago_id: 'plan-fam-1',
    };

    mocks.supabaseFrom.mockImplementation(() => {
      // Query de lookup: select().eq(col,val).maybeSingle()
      const filters: Array<[string, any]> = [];
      const matches = (obj: any) => obj != null && filters.every(([f, v]) => obj[f] === v);
      const query: any = {
        select: vi.fn(() => query),
        eq: vi.fn((f: string, v: any) => {
          filters.push([f, v]);
          return query;
        }),
        maybeSingle: vi.fn(async () => ({
          data: matches(subscriptionRow) ? subscriptionRow : null,
          error: null,
        })),
        single: vi.fn(async () => ({
          data: matches(subscriptionRow) ? { ...subscriptionRow } : null,
          error: matches(subscriptionRow) ? null : { message: 'Row not found' },
        })),
        update: vi.fn((payload: any) => {
          const uf: Array<[string, any]> = [];
          const uq: any = {
            eq: vi.fn((f: string, v: any) => {
              uf.push([f, v]);
              return uq;
            }),
            select: vi.fn(() => uq),
            single: vi.fn(async () => {
              const ok = subscriptionRow != null && uf.every(([f, v]) => subscriptionRow[f] === v);
              if (ok) {
                Object.assign(subscriptionRow, payload);
                return { data: { ...subscriptionRow }, error: null };
              }
              return { data: null, error: { message: 'Row not found' } };
            }),
            then: (res: any, rej: any) => Promise.resolve({ error: null }).then(res, rej),
          };
          return uq;
        }),
      };
      return query;
    });
  });

  const preapprovalEvent = (
    simulation: Record<string, unknown>,
    resource = '/preapprovals/pre-123'
  ) =>
    ({
      id: `evt-${Math.random()}`,
      topic: 'preapproval',
      action: 'updated',
      resource,
      receivedAt: new Date().toISOString(),
      simulation,
    }) as any;

  it('activates by external_reference fallback and links mp_preapproval_id', async () => {
    const result = await processWebhook(
      preapprovalEvent({
        status: 'authorized',
        external_reference: 'signup-user-1-family-9.99-1',
        preapproval_plan_id: 'plan-fam-1',
      })
    );

    expect(result).toMatchObject({ handled: true, action: 'preapproval_updated' });
    expect(subscriptionRow.status).toBe('active');
    expect(subscriptionRow.mp_preapproval_id).toBe('pre-123');
    expect(subscriptionRow.auto_renew).toBe(true);
  });

  it('is idempotent: second event for the same preapproval does not rewrite', async () => {
    const event = preapprovalEvent({
      status: 'authorized',
      external_reference: 'signup-user-1-family-9.99-1',
      preapproval_plan_id: 'plan-fam-1',
    });
    const first = await processWebhook(event);
    expect(first.action).toBe('preapproval_updated');

    const second = await processWebhook({ ...event, id: 'evt-second' });
    expect(second).toMatchObject({
      handled: true,
      action: 'preapproval_already_current',
      idempotent: true,
    });
    expect(subscriptionRow.status).toBe('active');
  });

  it('activates via mercado_pago_id (plan id) when external_reference is absent', async () => {
    subscriptionRow.external_reference = null; // MP no propagó la ref
    const result = await processWebhook(
      preapprovalEvent({
        status: 'authorized',
        preapproval_plan_id: 'plan-fam-1',
      })
    );

    expect(result).toMatchObject({ handled: true, action: 'preapproval_updated' });
    expect(subscriptionRow.status).toBe('active');
    expect(subscriptionRow.mp_preapproval_id).toBe('pre-123');
  });

  it('maps cancelled status instead of blindly activating', async () => {
    const result = await processWebhook(
      preapprovalEvent({
        status: 'cancelled',
        external_reference: 'signup-user-1-family-9.99-1',
      })
    );

    expect(result).toMatchObject({ handled: true, action: 'preapproval_updated' });
    expect(subscriptionRow.status).toBe('cancelled');
    expect(subscriptionRow.mp_preapproval_id).toBe('pre-123');
  });

  it('acknowledges without error when no local subscription matches', async () => {
    subscriptionRow = null;
    const result = await processWebhook(
      preapprovalEvent({ status: 'authorized', external_reference: 'unknown-ref' })
    );

    expect(result).toMatchObject({
      handled: true,
      action: 'preapproval_no_matching_subscription',
    });
  });
});
