'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import { FAMILY_PRICING, DATA_PRICING } from '@/lib/pricing';
import { MEDIAFORGE_PRICING } from '@byebut/pricing';
import {
  SUITE_LABELS,
  VERTICAL_SUITES,
  type SuiteId,
  type VerticalSuiteMeta,
} from '@/lib/verticalSuites';
import {
  ShieldCheck,
  Database,
  Wand2,
  Users,
  Gamepad2,
  Building2,
  Layers,
  Check,
  ArrowRight,
  Loader2,
} from 'lucide-react';

/**
 * /pricing — storefront de productos REALES.
 *
 * Cada CTA dispara un checkout que existe en el backend (Mercado Pago):
 * - FactCheck API      → POST /api/v1/factcheck/billing/checkout
 * - Data API (tasación)→ POST /api/v1/tasacion-keys/checkout
 * - MediaForge         → POST /api/v1/tasacion-keys/mediaforge/checkout
 * - Familia            → /signup?plan=family-* (checkout MP post-registro)
 * - Code Clone Army    → /code-clone-army (checkout propio)
 * - Enterprise         → /contact (venta asistida)
 *
 * Antes esta página mostraba 4 tiers de API (pro/business/enterprise) que
 * no existían en ningún backend — botón "Seleccionar" sin efecto.
 */

const FC_CHECKOUT = '/api/v1/factcheck/billing/checkout';
const API_CHECKOUT = '/api/v1/tasacion-keys/checkout';
const MF_CHECKOUT = '/api/v1/tasacion-keys/mediaforge/checkout';
const SCHOOL_CHECKOUT = '/api/v1/schools/checkout';

type CheckoutKind = 'factcheck' | 'api' | 'mediaforge' | 'school' | null;

