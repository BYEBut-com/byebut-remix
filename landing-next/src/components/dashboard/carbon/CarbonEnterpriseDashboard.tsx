'use client';

import { useState, useEffect } from 'react';
import {
  Leaf,
  TrendingUp,
  Award,
  DollarSign,
  Zap,
  Users,
  Calendar,
  Download,
  RefreshCw,
  BarChart3,
  LineChart,
  PieChart,
} from 'lucide-react';

interface CarbonMetrics {
  total_energy_saved_kwh: number;
  total_co2_saved_tonnes: number;
  total_credits_issued: number;
  active_credits: number;
  device_count: number;
  employee_count: number;
  monetary_value_usd: number;
  productivity_value_usd: number;
  total_value_usd: number;
  carbon_credit_market_value: number;
  carbon_intensity_avg: number;
  energy_efficiency_score: number;
  wellness_score: number;
  esg_compliance: boolean;
  certification_level: string;
}

interface CarbonCredit {
  credit_id: string;
  organization_id: string;
  co2_grams: number;
  co2_tonnes: number;
  energy_saved_kwh: number;
  issued_at: string;
  expires_at: string;
  status: string;
  certification_level: string;
}

interface CarbonCertification {
  certification_id: string;
  organization_id: string;
  certification_level: string;
  certification_type: string;
  esg_score: number;
  issued_at: string;
  valid_until: string;
  verification_status: string;
}

interface ESGScore {
  score: number;
  environmental: number;
  social: number;
  governance: number;
  certification_level: string;
  esg_compliance: boolean;
}

