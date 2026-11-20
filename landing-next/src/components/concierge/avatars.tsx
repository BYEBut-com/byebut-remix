/**
 * avatars.tsx - Roster procedural de ByeBut Guides.
 *
 * Cada avatar es SVG original (dominio público como inspiración, nunca
 * likeness con copyright). ViewBox 0 0 44 44. `speaking` anima boca/ojos.
 * Contrato: <AvatarFace id speaking /> — ver docs/GUIDES_AVATARES.md.
 */

export type AvatarId = 'neo' | 'nef' | 'tut' | 'drac' | 'kai' | 'sher';

export const AVATAR_IDS: AvatarId[] = ['neo', 'nef', 'tut', 'drac', 'kai', 'sher'];

export const AVATAR_META: Record<AvatarId, { name: string; archetype: string }> = {
  neo: { name: 'Neo', archetype: 'Android / IA clásica' },
  nef: { name: 'Nef', archetype: 'Elegancia ceremonial' },
  tut: { name: 'Tut', archetype: 'Guardián de datos' },
  drac: { name: 'Drac', archetype: 'Premium dramático' },
  kai: { name: 'Kai', archetype: 'Curioso extraterrestre' },
  sher: { name: 'Sher', archetype: 'Outsider directo' },
};

/** Segmento de sesión → avatar por defecto. */
export function avatarForSegment(segment?: string | null): AvatarId {
  switch (segment) {
    case 'families':
      return 'nef';
    case 'schools':
      return 'kai';
    case 'enterprise':
      return 'drac';
    default:
      return 'neo';
  }
}

const INK = '#0B1120';

function Eyes({
  speaking,
  color = '#A7F3D0',
  lit = '#34D399',
}: {
  speaking: boolean;
  color?: string;
  lit?: string;
}) {
  return (
    <>
      <circle
        cx="16"
        cy="19"
        r="2"
        fill={speaking ? lit : color}
        style={{ transformOrigin: '16px 19px' }}
      />
      <circle cx="28" cy="19" r="2" fill={color} />
    </>
  );
}

function Mouth({ speaking, color = '#34D399' }: { speaking: boolean; color?: string }) {
  return speaking ? (
    <ellipse
      cx="22"
      cy="29"
      rx="4"
      ry="5"
      fill={color}
      className="animate-[guideTalk_0.28s_ease-in-out_infinite_alternate]"
      style={{ transformOrigin: '22px 29px' }}
    />
  ) : (
    <path
      d="M16 28 Q22 33 28 28"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      fill="none"
    />
  );
}

