'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

const inputCls =
  'w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none';
const labelCls = 'block text-sm font-medium text-zinc-300 mb-1.5';

export default function ReportIpPage() {
  const [form, setForm] = useState({
    reporter_name: '',
    reporter_email: '',
    reporter_phone: '',
    authorized_agent: false,
    right_type: 'copyright',
    right_holder: '',
    work_description: '',
    work_reference_url: '',
    first_publication_date: '',
    registration_number: '',
    infringement_nature: '',
    infringing_urls: '',
    accused_name: '',
    accused_email: '',
    accused_party_ref: '',
    supporting_details: '',
    good_faith_attestation: false,
    website: '', // honeypot — oculto para humanos
  });
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<{ report_id: string; tracking_token: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({
        ...f,
        [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value,
      }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    setErrorMsg('');
    try {
      const res = await fetch('/api/v1/ip-trust/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reporter_name: form.reporter_name,
          reporter_email: form.reporter_email,
          reporter_phone: form.reporter_phone || undefined,
          authorized_agent: form.authorized_agent,
          right_type: form.right_type,
          right_holder: form.right_holder,
          work_description: form.work_description,
          work_reference_url: form.work_reference_url || undefined,
          first_publication_date: form.first_publication_date || undefined,
          registration_number: form.registration_number || undefined,
          infringement_nature: form.infringement_nature,
          infringing_urls: form.infringing_urls
            .split('\n')
            .map((u) => u.trim())
            .filter(Boolean),
          accused: {
            name: form.accused_name || undefined,
            email: form.accused_email || undefined,
            party_ref: form.accused_party_ref || undefined,
          },
          supporting_details: form.supporting_details || undefined,
          good_faith_attestation: form.good_faith_attestation,
          website: form.website,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setStatus('error');
        setErrorMsg(data.error || 'No se pudo enviar el reporte');
        return;
      }
      setResult({ report_id: data.report_id, tracking_token: data.tracking_token });
      setStatus('done');
    } catch {
      setStatus('error');
      setErrorMsg('Error de conexión. Intentá de nuevo.');
    }
  }

  if (status === 'done' && result) {
    return (
      <main>
        <Header />
        <div className="min-h-screen bg-zinc-900 py-20">
          <div className="max-w-2xl mx-auto px-5">
            <div className="rounded-2xl border border-emerald-800 bg-emerald-950/30 p-8">
              <h1 className="text-2xl font-bold text-zinc-100 mb-4">Reporte recibido</h1>
              <p className="text-zinc-300 mb-4">
                Tu denuncia de propiedad intelectual fue registrada y entró en revisión. El equipo
                puede tardar hasta <strong>10 días hábiles</strong> en resolverla.
              </p>
              <div className="rounded-lg bg-zinc-900 border border-zinc-700 p-4 mb-4">
                <p className="text-xs text-zinc-500 mb-1">ID del reporte</p>
                <p className="font-mono text-sm text-zinc-200 break-all">{result.report_id}</p>
                <p className="text-xs text-zinc-500 mt-4 mb-1">
                  Token de seguimiento — guardalo, se muestra una sola vez
                </p>
                <p className="font-mono text-sm text-emerald-300 break-all">
                  {result.tracking_token}
                </p>
              </div>
              <p className="text-sm text-zinc-500">
                Con el token podés consultar el estado del caso. Si más adelante la parte denunciada
                envía una contranotificación, vas a poder ver el resultado desde la revisión del
                equipo.
              </p>
              <Link
                href="/legal/ip-policy"
                className="inline-block mt-6 text-emerald-400 hover:text-emerald-300 text-sm"
              >
                Leer la política de propiedad intelectual →
              </Link>
            </div>
          </div>
        </div>
        <FooterPremium />
      </main>
    );
  }

  return (
    <main>
      <Header />
      <div className="min-h-screen bg-zinc-900 py-16">
        <div className="max-w-3xl mx-auto px-5">
          <h1 className="text-3xl font-bold text-zinc-100 mb-2">
            Reportar infracción de propiedad intelectual
          </h1>
          <p className="text-zinc-400 mb-8">
            ¿Creés que un contenido, producto o publicación en ByeBut infringe tus derechos?
            Completá el formulario. Leé primero la{' '}
            <Link href="/legal/ip-policy" className="text-emerald-400 hover:text-emerald-300">
              política de propiedad intelectual
            </Link>
            . El reporte debe ser de buena fe: los reportes falsos pueden tener consecuencias
            legales.
          </p>

          <form onSubmit={onSubmit} className="space-y-6">
            {/* Honeypot — invisible para humanos */}
            <input
              type="text"
              name="website"
              value={form.website}
              onChange={set('website')}
              className="hidden"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
            />

            <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-zinc-100">Tus datos</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Nombre completo *</label>
                  <input
                    className={inputCls}
                    required
                    value={form.reporter_name}
                    onChange={set('reporter_name')}
                  />
                </div>
                <div>
                  <label className={labelCls}>Email *</label>
                  <input
                    className={inputCls}
                    type="email"
                    required
                    value={form.reporter_email}
                    onChange={set('reporter_email')}
                  />
                </div>
                <div>
                  <label className={labelCls}>Teléfono</label>
                  <input
                    className={inputCls}
                    value={form.reporter_phone}
                    onChange={set('reporter_phone')}
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-sm text-zinc-300">
                    <input
                      type="checkbox"
                      checked={form.authorized_agent}
                      onChange={set('authorized_agent')}
                      className="accent-emerald-500"
                    />
                    Actúo como agente autorizado del titular
                  </label>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-zinc-100">El derecho que alegás</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Tipo de derecho *</label>
                  <select className={inputCls} value={form.right_type} onChange={set('right_type')}>
                    <option value="copyright">Derechos de autor</option>
                    <option value="trademark">Marca comercial</option>
                    <option value="patent">Patente</option>
                    <option value="other">Otro derecho de PI</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Titular del derecho *</label>
                  <input
                    className={inputCls}
                    required
                    value={form.right_holder}
                    onChange={set('right_holder')}
                    placeholder="Nombre del titular o empresa"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Descripción de la obra protegida *</label>
                  <textarea
                    className={inputCls}
                    rows={3}
                    required
                    value={form.work_description}
                    onChange={set('work_description')}
                    placeholder="Describí la obra: título, autor, qué la hace protegible…"
                  />
                </div>
                <div>
                  <label className={labelCls}>URL de referencia de la obra</label>
                  <input
                    className={inputCls}
                    type="url"
                    value={form.work_reference_url}
                    onChange={set('work_reference_url')}
                    placeholder="https://…"
                  />
                </div>
                <div>
                  <label className={labelCls}>Primera publicación / uso</label>
                  <input
                    className={inputCls}
                    type="date"
                    value={form.first_publication_date}
                    onChange={set('first_publication_date')}
                  />
                </div>
                <div>
                  <label className={labelCls}>Número de registro (si aplica)</label>
                  <input
                    className={inputCls}
                    value={form.registration_number}
                    onChange={set('registration_number')}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-zinc-100">La infracción</h2>
              <div>
                <label className={labelCls}>Naturaleza de la infracción *</label>
                <textarea
                  className={inputCls}
                  rows={3}
                  required
                  value={form.infringement_nature}
                  onChange={set('infringement_nature')}
                  placeholder="¿Dónde y cómo se infringe? (producto, imagen, texto, código, empaque…)"
                />
              </div>
              <div>
                <label className={labelCls}>
                  URLs de los recursos infractores * (una por línea)
                </label>
                <textarea
                  className={inputCls}
                  rows={3}
                  required
                  value={form.infringing_urls}
                  onChange={set('infringing_urls')}
                  placeholder={'https://byebut.com/…\nhttps://byebut.com/…'}
                />
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className={labelCls}>Nombre de la parte denunciada</label>
                  <input
                    className={inputCls}
                    value={form.accused_name}
                    onChange={set('accused_name')}
                  />
                </div>
                <div>
                  <label className={labelCls}>Email de la parte denunciada</label>
                  <input
                    className={inputCls}
                    type="email"
                    value={form.accused_email}
                    onChange={set('accused_email')}
                  />
                </div>
                <div>
                  <label className={labelCls}>Referencia (ID de usuario/listing)</label>
                  <input
                    className={inputCls}
                    value={form.accused_party_ref}
                    onChange={set('accused_party_ref')}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Documentación de apoyo</label>
                <textarea
                  className={inputCls}
                  rows={3}
                  value={form.supporting_details}
                  onChange={set('supporting_details')}
                  placeholder="Capturas, IDs de pedido de prueba, comparaciones, lo que nos ayude a procesar el reclamo…"
                />
              </div>
            </section>

            <label className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.good_faith_attestation}
                onChange={set('good_faith_attestation')}
                className="mt-1 accent-emerald-500"
                required
              />
              <span className="text-sm text-zinc-300">
                Declaro bajo juramento que la información de este reporte es exacta y que actúo de
                buena fe como titular del derecho o agente autorizado. Entiendo que una denuncia
                falsa puede generar responsabilidad por daños. *
              </span>
            </label>

            {errorMsg && (
              <p className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 text-sm text-red-300">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={status === 'sending' || !form.good_faith_attestation}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3.5 font-semibold text-white transition-colors"
            >
              {status === 'sending' ? 'Enviando…' : 'Enviar reporte de infracción'}
            </button>
          </form>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
