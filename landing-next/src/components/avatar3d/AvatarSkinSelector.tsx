'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AVATAR_SKINS, type AvatarSkin } from './types';

interface AvatarSkinSelectorProps {
  selectedSkinId?: string;
  onSkinSelect?: (skin: AvatarSkin) => void;
  onSkinChange?: () => void;
}

const PANEL_W = 348;
const PANEL_MAX_H = 320;
const CARD_H = 62;

export function AvatarSkinSelector({
  selectedSkinId,
  onSkinSelect,
  onSkinChange,
}: AvatarSkinSelectorProps) {
  const [selectedId, setSelectedId] = useState(selectedSkinId || AVATAR_SKINS[0].id);
  const [isOpen, setIsOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // El panel va por portal a <body>: el wrap del avatar tiene
  // transform:translate3d (drag) y un position:fixed adentro se
  // posiciona respecto al avatar, no al viewport — quedaba "montado"
  // y los clicks no llegaban.
  useEffect(() => setPortalReady(true), []);

  const selectedSkin = AVATAR_SKINS.find((skin) => skin.id === selectedId) || AVATAR_SKINS[0];

  // Posición fixed del panel: se abre hacia donde hay más lugar vertical
  // y se clampea al viewport (el avatar es draggable y puede estar en
  // cualquier borde de la pantalla).
  const computePos = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    const cols = 3;
    const rows = Math.ceil(AVATAR_SKINS.length / cols);
    const h = Math.min(PANEL_MAX_H, 44 + rows * CARD_H + 8);
    const w = PANEL_W;
    // Horizontal: centrado en el botón, clampeado.
    let left = r.left + r.width / 2 - w / 2;
    left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - w - 8));
    // Vertical: preferir arriba; si no entra, abajo; si tampoco, arriba
    // con scroll interno.
    const spaceAbove = r.top - 10;
    const spaceBelow = window.innerHeight - r.bottom - 10;
    let top: number;
    if (spaceAbove >= Math.min(h, 200) || spaceAbove >= spaceBelow) {
      top = r.top - 10 - h;
    } else {
      top = r.bottom + 10;
    }
    top = Math.min(Math.max(8, top), Math.max(8, window.innerHeight - h - 8));
    return { left, top };
  }, []);

  const openPanel = () => {
    setPos(computePos());
    setIsOpen(true);
  };

  const handleSelect = (skin: AvatarSkin) => {
    setSelectedId(skin.id);
    onSkinSelect?.(skin);
    onSkinChange?.();
    localStorage.setItem('byebut-avatar-skin', skin.id);
    setIsOpen(false);
  };

  useEffect(() => {
    const savedSkin = localStorage.getItem('byebut-avatar-skin');
    // Solo aceptar ids que existan — skins viejas (colores) ya no aplican.
    if (savedSkin && AVATAR_SKINS.some((s) => s.id === savedSkin)) {
      setSelectedId(savedSkin);
    }
  }, []);

  // Cerrar con click afuera / Escape / resize / scroll (el avatar se
  // puede arrastrar: si se mueve, el panel queda desalineado → cerrar).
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
    // que ignorarlo o scrollear la grilla cerraría el selector.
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

  // Reposicionar si el botón se movió sin cerrarse (raro, pero barato).
  useEffect(() => {
    if (!isOpen) return;
    const id = setInterval(() => setPos(computePos()), 500);
    return () => clearInterval(id);
  }, [isOpen, computePos]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : openPanel())}
        style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          border: `2px solid ${selectedSkin.borderColor}`,
          background: `linear-gradient(135deg, ${selectedSkin.primary}, ${selectedSkin.accent})`,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#0b1120',
          boxShadow: `0 0 10px ${selectedSkin.glowColor}40`,
        }}
        title="Cambiar personaje del avatar"
        aria-label="Cambiar personaje del avatar"
        aria-expanded={isOpen}
      >
        <selectedSkin.glyph size={15} />
      </button>

      {isOpen &&
        pos &&
        portalReady &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Elegí tu personaje"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              width: PANEL_W,
              maxHeight: PANEL_MAX_H,
              overflow: 'auto',
              background: 'rgba(11,17,32,0.97)',
              border: '1px solid rgba(16,185,129,0.35)',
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
              Elegí tu personaje
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 8,
              }}
            >
              {AVATAR_SKINS.map((skin) => {
                const active = selectedId === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => handleSelect(skin)}
                    title={skin.description}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      padding: '8px 4px',
                      minHeight: CARD_H - 12,
                      borderRadius: 10,
                      border: active
                        ? `2px solid ${skin.borderColor}`
                        : '1px solid rgba(255,255,255,0.1)',
                      background: active ? `${skin.primary}22` : 'rgba(255,255,255,0.03)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: active ? `0 0 12px ${skin.glowColor}35` : 'none',
                    }}
                  >
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        background: `linear-gradient(135deg, ${skin.primary}, ${skin.accent})`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#0b1120',
                        boxShadow: `inset 0 -6px 12px rgba(0,0,0,0.18)`,
                      }}
                    >
                      <skin.glyph size={20} />
                    </div>
                    <div
                      style={{
                        fontSize: 10,
                        color: active ? '#fff' : '#cbd5e1',
                        fontWeight: active ? 700 : 500,
                        lineHeight: 1.1,
                      }}
                    >
                      {skin.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
