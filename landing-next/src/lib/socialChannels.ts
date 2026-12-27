/**
 * Registro central de canales sociales y helpers de distribución / UTM.
 *
 * Reglas de arquitectura (2026-12-27):
 * - Dominio canónico: `byebut.com` (vía env vars, skill `byebut-domain`).
 * - Cero handles inventados: cada red lee su URL desde `NEXT_PUBLIC_SOCIAL_*`.
 *   Solo `github` tiene default verificado (`https://github.com/byebut`).
 * - Las redes `primary` son las de presencia visible por defecto (footer/hub).
 * - Las redes `extended` / `crypto` están integradas en el ecosistema para
 *   distribución autónoma/programática, RSS, webhooks o comunidad sin saturar
 *   el footer principal.
 */

export type SocialChannelId =
  | 'youtube'
  | 'telegram'
  | 'facebook'
  | 'instagram'
  | 'github'
  | 'x'
  | 'substack'
  | 'discord'
  | 'twitch'
  | 'whatsapp'
  | 'reddit'
  | 'binance'
  | 'coinmarketcap';

export type SocialTier = 'primary' | 'extended' | 'crypto';

export type SocialAutomationMode =
  'rss_webhook' | 'bot_api' | 'manual_review' | 'github_actions' | 'share_intent';

export interface SocialChannelDefinition {
  id: SocialChannelId;
  label: string;
  tier: SocialTier;
  /** Variable de entorno pública para habilitar la URL oficial del canal. */
  envKey: string;
  /** URL resuelta (null si todavía no fue configurada por el usuario). */
  url: string | null;
  /** Campaña UTM por defecto al enlazar hacia byebut.com desde esta red. */
  defaultUtmMedium: string;
  /** Formato recomendado para distribución. */
  formatHint: string;
  /** Estrategia de automatización gratuita/aprobada. */
  automationMode: SocialAutomationMode;
  /** Indica si soporta intent de compartir directo sin API keys. */
  supportsShareIntent: boolean;
}

export function resolvePublicBaseUrl(): string {
  const raw =
    process.env.BYEBUT_PUBLIC_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.BYEBUT_DOMAIN ? `https://${process.env.BYEBUT_DOMAIN}` : '') ||
    'https://byebut.com';
  return raw.replace(/\/+$/, '');
}

function cleanEnvUrl(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed.replace(/\/+$/, '');
}

/**
 * Catálogo completo de canales oficiales de ByeBut.
 * Nota: en Next.js client bundles, `process.env.NEXT_PUBLIC_*` debe leerse
 * estáticamente para que el bundler lo inlinee en build-time.
 */
