'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { useOrg } from '@/lib/OrgContext';

async function getHttpError(response: Response) {
  const data = await response.json().catch(() => ({}));
  return new Error(data?.message || `Error ${response.status}`);
}

interface Campaign {
  id: string;
  org_id: string;
  name: string;
  budget_usd: number;
  status: string;
  targeting_config: any;
  start_date: string;
  end_date: string;
  created_at: string;
  updated_at: string;
}

interface Creative {
  id: string;
  campaign_id: string;
  name: string;
  type: string;
  media_url: string;
  cta_url: string;
  metadata: any;
  created_at: string;
  updated_at: string;
}

interface Impression {
  id: string;
  campaign_id: string;
  creative_id: string;
  device_id: string;
  started_at: string;
  ended_at: string;
  watch_time_seconds: number;
  watts_consumed: number;
  co2_grams: number;
  dedup_key: string;
  session_hash: string;
  blockchain_tx_hash: string | null;
  verified_at: string | null;
  created_at: string;
}

export default function AdsPage() {
  const { currentOrg, orgs, setCurrentOrg, loading: orgLoading, error: orgError } = useOrg();
  const orgId = currentOrg?.id ?? null;
  const activeOrgIdRef = useRef(orgId);
  activeOrgIdRef.current = orgId;
  const campaignRequestRef = useRef(0);
  const detailsRequestRef = useRef(0);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [creatives, setCreatives] = useState<Creative[]>([]);
  const [impressions, setImpressions] = useState<Impression[]>([]);
  const [loading, setLoading] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [showCreateCampaign, setShowCreateCampaign] = useState(false);
  const [showCreateCreative, setShowCreateCreative] = useState(false);

  const [newCampaign, setNewCampaign] = useState({
    name: '',
    budget_usd: '',
    start_date: '',
    end_date: '',
    targeting_config: '{}',
  });

  const [newCreative, setNewCreative] = useState({
    name: '',
    type: 'image',
    media_url: '',
    cta_url: '',
    metadata: '{}',
  });

  const fetchCampaigns = useCallback(async (activeOrgId: string) => {
    const requestId = ++campaignRequestRef.current;
    setLoading(true);
    setRequestError(null);
    try {
      const response = await authenticatedFetch(
        `/api/v1/ads/campaigns?org_id=${encodeURIComponent(activeOrgId)}`
      );
      if (!response.ok) throw await getHttpError(response);
      const data = await response.json();
      if (requestId !== campaignRequestRef.current || activeOrgIdRef.current !== activeOrgId)
        return;
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
    } catch (error) {
      console.error('Failed to fetch campaigns:', error);
      if (requestId !== campaignRequestRef.current || activeOrgIdRef.current !== activeOrgId)
        return;
      setCampaigns([]);
      setRequestError(
        error instanceof Error ? error.message : 'No se pudieron cargar las campañas'
      );
    } finally {
      if (requestId === campaignRequestRef.current && activeOrgIdRef.current === activeOrgId)
        setLoading(false);
    }
  }, []);

  useEffect(() => {
    campaignRequestRef.current += 1;
    detailsRequestRef.current += 1;
    setLoading(false);
    setCampaigns([]);
    setSelectedCampaign(null);
    setCreatives([]);
    setImpressions([]);
    setRequestError(null);
    setShowCreateCampaign(false);
    setShowCreateCreative(false);

    if (!orgLoading && orgId) {
      void fetchCampaigns(orgId);
    }
  }, [fetchCampaigns, orgId, orgLoading]);

  const fetchCampaignDetails = async (campaignId: string) => {
    if (!orgId || loading || activeOrgIdRef.current !== orgId) return;
    const activeOrgId = orgId;
    const requestId = ++detailsRequestRef.current;
    setLoading(true);
    setRequestError(null);
    try {
      const [creativesRes, impressionsRes] = await Promise.all([
        authenticatedFetch(`/api/v1/ads/campaigns/${campaignId}/creatives`),
        authenticatedFetch(`/api/v1/ads/campaigns/${campaignId}/impressions`),
      ]);

      if (!creativesRes.ok) throw await getHttpError(creativesRes);
      if (!impressionsRes.ok) throw await getHttpError(impressionsRes);
      const creativesData = await creativesRes.json();
      const impressionsData = await impressionsRes.json();
      if (requestId !== detailsRequestRef.current || activeOrgIdRef.current !== activeOrgId) return;

      setCreatives(Array.isArray(creativesData.creatives) ? creativesData.creatives : []);
      setImpressions(Array.isArray(impressionsData.impressions) ? impressionsData.impressions : []);
    } catch (error) {
      console.error('Failed to fetch campaign details:', error);
      if (requestId !== detailsRequestRef.current || activeOrgIdRef.current !== activeOrgId) return;
      setCreatives([]);
      setImpressions([]);
      setRequestError(
        error instanceof Error ? error.message : 'No se pudieron cargar los detalles de campaña'
      );
    } finally {
      if (requestId === detailsRequestRef.current && activeOrgIdRef.current === activeOrgId) {
        setLoading(false);
      }
    }
  };

  const handleCreateCampaign = async () => {
    if (!orgId || orgLoading || loading) return;
    const activeOrgId = orgId;
    setLoading(true);
    setRequestError(null);
    try {
      const payload = {
        org_id: activeOrgId,
        name: newCampaign.name,
        budget_usd: parseFloat(newCampaign.budget_usd),
        targeting_config: JSON.parse(newCampaign.targeting_config || '{}'),
        start_date: newCampaign.start_date,
        end_date: newCampaign.end_date,
      };

      const response = await authenticatedFetch('/api/v1/ads/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw await getHttpError(response);
      setShowCreateCampaign(false);
      setNewCampaign({
        name: '',
        budget_usd: '',
        start_date: '',
        end_date: '',
        targeting_config: '{}',
      });
      await fetchCampaigns(activeOrgId);
    } catch (error) {
      console.error('Failed to create campaign:', error);
      if (activeOrgIdRef.current === activeOrgId) {
        setRequestError(error instanceof Error ? error.message : 'Error al crear campaña');
      }
    } finally {
      if (activeOrgIdRef.current === activeOrgId) setLoading(false);
    }
  };

  const handleCreateCreative = async () => {
    if (!selectedCampaign || selectedCampaign.org_id !== orgId || !orgId || orgLoading || loading)
      return;

    const activeOrgId = orgId;
    setLoading(true);
    setRequestError(null);
    try {
      const payload = {
        name: newCreative.name,
        type: newCreative.type,
        media_url: newCreative.media_url,
        cta_url: newCreative.cta_url,
        metadata: JSON.parse(newCreative.metadata || '{}'),
      };

      const response = await authenticatedFetch(
        `/api/v1/ads/campaigns/${selectedCampaign.id}/creatives`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) throw await getHttpError(response);
      setShowCreateCreative(false);
      setNewCreative({ name: '', type: 'image', media_url: '', cta_url: '', metadata: '{}' });
      await fetchCampaignDetails(selectedCampaign.id);
    } catch (error) {
      console.error('Failed to create creative:', error);
      if (activeOrgIdRef.current === activeOrgId) {
        setRequestError(error instanceof Error ? error.message : 'Error al crear creativo');
      }
    } finally {
      if (activeOrgIdRef.current === activeOrgId) setLoading(false);
    }
  };

  const handleStartCampaign = async (campaignId: string) => {
    if (!orgId || orgLoading || loading) return;
    const activeOrgId = orgId;
    setLoading(true);
    setRequestError(null);
    try {
      const response = await authenticatedFetch(`/api/v1/ads/campaigns/${campaignId}/start`, {
        method: 'POST',
      });
      if (!response.ok) throw await getHttpError(response);
      await fetchCampaigns(activeOrgId);
    } catch (error) {
      console.error('Failed to start campaign:', error);
      if (activeOrgIdRef.current === activeOrgId) {
        setRequestError(error instanceof Error ? error.message : 'Error al iniciar campaña');
      }
    } finally {
      if (activeOrgIdRef.current === activeOrgId) setLoading(false);
    }
  };

  const handlePauseCampaign = async (campaignId: string) => {
    if (!orgId || orgLoading || loading) return;
    const activeOrgId = orgId;
    setLoading(true);
    setRequestError(null);
    try {
      const response = await authenticatedFetch(`/api/v1/ads/campaigns/${campaignId}/pause`, {
        method: 'POST',
      });
      if (!response.ok) throw await getHttpError(response);
      await fetchCampaigns(activeOrgId);
    } catch (error) {
      console.error('Failed to pause campaign:', error);
      if (activeOrgIdRef.current === activeOrgId) {
        setRequestError(error instanceof Error ? error.message : 'Error al pausar campaña');
      }
    } finally {
      if (activeOrgIdRef.current === activeOrgId) setLoading(false);
    }
  };

  const totalImpressions = impressions.length;
  const totalWatchTime = impressions.reduce((sum, imp) => sum + imp.watch_time_seconds, 0);
  const totalCO2 = impressions.reduce((sum, imp) => sum + (imp.co2_grams || 0), 0);

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold mb-6">Ad Network — ByeBut Verified Attention</h1>
      <p className="text-gray-600 mb-8">
        Publicidad con proof-of-play criptográfico + huella de carbono por impresión
      </p>

      {orgLoading ? (
        <p role="status" className="mb-6 text-gray-600">
          Cargando organizaciones...
        </p>
      ) : orgs.length === 0 ? (
        <p className="mb-6 rounded-lg bg-gray-100 p-4 text-gray-700">
          No hay organizaciones disponibles para administrar campañas.
        </p>
      ) : (
        <>
          {orgs.length > 1 && (
            <div className="mb-6">
              <label htmlFor="ads-org" className="mb-1 block text-sm font-medium">
                Organización
              </label>
              <select
                id="ads-org"
                value={orgId ?? ''}
                onChange={(event) => {
                  const organization = orgs.find((org) => org.id === event.target.value);
                  if (organization) setCurrentOrg(organization);
                }}
                className="w-full max-w-md rounded border p-2"
              >
                <option value="">Selecciona una organización</option>
                {orgs.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {orgError && <p className="mb-4 text-red-600">{orgError}</p>}
          {requestError && (
            <p role="alert" className="mb-4 rounded bg-red-50 p-3 text-red-700">
              {requestError}
            </p>
          )}

          {!orgId ? (
            <p className="mb-6 rounded-lg bg-gray-100 p-4 text-gray-700">
              Selecciona una organización para ver y administrar sus campañas.
            </p>
          ) : (
            <>
              <div className="mb-6 flex gap-4">
                <button
                  onClick={() => setShowCreateCampaign(true)}
                  disabled={loading || orgLoading || !orgId}
                  className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  + Nueva Campaña
                </button>
              </div>

              {/* Lista de campañas */}
              <div className="bg-white rounded-lg shadow overflow-hidden mb-8">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="p-4 text-left">Nombre</th>
                      <th className="p-4 text-left">Presupuesto</th>
                      <th className="p-4 text-left">Estado</th>
                      <th className="p-4 text-left">Fechas</th>
                      <th className="p-4 text-left">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((campaign) => (
                      <tr key={campaign.id} className="border-t">
                        <td className="p-4">
                          <button
                            onClick={() => {
                              setSelectedCampaign(campaign);
                              void fetchCampaignDetails(campaign.id);
                            }}
                            className="text-blue-600 hover:underline"
                          >
                            {campaign.name}
                          </button>
                        </td>
                        <td className="p-4">${campaign.budget_usd.toLocaleString()}</td>
                        <td className="p-4">
                          <span
                            className={`px-2 py-1 rounded text-sm ${
                              campaign.status === 'live'
                                ? 'bg-green-100 text-green-800'
                                : campaign.status === 'paused'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : campaign.status === 'ended'
                                    ? 'bg-gray-100 text-gray-800'
                                    : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {campaign.status}
                          </span>
                        </td>
                        <td className="p-4">
                          {campaign.start_date} → {campaign.end_date}
                        </td>
                        <td className="p-4">
                          {campaign.status === 'draft' && (
                            <button
                              onClick={() => handleStartCampaign(campaign.id)}
                              disabled={loading}
                              className="text-green-600 hover:underline mr-4"
                            >
                              Iniciar
                            </button>
                          )}
                          {campaign.status === 'live' && (
                            <button
                              onClick={() => handlePauseCampaign(campaign.id)}
                              disabled={loading}
                              className="text-yellow-600 hover:underline"
                            >
                              Pausar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Detalles de campaña seleccionada */}
              {selectedCampaign && (
                <div className="space-y-6">
                  {/* Creativos */}
                  <div className="bg-white rounded-lg shadow p-6">
                    <div className="flex justify-between items-center mb-4">
                      <h2 className="text-xl font-bold">Creativos</h2>
                      <button
                        onClick={() => setShowCreateCreative(true)}
                        className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                      >
                        + Nuevo Creativo
                      </button>
                    </div>
                    {creatives.length === 0 ? (
                      <p className="text-gray-500">No hay creativos aún</p>
                    ) : (
                      <div className="grid grid-cols-3 gap-4">
                        {creatives.map((creative) => (
                          <div key={creative.id} className="border rounded p-4">
                            <h3 className="font-bold mb-2">{creative.name}</h3>
                            <p className="text-sm text-gray-600">Tipo: {creative.type}</p>
                            {creative.cta_url && (
                              <p className="text-sm text-blue-600">
                                CTA:{' '}
                                <a
                                  href={creative.cta_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {creative.cta_url}
                                </a>
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Impresiones (Proof-of-Play) */}
                  <div className="bg-white rounded-lg shadow p-6">
                    <h2 className="text-xl font-bold mb-4">
                      Impresiones Verificadas (Proof-of-Play)
                    </h2>
                    {impressions.length === 0 ? (
                      <p className="text-gray-500">No hay impresiones aún</p>
                    ) : (
                      <>
                        <div className="grid grid-cols-4 gap-4 mb-4">
                          <div className="bg-blue-50 p-4 rounded">
                            <div className="text-2xl font-bold">{totalImpressions}</div>
                            <div className="text-sm text-gray-600">Total Impresiones</div>
                          </div>
                          <div className="bg-green-50 p-4 rounded">
                            <div className="text-2xl font-bold">
                              {(totalWatchTime / 60).toFixed(1)} min
                            </div>
                            <div className="text-sm text-gray-600">Watch Time</div>
                          </div>
                          <div className="bg-yellow-50 p-4 rounded">
                            <div className="text-2xl font-bold">{totalCO2.toFixed(2)} g</div>
                            <div className="text-sm text-gray-600">CO₂ Evitado</div>
                          </div>
                          <div className="bg-purple-50 p-4 rounded">
                            <div className="text-2xl font-bold">
                              {impressions.filter((i) => i.blockchain_tx_hash).length}/
                              {totalImpressions}
                            </div>
                            <div className="text-blockchain tx-verified text-sm text-gray-600">
                              Verificadas en Blockchain
                            </div>
                          </div>
                        </div>
                        <table className="w-full">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="p-2 text-left">ID</th>
                              <th className="p-2 text-left">Dispositivo</th>
                              <th className="p-2 text-left">Inicio</th>
                              <th className="p2 text-left">Fin</th>
                              <th className="p-2 text-left">Watch Time</th>
                              <th className="p-2 text-left">CO₂ (g)</th>
                              <th className="p-2 text-left">Blockchain</th>
                            </tr>
                          </thead>
                          <tbody>
                            {impressions.slice(0, 10).map((imp) => (
                              <tr key={imp.id} className="border-t">
                                <td className="p-2 text-xs">{imp.id.slice(0, 8)}...</td>
                                <td className="p-2 text-xs">{imp.device_id.slice(0, 8)}...</td>
                                <td className="p-2 text-xs">
                                  {new Date(imp.started_at).toLocaleString()}
                                </td>
                                <td className="p-2 text-xs">
                                  {new Date(imp.ended_at).toLocaleString()}
                                </td>
                                <td className="p-2 text-xs">{imp.watch_time_seconds}s</td>
                                <td className="p-2 text-xs">{imp.co2_grams.toFixed(2)}</td>
                                <td className="p-2 text-xs">
                                  {imp.blockchain_tx_hash ? (
                                    <span className="text-green-600">
                                      ✓ {imp.blockchain_tx_hash.slice(0, 8)}...
                                    </span>
                                  ) : (
                                    <span className="text-gray-400">Pendiente</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Modal Crear Campaña */}
              {showCreateCampaign && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                  <div className="bg-white rounded-lg p-6 w-full max-w-md">
                    <h2 className="text-xl font-bold mb-4">Nueva Campaña</h2>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium mb-1">Nombre</label>
                        <input
                          type="text"
                          value={newCampaign.name}
                          onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })}
                          className="w-full p-2 border rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Presupuesto (USD)</label>
                        <input
                          type="number"
                          value={newCampaign.budget_usd}
                          onChange={(e) =>
                            setNewCampaign({ ...newCampaign, budget_usd: e.target.value })
                          }
                          className="w-full p-2 border rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Fecha Inicio</label>
                        <input
                          type="date"
                          value={newCampaign.start_date}
                          onChange={(e) =>
                            setNewCampaign({ ...newCampaign, start_date: e.target.value })
                          }
                          className="w-full p-2 border rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Fecha Fin</label>
                        <input
                          type="date"
                          value={newCampaign.end_date}
                          onChange={(e) =>
                            setNewCampaign({ ...newCampaign, end_date: e.target.value })
                          }
                          className="w-full p-2 border rounded"
                        />
                      </div>
                    </div>
                    <div className="flex gap-4 mt-6">
                      <button
                        onClick={handleCreateCampaign}
                        disabled={loading || !orgId || orgLoading}
                        className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                      >
                        {loading ? 'Creando...' : 'Crear'}
                      </button>
                      <button
                        onClick={() => setShowCreateCampaign(false)}
                        className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Modal Crear Creativo */}
              {showCreateCreative && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                  <div className="bg-white rounded-lg p-6 w-full max-w-md">
                    <h2 className="text-xl font-bold mb-4">Nuevo Creativo</h2>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium mb-1">Nombre</label>
                        <input
                          type="text"
                          value={newCreative.name}
                          onChange={(e) => setNewCreative({ ...newCreative, name: e.target.value })}
                          className="w-full p-2 border rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Tipo</label>
                        <select
                          value={newCreative.type}
                          onChange={(e) => setNewCreative({ ...newCreative, type: e.target.value })}
                          className="w-full p-2 border rounded"
                        >
                          <option value="image">Imagen</option>
                          <option value="video">Video</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Media URL</label>
                        <input
                          type="text"
                          value={newCreative.media_url}
                          onChange={(e) =>
                            setNewCreative({ ...newCreative, media_url: e.target.value })
                          }
                          className="w-full p-2 border rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">CTA URL (opcional)</label>
                        <input
                          type="text"
                          value={newCreative.cta_url}
                          onChange={(e) =>
                            setNewCreative({ ...newCreative, cta_url: e.target.value })
                          }
                          className="w-full p-2 border rounded"
                        />
                      </div>
                    </div>
                    <div className="flex gap-4 mt-6">
                      <button
                        onClick={handleCreateCreative}
                        disabled={loading || !orgId || orgLoading}
                        className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                      >
                        {loading ? 'Creando...' : 'Crear'}
                      </button>
                      <button
                        onClick={() => setShowCreateCreative(false)}
                        className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