export default function CarbonEnterpriseDashboard() {
  const [metrics, setMetrics] = useState<CarbonMetrics | null>(null);
  const [esgScore, setEsgScore] = useState<ESGScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState('month');
  const [credits, setCredits] = useState<CarbonCredit[]>([]);
  const [certifications, setCertifications] = useState<CarbonCertification[]>([]);
  const [showGenerateModal, setShowGenerateModal] = useState(false);

  // Backend URL - usar environment variable pública o fallback a localhost
  const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3002';

  // Obtener token de autenticación
  const getToken = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('token') || localStorage.getItem('auth_token');
    }
    return null;
  };

  useEffect(() => {
    loadCarbonData();
    loadCreditsData();
    loadCertificationsData();
  }, [selectedPeriod]);

  const loadCarbonData = async () => {
    setLoading(true);
    setError(null);

    try {
      const organizationId = '123e4567-e89b-12d3-a456-426614174000'; // En producción, obtener del auth context
      const token = getToken();

      // Cargar métricas de carbono
      const metricsResponse = await fetch(
        `${backendUrl}/api/v1/carbon/organization/${organizationId}?period=${selectedPeriod}`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );
      if (!metricsResponse.ok) throw new Error('Error loading carbon metrics');
      const metricsData = await metricsResponse.json();
      setMetrics(metricsData);

      // Cargar ESG score
      const esgResponse = await fetch(`${backendUrl}/api/v1/esg/score/${organizationId}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!esgResponse.ok) throw new Error('Error loading ESG score');
      const esgData = await esgResponse.json();
      setEsgScore(esgData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading data');
      console.error('Error loading carbon data:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadCreditsData = async () => {
    try {
      const organizationId = '123e4567-e89b-12d3-a456-426614174000';
      const token = getToken();

      const creditsResponse = await fetch(
        `${backendUrl}/api/v1/carbon/credits/organization/${organizationId}`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );
      if (creditsResponse.ok) {
        const creditsData = await creditsResponse.json();
        setCredits(creditsData.credits || []);
      }
    } catch (err) {
      console.error('Error loading credits data:', err);
    }
  };

  const loadCertificationsData = async () => {
    try {
      const organizationId = '123e4567-e89b-12d3-a456-426614174000';
      const token = getToken();

      const certResponse = await fetch(
        `${backendUrl}/api/v1/carbon/certifications/${organizationId}`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );
      if (certResponse.ok) {
        const certData = await certResponse.json();
        setCertifications(certData.certifications || []);
      }
    } catch (err) {
      console.error('Error loading certifications data:', err);
    }
  };

  const handleGenerateCredits = async () => {
    try {
      const organizationId = '123e4567-e89b-12d3-a456-426614174000';
      const token = getToken();

      const response = await fetch(`${backendUrl}/api/v1/carbon/credits/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          organization_id: organizationId,
          period_start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
          period_end: new Date().toISOString(),
          certification_level: 'basic',
        }),
      });

      if (response.ok) {
        await loadCreditsData();
        await loadCarbonData();
        setShowGenerateModal(false);
      }
    } catch (err) {
      console.error('Error generating credits:', err);
    }
  };

  const getCertificationColor = (level: string) => {
    switch (level) {
      case 'platinum':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      case 'gold':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'silver':
        return 'bg-gray-100 text-gray-800 border-gray-300';
      case 'basic':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      default:
        return 'bg-green-100 text-green-800 border-green-300';
    }
  };

  const getESGScoreColor = (score: number) => {
    if (score >= 90) return 'text-purple-600';
    if (score >= 80) return 'text-yellow-600';
    if (score >= 70) return 'text-gray-600';
    if (score >= 60) return 'text-blue-600';
    return 'text-green-600';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 animate-spin text-green-600" />
        <span className="ml-3 text-gray-600">Cargando datos de carbono...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6">
        <p className="text-red-800">Error: {error}</p>
        <button
          onClick={loadCarbonData}
          className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-6">
        <p className="text-gray-600">No hay datos de métricas disponibles</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-green-100 rounded-lg">
            <Leaf className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Carbon Enterprise Dashboard</h2>
            <p className="text-sm text-gray-600">
              Métricas de sostenibilidad y créditos de carbono
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
          >
            <option value="week">Última semana</option>
            <option value="month">Último mes</option>
            <option value="quarter">Último trimestre</option>
            <option value="year">Último año</option>
          </select>

          <button onClick={loadCarbonData} className="p-2 bg-gray-100 rounded-lg hover:bg-gray-200">
            <RefreshCw className="w-5 h-5 text-gray-600" />
          </button>

          <button className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2">
            <Download className="w-4 h-4" />
            Exportar Reporte
          </button>
        </div>
      </div>

      {/* ESG Score Card */}
      {esgScore && (
        <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div
                className={`p-4 rounded-lg border-2 ${getCertificationColor(esgScore.certification_level)}`}
              >
                <Award className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">ESG Score</h3>
                <div className={`text-4xl font-bold ${getESGScoreColor(esgScore.score)}`}>
                  {esgScore.score.toFixed(1)}
                </div>
                <p className="text-sm text-gray-600 capitalize">
                  {esgScore.certification_level} Certification
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {esgScore.environmental.toFixed(0)}
                </div>
                <div className="text-xs text-gray-600">Environmental</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{esgScore.social.toFixed(0)}</div>
                <div className="text-xs text-gray-600">Social</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">
                  {esgScore.governance.toFixed(0)}
                </div>
                <div className="text-xs text-gray-600">Governance</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Energy Saved */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-yellow-100 rounded-lg">
              <Zap className="w-5 h-5 text-yellow-600" />
            </div>
            <span className="text-xs text-green-600 font-medium">+12.5%</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">
            {(metrics.total_energy_saved_kwh || 0).toLocaleString()} kWh
          </div>
          <div className="text-sm text-gray-600">Energía Ahorrada</div>
        </div>

        {/* CO2 Saved */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-green-100 rounded-lg">
              <Leaf className="w-5 h-5 text-green-600" />
            </div>
            <span className="text-xs text-green-600 font-medium">+8.3%</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">
            {(metrics.total_co2_saved_tonnes || 0).toFixed(2)} toneladas
          </div>
          <div className="text-sm text-gray-600">CO2 Reducido</div>
        </div>

        {/* Carbon Credits */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Award className="w-5 h-5 text-purple-600" />
            </div>
            <span className="text-xs text-green-600 font-medium">+5.0%</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">{metrics.active_credits || 0}</div>
          <div className="text-sm text-gray-600">Créditos Activos</div>
        </div>

        {/* Total Value */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-blue-100 rounded-lg">
              <DollarSign className="w-5 h-5 text-blue-600" />
            </div>
            <span className="text-xs text-green-600 font-medium">+15.2%</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">
            ${(metrics.total_value_usd || 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600">Valor Total Generado</div>
        </div>
      </div>

      {/* Detailed Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Environmental Impact */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Leaf className="w-5 h-5 text-green-600" />
            Impacto Ambiental
          </h3>

          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Intensidad de Carbono</span>
              <span className="font-semibold">
                {(metrics.carbon_intensity_avg || 0).toFixed(1)} gCO2/empleado
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Eficiencia Energética</span>
              <span className="font-semibold">
                {(metrics.energy_efficiency_score || 0).toFixed(1)}/100
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Reducción de E-Waste</span>
              <span className="font-semibold text-green-600">-45.8 kg</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Valor Mercado Carbon Credits</span>
              <span className="font-semibold text-green-600">
                ${(metrics.carbon_credit_market_value || 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Economic Impact */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-blue-600" />
            Impacto Económico
          </h3>

          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Ahorro Energético</span>
              <span className="font-semibold text-green-600">
                ${(metrics.monetary_value_usd || 0).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Ganancia Productividad</span>
              <span className="font-semibold text-blue-600">
                ${(metrics.productivity_value_usd || 0).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Créditos Emitidos</span>
              <span className="font-semibold">{metrics.total_credits_issued || 0}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Wellness Score</span>
              <span className="font-semibold">{(metrics.wellness_score || 0).toFixed(1)}/100</span>
            </div>
          </div>
        </div>
      </div>

      {/* Organization Stats */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Users className="w-5 h-5 text-purple-600" />
          Estadísticas Organizacionales
        </h3>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div className="text-center">
            <div className="text-3xl font-bold text-gray-900">{metrics.device_count || 0}</div>
            <div className="text-sm text-gray-600">Dispositivos</div>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-gray-900">{metrics.employee_count || 0}</div>
            <div className="text-sm text-gray-600">Empleados</div>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-green-600">
              {esgScore?.esg_compliance ? '✅' : '❌'}
            </div>
            <div className="text-sm text-gray-600">ESG Compliance</div>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-purple-600 capitalize">
              {esgScore?.certification_level || 'basic'}
            </div>
            <div className="text-sm text-gray-600">Nivel Certificación</div>
          </div>
        </div>
      </div>

      {/* Call to Action */}
      <div className="bg-gradient-to-r from-green-600 to-emerald-600 rounded-xl p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold mb-2">¿Listo para generar más créditos de carbono?</h3>
            <p className="text-green-100">
              Optimiza el uso digital de tu organización y maximiza el impacto ambiental positivo.
            </p>
          </div>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="px-6 py-3 bg-white text-green-600 rounded-lg font-semibold hover:bg-green-50"
          >
            Generar Créditos
          </button>
        </div>
      </div>

      {/* Credits List */}
      {credits.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-600" />
            Créditos de Carbono Activos
          </h3>

          <div className="space-y-3">
            {credits.map((credit) => (
              <div
                key={credit.credit_id}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
              >
                <div>
                  <div className="font-semibold text-gray-900">{credit.credit_id}</div>
                  <div className="text-sm text-gray-600">
                    {credit.co2_tonnes.toFixed(3)} toneladas CO2 •{' '}
                    {credit.energy_saved_kwh.toFixed(0)} kWh
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`px-3 py-1 rounded-full text-xs font-medium ${
                      credit.status === 'active'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {credit.status}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    Expira: {new Date(credit.expires_at).toLocaleDateString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Certifications List */}
      {certifications.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Award className="w-5 h-5 text-yellow-600" />
            Certificaciones ESG
          </h3>

          <div className="space-y-3">
            {certifications.map((cert) => (
              <div
                key={cert.certification_id}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
              >
                <div>
                  <div className="font-semibold text-gray-900">{cert.certification_type}</div>
                  <div className="text-sm text-gray-600">
                    ESG Score: {cert.esg_score.toFixed(1)} • Nivel: {cert.certification_level}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`px-3 py-1 rounded-full text-xs font-medium ${
                      cert.verification_status === 'verified'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-yellow-100 text-yellow-800'
                    }`}
                  >
                    {cert.verification_status}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    Válido hasta: {new Date(cert.valid_until).toLocaleDateString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Generate Credits Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-xl font-bold text-gray-900 mb-4">Generar Créditos de Carbono</h3>
            <p className="text-gray-600 mb-6">
              Generar créditos de carbono basados en las métricas de ahorro energético del último
              mes.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowGenerateModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleGenerateCredits}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                Generar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
