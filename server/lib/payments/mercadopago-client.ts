import crypto from 'node:crypto';

const MP_API_BASE = 'https://api.mercadopago.com';

export interface MercadoPagoPreferenceItem {
  title: string;
  quantity: number;
  unit_price: number;
  currency_id?: string;
}

export interface MercadoPagoPreferenceInput {
  items: MercadoPagoPreferenceItem[];
  external_reference?: string;
  notification_url?: string;
  back_urls?: {
    success?: string;
    failure?: string;
    pending?: string;
  };
  auto_return?: 'approved' | 'all';
}

export interface MercadoPagoPreferenceResult {
  id: string;
  init_point: string;
  sandbox_init_point?: string;
  mode: 'live' | 'dev';
}

export interface MercadoPagoPaymentStatus {
  id: string;
  status: string;
  status_detail?: string;
  transaction_amount?: number;
  currency_id?: string;
  external_reference?: string;
  mode: 'live' | 'dev';
}

function getAccessToken(): string | null {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  return token && token.length > 0 ? token : null;
}

/**
 * Creates a Mercado Pago Checkout Pro preference.
 * Falls back to a deterministic dev/sandbox response if MERCADOPAGO_ACCESS_TOKEN is not set.
 */
export async function createPreference(
  preference: MercadoPagoPreferenceInput
): Promise<MercadoPagoPreferenceResult> {
  const token = getAccessToken();
  if (!token) {
    const devId = `dev-pref-${crypto.randomUUID()}`;
    return {
      id: devId,
      init_point: `https://sandbox.mercadopago.com.uy/checkout/v1/redirect?pref_id=${devId}`,
      sandbox_init_point: `https://sandbox.mercadopago.com.uy/checkout/v1/redirect?pref_id=${devId}`,
      mode: 'dev',
    };
  }

  const res = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(preference),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Mercado Pago createPreference failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as {
    id: string;
    init_point: string;
    sandbox_init_point?: string;
  };

  return {
    id: data.id,
    init_point: data.init_point,
    sandbox_init_point: data.sandbox_init_point,
    mode: 'live',
  };
}

/**
 * Fetches a Mercado Pago payment by ID.
 * Falls back to a dev stub when MERCADOPAGO_ACCESS_TOKEN is not configured.
 */
export async function getPayment(paymentId: string): Promise<MercadoPagoPaymentStatus> {
  const token = getAccessToken();
  if (!token) {
    return {
      id: paymentId,
      status: 'approved',
      status_detail: 'accredited',
      currency_id: 'UYU',
      mode: 'dev',
    };
  }

  const res = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Mercado Pago getPayment failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as {
    id: string | number;
    status: string;
    status_detail?: string;
    transaction_amount?: number;
    currency_id?: string;
    external_reference?: string;
  };

  return {
    id: String(data.id),
    status: data.status,
    status_detail: data.status_detail,
    transaction_amount: data.transaction_amount,
    currency_id: data.currency_id,
    external_reference: data.external_reference,
    mode: 'live',
  };
}

/**
 * Validates the Mercado Pago webhook x-signature HMAC-SHA256 header when
 * MERCADOPAGO_WEBHOOK_SECRET is configured. In dev mode without a secret, returns true.
 */
export function verifyWebhookSignature(
  xSignature: string | undefined,
  xRequestId: string | undefined,
  dataId: string | undefined
): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return true;
  }
  if (!xSignature || !xRequestId || !dataId) {
    return false;
  }

  const parts = Object.fromEntries(
    xSignature.split(',').map((kv) => {
      const [k, v] = kv.trim().split('=');
      return [k, v];
    })
  );

  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) {
    return false;
  }

  const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;
  const computed = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(computed, 'utf8'), Buffer.from(v1, 'utf8'));
  } catch {
    return false;
  }
}
