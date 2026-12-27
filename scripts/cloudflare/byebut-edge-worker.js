export default {
  async fetch(request) {
    const url = new URL(request.url);
    const cf = request.cf || {};
    const data = {
      service: 'byebut-edge',
      ts: new Date().toISOString(),
      method: request.method,
      host: url.hostname,
      path: url.pathname,
      colo: cf.colo || null,
      country: cf.country || null,
      city: cf.city || null,
      region: cf.region || null,
      asn: cf.asn || null,
      asOrganization: cf.asOrganization || null,
      tlsVersion: cf.tlsVersion || null,
      httpProtocol: cf.httpProtocol || null,
      botScore:
        cf.botManagement && cf.botManagement.score !== undefined ? cf.botManagement.score : null,
      verifiedBot: cf.verifiedBotCategory || null,
      timezone: cf.timezone || null,
    };
    return new Response(JSON.stringify(data, null, 2), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  },
};
