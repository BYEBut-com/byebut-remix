'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, Megaphone, Plus, RefreshCw, Send } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

const platforms = ['facebook', 'instagram', 'twitter', 'linkedin', 'tiktok'] as const;
const segments = ['families', 'businesses', 'enterprises', 'educational'] as const;
type Platform = (typeof platforms)[number];
type Segment = (typeof segments)[number];

interface MarketingCampaign {
  id: string;
  segment: Segment;
  status: string;
  platforms: Platform[];
  brief: {
    title: string;
    description: string;
    target_audience: string;
    call_to_action: string;
  };
  created_at: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseCampaign(value: unknown): MarketingCampaign | null {
  if (!isRecord(value) || !isRecord(value.brief_json)) return null;
  const brief = value.brief_json;
  if (
    typeof value.id !== 'string' ||
    !segments.includes(value.segment as Segment) ||
    typeof value.status !== 'string' ||
    !Array.isArray(value.platforms) ||
    !value.platforms.every((platform): platform is Platform =>
      platforms.includes(platform as Platform)
    ) ||
    typeof value.created_at !== 'string' ||
    typeof brief.title !== 'string' ||
    typeof brief.description !== 'string' ||
    typeof brief.target_audience !== 'string' ||
    typeof brief.call_to_action !== 'string'
  ) {
    return null;
  }
  return {
    id: value.id,
    segment: value.segment as Segment,
    status: value.status,
    platforms: value.platforms,
    brief: {
      title: brief.title,
      description: brief.description,
      target_audience: brief.target_audience,
      call_to_action: brief.call_to_action,
    },
    created_at: value.created_at,
  };
}

async function errorMessage(response: Response): Promise<string> {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return `La solicitud falló (HTTP ${response.status})`;
}

export default function MarketingDashboardPage() {
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [segment, setSegment] = useState<Segment>('businesses');
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState('');
  const [callToAction, setCallToAction] = useState('');
  const [publishingId, setPublishingId] = useState<string | null>(null);

  const loadCampaigns = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [campaignResponse, queueResponse] = await Promise.all([
        authenticatedFetch('/api/v1/marketing/campaigns', { signal }),
        authenticatedFetch('/api/v1/marketing/queue', { signal }),
      ]);
      if (!campaignResponse.ok) throw new Error(await errorMessage(campaignResponse));
      if (!queueResponse.ok) throw new Error(await errorMessage(queueResponse));

      const [campaignPayload, queuePayload]: [unknown, unknown] = await Promise.all([
        campaignResponse.json(),
        queueResponse.json(),
      ]);
      if (
        !isRecord(campaignPayload) ||
        campaignPayload.success !== true ||
        !Array.isArray(campaignPayload.data) ||
        !isRecord(queuePayload) ||
        queuePayload.success !== true ||
        !Array.isArray(queuePayload.data)
      ) {
        throw new Error('La respuesta de Marketing no tiene un formato válido.');
      }

      const parsed = campaignPayload.data.map(parseCampaign);
      if (parsed.some((campaign) => campaign === null)) {
        throw new Error('Marketing devolvió campañas con formato inválido.');
      }
      setCampaigns(parsed.filter((campaign): campaign is MarketingCampaign => campaign !== null));
      setPendingQueueCount(queuePayload.data.length);
    } catch (loadError) {
      if (!signal?.aborted) {
        setCampaigns([]);
        setPendingQueueCount(0);
        setError(
          loadError instanceof Error ? loadError.message : 'No se pudieron cargar las campañas.'
        );
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadCampaigns(controller.signal);
    return () => controller.abort();
  }, [loadCampaigns]);

