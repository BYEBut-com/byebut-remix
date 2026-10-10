// Lead attribution utility
export function getLeadAttribution(urlString: string) {
  const params = new URLSearchParams(urlString);

  return {
    source: params.get('utm_source') || 'direct',
    medium: params.get('utm_medium') || 'none',
    campaign: params.get('utm_campaign') || 'none',
    content: params.get('utm_content') || null,
    referral: params.get('ref') || null,
  };
}

export function summarizeLeadAttribution(data: Array<{ source: string; campaign: string; count: number }>) {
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
