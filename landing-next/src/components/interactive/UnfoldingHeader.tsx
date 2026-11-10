'use client';

/**
 * UnfoldingHeader - Header con menús desplegables al hover
 * Basado en patrones de Karl Koch (Unfurling Interfaces) y Pinky UI
 *
 * - Menús se despliegan desde el trigger (no dropdowns tradicionales)
 * - Hover expand navigation con mega menus
 * - Header con gradiente oscuro (no blanco)
 * - Blog con menú dedicado
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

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
      { label: 'Casos de Uso', description: 'Historias de éxito', href: '/blog/cases' },
      { label: 'Innovación', description: 'Avances tecnológicos', href: '/blog/innovation' },
      { label: 'ESG', description: 'Sostenibilidad digital', href: '/blog/esg' },
    ],
  },
  {
    id: 'ecosistema',
    label: 'Ecosistema',
    submenu: [
      { label: 'Blockchain', description: 'ByeBut Chain L1', href: '/blockchain' },
      { label: 'Marketplace', description: 'NFT Marketplace', href: '/dashboard/marketplace/nft' },
      {
        label: 'CO2 Tracker',
        description: 'Huella de carbono',
        href: '/dashboard/carbon/consumer',
      },
      { label: 'Wellness', description: 'Bienestar predictivo', href: '/wellness' },
    ],
  },
  {
    id: 'recursos',
    label: 'Recursos',
    submenu: [
      { label: 'Documentación', description: 'Guías y tutoriales', href: '/docs' },
      { label: 'API', description: 'Desarrolladores', href: '/api' },
      { label: 'Community', description: 'Foro y discusiones', href: '/community' },
      { label: 'Support', description: 'Ayuda y soporte', href: '/support' },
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

export function UnfoldingHeader() {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-b border-slate-700/50 backdrop-blur-sm">
      <nav className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <motion.a
            href="/"
            className="text-2xl font-bold bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            ByeBut
          </motion.a>

          {/* Navigation with hover expand */}
          <div className="flex gap-1">
            {menuItems.map((item) => (
              <div
                key={item.id}
                onMouseEnter={() => setActiveMenu(item.id)}
                onMouseLeave={() => setActiveMenu(null)}
                className="relative"
              >
                <motion.button
                  className="px-4 py-2 text-white hover:text-emerald-400 transition-colors font-medium"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {item.label}
                </motion.button>

                <AnimatePresence>
                  {activeMenu === item.id && item.submenu && (
                    <motion.div
                      initial={{ opacity: 0, y: -10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.95 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      className="absolute top-full left-0 mt-2 bg-slate-800/95 backdrop-blur-md rounded-xl shadow-2xl p-6 min-w-[400px] border border-slate-700/50"
                    >
                      <MegaMenu items={item.submenu} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>

          {/* CTA Button */}
          <motion.a
            href="/auth/login"
            className="bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-2 rounded-lg font-medium transition-colors"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Iniciar Sesión
          </motion.a>
        </div>
      </nav>
    </header>
  );
}
