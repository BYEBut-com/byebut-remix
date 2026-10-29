'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';

/**
 * PricingCard - Componente reutilizable para tarjetas de planes
 *
 * Props:
 * - name: Nombre del plan
 * - price: Precio (ej: "$9.99", "Gratis", "Personalizado")
 * - period: Periodo (ej: "/mes", "/alumno/mes", "")
 * - description: Descripción corta del plan
 * - features: Array de características
 * - cta: Texto del botón de acción
 * - ctaHref: URL destino del botón
 * - highlighted: Si es el plan destacado (scale-up, ring, badge)
 * - badge?: Texto del badge (ej: "Más popular")
 * - variant?: Estilo del plan ('default' | 'highlighted' | 'minimal')
 * - showPaymentMethods?: Mostrar métodos de pago
 * - gradientColor?: Color del gradient ('blue' | 'emerald' | 'purple' | 'slate')
 */

export interface PricingCardProps {
  name: string;
  price: string;
  period?: string;
  description: string;
  features: string[];
  cta: string;
  ctaHref: string;
  highlighted?: boolean;
  badge?: string;
  variant?: 'default' | 'highlighted' | 'minimal';
  showPaymentMethods?: boolean;
  gradientColor?: 'blue' | 'emerald' | 'violet' | 'slate';
}

const gradientMap = {
  blue: 'ring-blue-500 bg-gradient-to-br from-blue-50 to-blue-100',
  emerald: 'ring-orange-500 bg-gradient-to-br from-orange-50 to-orange-100',
  violet: 'ring-violet-500 bg-gradient-to-br from-violet-50 to-violet-100',
  slate: 'ring-slate-500 bg-gradient-to-br from-slate-50 to-slate-100',
};

const ctaColorMap = {
  blue: 'bg-orange-500 text-white hover:bg-orange-600',
  emerald: 'bg-orange-500 text-white hover:bg-orange-600',
  violet: 'bg-orange-500 text-white hover:bg-orange-600',
  slate: 'bg-orange-500 text-white hover:bg-orange-600',
};

export function PricingCard({
  name,
  price,
  period = '',
  description,
  features,
  cta,
  ctaHref,
  highlighted = false,
  badge = 'Más popular',
  variant = 'default',
  showPaymentMethods = false,
  gradientColor = 'blue',
}: PricingCardProps) {
  const isHighlighted = highlighted && variant !== 'minimal';
  const containerClass = `relative rounded-2xl p-8 transition-all duration-300 group ${
    isHighlighted
      ? `bg-white shadow-2xl ring-4 ${gradientMap[gradientColor]} scale-105 z-10 hover:scale-110`
      : 'bg-white shadow-lg hover:shadow-xl hover:-translate-y-1'
  }`;

  const ctaClass = `block w-full text-center py-4 rounded-xl font-semibold transition-all duration-300 ${
    isHighlighted
      ? `${ctaColorMap[gradientColor]} hover:shadow-lg hover:scale-105`
      : 'bg-slate-100 text-slate-900 hover:bg-slate-200 hover:scale-105'
  }`;

  return (
    <div className={containerClass}>
      {/* Badge "Más popular" */}
      {isHighlighted && badge && (
        <div
          className={`absolute -top-4 left-1/2 -translate-x-1/2 text-white px-4 py-1 rounded-full text-sm font-semibold ${
            gradientColor === 'blue'
              ? 'bg-blue-600'
              : gradientColor === 'emerald'
                ? 'bg-orange-500'
                : gradientColor === 'violet'
                  ? 'bg-violet-600'
                  : 'bg-slate-600'
          }`}
        >
          {badge}
        </div>
      )}

      {/* Header */}
      <h3 className="text-2xl font-bold text-slate-900 mb-2">{name}</h3>

      {/* Precio */}
      <div className="flex items-baseline mb-4">
        <span className="text-4xl font-bold text-slate-900">{price}</span>
        {period && <span className="text-slate-500 ml-2">{period}</span>}
      </div>

      {/* Descripción */}
      <p className="text-slate-600 mb-6">{description}</p>

      {/* Features */}
      <ul className="space-y-3 mb-8">
        {features.map((feature, idx) => (
          <li
            key={idx}
            className="flex items-start gap-3 group-hover:translate-x-1 transition-transform duration-300"
          >
            <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
            <span className="text-slate-700">{feature}</span>
          </li>
        ))}
      </ul>

      {/* CTA Button */}
      <Link href={ctaHref} className={ctaClass}>
        {cta}
      </Link>

      {/* Payment Methods */}
      {showPaymentMethods && (
        <div className="mt-6 pt-6 border-t border-gray-200">
          <p className="text-xs text-gray-500 text-center mb-3">Pago seguro con:</p>
          <div className="flex justify-center gap-3 items-center flex-wrap mb-3">
            <img
              src="/logos/mercadopago-logo.svg"
              alt="Mercado Pago"
              className="h-6 opacity-80 hover:opacity-100 transition"
              title="Mercado Pago - Método de pago recomendado en Latinoamérica"
            />
            <span className="text-gray-300">|</span>
            <img src="/logos/visa.svg" alt="Visa" className="h-4 opacity-60" />
            <img src="/logos/mastercard.svg" alt="Mastercard" className="h-4 opacity-60" />
          </div>
          <div className="flex justify-center gap-1 items-center text-xs text-gray-400">
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" />
            </svg>
            <span>Datos encriptados y seguros</span>
          </div>
        </div>
      )}
    </div>
  );
}
