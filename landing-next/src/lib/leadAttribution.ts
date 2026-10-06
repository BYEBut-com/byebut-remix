export interface LeadAttribution {
  source: string;
  medium: string;
  campaign: string;
  content: string;
  referral: string;
  landingPage: string;
  referrer: string;
  sessionId: string;
  generatedAt: string;
}

export interface LeadAttributionEntry extends LeadAttribution {
  count: number;
}

export interface LeadAttributionSummary {
  total: number;
  sources: Record<string, number>;
  campaigns: Record<string, number>;
}

export function normalizeAttributionValue(value?: string | null, fallback = 'direct'): string {
  const normalized = (value ?? fallback).trim();
  if (!normalized) return fallback;
  return normalized
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/gi, '-');
}

export function getLeadAttribution(search?: string, pathnameOverride?: string): LeadAttribution {
  const searchString = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const params = new URLSearchParams(searchString);
  const source = params.get('utm_source') || params.get('source') || 'direct';
  const medium = params.get('utm_medium') || params.get('medium') || 'organic';
  const campaign = params.get('utm_campaign') || params.get('campaign') || 'general';
  const content = params.get('utm_content') || params.get('content') || 'landing';
  const referral = params.get('ref') || params.get('referrer') || '';
  const landingPage =
    pathnameOverride ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const referrer = typeof document !== 'undefined' ? document.referrer : '';
  const sessionId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return {
    source: normalizeAttributionValue(source),
    medium: normalizeAttributionValue(medium),
    campaign: normalizeAttributionValue(campaign),
    content: normalizeAttributionValue(content),
    referral: normalizeAttributionValue(referral, ''),
    landingPage: landingPage || '/',
    referrer: referrer || 'direct',
    sessionId,
    generatedAt: new Date().toISOString(),
  };
}

export function readStoredLeadEvents(): LeadAttributionEntry[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem('byebut_lead_events');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeStoredLeadEvents(entries: LeadAttributionEntry[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem('byebut_lead_events', JSON.stringify(entries));
}

export function persistLeadEvent(
  email: string,
  source: string,
  campaign: string,
  additional: Partial<LeadAttribution> = {}
): LeadAttributionEntry {
  const event = {
    ...getLeadAttribution(),
    ...additional,
    source: normalizeAttributionValue(source || additional.source || 'direct'),
    campaign: normalizeAttributionValue(campaign || additional.campaign || 'general'),
    count: 1,
    email,
  } as LeadAttributionEntry & { email: string };

  const entries = readStoredLeadEvents();
  const nextEntries = [...entries, event];
  writeStoredLeadEvents(nextEntries);
  return event;
}

export function summarizeLeadAttribution(
  items: Array<{ source: string; campaign: string; count: number }>
): LeadAttributionSummary {
  const sources: Record<string, number> = {};
  const campaigns: Record<string, number> = {};

  for (const item of items) {
    const sourceKey = normalizeAttributionValue(item.source || 'direct');
    const campaignKey = normalizeAttributionValue(item.campaign || 'general');

    sources[sourceKey] = (sources[sourceKey] ?? 0) + (item.count ?? 1);
    campaigns[campaignKey] = (campaigns[campaignKey] ?? 0) + (item.count ?? 1);
  }

  return {
    total: Object.values(sources).reduce((sum, value) => sum + value, 0),
    sources,
    campaigns,
  };
}
