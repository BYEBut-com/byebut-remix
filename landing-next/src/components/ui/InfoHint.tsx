'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { HelpCircle } from 'lucide-react';

export interface InfoHintProps {
  /** Texto accesible del botón de ayuda */
  label: string;
  /** Título breve dentro de la ventanita */
  title?: string;
  /** Explicación corta al posicionarse o tocar */
  children: ReactNode;
  /** Enlace opcional "ver más" dentro del tooltip */
  href?: string;
  /** Texto del enlace opcional */
  linkLabel?: string;
  /** Posición del popover respecto al ícono */
  side?: 'top' | 'bottom';
  className?: string;
}

/**
 * Ventanita de ayuda (`?`) reutilizable para onboarding y embudo.
 * Se despliega con hover, foco de teclado y tap/click en móvil.
 */
export function InfoHint({
  label,
  title,
  children,
  href,
  linkLabel = 'Ver más',
  side = 'top',
  className = '',
}: InfoHintProps) {
  const [open, setOpen] = useState(false);
  const positionClass = side === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2';

  return (
    <span
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={label}
        aria-expanded={open}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-800/70 hover:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          role="tooltip"
          className={`absolute left-0 z-50 w-64 rounded-lg border border-zinc-700 bg-zinc-950 p-2.5 text-left text-xs leading-relaxed text-zinc-200 shadow-xl ${positionClass}`}
        >
          {title && <p className="font-semibold text-zinc-100">{title}</p>}
          <div className={title ? 'mt-1 text-zinc-300' : 'text-zinc-300'}>{children}</div>
          {href && (
            <Link
              href={href}
              className="mt-1.5 inline-block font-medium text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
            >
              {linkLabel}
            </Link>
          )}
        </div>
      )}
    </span>
  );
}
