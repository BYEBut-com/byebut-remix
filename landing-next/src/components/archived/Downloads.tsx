'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui';
import { ScrollReveal } from '@/components/ui';

type OSType = 'windows' | 'mac' | 'linux' | 'unknown';

const downloads = {
  windows: {
    name: 'Windows',
    icon: '🪟',
    file: 'ByeButAgent_Windows.zip',
    size: '44 KB',
    version: '1.0.0',
    description: 'Instalador para Windows 10/11 (64-bit)',
  },
  mac: {
    name: 'macOS',
    icon: '🍎',
    file: 'ByeButAgent_macOS.tar.gz',
    size: '27 KB',
    version: '1.0.0',
    description: 'Instalador para macOS 10.15+',
  },
  linux: {
    name: 'Linux',
    icon: '🐧',
    file: 'ByeButAgent_Linux.tar.gz',
    size: '28 KB',
    version: '1.0.0',
    description: 'Instalador para Ubuntu/Debian',
  },
};

export function Downloads() {
  const [os, setOS] = useState<OSType>('unknown');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;

    const detectOS = (): OSType => {
      const userAgent = navigator.userAgent.toLowerCase();
      if (userAgent.includes('win')) return 'windows';
      if (userAgent.includes('mac')) return 'mac';
      if (userAgent.includes('linux')) return 'linux';
      return 'unknown';
    };
    setOS(detectOS());
  }, []);

  const handleDownload = (file: string) => {
    const link = document.createElement('a');
    link.href = `/downloads/${file}`;
    link.download = file;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const recommendedOS = os !== 'unknown' ? os : 'windows';

  return (
    <section id="downloads" className="py-24 bg-white relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-[20%] left-[5%] w-[350px] h-[350px] bg-blue-500/5 rounded-full blur-[90px]" />
      <div className="absolute bottom-[20%] right-[5%] w-[400px] h-[400px] bg-emerald-500/5 rounded-full blur-[110px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Instalar ByeBut
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Listo en tu dispositivo en minutos
            </h2>
            <p className="text-lg text-slate-500">
              Descargá el agente para tu sistema operativo. Funciona en oficinas, hogares y
              cualquier entorno — incluso sin conexión a internet.
            </p>
          </ScrollReveal>
        </div>

        {/* OS Detection Banner */}
        {os !== 'unknown' && (
          <ScrollReveal direction="up" delay={100}>
            <div className="mb-8">
              <div className="bg-gradient-to-r from-blue-50 to-emerald-50 border border-blue-200 rounded-xl p-4 text-center">
                <p className="text-sm text-slate-700">
                  <span className="font-semibold">Detectamos tu sistema:</span> {downloads[os].icon}{' '}
                  {downloads[os].name}
                </p>
              </div>
            </div>
          </ScrollReveal>
        )}

        {/* Download Cards - Desktop Agents Available NOW */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {Object.entries(downloads).map(([key, info], idx) => (
            <ScrollReveal key={key} direction="up" delay={idx * 100}>
              <div className={`h-full ${key === recommendedOS ? 'relative' : ''}`}>
                {key === recommendedOS && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-emerald-500 text-white text-xs font-bold rounded-full whitespace-nowrap z-10">
                    Recomendado
                  </div>
                )}
                <div
                  className={`bg-white border rounded-2xl p-8 h-full flex flex-col ${
                    key === recommendedOS
                      ? 'border-emerald-300 shadow-lg shadow-emerald-100'
                      : 'border-slate-200 hover:border-slate-300 hover:shadow-md'
                  } transition-all duration-300`}
                >
                  <div className="text-4xl mb-4">{info.icon}</div>
                  <h3 className="text-xl font-bold text-slate-800 mb-2">{info.name}</h3>
                  <p className="text-sm text-slate-500 mb-4">{info.description}</p>
                  <div className="text-xs text-slate-400 mb-6">
                    <div className="flex justify-between">
                      <span>Versión: {info.version}</span>
                      <span>Tamaño: {info.size}</span>
                    </div>
                  </div>
                  <div className="mt-auto">
                    <Button
                      variant={key === recommendedOS ? 'glow' : 'secondary'}
                      className="w-full"
                      onClick={() => handleDownload(info.file)}
                    >
                      Descargar
                    </Button>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>

        {/* Installation Instructions */}
        <ScrollReveal direction="up" delay={400}>
          <div className="mt-16 max-w-3xl mx-auto">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8">
              <h3 className="text-lg font-bold text-slate-800 mb-4">
                Configuración en 4 pasos simples
              </h3>
              <ol className="space-y-3 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center text-xs">
                    1
                  </span>
                  <span>Descargá el instalador para tu sistema operativo</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center text-xs">
                    2
                  </span>
                  <span>Ejecutá el instalador — no se requieren conocimientos técnicos</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center text-xs">
                    3
                  </span>
                  <span>El agente genera un código único para vincular tu dispositivo</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center text-xs">
                    4
                  </span>
                  <span>
                    Ingresá el código en el panel web y listo — tu entorno está configurado
                  </span>
                </li>
              </ol>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
