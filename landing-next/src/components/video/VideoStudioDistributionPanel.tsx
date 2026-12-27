'use client';

import { useState } from 'react';
import { Check, Copy, Radio, Share2 } from 'lucide-react';
import {
  buildShareIntentUrl,
  buildUtmUrl,
  SOCIAL_CHANNELS,
  VIDEO_STUDIO_DISTRIBUTION_PRESETS,
  type ShareNetworkId,
  type SocialChannelId,
} from '@/lib/socialChannels';

const SHARE_CAPABLE = new Set<SocialChannelId>(['telegram', 'whatsapp', 'x', 'facebook', 'reddit']);

export function VideoStudioDistributionPanel() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const presets = showAll
    ? VIDEO_STUDIO_DISTRIBUTION_PRESETS
    : VIDEO_STUDIO_DISTRIBUTION_PRESETS.slice(0, 4);

  const channelMap = new Map(SOCIAL_CHANNELS.map((c) => [c.id, c]));

  const copyUtm = async (id: SocialChannelId, campaign: string) => {
    const channel = channelMap.get(id);
    const tracked = buildUtmUrl('/video-studio', {
      source: id,
      medium: channel?.defaultUtmMedium ?? 'social',
      campaign,
      content: 'studio_export',
    });
    try {
      await navigator.clipboard.writeText(tracked);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Fallback silencioso si el navegador bloquea clipboard API
    }
  };

  return (
    <section
      aria-labelledby="video-studio-distribution-title"
      className="mt-10 rounded-2xl border border-white/10 bg-zinc-900/60 p-6 backdrop-blur-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-emerald-400">
            <Radio className="h-3.5 w-3.5" />
            Hub de Distribución
          </p>
          <h2
            id="video-studio-distribution-title"
            className="font-display text-xl font-semibold text-zinc-100"
          >
            Preparar salida y tracking UTM por red
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Copiá el enlace con atribución UTM para cada canal. La publicación automática queda
            desactivada hasta configurar credenciales y aprobar cada envío.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAll((prev) => !prev)}
          className="self-start rounded-lg border border-white/10 bg-zinc-950/70 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-emerald-500/40 hover:text-emerald-300 sm:self-center"
        >
          {showAll
            ? 'Ver solo canales principales (4)'
            : `Ver las ${VIDEO_STUDIO_DISTRIBUTION_PRESETS.length} redes del ecosistema`}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {presets.map((preset) => {
          const channel = channelMap.get(preset.id);
          const isConfigured = Boolean(channel?.url);
          const canShare = SHARE_CAPABLE.has(preset.id);

          return (
            <div
              key={preset.id}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-zinc-950/60 p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-100">{preset.label}</span>
                  <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    {preset.ratio}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{preset.format}</p>
                <p className="mt-2 font-mono text-[10px] text-zinc-500">
                  {isConfigured
                    ? `Canal configurado · ${channel?.automationMode}`
                    : `Pendiente env: ${channel?.envKey}`}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyUtm(preset.id, preset.campaign)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
                >
                  {copiedId === preset.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      UTM copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar UTM
                    </>
                  )}
                </button>

                {canShare && (
                  <a
                    href={buildShareIntentUrl(preset.id as ShareNetworkId, {
                      path: '/video-studio',
                      text: 'Estudio de Video en ByeBut: creá, editá y prepará clips con tracking UTM por canal.',
                      title: 'ByeBut Estudio de Video',
                      campaign: preset.campaign,
                      content: 'studio_export',
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Compartir en ${preset.label}`}
                    className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-zinc-900 p-1.5 text-zinc-300 transition-colors hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="sr-only">Compartir en {preset.label}</span>
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
