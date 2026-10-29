'use client';

import { useState, useEffect } from 'react';
import { Heart, Leaf, Zap, Users, CheckCircle, Activity } from 'lucide-react';
import CrossSectorNavigation from '@/components/sectors/CrossSectorNavigation';
import SectorInnovationHub from '@/components/sectors/SectorInnovationHub';

export default function GovernmentDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    publicHealth: {
      communityWellbeing: 72,
      mentalHealthTrend: 65,
      interventionEffectiveness: 78,
    },
    esg: {
      governmentEsgScore: 85,
      carbonFootprint: 156.2,
      complianceStatus: 'compliant',
    },
    publicDashboard: {
      communityImpact: 89,
      transparencyScore: 82,
      publicEngagement: 76,
    },
    energy: {
      kwhSaved: 456.8,
      co2Avoided: 106.5,
      costSavings: 68.52,
    },
    programAnalytics: {
      digitalWellbeingParticipation: 3400,
      mentalHealthSuccessRate: 68,
      communityFeedback: 71,
    },
    compliance: {
      regulatoryCompliance: 92,
      auditLogs: 45,
      certificationStatus: 'certified',
    },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/government/government-id')
    //   .then(res => res.json())
    //   .then(setData)
    //   .finally(() => setLoading(false));
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Government</h1>
          <p className="text-gray-600">Public health + ESG compliance + transparency</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Heart className="w-5 h-5 mr-2" />
              Public Health Impact
            </h2>
            <div className="space-y-3">
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Community Wellbeing</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.publicHealth.communityWellbeing}/100
                </div>
              </div>
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="text-sm text-pink-700">Mental Health Trend</div>
                <div className="text-xl font-bold text-pink-900">
                  {data.publicHealth.mentalHealthTrend}/100
                </div>
              </div>
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Intervention Effectiveness</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.publicHealth.interventionEffectiveness}%
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Leaf className="w-5 h-5 mr-2" />
              ESG Reporting
            </h2>
            <div className="space-y-3">
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">Government ESG Score</div>
                <div className="text-xl font-bold text-green-900">
                  {data.esg.governmentEsgScore}/100
                </div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">Carbon Footprint</div>
                <div className="text-xl font-bold text-blue-900">
                  {data.esg.carbonFootprint} tons CO₂
                </div>
              </div>
              <div className="bg-yellow-50 rounded-lg p-3">
                <div className="text-sm text-yellow-700">Compliance Status</div>
                <div className="text-xl font-bold text-yellow-900 capitalize">
                  {data.esg.complianceStatus}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Users className="w-5 h-5 mr-2" />
              Public Dashboard
            </h2>
            <div className="space-y-3">
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Community Impact</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.publicDashboard.communityImpact}/100
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Transparency Score</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.publicDashboard.transparencyScore}/100
                </div>
              </div>
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="text-sm text-pink-700">Public Engagement</div>
                <div className="text-xl font-bold text-pink-900">
                  {data.publicDashboard.publicEngagement}/100
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Zap className="w-5 h-5 mr-2" />
              Energy Savings
            </h2>
            <div className="space-y-3">
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">KWh Saved</div>
                <div className="text-xl font-bold text-green-900">{data.energy.kwhSaved} kWh</div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">CO₂ Avoided</div>
                <div className="text-xl font-bold text-blue-900">{data.energy.co2Avoided} kg</div>
              </div>
              <div className="bg-yellow-50 rounded-lg p-3">
                <div className="text-sm text-yellow-700">Cost Savings</div>
                <div className="text-xl font-bold text-yellow-900">${data.energy.costSavings}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mt-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Activity className="w-5 h-5 mr-2" />
              Program Analytics
            </h2>
            <div className="space-y-3">
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Digital Wellbeing Participation</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.programAnalytics.digitalWellbeingParticipation}
                </div>
              </div>
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="text-sm text-pink-700">Mental Health Success Rate</div>
                <div className="text-xl font-bold text-pink-900">
                  {data.programAnalytics.mentalHealthSuccessRate}%
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <CheckCircle className="w-5 h-5 mr-2" />
              Compliance
            </h2>
            <div className="space-y-3">
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">Regulatory Compliance</div>
                <div className="text-xl font-bold text-green-900">
                  {data.compliance.regulatoryCompliance}%
                </div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">Audit Logs</div>
                <div className="text-xl font-bold text-blue-900">{data.compliance.auditLogs}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Innovation Hub for Government */}
        <SectorInnovationHub segment="government" title="Innovation Hub para Gobierno" />

        {/* Cross-Sector Navigation */}
        <CrossSectorNavigation currentSegment="government" title="Explorar otros sectores" />
      </div>
    </div>
  );
}
