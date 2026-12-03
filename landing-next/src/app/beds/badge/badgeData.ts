/**
 * Datos de las variantes del badge "Powered by BEDS-2026".
 * Los SVG son autocontenidos (sin dependencias externas) para que el
 * cliente los pueda pegar tal cual en su sitio.
 */

export interface BadgeVariant {
  id: 'dark' | 'light' | 'minimal';
  name: string;
  tagline: string;
  svg: string;
}

const DARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="64" viewBox="0 0 280 64" role="img" aria-label="Powered by BEDS — Energy Efficiency Device Standard">
  <rect x="1" y="1" width="278" height="62" rx="12" fill="#0B0F19" stroke="#22D3EE" stroke-opacity="0.55"/>
  <circle cx="30" cy="32" r="11" fill="none" stroke="#22D3EE" stroke-width="2"/>
  <path d="M24.5 32.5l3.8 3.8 6.7-7.3" fill="none" stroke="#22D3EE" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="50" y="27" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">Powered by BEDS</text>
  <text x="50" y="45" font-family="Arial, Helvetica, sans-serif" font-size="8.5" letter-spacing="1.6" fill="#7DD3FC">ENERGY EFFICIENCY DEVICE STANDARD</text>
</svg>`;

const LIGHT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="64" viewBox="0 0 280 64" role="img" aria-label="Powered by BEDS — Energy Efficiency Device Standard">
  <rect x="1" y="1" width="278" height="62" rx="12" fill="#FFFFFF" stroke="#0B0F19" stroke-opacity="0.25"/>
  <circle cx="30" cy="32" r="11" fill="none" stroke="#0891B2" stroke-width="2"/>
  <path d="M24.5 32.5l3.8 3.8 6.7-7.3" fill="none" stroke="#0891B2" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="50" y="27" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" fill="#0B0F19">Powered by BEDS</text>
  <text x="50" y="45" font-family="Arial, Helvetica, sans-serif" font-size="8.5" letter-spacing="1.6" fill="#0E7490">ENERGY EFFICIENCY DEVICE STANDARD</text>
</svg>`;

const MINIMAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="44" viewBox="0 0 240 44" role="img" aria-label="BEDS-2026 Verified — Energy Efficiency Device Standard">
  <text x="0" y="17" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700" fill="currentColor">BEDS-2026 Verified</text>
  <line x1="0" y1="24" x2="240" y2="24" stroke="currentColor" stroke-opacity="0.35"/>
  <text x="0" y="38" font-family="Arial, Helvetica, sans-serif" font-size="7.5" letter-spacing="1.4" fill="currentColor" fill-opacity="0.75">ENERGY EFFICIENCY DEVICE STANDARD</text>
</svg>`;

export const BADGE_VARIANTS: BadgeVariant[] = [
  {
    id: 'dark',
    name: 'Dark',
    tagline: 'Para fondos oscuros — el look oficial ByeBut.',
    svg: DARK_SVG,
  },
  {
    id: 'light',
    name: 'Light',
    tagline: 'Para fondos claros — mantiene el contraste del estándar.',
    svg: LIGHT_SVG,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    tagline: 'Sin caja, hereda el color del texto (currentColor).',
    svg: MINIMAL_SVG,
  },
];

/** URL pública de verificación de un badge BEDS emitido (kind='beds'). */
export function bedsVerifyUrl(refId: string): string {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://byebut.com').replace(/\/+$/, '');
  return `${site}/verify/beds/${encodeURIComponent(refId)}`;
}

/**
 * Snippet HTML de ejemplo que envuelve el SVG en un link de verificación.
 * `verifyUrl` debe ser la URL pública del badge emitido
 * (POST /api/v1/smart-tv/beds/badge → data.verify_absolute_url, o
 * bedsVerifyUrl('beds-<orgId>')). Sin ref real el link no verifica nada.
 */
export function badgeHtmlSnippet(svg: string, verifyUrl: string): string {
  return `<a href="${verifyUrl}" target="_blank" rel="noopener" aria-label="Verificado por BEDS-2026 — eficiencia energética">
  ${svg}
</a>`;
}
