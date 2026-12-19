'use client';

/**
 * AvatarVault — vitrina "Mis avatares": lista los mints del usuario
 * (server /api/v1/avatars/mints + fallback localStorage) con nombre,
 * estado del anclaje, swatches de paleta y hash del spec.
 *
 * Mismo patrón visual que AvatarSkinSelector: botón propio en la
 * toolbar + panel fixed clampeado al viewport.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Vault } from 'lucide-react';
import { Spinner } from '@/components/ui/Spinner';
import { listAvatarMints, type AvatarMintRecord } from './avatarMint';

const PANEL_W = 300;
const PANEL_MAX_H = 340;

function paletteSwatches(rec: AvatarMintRecord): string[] {
  const p = rec.spec?.rig?.palette;
  if (!p) return [];
  const keys = ['shell', 'accent', 'primary', 'glow', 'detail'] as const;
  return keys
    .map((k) => p[k])
    .filter((v): v is number => typeof v === 'number')
    .map((v) => `#${v.toString(16).padStart(6, '0')}`);
}

function statusLabel(rec: AvatarMintRecord): { text: string; color: string } {
  if (rec.status === 'minted') return { text: 'Sellado · L1', color: '#34d399' };
  if (rec.status === 'failed') return { text: 'Falló', color: '#f87171' };
  return { text: 'Registrado', color: '#fbbf24' };
}

export function AvatarVault() {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mints, setMints] = useState<AvatarMintRecord[] | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Portal a <body>: el wrap del avatar tiene transform (drag) y un
  // position:fixed adentro se posiciona respecto al avatar, no al
  // viewport — mismo fix que AvatarSkinSelector.
  useEffect(() => setPortalReady(true), []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setMints(await listAvatarMints());
    } finally {
      setLoading(false);
    }
  }, []);

  const computePos = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    const w = PANEL_W;
    const h = Math.min(PANEL_MAX_H, 60 + (mints?.length ?? 0) * 74 + 8);
    let left = r.left + r.width / 2 - w / 2;
    left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - w - 8));
    const spaceAbove = r.top - 10;
    const spaceBelow = window.innerHeight - r.bottom - 10;
    let top: number;
    if (spaceAbove >= Math.min(h, 220) || spaceAbove >= spaceBelow) {
      top = r.top - 10 - h;
    } else {
      top = r.bottom + 10;
    }
    top = Math.min(Math.max(8, top), Math.max(8, window.innerHeight - h - 8));
    return { left, top };
  }, [mints?.length]);

  const toggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setPos(computePos());
    setIsOpen(true);
    void load();
  };

  // Cerrar con click afuera / Escape / movimiento (el avatar es draggable).
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    // Scroll con capture llega también desde adentro del panel — hay
    // que ignorarlo o scrollear la lista cerraría el vault.
    const onMove = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      setIsOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          border: '2px solid rgba(212,175,55,0.6)',
          background: 'rgba(212,175,55,0.15)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#d4af37',
        }}
        title="Mis avatares sellados"
        aria-label="Mis avatares sellados"
        aria-expanded={isOpen}
      >
        <Vault size={14} />
      </button>

      {isOpen &&
        pos &&
        portalReady &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Mis avatares"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              width: PANEL_W,
              maxHeight: PANEL_MAX_H,
              overflow: 'auto',
              background: 'rgba(11,17,32,0.97)',
              border: '1px solid rgba(212,175,55,0.35)',
              borderRadius: 14,
              padding: 12,
              zIndex: 60,
              boxShadow: '0 16px 48px rgba(0,0,0,0.55)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: '#e2e8f0',
                marginBottom: 10,
                letterSpacing: '0.02em',
              }}
            >
              Mis avatares sellados
            </div>

            {loading && !mints ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 11,
                  color: '#94a3b8',
                  padding: '8px 0',
                }}
              >
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-400"></div>
              </div>
            ) : !mints?.length ? (
              <div style={{ fontSize: 11, color: '#94a3b8', padding: '8px 0', lineHeight: 1.5 }}>
                Todavía no sellaste ninguno. Forjá un avatar único con los dados y sellalo acá.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {mints.map((rec) => {
                  const st = statusLabel(rec);
                  const swatches = paletteSwatches(rec);
                  const token = rec.tokenId ?? rec.anchorHash;
                  return (
                    <div
                      key={rec.specHash}
                      style={{
                        border: '1px solid rgba(255,255,255,0.08)',
                        borderRadius: 10,
                        padding: '8px 10px',
                        background: 'rgba(255,255,255,0.03)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: '#f1f5f9',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {rec.name}
                        </div>
                        <div
                          style={{
                            fontSize: 9,
                            fontWeight: 700,
                            color: st.color,
                            border: `1px solid ${st.color}55`,
                            borderRadius: 6,
                            padding: '1px 6px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {st.text}
                        </div>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          marginTop: 6,
                          fontSize: 9,
                          color: '#64748b',
                        }}
                      >
                        {swatches.length > 0 && (
                          <div style={{ display: 'flex', gap: 3 }}>
                            {swatches.map((c, i) => (
                              <div
                                key={i}
                                style={{
                                  width: 12,
                                  height: 12,
                                  borderRadius: 3,
                                  background: c,
                                  border: '1px solid rgba(255,255,255,0.15)',
                                }}
                              />
                            ))}
                          </div>
                        )}
                        <span style={{ fontFamily: 'monospace' }}>
                          {rec.specHash.slice(0, 10)}…
                        </span>
                        {token && (
                          <span style={{ fontFamily: 'monospace', marginLeft: 'auto' }}>
                            #{String(token).slice(0, 8)}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 9, color: '#475569', marginTop: 4 }}>
                        {new Date(rec.createdAt).toLocaleDateString('es-UY', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
