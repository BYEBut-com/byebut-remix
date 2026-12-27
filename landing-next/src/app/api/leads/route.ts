import { NextResponse } from 'next/server';
import { persistLeadEvent, getLeadAttribution } from '@/lib/leadAttribution';
import { retrySubmitLead } from '@/lib/crmIntegration';
import { recordLeadSubmission, recordEnterpriseInquiry } from '@/lib/metrics';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { verifyTurnstileToken } from '@/lib/turnstile';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body?.email || '')
      .trim()
      .toLowerCase();
    const source = String(body?.source || body?.utm_source || 'direct');
    const campaign = String(body?.campaign || body?.utm_campaign || 'general');
    const medium = String(body?.medium || body?.utm_medium || 'organic');
    const landingPage = String(body?.landingPage || '/');

    if (!email || !email.includes('@')) {
      recordLeadSubmission(false);
      return NextResponse.json({ success: false, message: 'Email inválido' }, { status: 400 });
    }

    // Cloudflare Turnstile — si TURNSTILE_SECRET_KEY está configurada, el token es obligatorio.
    const turnstile = await verifyTurnstileToken(
      body?.cfTurnstileToken,
      request.headers.get('cf-connecting-ip')
    );
    if (!turnstile.ok) {
      recordLeadSubmission(false);
      const message =
        turnstile.reason === 'missing'
          ? 'Verificación anti-bots requerida. Recargá la página e intentá de nuevo.'
          : turnstile.reason === 'unavailable'
            ? 'No se pudo verificar el anti-bots. Intentá más tarde.'
            : 'Verificación anti-bots fallida. Intentá de nuevo.';
      const status = turnstile.reason === 'unavailable' ? 503 : 403;
      return NextResponse.json({ success: false, message }, { status });
    }

    const attribution = getLeadAttribution(
      typeof window !== 'undefined' ? window.location.search : '',
      landingPage
    );
    const lead = {
      email,
      name: String(body?.name || 'Lead'),
      company: body?.company || undefined,
      role: body?.role || undefined,
      segment: body?.segment === 'schools' || body?.segment === 'school' ? 'schools' : 'corporate',
      source,
      interests: Array.isArray(body?.interests) ? body.interests : ['newsletter'],
      demoFeaturesViewed: Array.isArray(body?.demoFeaturesViewed) ? body.demoFeaturesViewed : [],
      timestamp: new Date().toISOString(),
      attribution: {
        ...attribution,
        source: source || attribution.source,
        campaign: campaign || attribution.campaign,
        medium: medium || attribution.medium,
      },
    };

    persistLeadEvent(email, source, campaign, {
      ...attribution,
      source: source || attribution.source,
      campaign: campaign || attribution.campaign,
      medium: medium || attribution.medium,
      landingPage,
    });

    // Record enterprise inquiry metrics
    const planInterest =
      Array.isArray(body?.interests) && body.interests[1]
        ? String(body.interests[1])
        : 'unspecified';
    recordEnterpriseInquiry(lead.segment, planInterest);

    const crmEnabled = process.env.NEXT_PUBLIC_CRM_ENABLED === 'true';
    if (crmEnabled) {
      const crmResult = await retrySubmitLead(lead as any, 3, 200);
      recordLeadSubmission(crmResult.success);
      return NextResponse.json({
        success: crmResult.success || true,
        storedLocally: true,
        source: lead.attribution.source,
        campaign: lead.attribution.campaign,
        crm: crmResult,
      });
    }

    // Persistir en el backend propio (Express → Postgres public.leads).
    // Antes este branch solo guardaba en localStorage del browser: el lead
    // "se capturaba" pero nunca llegaba a ningún sistema del negocio.
    let backendPersisted = false;
    try {
      const backendRes = await fetch(`${getBackendBaseUrl()}/api/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lead),
      });
      backendPersisted = backendRes.ok;
    } catch (backendErr) {
      console.warn('[Lead API] Backend persist failed', backendErr);
    }

    recordLeadSubmission(backendPersisted);
    return NextResponse.json({
      success: true,
      storedLocally: true,
      persisted: backendPersisted,
      source: lead.attribution.source,
      campaign: lead.attribution.campaign,
      message: backendPersisted
        ? 'Lead registrado.'
        : 'Lead capturado en local fallback; backend no disponible.',
    });
  } catch (error) {
    recordLeadSubmission(false);
    console.error('[Lead API] Error capturing lead', error);
    return NextResponse.json(
      { success: false, message: 'No se pudo guardar el lead' },
      { status: 500 }
    );
  }
}