export const SOCIAL_CHANNELS: ReadonlyArray<SocialChannelDefinition> = [
  // ── Primary (visibles por defecto cuando tienen URL configurada) ────────
  {
    id: 'youtube',
    label: 'YouTube',
    tier: 'primary',
    envKey: 'NEXT_PUBLIC_SOCIAL_YOUTUBE_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE_URL),
    defaultUtmMedium: 'video',
    formatHint: 'Shorts 9:16 + demos largas 16:9',
    automationMode: 'manual_review',
    supportsShareIntent: false,
  },
  {
    id: 'telegram',
    label: 'Telegram',
    tier: 'primary',
    envKey: 'NEXT_PUBLIC_SOCIAL_TELEGRAM_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_TELEGRAM_URL),
    defaultUtmMedium: 'social',
    formatHint: 'Canal broadcast + alertas RSS',
    automationMode: 'bot_api',
    supportsShareIntent: true,
  },
  {
    id: 'facebook',
    label: 'Facebook',
    tier: 'primary',
    envKey: 'NEXT_PUBLIC_SOCIAL_FACEBOOK_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK_URL),
    defaultUtmMedium: 'social',
    formatHint: 'Página + Reels + grupos LatAm',
    automationMode: 'share_intent',
    supportsShareIntent: true,
  },
  {
    id: 'instagram',
    label: 'Instagram',
    tier: 'primary',
    envKey: 'NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL),
    defaultUtmMedium: 'social',
    formatHint: 'Reels 9:16 + carruseles',
    automationMode: 'manual_review',
    supportsShareIntent: false,
  },
  {
    id: 'github',
    label: 'GitHub',
    tier: 'primary',
    envKey: 'NEXT_PUBLIC_SOCIAL_GITHUB_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_GITHUB_URL) ?? 'https://github.com/byebut',
    defaultUtmMedium: 'community',
    formatHint: 'Releases, CLI, docs y repos públicos',
    automationMode: 'github_actions',
    supportsShareIntent: false,
  },

  // ── Extended (distribución autónoma / comunidad) ────────────────────────
  {
    id: 'x',
    label: 'X',
    tier: 'extended',
    envKey: 'NEXT_PUBLIC_SOCIAL_X_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_X_URL),
    defaultUtmMedium: 'social',
    formatHint: 'Hilos cortos + clips + updates',
    automationMode: 'share_intent',
    supportsShareIntent: true,
  },
  {
    id: 'substack',
    label: 'Substack',
    tier: 'extended',
    envKey: 'NEXT_PUBLIC_SOCIAL_SUBSTACK_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_SUBSTACK_URL),
    defaultUtmMedium: 'newsletter',
    formatHint: 'Ensayos técnicos + resumen semanal (RSS)',
    automationMode: 'rss_webhook',
    supportsShareIntent: false,
  },
  {
    id: 'discord',
    label: 'Discord',
    tier: 'extended',
    envKey: 'NEXT_PUBLIC_SOCIAL_DISCORD_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_DISCORD_URL),
    defaultUtmMedium: 'community',
    formatHint: 'Comunidad builders + webhooks',
    automationMode: 'rss_webhook',
    supportsShareIntent: false,
  },
  {
    id: 'twitch',
    label: 'Twitch',
    tier: 'extended',
    envKey: 'NEXT_PUBLIC_SOCIAL_TWITCH_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_TWITCH_URL),
    defaultUtmMedium: 'livestream',
    formatHint: 'Build-in-public + demos en vivo',
    automationMode: 'manual_review',
    supportsShareIntent: false,
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    tier: 'extended',
    envKey: 'NEXT_PUBLIC_SOCIAL_WHATSAPP_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_WHATSAPP_URL),
    defaultUtmMedium: 'messaging',
    formatHint: 'Canal / lista de difusión UY & LatAm',
    automationMode: 'share_intent',
    supportsShareIntent: true,
  },
  {
    id: 'reddit',
    label: 'Reddit',
    tier: 'extended',
    envKey: 'NEXT_PUBLIC_SOCIAL_REDDIT_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_REDDIT_URL),
    defaultUtmMedium: 'community',
    formatHint: 'Casos técnicos, factcheck y open tools',
    automationMode: 'share_intent',
    supportsShareIntent: true,
  },

  // ── Crypto / Ecosystem (presencia experimental $BYE) ────────────────────
  {
    id: 'binance',
    label: 'Binance Square',
    tier: 'crypto',
    envKey: 'NEXT_PUBLIC_SOCIAL_BINANCE_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_BINANCE_URL),
    defaultUtmMedium: 'social',
    formatHint: 'Notas de producto y transparencia $BYE (experimental)',
    automationMode: 'manual_review',
    supportsShareIntent: false,
  },
  {
    id: 'coinmarketcap',
    label: 'CoinMarketCap',
    tier: 'crypto',
    envKey: 'NEXT_PUBLIC_SOCIAL_CMC_URL',
    url: cleanEnvUrl(process.env.NEXT_PUBLIC_SOCIAL_CMC_URL),
    defaultUtmMedium: 'social',
    formatHint: 'Community updates (solo si $BYE está listado)',
    automationMode: 'manual_review',
    supportsShareIntent: false,
  },
];

export interface UtmOptions {
  source: SocialChannelId | string;
  medium?: string;
  campaign: string;
  content?: string;
}

/**
 * Construye una URL absoluta con tracking UTM compatible con
 * `landing-next/src/lib/leadAttribution.ts`.
 */
export function buildUtmUrl(pathOrUrl: string, options: UtmOptions): string {
  const base = resolvePublicBaseUrl();
  const isAbsolute = /^https?:\/\//i.test(pathOrUrl);
  const url = new URL(
    isAbsolute ? pathOrUrl : `${base}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`
  );

  url.searchParams.set('utm_source', options.source);
  if (options.medium) {
    url.searchParams.set('utm_medium', options.medium);
  }
  url.searchParams.set('utm_campaign', options.campaign);
  if (options.content) {
    url.searchParams.set('utm_content', options.content);
  }

  return url.toString();
}

/**
 * Devuelve solo los canales que tienen una URL oficial real configurada.
 */
