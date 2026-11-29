export interface LeadAttributionRecord {
  source: string;
  medium: string;
  campaign: string;
  content: string | null;
  referral: string | null;
  landingPage: string;
  referrer?: string;
  sessionId?: string;
  generatedAt?: string;
}

// Lead attribution utility
export function getLeadAttribution(
  urlString: string = '',
  landingPage: string = '/'
): LeadAttributionRecord {
  const normalizedUrl = urlString.startsWith('?') ? urlString.slice(1) : urlString;
  const params = new URLSearchParams(normalizedUrl);

  return {
    source: params.get('utm_source') || 'direct',
    medium: params.get('utm_medium') || 'none',
    campaign: params.get('utm_campaign') || 'none',
    content: params.get('utm_content') || null,
    referral: params.get('ref') || null,
    landingPage,
    referrer: params.get('referrer') || '',
    sessionId: params.get('session_id') || '',
    generatedAt: new Date().toISOString(),
  };
}

export function persistLeadEvent(
  email: string,
  source: string,
  campaign: string,
  metadata: Record<string, unknown> = {}
): void {
  if (typeof window === 'undefined') {
    return;
  }

  const key = 'byebut_lead_events';
  const existing = JSON.parse(localStorage.getItem(key) || '[]');
  const events = Array.isArray(existing) ? existing : [];

  events.push({
    email,
    source,
    campaign,
    capturedAt: new Date().toISOString(),
    metadata,
  });

  localStorage.setItem(key, JSON.stringify(events));
}

export function readStoredLeadEvents(): Array<{ source: string; campaign: string; count: number }> {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = JSON.parse(localStorage.getItem('byebut_lead_events') || '[]');
    if (!Array.isArray(raw)) return [];

    const grouped = new Map<string, Map<string, number>>();
    for (const event of raw) {
      const source = typeof event?.source === 'string' ? event.source : 'direct';
      const campaign = typeof event?.campaign === 'string' ? event.campaign : 'general';
      if (!grouped.has(source)) grouped.set(source, new Map());
      grouped.get(source)!.set(campaign, (grouped.get(source)!.get(campaign) ?? 0) + 1);
    }

    const items: Array<{ source: string; campaign: string; count: number }> = [];
    for (const [source, campaigns] of grouped) {
      for (const [campaign, count] of campaigns) {
        items.push({ source, campaign, count });
      }
    }
    return items;
  } catch {
    return [];
  }
}

export function summarizeLeadAttribution(
  data: Array<{ source: string; campaign: string; count: number }>
) {
  const summary = {
    total: 0,
    sources: {} as Record<string, number>,
    campaigns: {} as Record<string, number>,
  };

  for (const item of data) {
    summary.total += item.count;
    summary.sources[item.source] = (summary.sources[item.source] || 0) + item.count;
    summary.campaigns[item.campaign] = (summary.campaigns[item.campaign] || 0) + item.count;
  }

  return summary;
}