function Face({ id, speaking }: { id: AvatarId; speaking: boolean }) {
  switch (id) {
    case 'neo':
      // Android: cabeza cuadrada redondeada + visor
      return (
        <g>
          <rect
            x="8"
            y="8"
            width="28"
            height="30"
            rx="9"
            fill={INK}
            stroke="#10B981"
            strokeWidth="1.5"
          />
          <rect x="12" y="15" width="20" height="9" rx="4.5" fill="#052e1f" />
          <circle cx="17" cy="19.5" r="1.8" fill={speaking ? '#34D399' : '#6EE7B7'} />
          <circle cx="27" cy="19.5" r="1.8" fill="#6EE7B7" />
          <Mouth speaking color="#34D399" />
          <circle cx="22" cy="33" r="1.4" fill="#10B981" />
        </g>
      );
    case 'nef':
      // Nefertiti: óvalo dorado, tocado, collares
      return (
        <g>
          <ellipse
            cx="22"
            cy="23"
            rx="15"
            ry="17"
            fill="#2A2118"
            stroke="#D4AF37"
            strokeWidth="1.5"
          />
          <path d="M10 12 Q22 2 34 12 L34 8 Q22 -2 10 8 Z" fill="#D4AF37" opacity="0.9" />
          <Eyes speaking color="#FDE68A" lit="#FBBF24" />
          <Mouth speaking color="#FBBF24" />
          <path
            d="M12 34 Q22 38 32 34"
            stroke="#D4AF37"
            strokeWidth="1.5"
            fill="none"
            opacity="0.7"
          />
        </g>
      );
    case 'tut':
      // Tutankamón: máscara dorada con franjas azules
      return (
        <g>
          <rect
            x="9"
            y="7"
            width="26"
            height="32"
            rx="8"
            fill="#1A1408"
            stroke="#EAB308"
            strokeWidth="1.5"
          />
          <rect x="13" y="13" width="18" height="6" rx="3" fill="#0B1120" />
          <Eyes speaking color="#FDE047" lit="#FACC15" />
          <rect x="14" y="26" width="16" height="3" rx="1.5" fill="#2563EB" opacity="0.8" />
          <rect x="15" y="30" width="14" height="3" rx="1.5" fill="#2563EB" opacity="0.6" />
          <Mouth speaking color="#EAB308" />
        </g>
      );
    case 'drac':
      // Drácula: pálido, puntas de pelo, capa alta, ojos rojos
      return (
        <g>
          <path d="M8 40 L10 14 Q22 6 34 14 L36 40 Q22 34 8 40 Z" fill="#3F0D12" />
          <circle cx="22" cy="22" r="12" fill="#E8E0D5" />
          <path d="M10 16 Q14 8 22 10 Q30 8 34 16 Q30 12 22 13 Q14 12 10 16 Z" fill="#1F2937" />
          <Eyes speaking color="#7F1D1D" lit="#EF4444" />
          <path
            d="M17 30 Q22 33 27 30"
            stroke="#7F1D1D"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
          {speaking && (
            <ellipse
              cx="22"
              cy="31"
              rx="3"
              ry="3.6"
              fill="#7F1D1D"
              className="animate-[guideTalk_0.28s_ease-in-out_infinite_alternate]"
              style={{ transformOrigin: '22px 31px' }}
            />
          )}
        </g>
      );
    case 'kai':
      // Alienígena: piel verde, ojos grandes negros, antena
      return (
        <g>
          <ellipse
            cx="22"
            cy="23"
            rx="14"
            ry="16"
            fill="#14532D"
            stroke="#4ADE80"
            strokeWidth="1.5"
          />
          <path
            d="M22 7 Q22 3 25 3"
            stroke="#4ADE80"
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
          />
          <circle cx="26" cy="3" r="1.6" fill="#4ADE80" />
          <ellipse cx="16" cy="20" rx="3.4" ry="4.4" fill="#020617" />
          <ellipse cx="28" cy="20" rx="3.4" ry="4.4" fill="#020617" />
          <circle cx="16" cy="20" r="1.2" fill={speaking ? '#4ADE80' : '#334155'} />
          <circle cx="28" cy="20" r="1.2" fill="#334155" />
          <Mouth speaking color="#4ADE80" />
        </g>
      );
    case 'sher':
      // Sher: capucha verde, rostro en sombra, sonrisa astuta
      return (
        <g>
          <path
            d="M10 40 Q8 16 22 8 Q36 16 34 40 Q22 32 10 40 Z"
            fill="#052e16"
            stroke="#16A34A"
            strokeWidth="1.5"
          />
          <ellipse cx="22" cy="24" rx="9" ry="10" fill="#0B1120" />
          <Eyes speaking color="#86EFAC" lit="#22C55E" />
          <path
            d="M17 31 Q22 35 27 30"
            stroke="#86EFAC"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    default:
      return (
        <g>
          <circle cx="22" cy="22" r="17" fill={INK} stroke="#10B981" strokeWidth="1.5" />
          <Eyes speaking />
          <Mouth speaking />
        </g>
      );
  }
}

export function AvatarFace({ id, speaking = false }: { id: AvatarId; speaking?: boolean }) {
  return (
    <svg viewBox="0 0 44 44" className="relative w-full h-full" aria-hidden="true">
      <Face id={id} speaking={speaking} />
    </svg>
  );
}
