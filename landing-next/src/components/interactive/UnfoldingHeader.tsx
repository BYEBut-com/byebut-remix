'use client';

/**
 * UnfoldingHeader - Header con menús desplegables al hover
 * Basado en patrones de Karl Koch (Unfurling Interfaces) y Pinky UI
 *
 * - Menús se despliegan desde el trigger (no dropdowns tradicionales)
 * - Hover expand navigation con mega menus
 * - Header con gradiente oscuro (no blanco)
 * - Blog con menú dedicado
 *
 * Sin framer-motion: CSS transitions + render condicional (menos JS).
 */

import { useState } from 'react';
import Image from 'next/image';

interface MenuItem {
  id: string;
  label: string;
  submenu?: SubMenuItem[];
}

interface SubMenuItem {
  label: string;
  description?: string;
  href: string;
}

const menuItems: MenuItem[] = [
  {
    id: 'productos',
    label: 'Productos',
    submenu: [
      { label: 'Familias', description: 'Bienestar digital familiar', href: '/family' },
      { label: 'Empresas', description: 'Productividad empresarial', href: '/enterprise' },
      { label: 'Escuelas', description: 'Aula digital inteligente', href: '/school' },
      { label: 'Gobierno', description: 'Transparencia digital', href: '/government' },
      { label: 'Healthcare', description: 'Compliance sanitario', href: '/healthcare' },
    ],
  },
  {
    id: 'blog',
    label: 'Blog',
    submenu: [
      { label: 'Artículos', description: 'Últimas publicaciones', href: '/blog' },
      {
        label: 'RSS Feed',
        description: 'Suscribite en tu lector',
        href: '/api/blog/rss',
      },
      { label: 'Comunidad', description: 'Foro y discusiones', href: '/community' },
    ],
  },
  {
    id: 'ecosistema',
    label: 'Ecosistema',
    submenu: [
      { label: 'Energía', description: 'Descubrimiento y clima', href: '/energy-discovery' },
      { label: 'Partners', description: 'Alianzas y colaboración', href: '/partners' },
    ],
  },
  {
    id: 'recursos',
    label: 'Recursos',
    submenu: [
      { label: 'Guías', description: 'Recursos y tutoriales', href: '/resources' },
      { label: 'FAQ', description: 'Preguntas frecuentes', href: '/faq' },
      {
        label: 'API',
        description: 'Desarrolladores',
        href: process.env.NEXT_PUBLIC_API_URL
          ? `${process.env.NEXT_PUBLIC_API_URL}/api/docs`
          : '/resources',
      },
      { label: 'Soporte', description: 'Ayuda y contacto', href: '/contact' },
    ],
  },
];

function MegaMenu({ items }: { items: SubMenuItem[] }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {items.map((item) => (
        <a
          key={item.href}
          href={item.href}
          className="block p-3 rounded-lg hover:bg-slate-700 transition-colors group"
        >
          <div className="text-white font-medium group-hover:text-emerald-400 transition-colors">
            {item.label}
          </div>
          {item.description && (
            <div className="text-slate-400 text-sm mt-1">{item.description}</div>
          )}
        </a>
      ))}
    </div>
  );
}

const hoverScale =
  'transition-transform duration-150 hover:scale-105 active:scale-95';

export function UnfoldingHeader() {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-b border-slate-700/50 backdrop-blur-sm">
      <nav className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <a href="/" className={`inline-block ${hoverScale}`}>
            <Image
              src="/images/brand/byebut-sovereign-icon.jpg"
              alt="ByeBut Logo - Hand & Atom"
              width={32}
              height={32}
              className="rounded-xl"
              priority
            />
          </a>

          {/* Navigation with hover expand */}
          <div className="flex gap-1">
            {menuItems.map((item) => (
              <div
                key={item.id}
                onMouseEnter={() => setActiveMenu(item.id)}
                onMouseLeave={() => setActiveMenu(null)}
                className="relative"
              >
                <button
                  className={`px-4 py-2 text-white hover:text-emerald-400 transition-colors font-medium ${hoverScale}`}
                >
                  {item.label}
                </button>

                {activeMenu === item.id && item.submenu && (
                  <div className="absolute top-full left-0 mt-2 bg-slate-800/95 backdrop-blur-md rounded-xl shadow-2xl p-6 min-w-[400px] border border-slate-700/50 animate-in fade-in slide-in-from-top-1 duration-200">
                    <MegaMenu items={item.submenu} />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* CTA Button */}
          <a
            href="/auth/login"
            className={`bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-2 rounded-lg font-medium transition-colors ${hoverScale}`}
          >
            Iniciar Sesión
          </a>
        </div>
      </nav>
    </header>
  );
}
