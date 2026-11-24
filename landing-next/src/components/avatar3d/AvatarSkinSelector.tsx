'use client';

import { useState, useEffect } from 'react';
import { AVATAR_SKINS, type AvatarSkin } from './types';

interface AvatarSkinSelectorProps {
  selectedSkinId?: string;
  onSkinSelect?: (skin: AvatarSkin) => void;
  onSkinChange?: () => void;
}

export function AvatarSkinSelector({
  selectedSkinId,
  onSkinSelect,
  onSkinChange,
}: AvatarSkinSelectorProps) {
  const [selectedId, setSelectedId] = useState(selectedSkinId || AVATAR_SKINS[0].id);
  const [isOpen, setIsOpen] = useState(false);

  const selectedSkin = AVATAR_SKINS.find((skin) => skin.id === selectedId) || AVATAR_SKINS[0];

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

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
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
      >
        <selectedSkin.glyph size={15} />
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: 8,
            width: 252,
            maxHeight: 320,
            overflow: 'auto',
            background: 'rgba(11,17,32,0.96)',
            border: '1px solid rgba(16,185,129,0.3)',
            borderRadius: 12,
            padding: 12,
            zIndex: 10,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: '#e2e8f0', marginBottom: 8 }}>
            Elegí tu personaje
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {AVATAR_SKINS.map((skin) => (
              <button
                key={skin.id}
                type="button"
                onClick={() => handleSelect(skin)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  padding: 8,
                  borderRadius: 8,
                  border:
                    selectedId === skin.id
                      ? `2px solid ${skin.borderColor}`
                      : '1px solid rgba(255,255,255,0.1)',
                  background: selectedId === skin.id ? `${skin.primary}20` : 'transparent',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
                title={skin.description}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: `linear-gradient(135deg, ${skin.primary}, ${skin.accent})`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#0b1120',
                    marginBottom: 4,
                  }}
                >
                  <skin.glyph size={18} />
                </div>
                <div style={{ fontSize: 10, color: '#e2e8f0', fontWeight: 500 }}>{skin.name}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
