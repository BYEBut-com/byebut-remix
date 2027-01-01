'use client';

import Link from 'next/link';
import { useAuthStore } from '@/contexts/auth-store';
import PrivacyCenter from '@/components/privacy/PrivacyCenter';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { Header } from '@/components/sections/Header';

const TRANSPARENCY_ROWS = [
  {
    title: 'Local-first',
    detail:
      'El modo local del agente guarda telemetría en SQLite y no envía heartbeats de telemetría. El registro del dispositivo y la autenticación siguen siendo tráfico separado de control.',
    evidence: 'Contrato de residencia de datos',
    href: '/privacy',
  },
  {
    title: 'Cifrado E2E',
    detail:
      'No afirmamos cifrado de extremo a extremo universal ni que el backend no pueda leer toda telemetría. El cifrado y el alcance deben confirmarse por módulo y entorno.',
    evidence: 'Seguridad y límites',
    href: '/security',
  },
  {
    title: 'Soberanía y alojamiento',
    detail:
      'Cloud envía telemetría al backend; hybrid conserva una cola local que luego sincroniza. Ninguno de esos modos garantiza residencia nacional. No todas las funciones soportan todos los modos.',
    evidence: 'Política de privacidad',
    href: '/privacy',
  },
  {
    title: 'Privacidad y transferencias',
    detail:
      'Los datos enviados dependen de la función. Cuenta, dispositivos y algunos módulos pueden comunicarse con servicios remotos; no prometemos ausencia general de egreso.',
    evidence: 'Datos del sitio y de la cuenta',
    href: '/privacy',
  },
  {
    title: 'Seguridad y pruebas',
    detail:
      'Autenticación y autorización se aplican por ruta y función. La disponibilidad de controles y pruebas no implica una auditoría externa ni una garantía uniforme del ecosistema.',
    evidence: 'Controles documentados',
    href: '/security',
  },
  {
    title: 'Compliance',
    detail:
      'Las páginas informativas no son certificaciones ni declaraciones de cumplimiento. Las obligaciones dependen del caso de uso, los datos, los proveedores y la jurisdicción.',
    evidence: 'Privacidad de menores y obligaciones',
    href: '/coppa',
  },
] as const;

export default function PrivacyCenterPage() {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <main className="public-page min-h-screen bg-[#F6F3EC] text-[#141210]">
        <Header />
        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#E8451E]">
            Centro de transparencia
          </p>
          <h1 className="mt-4 max-w-4xl font-editorial text-4xl font-medium leading-tight sm:text-6xl">
            Qué sabemos y qué no prometemos sobre tus datos.
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-relaxed text-[#5C564D] sm:text-lg">
            Este resumen describe los límites verificados del producto. El tratamiento concreto
            depende del módulo, el modo elegido y los servicios que use cada función.
          </p>

          <div className="mt-12 grid gap-4 md:grid-cols-2">
            {TRANSPARENCY_ROWS.map((row) => (
              <article
                key={row.title}
                className="rounded-2xl border border-[#DDD6C8] bg-[#FAF8F4] p-6"
              >
                <h2 className="font-editorial text-2xl font-medium">{row.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-[#5C564D]">{row.detail}</p>
                <Link
                  href={row.href}
                  className="mt-4 inline-flex text-sm font-semibold text-[#9A3219] underline underline-offset-4"
                >
                  {row.evidence}
                </Link>
              </article>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap gap-4">
            <Link
              href="/status"
              className="rounded-full bg-[#141210] px-5 py-3 text-sm font-semibold text-[#F6F3EC]"
            >
              Ver estado operativo
            </Link>
            <Link
              href="/contact"
              className="rounded-full border border-[#141210] px-5 py-3 text-sm font-semibold"
            >
              Consultar sobre un módulo
            </Link>
            <button
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('byebut:open-auth', { detail: { mode: 'login' } })
                )
              }
              className="rounded-full border border-[#C8BFB0] px-5 py-3 text-sm font-semibold cursor-pointer"
            >
              Ingresar para administrar mi cuenta
            </button>
          </div>
          <p className="mt-6 max-w-3xl text-xs leading-relaxed text-[#6A6258]">
            La sección autenticada conserva los controles de privacidad de la cuenta. Esta vista
            pública no muestra ni modifica datos personales.
          </p>
        </section>
        <FooterPremium />
      </main>
    );
  }

  return <PrivacyCenter />;
}
