import fs from 'node:fs';
const p = '.harness/strategy/portfolio.json';
const j = JSON.parse(fs.readFileSync(p, 'utf8'));
const today = '2026-11-30', review = '2026-12-14';
const mk = (o) => Object.assign({ audience: 'public', status: 'proposed', human_approval_required: true, next_review_at: review }, o);
j.opportunities.push(
  mk({
    id: 'mediaforge-api',
    title: 'MediaForge API — asset pipeline as-a-service (imagen/video/game assets) con billing por request',
    hypothesis: 'Exponer el pipeline de generación de media (rust-media-sidecar + game-dev assets + export-multi-platform) como API B2B con API keys, quota y metering — réplica del modelo Carbon API que ya quedó vendible E2E.',
    evidence_level: 'observed',
    sources: [
      { kind: 'repository', reference: '.harness/strategy/innovations.jsonl#innov-2026-11-30-010', observed_at: today, claim: 'Generación real PNG/JPG ~7s vía :8083; ~75% construido; faltan billing, docs públicas, storage_url, cola async.', evidence_level: 'observed' },
      { kind: 'repository', reference: 'server/routes/neural_media.ts:304-479; server/routes/publicApi.ts; server/routes/b2bMarketplace.ts', observed_at: today, claim: 'Patrón API keys+quota+metering ya implementado y probado en publicApi/b2bMarketplace/Carbon API.', evidence_level: 'observed' }
    ],
    options: [
      { id: 'metered-api-first', summary: 'API keys + quota mensual + metering por request sobre los endpoints existentes; docs en /developers; tiers free/pro/enterprise.', benefits: ['First-real-payment más rápido', 'Reusa patrones probados'], costs: ['Storage real de media_data pendiente', 'Rate limits y cola async para video'], risks: ['Costo/latencia de generación sin GPU — mitigar con tiers y cache'], reversibility: 'easy' },
      { id: 'studio-subscription', summary: 'Suscripción mensual al Media Studio completo en vez de API pura.', benefits: ['Ticket mayor'], costs: ['Compite con producto interno, no B2B'], risks: ['Menos diferenciable'], reversibility: 'moderate' }
    ],
    recommended_option_id: 'metered-api-first',
    acceptance_checks: ['Un request autenticado con API key genera imagen y descuenta quota medible.', 'Docs públicas en /developers describen contrato real.', 'storage_url o media_data servido de forma consumible.'],
    stop_condition: 'No prometer SLA de generación hasta medir latencia real por provider; no exponer endpoints sin rate limit.',
    axes: { revenue: 5, traction: 3, funding: 1, debt: 1 },
    match_terms: ['mediaforge', 'media_api', 'generate-image', 'generate-video', 'asset_pipeline', 'api_keys', 'neural_media', 'media-sidecar', 'billing_media']
  }),
  mk({
    id: 'games-b2b-esg',
    title: 'ByeBut Games B2B — white-label juegos provably-fair + ESG gaming verificable',
    hypothesis: 'Licenciar el motor de juegos provably-fair (commit-reveal) a operadores con export package, y diferenciar con reporting ESG por pantalla de juego vía BEDS-2026 — capability que nadie en el mercado tiene.',
    evidence_level: 'observed',
    sources: [
      { kind: 'repository', reference: '.harness/strategy/innovations.jsonl#innov-2026-11-30-011', observed_at: today, claim: '7 juegos casino commit-reveal + verify endpoints + play-money demo; ~65% motor; falta export package endpoint + SKU billing.', evidence_level: 'observed' },
      { kind: 'repository', reference: 'rust-game-dev-sidecar/src/modules/casino/*; docs/BEDS_GTM_CASINO.md', observed_at: today, claim: 'Pipeline B2B casino ya documentado en GTM; mismo comprador que BEDS.', evidence_level: 'observed' }
    ],
    options: [
      { id: 'export-package-first', summary: 'Endpoint de export (JS/HTML+manifest+docs integración) + licencia por operador.', benefits: ['Producto vendible concreto', 'Habilita vertical casino BEDS'], costs: ['Export es trabajo real, no detalle'], risks: ['Regulación gaming — mitigar play-money/B2B documentado'], reversibility: 'easy' },
      { id: 'esg-dashboard-first', summary: 'Dashboard ESG gaming antes que export.', benefits: ['Diferenciador narrativo'], costs: ['Depende de instrumentación de floor (dashboard casino hoy 503 honesto)'], risks: ['Vender reporting sin datos = churn'], reversibility: 'moderate' }
    ],
    recommended_option_id: 'export-package-first',
    acceptance_checks: ['Un operador puede descargar un paquete de juego funcional con manifest.', 'Fairness verificable públicamente por seed/nonce.', 'Billing SKU definido en pricing.ts si se lanza.'],
    stop_condition: 'No tocar límites de juego responsable ni copy de /games sin aprobación; no vender con dinero real hasta validación legal.',
    axes: { revenue: 4, traction: 3, funding: 2, debt: 1 },
    match_terms: ['games', 'casino', 'provably_fair', 'white_label', 'export_package', 'beds_casino', 'esg_gaming', 'game_dev']
  }),
  mk({
    id: 'community-engine-ui',
    title: 'Community Engine — exponer el backend de comunidad familiar existente como producto',
    hypothesis: 'El backend de comunidad (groups/messages/members en Supabase) está completo y sin UI; construir la experiencia de comunidad familiar convertirá usuarios beta en familias retenidas y generará contenido UGC para marketing orgánico.',
    evidence_level: 'observed',
    sources: [
      { kind: 'repository', reference: '.harness/strategy/innovations.jsonl#innov-2026-11-30-012', observed_at: today, claim: 'server/routes/community.ts:1-319 CRUD real con auth/roles/member_count; /community es solo landing marketing.', evidence_level: 'observed' },
      { kind: 'repository', reference: 'supabase/migrations community_groups/community_members', observed_at: today, claim: 'Tablas referenciadas por el backend — verificar existencia en schema vigente antes de UI.', evidence_level: 'inferred' }
    ],
    options: [
      { id: 'family-groups-first', summary: 'UI de grupos familiares + chat básico + invitar, scoped a vertical Families.', benefits: ['Retención beta', 'UGC para marketing'], costs: ['Moderación de contenido con menores (COPPA)'], risks: ['Requiere diseño de consentimiento para menores'], reversibility: 'easy' },
      { id: 'school-communities-first', summary: 'Mismo backend para comunidades escolares (patrón classrooms ya probado).', benefits: ['Ticket B2B mayor'], costs: ['Sales cycle más largo'], risks: ['Menos families piloto'], reversibility: 'easy' }
    ],
    recommended_option_id: 'family-groups-first',
    acceptance_checks: ['Un usuario crea grupo, invita miembro y ambos intercambian mensajes.', 'Consentimiento/privacidad de menores documentado antes de exponer datos de hijos.', 'Verificación de tablas community_* en schema vigente.'],
    stop_condition: 'No exponer datos de menores sin consentimiento parental explícito; no lanzar sin moderación básica.',
    axes: { revenue: 2, traction: 5, funding: 1, debt: 1 },
    match_terms: ['community', 'comunidad', 'groups', 'chat', 'families', 'familias', 'ugc', 'moderation']
  }),
  mk({
    id: 'efficiency-badge',
    title: 'Certified Efficiency Badge — BEDS badge + verify público + Carbon API como pitch B2B/ANII',
    hypothesis: 'Un badge de eficiencia energética verificable (HTML/SVG embeible + verificación pública Ed25519 + Carbon API) empaquetado como estándar soberano es el entregable que une traction B2B, ANII y first-real-payment.',
    evidence_level: 'observed',
    sources: [
      { kind: 'repository', reference: '.harness/strategy/innovations.jsonl#innov-2026-11-30-015', observed_at: today, claim: '~80% packaging: /beds/badge embeible, /verify/[kind]/[ref] público, carbon MRV+ESRS E1+Carbon API B2B E2E, Proof-of-Uptime Ed25519.', evidence_level: 'observed' }
    ],
    options: [
      { id: 'badge-verify-loop', summary: 'Cablear badge↔verify end-to-end + landing de conversión + endpoint de emisión.', benefits: ['S', 'Historia ANII fuerte', 'Reusa todo lo verificado'], costs: ['Caso de éxito piloto pendiente (kWh medidos)'], risks: ['Badge sin piloto es promesa — honesto'], reversibility: 'easy' },
      { id: 'full-esg-report', summary: 'Reporte ESG completo antes que badge.', benefits: ['Scope mayor'], costs: ['Más superficie, más tiempo'], risks: ['Dispersión'], reversibility: 'moderate' }
    ],
    recommended_option_id: 'badge-verify-loop',
    acceptance_checks: ['Un badge emitido resuelve a /verify con atestación verificable.', 'Landing explica el estándar con evidencia criptográfica.', 'Piloto con kWh medidos documentado o badge marcado beta honesto.'],
    stop_condition: 'No declarar certificación sin medición real de watts/kWh del dispositivo; no usar en marketing como estándar oficial.',
    axes: { revenue: 3, traction: 3, funding: 4, debt: 1 },
    match_terms: ['beds', 'badge', 'verify', 'certified', 'efficiency', 'carbon_api', 'esrs', 'esg', 'attestation', 'uptime']
  })
);
j.updated_at = today;
fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
console.log('opportunities now:', j.opportunities.length);
