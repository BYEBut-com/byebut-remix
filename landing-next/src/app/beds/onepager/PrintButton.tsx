'use client';

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-[#0B0F19] transition-colors hover:bg-cyan-300 print:hidden"
    >
      Imprimir / Guardar PDF
    </button>
  );
}
