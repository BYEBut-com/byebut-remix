import Link from 'next/link';
import type { Metadata } from 'next';

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const titles: Record<string, string> = {
    gamer: 'Modo Pro: Reto Gamer Interactivo | ByeBut',
    pacto: 'Pacto Digital Familiar LocalFirst | ByeBut',
    bienvenida: 'Activación Express: Kit de Bienvenida | ByeBut',
    'espacio-comun': 'Desafío Sobremesa sin Pantallas | ByeBut',
  };

  return {
    title: titles[slug] || 'Sticker Inteligente | ByeBut',
    description: 'Experiencia interactiva del sticker inteligente de bienestar digital ByeBut.',
  };
}

export default async function QrRouterPage({ params }: Props) {
  const { slug } = await params;

  if (slug === 'gamer') {
    return (
      <div className="min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0e2a47] via-[#070d18] to-black">
        <div className="max-w-md w-full bg-[#0d1c2d] border border-[#1b859d]/40 rounded-3xl p-8 text-center shadow-2xl shadow-[#1b859d]/10">
          <div className="inline-block px-4 py-1.5 rounded-full bg-[#00e599]/15 border border-[#00e599]/40 text-[#00e599] text-xs font-black tracking-wider uppercase mb-6">
            ★ MODO PRO ACTIVADO ★
          </div>

          <div className="text-6xl mb-4 animate-bounce">😎🎮</div>

          <h1 className="text-3xl font-black tracking-tight mb-2 text-white">
            ¡Level Up tu Tiempo!
          </h1>
          <p className="text-sm text-[#94a3b8] mb-6">
            Scanneaste el sticker oficial de ByeBut. En este modo jugás a tope, cuidás tus ojos y no
            regalás tus horas al scroll infinito.
          </p>

          <div className="bg-[#081524] rounded-2xl p-5 border border-slate-800 text-left mb-6 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-400">
              <span>TU RANGO ACTUAL:</span>
              <span className="text-[#00e599]">GAMER PRO NIVEL 1</span>
            </div>
            <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
              <div className="bg-gradient-to-r from-[#1b859d] to-[#00e599] h-full w-4/5 rounded-full"></div>
            </div>
            <p className="text-xs text-slate-300">
              💡 <strong>Misión del día:</strong> Jugá 1 hora intensa a tu juego favorito y después
              30 min de descanso activo (caminar, mate con la familia o leer).
            </p>
          </div>

          <Link
            href="/"
            className="block w-full py-3.5 px-6 rounded-xl font-extrabold text-sm bg-gradient-to-r from-[#ff8a00] to-[#e65100] text-white shadow-lg shadow-[#ff8a00]/30 hover:scale-[1.02] transition-transform"
          >
            Descubrí ByeBut para tu Familia
          </Link>
        </div>
      </div>
    );
  }

  if (slug === 'pacto') {
    return (
      <div className="min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#144e5d] via-[#070d18] to-black">
        <div className="max-w-md w-full bg-[#0a2330] border border-[#38bdf8]/40 rounded-3xl p-8 text-center shadow-2xl shadow-[#38bdf8]/10">
          <div className="inline-block px-4 py-1.5 rounded-full bg-[#38bdf8]/15 border border-[#38bdf8]/40 text-[#38bdf8] text-xs font-black tracking-wider uppercase mb-6">
            🛡️ ESPACIO PROTEGIDO
          </div>

          <div className="text-6xl mb-4">🤝🔒</div>

          <h1 className="text-2xl font-black tracking-tight mb-2 text-white">
            Pacto Digital Familiar
          </h1>
          <p className="text-sm text-slate-300 mb-6">
            Este equipo cuenta con ByeBut <strong>LocalFirst</strong>. Los datos de uso viven en tu
            dispositivo y nunca se suben a servidores en la nube.
          </p>

          <div className="bg-[#051620] rounded-2xl p-5 border border-slate-800 text-left mb-6 space-y-3">
            <div className="text-xs font-bold text-[#00e599]">ACUERDOS ACTIVOS DEL EQUIPO:</div>
            <ul className="text-xs text-slate-300 space-y-2 list-disc list-inside">
              <li>Límites suaves acordados entre padres e hijos.</li>
              <li>Modo noche y descanso visual sin interrupciones.</li>
              <li>Cero venta de datos ni rastreo invasivo.</li>
            </ul>
          </div>

          <Link
            href="/dashboard"
            className="block w-full py-3.5 px-6 rounded-xl font-extrabold text-sm bg-gradient-to-r from-[#1b859d] to-[#13697d] text-white shadow-lg shadow-[#1b859d]/30 hover:scale-[1.02] transition-transform"
          >
            Ir al Dashboard Familiar
          </Link>
        </div>
      </div>
    );
  }

  if (slug === 'bienvenida') {
    return (
      <div className="min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#1b859d]/30 via-[#070d18] to-black">
        <div className="max-w-md w-full bg-[#0e1c2b] border border-slate-700 rounded-3xl p-8 text-center shadow-2xl">
          <div className="inline-block px-4 py-1.5 rounded-full bg-[#ff8a00]/15 border border-[#ff8a00]/40 text-[#ff8a00] text-xs font-black tracking-wider uppercase mb-6">
            ✨ ACTIVACIÓN EXPRESS
          </div>

          <h1 className="text-2xl font-black tracking-tight mb-2 text-white">
            ¡Hola Familia, Bienvenidos!
          </h1>
          <p className="text-sm text-slate-400 mb-6">
            Configurá el bienestar de tus hijos en 3 sencillos pasos:
          </p>

          <div className="space-y-3 text-left mb-6">
            <div className="flex items-center gap-3 bg-[#081320] p-3.5 rounded-xl border border-slate-800">
              <span className="w-7 h-7 rounded-full bg-[#ff8a00] flex items-center justify-center text-xs font-black">
                1
              </span>
              <span className="text-xs text-slate-200">Creá tu cuenta de padre en 1 minuto.</span>
            </div>
            <div className="flex items-center gap-3 bg-[#081320] p-3.5 rounded-xl border border-slate-800">
              <span className="w-7 h-7 rounded-full bg-[#1b859d] flex items-center justify-center text-xs font-black">
                2
              </span>
              <span className="text-xs text-slate-200">
                Instalá el agente en la compu o tablet.
              </span>
            </div>
            <div className="flex items-center gap-3 bg-[#081320] p-3.5 rounded-xl border border-slate-800">
              <span className="w-7 h-7 rounded-full bg-[#00e599] text-black flex items-center justify-center text-xs font-black">
                3
              </span>
              <span className="text-xs text-slate-200">¡Listo! Datos seguros y paz mental.</span>
            </div>
          </div>

          <Link
            href="/signup"
            className="block w-full py-3.5 px-6 rounded-xl font-extrabold text-sm bg-gradient-to-r from-[#00e599] to-[#10b981] text-black shadow-lg shadow-[#00e599]/20 hover:scale-[1.02] transition-transform"
          >
            Empezar Activación Gratis
          </Link>
        </div>
      </div>
    );
  }

  if (slug === 'co2') {
    return (
      <div className="min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0a3828] via-[#070d18] to-black">
        <div className="max-w-md w-full bg-[#052016] border border-[#00e599]/40 rounded-3xl p-8 text-center shadow-2xl shadow-[#00e599]/10">
          <div className="inline-block px-4 py-1.5 rounded-full bg-[#00e599]/15 border border-[#00e599]/40 text-[#00e599] text-xs font-black tracking-wider uppercase mb-6">
            🌱 HUELLA DE CARBONO • BYEBUT ECO
          </div>

          <div className="text-6xl mb-4">🌍⚡</div>

          <h1 className="text-2xl font-black tracking-tight mb-2 text-white">
            Menos Watts, Más Planeta
          </h1>
          <p className="text-sm text-slate-300 mb-6">
            ¡Felicitaciones! Al apagar pantallas y jugar en la vida real, tu familia reduce
            emisiones de CO₂ Scope 2 y Scope 3.
          </p>

          <div className="bg-[#03150e] rounded-2xl p-5 border border-emerald-900/60 text-left mb-6 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-400">
              <span>AHORRO ESTIMADO ESTE MES:</span>
              <span className="text-[#00e599] font-black">14.8 kg CO₂</span>
            </div>
            <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
              <div className="bg-gradient-to-r from-[#10b981] to-[#00e599] h-full w-3/4 rounded-full"></div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center pt-2">
              <div className="bg-[#052217] p-2.5 rounded-xl border border-emerald-800/40">
                <div className="text-lg font-black text-white">3.2</div>
                <div className="text-[10px] text-slate-400">Árboles equivalentes</div>
              </div>
              <div className="bg-[#052217] p-2.5 rounded-xl border border-emerald-800/40">
                <div className="text-lg font-black text-[#ff8a00]">28 kWh</div>
                <div className="text-[10px] text-slate-400">Energía evitada</div>
              </div>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="block w-full py-3.5 px-6 rounded-xl font-extrabold text-sm bg-gradient-to-r from-[#00e599] to-[#059669] text-black shadow-lg shadow-[#00e599]/20 hover:scale-[1.02] transition-transform"
          >
            Ver Reporte de Carbono Familiar
          </Link>
        </div>
      </div>
    );
  }

  // Fallback / Espacio común
  return (
    <div className="min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#281347] via-[#070d18] to-black">
      <div className="max-w-md w-full bg-[#180d2c] border border-[#a855f7]/40 rounded-3xl p-8 text-center shadow-2xl">
        <div className="inline-block px-4 py-1.5 rounded-full bg-[#f59e0b]/15 border border-[#f59e0b]/40 text-[#f59e0b] text-xs font-black tracking-wider uppercase mb-6">
          🏠 ZONA DE CONVIVENCIA
        </div>

        <div className="text-6xl mb-4 animate-pulse">🌙⏳</div>

        <h1 className="text-2xl font-black tracking-tight mb-2 text-white">
          Menos Pantalla, Más Sobremesa
        </h1>
        <p className="text-sm text-slate-300 mb-6">
          Activaste la zona libre de pantallas. Momento de mirarnos a los ojos, compartir una cena o
          jugar a algo juntos.
        </p>

        <div className="bg-[#100720] rounded-2xl p-6 border border-purple-900/50 text-center mb-6">
          <div className="text-3xl font-black text-[#f59e0b] mb-1">45:00</div>
          <div className="text-xs text-slate-400">DESAFÍO FAMILIAR EN CURSO</div>
        </div>

        <Link
          href="/"
          className="block w-full py-3.5 px-6 rounded-xl font-extrabold text-sm bg-gradient-to-r from-[#f59e0b] to-[#d97706] text-black shadow-lg shadow-[#f59e0b]/30 hover:scale-[1.02] transition-transform"
        >
          Volver a ByeBut
        </Link>
      </div>
    </div>
  );
}