  const createCampaign = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedPlatforms.length === 0) {
      setError('Seleccioná al menos una plataforma.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/v1/marketing/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          segment,
          brief_json: {
            title: title.trim(),
            description: description.trim(),
            target_audience: audience.trim(),
            tone: 'professional',
            call_to_action: callToAction.trim(),
          },
          platforms: selectedPlatforms,
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      setTitle('');
      setDescription('');
      setAudience('');
      setCallToAction('');
      setSelectedPlatforms([]);
      setFormOpen(false);
      await loadCampaigns();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'No se pudo crear la campaña.');
    } finally {
      setSaving(false);
    }
  };

  const enqueueCampaign = async (campaign: MarketingCampaign) => {
    setPublishingId(campaign.id);
    setError(null);
    try {
      const response = await authenticatedFetch(
        `/api/v1/marketing/campaigns/${encodeURIComponent(campaign.id)}/publish`,
        { method: 'POST' }
      );
      if (!response.ok) throw new Error(await errorMessage(response));
      await loadCampaigns();
    } catch (publishError) {
      setError(
        publishError instanceof Error ? publishError.message : 'No se pudo encolar la campaña.'
      );
    } finally {
      setPublishingId(null);
    }
  };

  const exportCsv = () => {
    const escape = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const rows = [
      ['Título', 'Segmento', 'Estado', 'Plataformas', 'Creado'],
      ...campaigns.map((campaign) => [
        campaign.brief.title,
        campaign.segment,
        campaign.status,
        campaign.platforms.join('|'),
        campaign.created_at,
      ]),
    ];
    const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'marketing-campaigns.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const queuedCampaigns = campaigns.filter((campaign) => campaign.status === 'queued').length;

  return (
    <main className="min-h-screen space-y-8 bg-slate-950 p-6 text-slate-100 md:p-8">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-emerald-400">
            <Megaphone className="h-5 w-5" />
            <span className="text-sm font-medium">Marketing</span>
          </div>
          <h1 className="text-3xl font-bold text-white">Campañas</h1>
          <p className="mt-1 text-sm text-slate-400">
            Campañas de tu cuenta y publicaciones en cola. Encolar no publica en redes sociales.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadCampaigns()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" />
            Nueva campaña
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Campañas de la cuenta', value: campaigns.length },
          { label: 'Campañas encoladas', value: queuedCampaigns },
          { label: 'Publicaciones pendientes', value: pendingQueueCount },
        ].map((metric) => (
          <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">{metric.label}</p>
            <p className="mt-3 text-2xl font-semibold text-white">{loading ? '—' : metric.value}</p>
          </div>
        ))}
      </section>

      {formOpen && (
        <form
          onSubmit={createCampaign}
          className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="font-semibold text-white">Crear campaña</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm text-slate-300">
              Título
              <input
                required
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Segmento
              <select
                value={segment}
                onChange={(event) => setSegment(event.target.value as Segment)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                {segments.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm text-slate-300 md:col-span-2">
              Descripción
              <textarea
                required
                maxLength={2000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                rows={3}
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Audiencia
              <input
                required
                maxLength={500}
                value={audience}
                onChange={(event) => setAudience(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Llamada a la acción
              <input
                required
                maxLength={500}
                value={callToAction}
                onChange={(event) => setCallToAction(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </label>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm text-slate-300">Plataformas</legend>
            <div className="flex flex-wrap gap-4">
              {platforms.map((platform) => (
                <label key={platform} className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={selectedPlatforms.includes(platform)}
                    onChange={(event) =>
                      setSelectedPlatforms((selected) =>
                        event.target.checked
                          ? [...selected, platform]
                          : selected.filter((item) => item !== platform)
                      )
                    }
                  />
                  {platform}
                </label>
              ))}
            </div>
          </fieldset>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {saving ? 'Guardando…' : 'Guardar borrador'}
          </button>
        </form>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 p-5">
          <h2 className="font-semibold text-white">Campañas</h2>
          <p className="mt-1 text-xs text-slate-400">
            Datos del usuario autenticado; no son métricas de proveedores externos.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-3">Campaña</th>
                <th className="px-5 py-3">Segmento</th>
                <th className="px-5 py-3">Plataformas</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                    Cargando campañas…
                  </td>
                </tr>
              ) : campaigns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                    No hay campañas guardadas para esta cuenta.
                  </td>
                </tr>
              ) : (
                campaigns.map((campaign) => (
                  <tr key={campaign.id} className="text-slate-300">
                    <td className="px-5 py-4 font-medium text-white">{campaign.brief.title}</td>
                    <td className="px-5 py-4">{campaign.segment}</td>
                    <td className="px-5 py-4">{campaign.platforms.join(', ')}</td>
                    <td className="px-5 py-4 capitalize">{campaign.status}</td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => void enqueueCampaign(campaign)}
                        disabled={campaign.status === 'queued' || publishingId === campaign.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {publishingId === campaign.id ? 'Encolando…' : 'Encolar'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
