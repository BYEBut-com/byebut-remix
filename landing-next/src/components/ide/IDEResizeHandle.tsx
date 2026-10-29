'use client';

import type { KeyboardEventHandler, PointerEventHandler } from 'react';

interface IDEResizeHandleProps {
  value: number;
  min: number;
  max: number;
  controls: string;
  label: string;
  onValueChange: (value: number) => void;
  onPointerDown: PointerEventHandler<HTMLDivElement>;
}

export function IDEResizeHandle({
  value,
  min,
  max,
  controls,
  label,
  onValueChange,
  onPointerDown,
}: IDEResizeHandleProps) {
  const handleKeyDown: KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

    event.preventDefault();
    const increment = event.shiftKey ? 50 : 10;
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    onValueChange(Math.min(max, Math.max(min, value + direction * increment)));
  };

  return (
    <div
      role="separator"
      aria-label={label}
      aria-controls={controls}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value} píxeles`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={onPointerDown}
      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-30 group hover:bg-blue-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 transition-colors"
      title={`${label}. Usa las flechas izquierda y derecha para ajustar`}
    >
      <div className="absolute inset-y-0 right-0 w-px bg-slate-800/80 group-hover:bg-blue-500/60 group-active:bg-blue-400 transition-colors" />
      <div className="absolute top-1/2 right-[-3px] -translate-y-1/2 h-10 w-1.5 rounded-full bg-slate-700 group-hover:bg-blue-500 group-focus-visible:bg-blue-500 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-all" />
    </div>
  );
}
