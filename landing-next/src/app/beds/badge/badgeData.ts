/**
 * Datos de las variantes del badge de snapshot BEDS auto-atestiguado.
 * Los SVG son autocontenidos (sin dependencias externas) para que el
 * cliente los pueda pegar tal cual en su sitio.
 */

export interface BadgeVariant {
  id: 'dark' | 'light' | 'minimal';
  name: string;
  tagline: string;
  svg: string;
}

const DARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="64" viewBox="0 0 280 64" role="img" aria-label="BEDS-2026 self-attested snapshot">
  <rect x="1" y="1" width="278" height="62" rx="12" fill="#0B0F19" stroke="#22D3EE" stroke-opacity="0.55"/>
  <circle cx="30" cy="32" r="11" fill="none" stroke="#22D3EE" stroke-width="2"/>
  <path d="M30 27v10" fill="none" stroke="#22D3EE" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="30" cy="23" r="1.2" fill="#22D3EE"/>
  <text x="50" y="27" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">BEDS data snapshot</text>
  <text x="50" y="45" font-family="Arial, Helvetica, sans-serif" font-size="8.5" letter-spacing="1.2" fill="#7DD3FC">SELF-ATTESTED · NOT CERTIFIED</text>
</svg>`;

const LIGHT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="64" viewBox="0 0 280 64" role="img" aria-label="BEDS-2026 self-attested snapshot">
  <rect x="1" y="1" width="278" height="62" rx="12" fill="#FFFFFF" stroke="#0B0F19" stroke-opacity="0.25"/>
  <circle cx="30" cy="32" r="11" fill="none" stroke="#0891B2" stroke-width="2"/>
  <path d="M30 27v10" fill="none" stroke="#0891B2" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="30" cy="23" r="1.2" fill="#0891B2"/>
  <text x="50" y="27" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" fill="#0B0F19">BEDS data snapshot</text>
  <text x="50" y="45" font-family="Arial, Helvetica, sans-serif" font-size="8.5" letter-spacing="1.2" fill="#0E7490">SELF-ATTESTED · NOT CERTIFIED</text>
</svg>`;

const MINIMAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="44" viewBox="0 0 240 44" role="img" aria-label="BEDS-2026 self-attested snapshot">
  <text x="0" y="17" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700" fill="currentColor">BEDS-2026 Snapshot</text>
  <line x1="0" y1="24" x2="240" y2="24" stroke="currentColor" stroke-opacity="0.35"/>
  <text x="0" y="38" font-family="Arial, Helvetica, sans-serif" font-size="7.5" letter-spacing="1.1" fill="currentColor" fill-opacity="0.75">SELF-ATTESTED · NOT CERTIFIED</text>
</svg>`;

export const BADGE_VARIANTS: BadgeVariant[] = [
  {
    id: 'dark',
    name: 'Dark',
    tagline: 'Para fondos oscuros.',
    svg: DARK_SVG,
  },
  {
    id: 'light',
    name: 'Light',
    tagline: 'Para fondos claros.',
    svg: LIGHT_SVG,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    tagline: 'Sin caja, hereda el color del texto (currentColor).',
    svg: MINIMAL_SVG,
  },
];

/** URL pública del snapshot BEDS emitido (kind='beds'). */
export function bedsVerifyUrl(refId: string, publicBaseUrl: string): string {
  return `${publicBaseUrl.replace(/\/+$/, '')}/verify/beds/${encodeURIComponent(refId)}`;
}

/**
 * Snippet HTML de ejemplo que envuelve el SVG en un link de verificación.
 * `verifyUrl` debe ser la URL pública del snapshot emitido
 * (POST /api/v1/smart-tv/beds/badge → data.verify_absolute_url, o
 * bedsVerifyUrl('beds-<orgId>', publicBaseUrl)). Sin ref real el link no verifica nada.
 */
export function badgeHtmlSnippet(svg: string, verifyUrl: string): string {
  return `<a href="${verifyUrl}" target="_blank" rel="noopener" aria-label="Consultar snapshot auto-atestiguado BEDS-2026">
  ${svg}
</a>`;
}
