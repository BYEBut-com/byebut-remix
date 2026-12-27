'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import {
  Building2,
  GraduationCap,
  Users,
  Sparkles,
  CheckCircle2,
  Send,
  ShieldCheck,
  Clock,
  HelpCircle,
  FileText,
  Mail,
  Zap,
  ArrowRight,
} from 'lucide-react';
import GlobalUniversalCheckoutModal, {
  CheckoutPlanId,
} from '@/components/payment/GlobalUniversalCheckoutModal';
import TurnstileWidget from '@/components/security/TurnstileWidget';

const VALID_PLANS = [
  'enterprise-startup',
  'enterprise-scaleup',
  'enterprise-custom',
  'schools-pilot',
  'schools-institution',
  'schools-district',
  'families-premium',
] as const;

function ContactContent() {
  const searchParams = useSearchParams();
  const rawType = searchParams.get('type') || 'enterprise';
  const initialPlan = searchParams.get('plan') || '';

  const isInitialPlanProvided = Boolean(initialPlan);
  const isInitialPlanValid = isInitialPlanProvided && VALID_PLANS.includes(initialPlan as any);
  const resolvedInitialPlan = isInitialPlanValid
    ? initialPlan
    : rawType === 'schools'
      ? 'schools-pilot'
      : rawType === 'families'
        ? 'families-premium'
        : 'enterprise-custom';

  const [segment, setSegment] = useState<'enterprise' | 'schools' | 'families' | 'general'>(
    rawType === 'schools' ? 'schools' : 'enterprise'
  );

  const [planWarning, setPlanWarning] = useState<string | null>(
    isInitialPlanProvided && !isInitialPlanValid
      ? `El plan "${initialPlan}" no fue reconocido. Se seleccionó el Plan Corporativo Personalizado por defecto.`
      : null
  );

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    company: '',
    role: '',
    teamSize: '50-200',
    planInterest: resolvedInitialPlan,
    message: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');

  // Self-service checkout modal state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlanId>('enterprise');

  useEffect(() => {
    if (rawType === 'schools') {
      setSegment('schools');
    } else if (rawType === 'families') {
      setSegment('families');
    } else {
      setSegment('enterprise');
    }

    if (initialPlan) {
      if (VALID_PLANS.includes(initialPlan as any)) {
        setFormData((prev) => ({ ...prev, planInterest: initialPlan }));
        setPlanWarning(null);
      } else {
        setFormData((prev) => ({ ...prev, planInterest: 'enterprise-custom' }));
        setPlanWarning(
          `El plan "${initialPlan}" no fue reconocido. Se seleccionó el Plan Corporativo Personalizado por defecto.`
        );
      }
    }
  }, [rawType, initialPlan]);

  const handleSelectSegment = (nextSegment: 'enterprise' | 'schools' | 'families') => {
    setSegment(nextSegment);
    setFormData((prev) => ({
      ...prev,
      planInterest:
        nextSegment === 'schools'
          ? 'schools-pilot'
          : nextSegment === 'families'
            ? 'families-premium'
            : 'enterprise-custom',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    setRetryStatus('Enviando solicitud (intento 1/3)...');

    const payload = {
      name: formData.name,
      email: formData.email,
      company: formData.company || 'Enterprise / School Prospect',
      role: formData.role || 'Decision Maker',
      segment: segment === 'schools' ? 'school' : segment === 'families' ? 'family' : 'corporate',
      source: 'enterprise_contact_page',
      interests: [segment, formData.planInterest, formData.teamSize].filter(Boolean),
      demoFeaturesViewed: ['live_demo_requested', formData.planInterest],
      message: formData.message,
      cfTurnstileToken: turnstileToken,
    };

    let attempts = 0;
    let success = false;
    let lastErrorMsg = 'No se pudo registrar la solicitud. Intenta nuevamente.';

    while (attempts < 3 && !success) {
      attempts++;
      try {
        if (attempts > 1) {
          setRetryStatus(`Reintentando conexión (intento ${attempts}/3)...`);
        }
        const res = await fetch('/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.message || 'Error al enviar la solicitud');
        }

        success = true;
        setSubmitted(true);
      } catch (err: any) {
        lastErrorMsg = err.message || lastErrorMsg;
        if (attempts < 3) {
          await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempts - 1)));
        }
      }
    }

    if (!success) {
      console.error('[Contact Form] Submit error after retries:', lastErrorMsg);
      setErrorMessage(lastErrorMsg);
    }
    setIsSubmitting(false);
    setRetryStatus(null);
  };

  const handleOpenDirectCheckout = () => {
    setCheckoutPlan('enterprise');
    setCheckoutOpen(true);
  };

  return (
    <div className="public-page min-h-screen bg-[#09090b] text-zinc-100 py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        {/* Top Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1A5F1A]/20 border border-[#238636]/40 text-[#10B981] text-xs font-semibold uppercase tracking-wider mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Ventas Corporativas & Soluciones a Escala
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight mb-4">
            Conocé ByeBut para tu organización
          </h1>
          <p className="text-zinc-400 text-base sm:text-lg">
            Contanos qué necesitás. El alcance, el tratamiento de datos y la disponibilidad de cada
            función se confirman según el módulo y la configuración.
          </p>
        </div>

        {/* Fast Action Banner: Self-Service Instant Checkout */}
        <div className="mb-10 rounded-2xl bg-zinc-900 from-[#161B22] via-[#1C2530] to-[#161B22] border border-[#238636]/40 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#1A5F1A]/30 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                ¿Querés consultar las opciones de compra?
              </h3>
              <p className="text-xs text-zinc-400">
                Revisá las opciones disponibles y las condiciones antes de completar una compra.
              </p>
            </div>
          </div>
          <button
            onClick={handleOpenDirectCheckout}
            className="w-full sm:w-auto px-5 py-3 rounded-xl bg-zinc-900 from-[#1A5F1A] to-[#238636] hover:from-[#238636] hover:to-[#2ea043] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-950/40 shrink-0 cursor-pointer"
          >
            <span>Ver opciones de compra</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Segment Selector Tabs */}
        <div className="flex justify-center mb-8">
          <div className="inline-flex p-1 bg-[#161B22] border border-zinc-800 rounded-xl">
            <button
              onClick={() => handleSelectSegment('enterprise')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                segment === 'enterprise'
                  ? 'bg-[#1A5F1A] text-white shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Empresas & Startups
            </button>
            <button
              onClick={() => handleSelectSegment('schools')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                segment === 'schools'
                  ? 'bg-[#1A5F1A] text-white shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              Colegios & Redes
            </button>
            <button
              onClick={() => handleSelectSegment('families')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                segment === 'families'
                  ? 'bg-[#1A5F1A] text-white shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              Familias
            </button>
          </div>
        </div>

        {/* Main Grid: Form + Value Props */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Interactive Form Card */}
          <div className="lg:col-span-7 bg-[#161B22] border border-zinc-800 rounded-2xl p-6 sm:p-8 relative">
            {submitted ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-[#1A5F1A]/30 border border-[#10B981] text-[#10B981] rounded-full flex items-center justify-center mx-auto mb-5 animate-bounce">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">
                  ¡Solicitud recibida con éxito!
                </h3>
                <p className="text-zinc-400 text-sm max-w-md mx-auto mb-6">
                  Un especialista corporativo se pondrá en contacto con {formData.email} en menos de
                  2 horas hábiles con una propuesta personalizada y acceso al sandbox de demo.
                </p>
                <div className="p-4 bg-[#09090b] rounded-xl border border-zinc-800 text-left max-w-md mx-auto mb-6 text-xs text-zinc-300 space-y-1">
                  <p>
                    <strong className="text-white">Organización:</strong>{' '}
                    {formData.company || 'No especificada'}
                  </p>
                  <p>
                    <strong className="text-white">Plan de interés:</strong> {formData.planInterest}
                  </p>
                  <p>
                    <strong className="text-white">Equipo estimado:</strong> {formData.teamSize}{' '}
                    personas
                  </p>
                </div>
                <button
                  onClick={() => setSubmitted(false)}
                  className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-sm font-medium transition-colors"
                >
                  Enviar otra consulta
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="border-b border-zinc-800 pb-4 mb-4">
                  <h2 className="text-xl font-bold text-white">
                    {segment === 'schools'
                      ? 'Solicitar Piloto Escolar de 60 Días'
                      : 'Agendar Demo & Propuesta Comercial'}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Completá tus datos para recibir un presupuesto adaptado a la dimensión de tu
                    equipo.
                  </p>
                </div>

                {planWarning && (
                  <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-200 text-xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{planWarning}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPlanWarning(null)}
                      className="text-emerald-400 hover:text-amber-100 text-xs font-bold px-2 py-0.5 rounded hover:bg-amber-900/40 transition-colors"
                      aria-label="Cerrar aviso"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {errorMessage && (
                  <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/80 text-red-200 text-xs">
                    {errorMessage}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      Nombre completo *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      placeholder="Ej. Martín Gómez"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      Email corporativo *
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      placeholder="nombre@empresa.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-company"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      {segment === 'schools'
                        ? 'Institución / Colegio *'
                        : 'Empresa / Organización *'}
                    </label>
                    <input
                      id="contact-company"
                      type="text"
                      required
                      placeholder="Ej. Acme Corp o Colegio San Martín"
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      className="w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-role"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      Cargo / Rol
                    </label>
                    <input
                      id="contact-role"
                      type="text"
                      placeholder="Ej. Director de RRHH / CTO"
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      className="w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-teamsize"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      {segment === 'schools'
                        ? 'Cantidad de alumnos'
                        : 'Tamaño de flota / empleados'}
                    </label>
                    <select
                      id="contact-teamsize"
                      value={formData.teamSize}
                      onChange={(e) => setFormData({ ...formData, teamSize: e.target.value })}
                      className="w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
                    >
                      <option value="10-50">10 a 50 personas</option>
                      <option value="50-200">50 a 200 personas (Startup)</option>
                      <option value="201-500">201 a 500 personas (Scale-Up)</option>
                      <option value="500+">Más de 500 (Corporativo)</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="contact-plan"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      Plan preferido
                    </label>
                    <select
                      id="contact-plan"
                      value={formData.planInterest}
                      onChange={(e) => setFormData({ ...formData, planInterest: e.target.value })}
                      className="w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
                    >
                      <option value="enterprise-startup">Startup ($2,500/mes)</option>
                      <option value="enterprise-scaleup">Scale-Up ($5,000/mes)</option>
                      <option value="enterprise-custom">Corporativo Personalizado</option>
                      <option value="schools-pilot">Piloto Escolar (Gratis 60d)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Detalles o necesidades específicas
                  </label>
                  <textarea
                    id="contact-message"
                    rows={3}
                    placeholder="Contanos sobre tu entorno: SSO, directivas de cumplimiento, si requieres On-Premise o Cloud, etc."
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    className="w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none resize-none"
                  />
                </div>

                <TurnstileWidget onVerify={setTurnstileToken} className="flex justify-center" />

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 px-4 bg-zinc-900 from-[#1A5F1A] to-[#238636] hover:from-[#238636] hover:to-[#2ea043] text-white font-bold text-sm rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>{retryStatus || 'Enviando información...'}</span>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>
                        {segment === 'schools' ? 'Solicitar Piloto' : 'Solicitar Demo & Cotización'}
                      </span>
                    </>
                  )}
                </button>

                <p className="text-[11px] text-center text-zinc-500">
                  Usamos la información del formulario para responder esta consulta. Para detalles,
                  consultá la información de privacidad.
                </p>
              </form>
            )}
          </div>

          {/* Right Column: Guarantees & Contact Direct Lines */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#161B22] border border-zinc-800 rounded-2xl p-6">
              <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#10B981]" />
                Información para organizaciones
              </h3>
              <ul className="space-y-3.5 text-xs text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>
                    <strong>Niveles de servicio:</strong> las condiciones se especifican en la
                    propuesta y el contrato, si corresponde.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>
                    <strong>Modalidad:</strong> consultá qué opciones de despliegue están
                    disponibles para cada módulo.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>
                    <strong>Métricas:</strong> disponibilidad, origen y metodología se confirman
                    para cada función; no equivalen a una certificación independiente.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>
                    <strong>Evaluación:</strong> alcance, duración y condiciones se confirman en
                    cada propuesta.
                  </span>
                </li>
              </ul>
            </div>

            <div className="bg-[#161B22] border border-zinc-800 rounded-2xl p-6">
              <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                <Mail className="w-5 h-5 text-sky-400" />
                Contacto directo
              </h3>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center py-2 border-b border-zinc-800">
                  <span className="text-zinc-400">Ventas & Alianzas:</span>
                  <a
                    href="mailto:enterprise@byebut.com"
                    className="text-white hover:text-[#10B981] font-mono"
                  >
                    enterprise@byebut.com
                  </a>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-zinc-800">
                  <span className="text-zinc-400">Soporte Técnico:</span>
                  <a
                    href="mailto:support@byebut.com"
                    className="text-white hover:text-[#10B981] font-mono"
                  >
                    support@byebut.com
                  </a>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-zinc-800">
                  <span className="text-zinc-400">Disponibilidad:</span>
                  <span className="text-zinc-200">A confirmar según el servicio contratado</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Global Universal Checkout Modal for Direct Enterprise payment */}
      <GlobalUniversalCheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        defaultPlan={checkoutPlan}
        userEmail={formData.email || 'contacto@empresa.com'}
      />
    </div>
  );
}

export default function ContactPage() {
  return (
    <main>
      <Header />
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-zinc-400">
            Cargando...
          </div>
        }
      >
        <ContactContent />
      </Suspense>
      <FooterPremium />
    </main>
  );
}
