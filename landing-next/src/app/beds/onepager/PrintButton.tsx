'use client';

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-[#09090b] transition-colors hover:bg-cyan-300 print:hidden"
    >
      Imprimir / Guardar PDF
    </button>
  );
}
