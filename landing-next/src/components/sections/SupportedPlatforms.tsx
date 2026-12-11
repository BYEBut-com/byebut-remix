'use client';

/**
 * SupportedPlatforms - Plataformas soportadas por ByeBut
 *
 * Lista de sistemas operativos, navegadores y plataformas donde ByeBut está disponible.
 */

import { Monitor, Smartphone, Terminal, Globe, Apple, Chrome, CheckCircle } from 'lucide-react';

const PLATFORMS = [
  {
    category: 'Sistemas Operativos - Desktop',
    items: [
      { name: 'Windows 10/11', icon: Monitor, status: 'Nativo' },
      { name: 'macOS 12+', icon: Apple, status: 'Nativo' },
      { name: 'Linux (Ubuntu, Debian, Fedora)', icon: Terminal, status: 'Nativo' },
    ],
  },
  {
    category: 'Móvil',
    items: [
      { name: 'iOS 15+', icon: Apple, status: 'App Store' },
      { name: 'Android 10+', icon: Smartphone, status: 'Google Play' },
    ],
  },
  {
    category: 'Web',
    items: [
      { name: 'Chrome/Edge (Chromium)', icon: Chrome, status: 'Soportado' },
      { name: 'Safari (Webkit)', icon: Globe, status: 'Soportado' },
      { name: 'Firefox (Gecko)', icon: Globe, status: 'Soportado' },
    ],
  },
  {
    category: 'CLI',
    items: [
      { name: 'Rust CLI (Windows, macOS, Linux)', icon: Terminal, status: 'Binario nativo' },
      { name: 'Docker Container', icon: Globe, status: 'Multi-plataforma' },
    ],
  },
] as const;

export function SupportedPlatforms() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Globe className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Plataformas
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            ByeBut donde vos estés
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Disponible en todas las plataformas principales. Desktop nativo, móvil, web y CLI. Todo
            sincronizado y con la misma experiencia premium.
          </p>
        </div>

        {/* Platforms grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {PLATFORMS.map((category) => (
            <div key={category.category}>
              <h3 className="font-display text-lg font-bold text-zinc-200 mb-4 flex items-center gap-2">
                <Monitor className="w-5 h-5 text-emerald-500" />
                {category.category}
              </h3>
              <div className="space-y-3">
                {category.items.map((item) => {
                  const IconComponent = item.icon;
                  return (
                    <div
                      key={item.name}
                      className="group flex items-center justify-between p-4 rounded-lg border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm hover:border-emerald-500/60 hover:bg-zinc-900/50 transition-all duration-300"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300">
                          <IconComponent className="w-4 h-4 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                        </div>
                        <span className="text-sm text-zinc-200 group-hover:text-emerald-300 transition-colors">
                          {item.name}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20">
                        {item.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-12 text-center">
          <p className="text-sm text-zinc-500 mb-4">
            ¿Buscás una plataforma que no está en la lista?{' '}
            <a
              href="/contact"
              className="text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              Contactanos
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