function PlanCard({
  name,
  price,
  period,
  description,
  features,
  cta,
  onClick,
  loading,
  href,
  highlight,
}: {
  name: string;
  price: string;
  period?: string;
  description: string;
  features: string[];
  cta: string;
  onClick?: () => void;
  loading?: boolean;
  href?: string;
  highlight?: boolean;
}) {
  const className = `flex flex-col rounded-2xl border p-6 transition-colors ${
    highlight
      ? 'border-[var(--le-vermilion)] bg-[var(--le-obsidian)] text-[var(--le-obsidian-text)] shadow-sm'
      : 'border-[var(--le-rule)] bg-[var(--le-card)] text-[var(--le-ink)] hover:border-[var(--le-rule-strong)]'
  }`;
  const btnClass =
    'mt-auto inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ' +
    (highlight
      ? 'bg-[var(--le-vermilion)] text-white hover:bg-[var(--le-vermilion-hover)]'
      : 'bg-[var(--le-obsidian)] text-[var(--le-obsidian-text)] hover:bg-[var(--le-ink-soft)]');
  const inner = (
    <>
      <h3
        className={`text-lg font-semibold ${highlight ? 'text-[var(--le-obsidian-text)]' : 'text-[var(--le-ink)]'}`}
      >
        {name}
      </h3>
      <p
        className={`text-xs mt-1 mb-4 ${highlight ? 'text-[var(--le-obsidian-muted)]' : 'text-[var(--le-muted)]'}`}
      >
        {description}
      </p>
      <div className="mb-4 font-mono tabular-nums">
        <span
          className={`text-3xl font-bold ${highlight ? 'text-[var(--le-obsidian-text)]' : 'text-[var(--le-ink)]'}`}
        >
          {price}
        </span>
        {period && (
          <span
            className={`text-sm ${highlight ? 'text-[var(--le-obsidian-muted)]' : 'text-[var(--le-muted)]'}`}
          >
            /{period}
          </span>
        )}
      </div>
      <ul className="space-y-2 mb-6 flex-1">
        {features.map((f) => (
          <li
            key={f}
            className={`flex items-start gap-2 text-sm ${
              highlight ? 'text-[var(--le-obsidian-text)]/90' : 'text-[var(--le-ink-soft)]'
            }`}
          >
            <Check
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                highlight ? 'text-[var(--le-lime)]' : 'text-[var(--le-vermilion)]'
              }`}
            />
            {f}
          </li>
        ))}
      </ul>
      {loading ? (
        <span className={btnClass}>
          <Loader2 className="w-4 h-4 animate-spin" /> Redirigiendo…
        </span>
      ) : href ? (
        <Link href={href} className={btnClass}>
          {cta} <ArrowRight className="w-4 h-4" />
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={btnClass}>
          {cta} <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </>
  );
  return <div className={className}>{inner}</div>;
}

function SectionTitle({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: typeof ShieldCheck;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-[var(--le-vermilion-soft)] border border-[var(--le-vermilion)]/25 flex items-center justify-center">
          <Icon className="w-5 h-5 text-[var(--le-vermilion)]" />
        </div>
        <h2
          className="text-2xl font-bold text-[var(--le-ink)]"
          style={{ fontFamily: 'var(--le-font-editorial)' }}
        >
          {title}
        </h2>
      </div>
      <p className="text-sm text-[var(--le-muted)] max-w-2xl">{subtitle}</p>
    </div>
  );
}

export default function PricingPage() {
  const { user, isAuthenticated } = useAuth();
  const [checkoutLoading, setCheckoutLoading] = useState<CheckoutKind>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const requireAuth = (): boolean => {
    if (!isAuthenticated) {
      window.location.href = `/signup?next=${encodeURIComponent('/pricing')}`;
      return false;
    }
    return true;
  };

  const startCheckout = async (
    kind: Exclude<CheckoutKind, null>,
    url: string,
    body: Record<string, unknown>
  ) => {
    if (!requireAuth()) return;
    setCheckoutError(null);
    setCheckoutLoading(kind);
    try {
      const res = await authenticatedFetch(buildApiUrl(url), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      const checkoutUrl = data.checkout_url || data.init_point || data.initPoint;
      if (res.ok && checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }
      // School Pilot sin institución registrada → onboarding primero.
      if (data.error === 'NO_SCHOOL_ACCOUNT' && data.redirect) {
        window.location.href = data.redirect;
        return;
      }
      setCheckoutError(
        data.message || data.error || 'No se pudo iniciar el checkout. Intentá nuevamente.'
      );
    } catch {
      setCheckoutError('Error de red al iniciar el checkout. Intentá nuevamente.');
    } finally {
      setCheckoutLoading(null);
    }
  };

  const family = FAMILY_PRICING;
  const apiAccess = DATA_PRICING.apiAccess;
  const mfPlans = MEDIAFORGE_PRICING.plans;

  return (
    <div
      className="min-h-screen antialiased"
      style={{
        backgroundColor: 'var(--le-paper)',
        color: 'var(--le-ink)',
        fontFamily: 'var(--le-font-sans)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 py-16 space-y-16">
        {/* Hero */}
        <div className="text-center space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-[var(--le-vermilion)]">
            Planes publicados · condiciones por producto
          </p>
          <h1
            className="text-4xl sm:text-5xl font-bold tracking-tight text-[var(--le-ink)]"
            style={{ fontFamily: 'var(--le-font-editorial)' }}
          >
            Precios por producto y condiciones visibles.
          </h1>
          <p className="text-[var(--le-muted)] max-w-2xl mx-auto">
            Las condiciones, los medios de pago y la elegibilidad para pruebas dependen del
            producto. Los importes familiares en UYU se muestran desde el catálogo vigente; el
            checkout informa el total antes de confirmar.
          </p>
        </div>

        {checkoutError && (
          <div className="rounded-xl border border-[var(--le-vermilion)]/40 bg-[var(--le-vermilion-soft)] px-4 py-3 text-sm text-[var(--le-vermilion-hover)] text-center">
            {checkoutError}
          </div>
        )}

        {/* ── FactCheck API ─────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={ShieldCheck}
            title="FactCheck API"
            subtitle="Planes para integrar la herramienta de verificación factual. Revisá cobertura, fuentes y límites en la documentación."
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <PlanCard
              name="Free"
              price="$0"
              period="mes"
              description="Para probar la API"
              features={['10 verificaciones/día', 'Fuentes oficiales', 'Documentación disponible']}
              cta="Empezar gratis"
              href="/factcheck"
            />
            <PlanCard
              name="Pro"
              price="$49"
              period="mes"
              description="Equipos y productos en crecimiento"
              features={[
                '1.000 verificaciones/día',
                'Créditos extra disponibles',
                'Condiciones del plan',
              ]}
              cta="Suscribirme"
              loading={checkoutLoading === 'factcheck'}
              onClick={() => startCheckout('factcheck', FC_CHECKOUT, { plan: 'pro' })}
              highlight
            />
            <PlanCard
              name="Business"
              price="$299"
              period="mes"
              description="Mayor volumen, según el plan vigente"
              features={[
                '10.000 verificaciones/día',
                'Créditos extra disponibles',
                'Condiciones del plan',
              ]}
              cta="Suscribirme"
              loading={checkoutLoading === 'factcheck'}
              onClick={() => startCheckout('factcheck', FC_CHECKOUT, { plan: 'business' })}
            />
          </div>
          <p className="text-xs text-[var(--le-muted)] mt-3">
            También podés comprar packs de créditos sueltos desde la landing de{' '}
            <Link href="/factcheck" className="text-[var(--le-vermilion)] hover:underline">
              FactCheck
            </Link>
            .
          </p>
        </section>

        {/* ── Data API (tasación) ───────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={Database}
            title="Data API — Tasación y proyecciones"
            subtitle="API B2B de evaluación de dominios y proyecciones; los resultados dependen del método y los datos disponibles."
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl">
            <PlanCard
              name="API Access"
              price={`$${apiAccess.monthlyFeeUSD}`}
              period="mes"
              description="Acceso completo a la Data API"
              features={[
                apiAccess.apiCallsIncluded != null
                  ? `${apiAccess.apiCallsIncluded.toLocaleString('es-UY')} llamadas/mes`
                  : 'Llamadas API mensuales según contrato',
                apiAccess.overagePerCallUSD != null
                  ? `Overage $${apiAccess.overagePerCallUSD} por llamada extra`
                  : 'Overage por llamada extra',
                'Suscripción recurrente por Mercado Pago',
              ]}
              cta="Contratar API"
              loading={checkoutLoading === 'api'}
              onClick={() => startCheckout('api', API_CHECKOUT, {})}
              highlight
            />
            <div className="rounded-2xl border border-[var(--le-rule)] bg-[var(--le-card)] p-6 flex flex-col">
              <h3 className="text-lg font-semibold text-[var(--le-ink)] mb-1">
                Enterprise / Custom
              </h3>
              <p className="text-xs text-[var(--le-muted)] mb-4">
                Volúmenes, condiciones de servicio e integraciones sujetos a propuesta.
              </p>
              <ul className="space-y-2 mb-6 flex-1">
                {[
                  'Volumen a acordar',
                  'Condiciones documentadas por contrato',
                  'Integraciones a evaluar',
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-[var(--le-ink-soft)]">
                    <Check className="w-4 h-4 text-[var(--le-vermilion)] shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/contact"
                className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--le-obsidian)] px-4 py-2.5 text-sm font-semibold text-[var(--le-obsidian-text)] hover:bg-[var(--le-ink-soft)] transition-colors"
              >
                Hablar con ventas <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* ── MediaForge ────────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={Wand2}
            title="MediaForge — Generación de medios con IA"
            subtitle="Créditos mensuales para imágenes y video generativo. Overages con descuento por volumen."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(Object.keys(mfPlans) as (keyof typeof mfPlans)[])
              .filter((k) => k !== 'enterprise')
              .map((key) => {
                const p = mfPlans[key];
                return (
                  <PlanCard
                    key={key}
                    name={p.label}
                    price={p.monthlyUSD > 0 ? `$${p.monthlyUSD}` : 'Custom'}
                    period={p.monthlyUSD > 0 ? 'mes' : undefined}
                    description={p.description}
                    features={[
                      p.monthlyCredits != null
                        ? `${p.monthlyCredits.toLocaleString('es-UY')} créditos/mes`
                        : 'Créditos a medida',
                      'Imágenes y video generativo',
                    ]}
                    cta={p.monthlyUSD > 0 ? 'Suscribirme' : 'Consultar'}
                    loading={checkoutLoading === 'mediaforge'}
                    onClick={
                      p.monthlyUSD > 0
                        ? () => startCheckout('mediaforge', MF_CHECKOUT, { plan: key })
                        : undefined
                    }
                    href={p.monthlyUSD > 0 ? undefined : '/contact'}
                    highlight={key === 'pro'}
                  />
                );
              })}
          </div>
        </section>

        {/* ── Familia ───────────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={Users}
            title="ByeBut Familia"
            subtitle="Planes familiares con límites por cantidad de dispositivos. Las pruebas y funciones dependen de la elegibilidad y del plan."
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <PlanCard
              name="Gratis"
              price="$0"
              period="mes"
              description="Para empezar"
              features={[
                '1 dispositivo',
                'Precio mensual USD 0',
                'Condiciones visibles en el producto',
              ]}
              cta="Ver plan gratuito"
              href="/signup"
            />
            <PlanCard
              name="Basic"
              price={`$${family.basic.monthlyUSD}`}
              period="mes"
              description="Hasta 10 dispositivos"
              features={[
                `Hasta ${family.basic.maxDevices} dispositivos`,
                `Prueba de hasta ${family.basic.trialDays} días, sujeta a elegibilidad`,
                `o $${family.basic.monthlyUYU} UYU/mes`,
              ]}
              cta="Elegir Básico"
              href="/signup?plan=family-basic"
              highlight
            />
            <PlanCard
              name="Premium"
              price={`$${family.premium.monthlyUSD}`}
              period="mes"
              description="Hasta 20 dispositivos"
              features={[
                `Hasta ${family.premium.maxDevices} dispositivos`,
                `Prueba de hasta ${family.premium.trialDays} días, sujeta a elegibilidad`,
                `o $${family.premium.monthlyUYU} UYU/mes`,
              ]}
              cta="Elegir Premium"
              href="/signup?plan=family-premium"
            />
          </div>
          <p className="text-xs text-[var(--le-muted)] mt-3">
            Cobro en UYU por Mercado Pago — débito o crédito. Consultá las condiciones de
            facturación y descuentos vigentes en el dashboard.
          </p>
          <p className="text-xs text-[var(--le-muted)] mt-2">
            El agente de escritorio se ofrece para Windows. El catálogo publica límites de
            dispositivos, pero no una cuota universal de almacenamiento, agentes o automatizaciones.
            Al cancelar, el estado queda como cancelado y los controles de acceso no lo consideran
            activo; no se promete acceso hasta el fin del período registrado.
          </p>
        </section>

        {/* ── Otros productos ───────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={Gamepad2}
            title="Otros productos"
            subtitle="Licencias y herramientas con checkout propio."
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <PlanCard
              name="School Pilot"
              price="$1.000"
              period="60 días"
              description="Piloto para instituciones educativas (USD, pago único)"
              features={[
                'Hasta 100 alumnos',
                'Aula digital + credenciales verificables',
                'Reportes semanales para directivos',
              ]}
              cta="Probar el piloto"
              loading={checkoutLoading === 'school'}
              onClick={() => startCheckout('school', SCHOOL_CHECKOUT, { plan: 'pilot' })}
              highlight
            />
            <PlanCard
              name="Verticales B2B"
              price="Custom"
              description="Escuelas (planes por alumno), empresas, salud, gobierno y más"
              features={['Implementación asistida', 'Facturación por contrato', 'Soporte dedicado']}
              cta="Hablar con ventas"
              href="/contact"
            />
            <PlanCard
              name="Code Clone Army"
              price="$49"
              period="pago único"
              description="Licencia lifetime del ejército de clonado de código"
              features={['Pago único, sin suscripción', 'Licencia personal']}
              cta="Comprar licencia"
              href="/code-clone-army"
            />
          </div>
        </section>

        {/* ── Ecosistema por Suites y Verticales ───────────────────── */}
        <section>
          <SectionTitle
            icon={Layers}
            title="Ecosistema por Suites y Verticales"
            subtitle="Todas las verticales del motor ByeBut agrupadas por suite, con su modelo de acceso o estado."
          />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {(Object.keys(SUITE_LABELS) as SuiteId[]).map((suiteId) => {
              const items: VerticalSuiteMeta[] = Object.values(VERTICAL_SUITES).filter(
                (v) => v.suite === suiteId
              );
              return (
                <div
                  key={suiteId}
                  className="rounded-2xl border border-[var(--le-rule)] bg-[var(--le-card)] p-5 flex flex-col"
                >
                  <h3 className="text-base font-semibold text-[var(--le-ink)] mb-3">
                    {SUITE_LABELS[suiteId]}
                  </h3>
                  <ul className="space-y-2 text-xs flex-1">
                    {items.map((v) => {
                      const isPrep = v.monetization === 'en-preparacion';
                      const href = isPrep
                        ? `/contact?vertical=${encodeURIComponent(v.vertical)}`
                        : `/dashboard/${v.vertical}`;
                      return (
                        <li
                          key={v.vertical}
                          className="flex items-center justify-between gap-2 border-b border-[var(--le-rule)]/70 pb-1.5 last:border-0 last:pb-0"
                        >
                          <Link
                            href={href}
                            className="font-medium text-[var(--le-ink)] hover:text-[var(--le-vermilion)] transition-colors capitalize"
                          >
                            {v.vertical.replace(/-/g, ' ')}
                          </Link>
                          <span
                            className={`text-[11px] text-right font-mono ${
                              isPrep ? 'text-[var(--le-vermilion)]' : 'text-[var(--le-muted)]'
                            }`}
                          >
                            {v.monetizationLabel}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {/* Nota final */}
        <div className="text-center text-xs text-[var(--le-muted)] pb-8">
          <Building2 className="w-4 h-4 inline mr-1 -mt-0.5" />
          ¿Sos organización?{' '}
          <Link href="/contact" className="text-[var(--le-vermilion)] hover:underline">
            Escribinos
          </Link>{' '}
          — armamos una propuesta a medida.{user ? ` Sesión: ${user.email}` : ''}
        </div>
      </div>
    </div>
  );
}
