'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Home, Menu, X, ChevronDown } from 'lucide-react';
import { Sector, SECTORS, SECTOR_LABELS, SECTOR_COLORS } from '@/types/sector-shared';

interface CrossSectorNavProps {
  currentSector?: Sector;
  showDashboardLinks?: boolean;
  className?: string;
}

export function CrossSectorNav({
  currentSector,
  showDashboardLinks = true,
  className = '',
}: CrossSectorNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const sectorsWithOrder = SECTORS.map((sector) => ({
    sector,
    label: SECTOR_LABELS[sector],
    color: SECTOR_COLORS[sector],
  }));

  return (
    <nav className={`bg-white border-b border-gray-200 ${className}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <Home className="w-6 h-6 text-indigo-600" />
            <span className="text-xl font-bold text-gray-900">ByeBut</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-6">
            {/* Sector Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <span className="text-sm font-medium text-gray-700">
                  {currentSector ? SECTOR_LABELS[currentSector] : 'Sectores'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isOpen && (
                <div className="absolute top-full left-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                  <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Navegar por Sector
                  </div>
                  {sectorsWithOrder.map(({ sector, label, color }) => (
                    <Link
                      key={sector}
                      href={`/${sector}`}
                      className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: color.primary }}
                      />
                      <span className="text-sm text-gray-700">{label}</span>
                      {currentSector === sector && (
                        <span className="ml-auto text-xs text-indigo-600 font-medium">Actual</span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Dashboard Links */}
            {showDashboardLinks && currentSector && (
              <Link
                href={`/dashboard/${currentSector}`}
                className="text-sm font-medium text-gray-700 hover:text-indigo-600 transition-colors"
              >
                Dashboard
              </Link>
            )}

            {/* Innovation Hub */}
            <Link
              href="/innovation"
              className="text-sm font-medium text-gray-700 hover:text-indigo-600 transition-colors"
            >
              Innovation Hub
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-2 rounded-lg hover:bg-gray-100"
          >
            {isMobileMenuOpen ? (
              <X className="w-6 h-6 text-gray-600" />
            ) : (
              <Menu className="w-6 h-6 text-gray-600" />
            )}
          </button>
        </div>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-gray-200">
            <div className="space-y-2">
              <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Sectores
              </div>
              {sectorsWithOrder.map(({ sector, label, color }) => (
                <Link
                  key={sector}
                  href={`/${sector}`}
                  className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 rounded-lg"
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: color.primary }}
                  />
                  <span className="text-sm text-gray-700">{label}</span>
                  {currentSector === sector && (
                    <span className="ml-auto text-xs text-indigo-600 font-medium">Actual</span>
                  )}
                </Link>
              ))}

              {showDashboardLinks && currentSector && (
                <>
                  <div className="px-3 py-2 mt-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Acciones
                  </div>
                  <Link
                    href={`/dashboard/${currentSector}`}
                    className="block px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg"
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    Dashboard {SECTOR_LABELS[currentSector]}
                  </Link>
                </>
              )}

              <Link
                href="/innovation"
                className="block px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                Innovation Hub
              </Link>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
