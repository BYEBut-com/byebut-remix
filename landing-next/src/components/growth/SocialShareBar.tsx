'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react';
import {
  buildShareIntentUrl,
  buildUtmUrl,
  getConfiguredSocialChannels,
  type ShareNetworkId,
  type SocialTier,
} from '@/lib/socialChannels';

const SHARE_NETWORKS: ReadonlyArray<{ id: ShareNetworkId; label: string }> = [
  { id: 'telegram', label: 'Telegram' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'x', label: 'X' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'reddit', label: 'Reddit' },
];

export interface SocialShareBarProps {
  /** Path relativo dentro de byebut.com (ej: '/demo', '/factcheck', '/video-studio'). */
  path: string;
  /** Texto base para compartir (honesto, sin claims inventados). */
  text: string;
  /** Título opcional (usado en Reddit). */
  title?: string;
  /** Nombre de campaña UTM para atribución en leadAttribution.ts. */
  campaign: string;
  /** Etiqueta de ubicación UTM (utm_content). */
  content?: string;
  /** Mostrar también canales oficiales configurados. */
  showChannels?: boolean;
  /** Qué tiers de canales mostrar cuando showChannels=true. */
  channelTiers?: ReadonlyArray<SocialTier>;
  /** Clases extra del contenedor. */
  className?: string;
}

export function SocialShareBar({
  path,
  text,
  title,
  campaign,
  content,
  showChannels = false,
  channelTiers = ['primary'],
  className = '',
}: SocialShareBarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const tracked = buildUtmUrl(path, {
      source: 'copy_link',
      medium: 'share',
      campaign,
      content,
    });
    try {
      await navigator.clipboard.writeText(tracked);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencioso si el navegador bloquea clipboard API
    }
  };

  const channels = showChannels ? getConfiguredSocialChannels(channelTiers) : [];

  return (
    <div
      className={`rounded-2xl border border-white/10 bg-zinc-900/60 p-4 backdrop-blur-sm ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
          <Share2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>Compartir con tracking UTM</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SHARE_NETWORKS.map((net) => (
            <a
              key={net.id}
              href={buildShareIntentUrl(net.id, { path, text, title, campaign, content })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-zinc-950/70 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-500/40 hover:text-emerald-300"
            >
              {net.label}
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          ))}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar link
              </>
            )}
          </button>
        </div>
      </div>

      {channels.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/5 pt-3 text-xs text-zinc-400">
          <span>Canales oficiales:</span>
          {channels.map((channel) => (
            <a
              key={channel.id}
              href={channel.url!}
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-300 underline-offset-2 transition-colors hover:text-emerald-400 hover:underline"
            >
              {channel.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
