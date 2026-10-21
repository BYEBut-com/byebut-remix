'use client';

import { KYCTier } from './KYCFlow';
import { Check, AlertCircle, Lock, Unlock, Zap, Building2, Shield } from 'lucide-react';

interface TierSelectorProps {
  currentTier: KYCTier;
  onSelect: (tier: KYCTier) => void;
}

interface TierInfo {
  id: KYCTier;
  name: string;
  description: string;
  permissions: string[];
  limits: string;
  icon: React.ReactNode;
  color: string;
}

const tiers: TierInfo[] = [
  {
    id: 1,
    name: 'Básico',
    description: 'Exploración sin trading',
    permissions: ['Solo exploración', 'Sin trading'],
    limits: '$0 trading',
    icon: <Unlock className="w-6 h-6" />,
    color: 'bg-slate-500',
  },
  {
    id: 2,
    name: 'Intermedio',
    description: 'Trading básico',
    permissions: ['Trading hasta $1,000 USD/mes', 'Retiros hasta $1,000 USD/día'],
    limits: '$1,000 USD/día',
    icon: <Zap className="w-6 h-6" />,
    color: 'bg-blue-500',
  },
  {
    id: 3,
    name: 'Avanzado',
    description: 'Trading ilimitado',
    permissions: ['Trading ilimitado', 'Retiros hasta $10,000 USD/día'],
    limits: '$10,000 USD/día',
    icon: <Shield className="w-6 h-6" />,
    color: 'bg-purple-500',
  },
  {
    id: 4,
    name: 'Institucional',
    description: 'VIP/Corporativo',
    permissions: ['Trading institucional', 'Acceso API', 'Límites personalizados'],
    limits: 'Personalizado',
    icon: <Building2 className="w-6 h-6" />,
    color: 'bg-amber-500',
  },
];

export default function TierSelector({ currentTier, onSelect }: TierSelectorProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-slate-900 mb-4">Selecciona tu Nivel de Verificación</h2>
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {tiers.map((tier) => (
          <div
            key={tier.id}
            onClick={() => onSelect(tier.id)}
            className={`relative cursor-pointer rounded-xl border-2 p-4 transition-all ${
              currentTier === tier.id
                ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-md'
            }`}
          >
            {currentTier === tier.id && (
              <div className="absolute -top-2 -right-2">
                <div className={`${tier.color} text-white rounded-full p-1`}>
                  <Check className="w-4 h-4" />
                </div>
              </div>
            )}

            <div className={`${tier.color} text-white rounded-lg p-2 w-fit mb-3`}>
              {tier.icon}
            </div>

            <h3 className="font-semibold text-slate-900 mb-1">{tier.name}</h3>
            <p className="text-sm text-slate-600 mb-3">{tier.description}</p>

            <div className="space-y-2">
              <div>
                <p className="text-xs font-medium text-slate-700 mb-1">Permisos:</p>
                <ul className="text-xs text-slate-600 space-y-1">
                  {tier.permissions.map((permission, idx) => (
                    <li key={idx} className="flex items-start gap-1">
                      <span className="text-emerald-600 mt-0.5">•</span>
                      {permission}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <p className="text-xs font-medium text-slate-700">Límites:</p>
                <p className="text-sm font-semibold text-slate-900">{tier.limits}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Info Box */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex gap-3">
        <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-blue-900">Información sobre Tiers</p>
          <p className="text-sm text-blue-700 mt-1">
            Podés actualizar tu tier en cualquier momento completando la verificación adicional.
            Tiers más altos requieren más documentación pero ofrecen mayores límites y permisos.
          </p>
        </div>
      </div>
    </div>
  );
}