export function getConfiguredSocialChannels(
  tiers?: ReadonlyArray<SocialTier>
): SocialChannelDefinition[] {
  return SOCIAL_CHANNELS.filter((channel) => {
    if (!channel.url) return false;
    if (tiers && !tiers.includes(channel.tier)) return false;
    return true;
  });
}

/**
 * URLs verificadas para `sameAs` en Schema.org Organization.
 * Nunca emite placeholders ni cuentas ajenas.
 */
export function getVerifiedSameAsUrls(): string[] {
  return getConfiguredSocialChannels()
    .map((channel) => channel.url)
    .filter((url): url is string => Boolean(url));
}

export type ShareNetworkId = 'telegram' | 'whatsapp' | 'x' | 'facebook' | 'reddit';

export interface SharePayload {
  path: string;
  text: string;
  title?: string;
  campaign: string;
  content?: string;
}

/**
 * Genera el intent URL nativo (sin SDK ni API keys pagos) para compartir
 * cualquier página o herramienta de ByeBut con UTM automático por red.
 */
export function buildShareIntentUrl(network: ShareNetworkId, payload: SharePayload): string {
  const trackedUrl = buildUtmUrl(payload.path, {
    source: network,
    medium: network === 'whatsapp' ? 'messaging' : network === 'reddit' ? 'community' : 'social',
    campaign: payload.campaign,
    content: payload.content,
  });

  const encodedUrl = encodeURIComponent(trackedUrl);
  const encodedText = encodeURIComponent(payload.text);
  const encodedTitle = encodeURIComponent(payload.title || payload.text);

  switch (network) {
    case 'telegram':
      return `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`;
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(`${payload.text} ${trackedUrl}`)}`;
    case 'x':
      return `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
    case 'reddit':
      return `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`;
  }
}

export const VIDEO_STUDIO_DISTRIBUTION_PRESETS: ReadonlyArray<{
  id: SocialChannelId;
  label: string;
  format: string;
  ratio: string;
  campaign: string;
}> = [
  {
    id: 'youtube',
    label: 'YouTube Shorts',
    format: 'MP4 vertical (≤60s) + link en descripción',
    ratio: '9:16',
    campaign: 'video_studio_shorts',
  },
  {
    id: 'instagram',
    label: 'Instagram Reels',
    format: 'MP4 vertical (≤90s) + CTA a link en bio',
    ratio: '9:16',
    campaign: 'video_studio_reels',
  },
  {
    id: 'facebook',
    label: 'Facebook Reels / Post',
    format: 'MP4 vertical o cuadrado + link con UTM',
    ratio: '9:16 / 1:1',
    campaign: 'video_studio_fb',
  },
  {
    id: 'telegram',
    label: 'Telegram Broadcast',
    format: 'Clip liviano + resumen 2 líneas + link directo',
    ratio: '16:9 / 9:16',
    campaign: 'video_studio_tg',
  },
  {
    id: 'x',
    label: 'X (Thread + Clip)',
    format: 'Clip ≤45s + gancho técnico + link en reply',
    ratio: '16:9 / 1:1',
    campaign: 'video_studio_x',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Canal',
    format: 'Mensaje breve + link directo sin fricción',
    ratio: '9:16',
    campaign: 'video_studio_wa',
  },
  {
    id: 'discord',
    label: 'Discord Webhook',
    format: 'Embed automático + preview + link de prueba',
    ratio: '16:9',
    campaign: 'video_studio_discord',
  },
  {
    id: 'substack',
    label: 'Substack Post',
    format: 'Embebe video / thumbnail + nota técnica',
    ratio: '16:9',
    campaign: 'video_studio_substack',
  },
  {
    id: 'reddit',
    label: 'Reddit Demo',
    format: 'Demo técnica honesta sin spam comercial',
    ratio: '16:9',
    campaign: 'video_studio_reddit',
  },
  {
    id: 'twitch',
    label: 'Twitch Highlight',
    format: 'Recorte de sesión build-in-public',
    ratio: '16:9',
    campaign: 'video_studio_twitch',
  },
  {
    id: 'binance',
    label: 'Binance Square',
    format: 'Update de producto + nota $BYE experimental',
    ratio: '16:9 / 1:1',
    campaign: 'video_studio_binance',
  },
  {
    id: 'coinmarketcap',
    label: 'CoinMarketCap',
    format: 'Actualización breve de ecosistema (post-listado)',
    ratio: '16:9',
    campaign: 'video_studio_cmc',
  },
];
