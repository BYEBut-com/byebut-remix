const fs = require('fs');
const path = require('path');
const filePath = path.join(__dirname, 'src', 'components', 'CorporateLanding.tsx');
const content = `import { Building2, Calendar, EyeOff, ArrowRight } from 'lucide-react';

interface CorporateLandingProps {
  onRequestDemo?: () => void;
}

export default function CorporateLanding({ onRequestDemo }: CorporateLandingProps) {
  return (
    <div className="bg-[#0a0a0a] min-h-screen font-sans text-white">
      <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2 text-center">
        <span className="inline-flex items-center gap-2 text-amber-400 text-xs font-bold">
          <EyeOff className="w-3.5 h-3.5" /> DATOS DE EJEMPLO - Vista preliminar.
        </span>
      </div>
      <section className="pt-20 pb-32">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center space-y-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5" /><span>Para empresas y gobiernos</span>
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-tight max-w-4xl mx-auto">
              Control centralizado con <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-amber-500">resultados medibles</span>
            </h1>
            <p className="text-slate-400 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
              Plataforma institucional.
            </p>
            <div className="pt-4 flex gap-4">
              <button onClick={onRequestDemo} className="px-8 py-4 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold rounded-2xl cursor-pointer">
                <Calendar className="w-5 h-5" /> Solicitar demo
              </button>
            </div>
        </div>
      </section>
    </div>
  );
}
`;
fs.writeFileSync(filePath, content, 'utf8');
console.log('File written');
