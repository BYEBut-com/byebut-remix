'use client';

import { useState } from 'react';
import {
  X,
  Sparkles,
  Smartphone,
  Calendar,
  Clock,
  BarChart3,
  ShieldCheck,
  Check,
  Lock,
  ArrowRight,
} from 'lucide-react';
import { FAMILY_PRICING, FREE_LIMITS } from '@/lib/lib/pricing';
import GlobalUniversalCheckoutModal from '@/components/payment/GlobalUniversalCheckoutModal';

export type PaywallTrigger =
  'device_limit' | 'history_limit' | 'schedule_limit' | 'report_daily' | 'advanced_filter';

interface PaywallContextualProps {
  isOpen: boolean;
  onClose: () => void;
  trigger: PaywallTrigger;
  userEmail?: string;
}

const TRIGGER_DETAILS: Record<
  PaywallTrigger,
  {
    tag: string;
    title: string;
    subtitle: string;
    icon: typeof Smartphone;
    whyItMatters: string;
  }
> = {
  device_limit: {
    tag: 'Límite de dispositivos alcanzado',
    title: `El plan Free cubre ${FREE_LIMITS.maxDevices} dispositivo`,
    subtitle:
      'Protegé el teléfono, la tablet y la computadora de todos tus hijos sin límites de cantidad.',
    icon: Smartphone,
    whyItMatters: 'Conecta todos los dispositivos de la casa para una protección unificada.',
  },
  history_limit: {
    tag: 'Historial extendido',
    title: `El plan Free guarda ${FREE_LIMITS.historyDays} días de historial`,
    subtitle:
      'Tu historial completo está listo para ser explorado. No pierdas patrones de uso a lo largo del mes.',
    icon: Calendar,
    whyItMatters: 'Descubrí hábitos mensuales y tendencias de uso en el tiempo.',
  },
  schedule_limit: {
    tag: 'Límite de reglas de horario',
    title: `El plan Free incluye ${FREE_LIMITS.maxSchedules} horario activo`,
    subtitle:
      'Creá horarios diferenciados para días escolares, fines de semana y cada hijo por separado.',
    icon: Clock,
    whyItMatters:
      'Flexibilidad total para que las reglas se adapten a la rutina real de tu familia.',
  },
  report_daily: {
    tag: 'Reportes diarios en tiempo real',
    title: 'Reportes diarios para saber qué pasó hoy',
    subtitle:
      'El plan Free incluye resúmenes semanales. El plan Premium te envía un desglose diario detallado.',
    icon: BarChart3,
    whyItMatters: 'Detectá picos de uso en el día sin esperar al fin de semana.',
  },
  advanced_filter: {
    tag: 'Seguridad y filtrado avanzado',
    title: 'Filtrado inteligente en tiempo real con IA local',
    subtitle: 'Bloqueo instantáneo por categorías de riesgo con zero-latency y privacidad local.',
    icon: ShieldCheck,
    whyItMatters: 'Protección proactiva contra contenidos no aptos en sub-milisegundos.',
  },
};

export default function PaywallContextual({
  isOpen,
  onClose,
  trigger,
  userEmail,
}: PaywallContextualProps) {
  const [selectedPlan, setSelectedPlan] = useState<'annual' | 'monthly' | 'lifetime'>('annual');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  if (!isOpen) return null;

  const currentTrigger = TRIGGER_DETAILS[trigger] || TRIGGER_DETAILS.device_limit;
  const TriggerIcon = currentTrigger.icon;

  const plans = [
    {
      id: 'annual' as const,
      name: 'Plan Anual',
      price: `$${FAMILY_PRICING.premium.annualMonthlyEquivUSD}`,
      period: '/mes',
      billing: `$${FAMILY_PRICING.premium.annualUSD} cobrados anualmente`,
      badge: 'Recomendado · Ahorrá 30%',
      isDefault: true,
    },
    {
      id: 'monthly' as const,
      name: 'Plan Mensual',
      price: `$${FAMILY_PRICING.premium.monthlyUSD}`,
      period: '/mes',
      billing: 'Facturación mensual, cancelá cuando quieras',
      badge: null,
      isDefault: false,
    },
    {
      id: 'lifetime' as const,
      name: 'Acceso Para Siempre',
      price: `$${FAMILY_PRICING.lifetime.oneTimeUSD}`,
      period: 'pago único',
      billing: 'Sin suscripción ni cargos recurrentes',
      badge: 'Pago único',
      isDefault: false,
    },
  ];

  const handleProceedToCheckout = () => {
    setIsCheckoutOpen(true);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="relative w-full max-w-xl bg-white dark:bg-[#11161d] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden p-6 sm:p-8 text-slate-900 dark:text-white">
          {/* Ambient Glow */}
          <div className="absolute -top-20 -right-20 w-52 h-52 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -left-20 w-52 h-52 bg-teal-500/15 rounded-full blur-3xl pointer-events-none" />

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors z-20"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header contextual */}
          <div className="mb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-xs font-semibold mb-3">
              <TriggerIcon className="w-3.5 h-3.5" />
              <span>{currentTrigger.tag}</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {currentTrigger.title}
            </h3>

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {currentTrigger.subtitle}
            </p>
          </div>

          {/* Valor inmediato */}
          <div className="mb-6 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 p-4">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Con Premium desbloqueás de inmediato:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Dispositivos ilimitados</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Historial completo</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Reglas y horarios ilimitados</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Reportes diarios automáticos</span>
              </div>
            </div>
          </div>

          {/* Selector de Planes */}
          <div className="space-y-2.5 mb-6">
            {plans.map((p) => {
              const isChosen = selectedPlan === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlan(p.id)}
                  className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between ${
                    isChosen
                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                        isChosen
                          ? 'border-orange-500 bg-orange-500 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isChosen && <div className="w-2 h-2 bg-white rounded-full" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {p.name}
                        </span>
                        {p.badge && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                            {p.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{p.billing}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="font-bold text-base text-slate-900 dark:text-white">
                      {p.price}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                      {' '}
                      {p.period}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* CTA Principal */}
          <div className="space-y-3">
            <button
              onClick={handleProceedToCheckout}
              className="w-full py-3.5 px-6 rounded-2xl bg-orange-500 hover:bg-orange-600 active:scale-[0.99] text-white font-bold text-sm shadow-lg shadow-orange-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Continuar con {plans.find((p) => p.id === selectedPlan)?.name}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
              <span className="flex items-center gap-1">
                <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />7 días de prueba
                gratis en suscripción
              </span>
              <button
                onClick={onClose}
                className="hover:underline text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                Permanecer en Free ({FREE_LIMITS.maxDevices} disp.)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Checkout modal connection */}
      <GlobalUniversalCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => {
          setIsCheckoutOpen(false);
          onClose();
        }}
        userEmail={userEmail}
        defaultPlan={selectedPlan}
      />
    </>
  );
}
