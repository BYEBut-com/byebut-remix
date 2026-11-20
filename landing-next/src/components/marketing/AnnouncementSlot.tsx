'use client';

/**
 * AnnouncementSlot - publicidad propia no intrusiva (draft interno).
 *
 * Muestra como máximo UNA barra slim arriba de la página. Reglas:
 * - Feature flag `NEXT_PUBLIC_ANNOUNCEMENTS=on` (default OFF).
 * - Dismiss permanente por announcement id (localStorage).
 * - Máximo 3 impresiones por sesión (sessionStorage) — no persigue.
 * - Filtra por audiencia (segmento activo) y ventana startsAt/endsAt.
 * - Nunca es modal, nunca tapa CTAs, respeta prefers-reduced-motion.
 *
 * Fuente: src/config/announcements.ts (borradores curados internamente).
 * Cuando exista endpoint de content_brief, esta config se reemplaza por
 * fetch — la UI y las reglas quedan igual.
 */

import { useEffect, useMemo, useState } from 'react';
import { ANNOUNCEMENTS, type Announcement } from '@/config/announcements';

const DISMISS_KEY = 'byebut_announcement_dismissed';
const IMPRESSIONS_KEY = 'byebut_announcement_impressions';
const MAX_IMPRESSIONS_PER_SESSION = 3;

function announcementsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ANNOUNCEMENTS === 'on';
}

function readDismissed(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function isWithinWindow(a: Announcement, now: number): boolean {
  if (a.startsAt && now < new Date(a.startsAt).getTime()) return false;
  if (a.endsAt && now > new Date(a.endsAt).getTime()) return false;
  return true;
}

function pickAnnouncement(segment: string | null | undefined): Announcement | null {
  if (!announcementsEnabled() || typeof window === 'undefined') return null;

  const dismissed = readDismissed();
  const sessionCount = Number(sessionStorage.getItem(IMPRESSIONS_KEY) || '0');
  if (sessionCount >= MAX_IMPRESSIONS_PER_SESSION) return null;

  const now = Date.now();
  const candidates = ANNOUNCEMENTS.filter(
    (a) =>
      a.placement === 'banner' &&
      !dismissed.has(a.id) &&
      isWithinWindow(a, now) &&
      (!a.audience || !segment || a.audience.includes(segment))
  );

  // Mayor prioridad = más específico (con audience) primero; luego orden del config.
  candidates.sort((a, b) => (b.audience?.length ?? 0) - (a.audience?.length ?? 0));
  const pick = candidates[0] ?? null;
  if (pick) {
    sessionStorage.setItem(IMPRESSIONS_KEY, String(sessionCount + 1));
  }
  return pick;
}

export function AnnouncementSlot({ segment }: { segment?: string | null }) {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  useEffect(() => {
    setAnnouncement(pickAnnouncement(segment ?? null));
  }, [segment]);

  const dismiss = () => {
    if (!announcement) return;
    const dismissed = readDismissed();
    dismissed.add(announcement.id);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify([...dismissed]));
    } catch {
      // storage lleno/bloqueado: igual se oculta en esta vista
    }
    setAnnouncement(null);
  };

  const content = useMemo(() => announcement, [announcement]);
  if (!content) return null;

  return (
    <div
      role="region"
      aria-label="Anuncio de ByeBut"
      className="w-full border-b border-emerald-500/15 bg-gradient-to-r from-emerald-950/60 via-[#0B1120] to-emerald-950/60"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 sm:px-6">
        {content.eyebrow && (
          <span className="hidden sm:inline-flex shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
            {content.eyebrow}
          </span>
        )}
        <p className="min-w-0 flex-1 truncate text-xs text-slate-300 sm:text-sm">
          <span className="font-semibold text-white">{content.title}</span>
          <span className="hidden md:inline"> — {content.body}</span>
        </p>
        {content.ctaHref && content.ctaLabel && (
          <a
            href={content.ctaHref}
            className="shrink-0 rounded-full bg-emerald-500/90 px-3 py-1 text-[11px] font-semibold text-[#04110B] transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {content.ctaLabel}
          </a>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Cerrar anuncio"
          className="shrink-0 rounded-full p-1 text-slate-500 transition-colors hover:bg-white/5 hover:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path
              d="M1 1l12 12M13 1L1 13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
