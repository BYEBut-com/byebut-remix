import { Globe, EyeOff } from 'lucide-react';

interface EsgCertificationWorkflowProps {
  companyName?: string;
  co2SavedTn?: number;
}

export default function EsgCertificationWorkflow({}: EsgCertificationWorkflowProps) {
  return (
    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="esg-certification-workflow">
      {/* Workflow Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">
                EsgCertificationWorkflow: Certificación ESG & Widget iFrame
              </h3>
              <span className="text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-500/30 px-2.5 py-0.5 rounded-full uppercase">
                DEMO
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Guía a la organización para certificar su impacto medioambiental y publicar una insignia en vivo en su Intranet o sitio web corporativo.
            </p>
          </div>
        </div>
      </div>

      {/* Empty State */}
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-full text-amber-600 mb-4">
          <EyeOff className="w-8 h-8" />
        </div>
        <h4 className="text-lg font-black text-slate-900 mb-2">Sin datos de certificación ESG</h4>
        <p className="text-sm text-slate-500 max-w-md mb-6">
          El workflow de certificación, la firma criptográfica y el generador de widget iFrame para intranet estarán disponibles cuando el sistema esté conectado a datos reales de impacto.
        </p>
        <div className="px-4 py-2 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-amber-700 text-xs font-bold flex items-center gap-2">
            <EyeOff className="w-3.5 h-3.5" />
            DATOS DE EJEMPLO - Los datos mostrados son ilustrativos.
          </p>
        </div>
      </div>
    </div>
  );
}
