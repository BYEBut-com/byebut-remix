'use client';

import { useState, useEffect } from 'react';
import { Heart, Leaf, Zap, TrendingUp, Users, Award, CreditCard } from 'lucide-react';

export default function EnterpriseDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    burnout: {
      wellbeingScore: 72,
      turnoverRate: 8.5,
      burnoutRiskAlerts: 3,
    },
    esg: {
      score: 78,
      carbonFootprint: 45.2,
      complianceStatus: 'compliant',
    },
    energy: {
      kwhSaved: 234.5,
      co2Avoided: 54.7,
      costSavings: 35.18,
    },
    productivity: {
      focusTime: 65,
      distractedTime: 35,
      productivityScore: 82,
    },
    team: {
      departments: ['Engineering', 'Sales', 'Marketing', 'HR'],
      engagement: 76,
      nps: 42,
    },
    carbonCertificate: {
      eligible: true,
      certificateId: 'BB-ENT-2024-001',
    },
    billing: {
      plan: 'Growth',
      seatsUsed: 100,
      seatsAllocated: 250,
      nextBillingDate: '2024-10-01',
    },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/enterprise/organization-id')
    //   .then(res => res.json())
    //   .then(setData)
    //   .finally(() => setLoading(false));
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Cargando dashboard...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Enterprise</h1>
          <p className="text-gray-600">Burnout reduction + ESG automation + energy savings</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Burnout Reduction Panel */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Heart className="w-5 h-5 mr-2" />
            Burnout Reduction
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="text-sm text-purple-700 mb-1">Employee Wellbeing Score</div>
              <div className="text-2xl font-bold text-purple-900">
                {data.burnout.wellbeingScore}/100
              </div>
            </div>
            <div className="bg-red-50 rounded-lg p-4">
              <div className="text-sm text-red-700 mb-1">Turnover Rate</div>
              <div className="text-2xl font-bold text-red-900">{data.burnout.turnoverRate}%</div>
            </div>
            <div className="bg-orange-50 rounded-lg p-4">
              <div className="text-sm text-orange-700 mb-1">Burnout Risk Alerts</div>
              <div className="text-2xl font-bold text-orange-900">
                {data.burnout.burnoutRiskAlerts}
              </div>
            </div>
          </div>
        </div>

        {/* ESG Reporting */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Leaf className="w-5 h-5 mr-2" />
            ESG Reporting
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-sm text-green-700 mb-1">ESG Score</div>
              <div className="text-2xl font-bold text-green-900">{data.esg.score}/100</div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">Carbon Footprint</div>
              <div className="text-2xl font-bold text-blue-900">
                {data.esg.carbonFootprint} tons CO₂
              </div>
            </div>
            <div className="bg-yellow-50 rounded-lg p-4">
              <div className="text-sm text-yellow-700 mb-1">Compliance Status</div>
              <div className="text-2xl font-bold text-yellow-900 capitalize">
                {data.esg.complianceStatus}
              </div>
            </div>
          </div>
          <button className="mt-4 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700">
            Download ESG Report (PDF)
          </button>
        </div>

        {/* Energy Savings */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Zap className="w-5 h-5 mr-2" />
            Energy Savings
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-sm text-green-700 mb-1">KWh Saved (mes)</div>
              <div className="text-2xl font-bold text-green-900">{data.energy.kwhSaved} kWh</div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">CO₂ Avoided (mes)</div>
              <div className="text-2xl font-bold text-blue-900">{data.energy.co2Avoided} kg</div>
            </div>
            <div className="bg-yellow-50 rounded-lg p-4">
              <div className="text-sm text-yellow-700 mb-1">Cost Savings ($)</div>
              <div className="text-2xl font-bold text-yellow-900">${data.energy.costSavings}</div>
            </div>
          </div>
        </div>

        {/* Productivity */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <TrendingUp className="w-5 h-5 mr-2" />
            Productivity
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-indigo-50 rounded-lg p-4">
              <div className="text-sm text-indigo-700 mb-1">Focus Time</div>
              <div className="text-2xl font-bold text-indigo-900">
                {data.productivity.focusTime}%
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="text-sm text-gray-700 mb-1">Distracted Time</div>
              <div className="text-2xl font-bold text-gray-900">
                {data.productivity.distractedTime}%
              </div>
            </div>
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-sm text-green-700 mb-1">Productivity Score</div>
              <div className="text-2xl font-bold text-green-900">
                {data.productivity.productivityScore}/100
              </div>
            </div>
          </div>
        </div>

        {/* Team Analytics */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Users className="w-5 h-5 mr-2" />
            Team Analytics
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="text-sm text-purple-700 mb-1">Departments</div>
              <div className="text-2xl font-bold text-purple-900">
                {data.team.departments.length}
              </div>
            </div>
            <div className="bg-pink-50 rounded-lg p-4">
              <div className="text-sm text-pink-700 mb-1">Employee Engagement</div>
              <div className="text-2xl font-bold text-pink-900">{data.team.engagement}%</div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">NPS Score</div>
              <div className="text-2xl font-bold text-blue-900">{data.team.nps}</div>
            </div>
          </div>
        </div>

        {/* Carbon Certificates */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Award className="w-5 h-5 mr-2" />
            Carbon Certificates
          </h2>
          {data.carbonCertificate.eligible ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-green-700 mb-1">Certificate ID</div>
                  <div className="text-lg font-semibold text-green-900">
                    {data.carbonCertificate.certificateId}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">
                    Download PDF
                  </button>
                  <button className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700">
                    Share to Stakeholders
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <div className="text-sm text-gray-600">
                Aún no eres elegible para certificado. Necesitas 30 días de tracking continuo.
              </div>
            </div>
          )}
        </div>

        {/* Billing Management */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <CreditCard className="w-5 h-5 mr-2" />
            Billing Management
          </h2>
          <div className="grid md:grid-cols-4 gap-4">
            <div className="bg-indigo-50 rounded-lg p-4">
              <div className="text-sm text-indigo-700 mb-1">Current Plan</div>
              <div className="text-lg font-semibold text-indigo-900">{data.billing.plan}</div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">Seats Used</div>
              <div className="text-lg font-semibold text-blue-900">
                {data.billing.seatsUsed} / {data.billing.seatsAllocated}
              </div>
            </div>
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-sm text-green-700 mb-1">Next Billing</div>
              <div className="text-lg font-semibold text-green-900">
                {data.billing.nextBillingDate}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="text-sm text-gray-700 mb-1">Actions</div>
              <div className="flex gap-2">
                <button className="text-indigo-600 hover:text-indigo-700 text-sm">Upgrade</button>
                <button className="text-gray-600 hover:text-gray-700 text-sm">Downgrade</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
