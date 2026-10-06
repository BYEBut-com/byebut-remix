'use client';

import { useState, useEffect } from 'react';
import { Heart, Activity, Leaf, Zap, Monitor, Users } from 'lucide-react';

export default function HealthcareDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    patientWellbeing: {
      patientSatisfaction: 76,
      recoveryRate: 82,
      digitalHygieneCompliance: 71,
    },
    staffBurnout: {
      staffWellbeingScore: 68,
      turnoverRate: 12.5,
      burnoutRiskAlerts: 5,
    },
    esg: {
      healthcareEsgScore: 79,
      carbonFootprint: 89.5,
      complianceStatus: 'compliant',
    },
    energy: {
      kwhSaved: 312.4,
      co2Avoided: 72.8,
      costSavings: 46.86,
    },
    deviceManagement: {
      roomDeviceStatus: 'active',
      ecoDimmingSchedule: '18:00-06:00',
      energyUsagePerRoom: 12.5,
    },
    patientAnalytics: {
      departmentBreakdown: ['Emergency', 'ICU', 'Surgery'],
      patientFeedback: 74,
      recoveryTrends: 78,
    },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/healthcare/hospital-id')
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
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Healthcare</h1>
          <p className="text-gray-600">Patient wellbeing + staff burnout + ESG compliance</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Heart className="w-5 h-5 mr-2" />
              Patient Wellbeing
            </h2>
            <div className="space-y-3">
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="text-sm text-pink-700">Patient Satisfaction</div>
                <div className="text-xl font-bold text-pink-900">
                  {data.patientWellbeing.patientSatisfaction}/100
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Recovery Rate</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.patientWellbeing.recoveryRate}%
                </div>
              </div>
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Digital Hygiene Compliance</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.patientWellbeing.digitalHygieneCompliance}%
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Activity className="w-5 h-5 mr-2" />
              Staff Burnout
            </h2>
            <div className="space-y-3">
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Staff Wellbeing Score</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.staffBurnout.staffWellbeingScore}/100
                </div>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <div className="text-sm text-red-700">Turnover Rate</div>
                <div className="text-xl font-bold text-red-900">
                  {data.staffBurnout.turnoverRate}%
                </div>
              </div>
              <div className="bg-orange-50 rounded-lg p-3">
                <div className="text-sm text-orange-700">Burnout Risk Alerts</div>
                <div className="text-xl font-bold text-orange-900">
                  {data.staffBurnout.burnoutRiskAlerts}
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
                <div className="text-sm text-green-700">Healthcare ESG Score</div>
                <div className="text-xl font-bold text-green-900">
                  {data.esg.healthcareEsgScore}/100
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
              <Monitor className="w-5 h-5 mr-2" />
              Device Management
            </h2>
            <div className="space-y-3">
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">Room Device Status</div>
                <div className="text-xl font-bold text-blue-900 capitalize">
                  {data.deviceManagement.roomDeviceStatus}
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Eco-Dimming Schedule</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.deviceManagement.ecoDimmingSchedule}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Users className="w-5 h-5 mr-2" />
              Patient Analytics
            </h2>
            <div className="space-y-3">
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Department Breakdown</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.patientAnalytics.departmentBreakdown.length}
                </div>
              </div>
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="text-sm text-pink-700">Patient Feedback</div>
                <div className="text-xl font-bold text-pink-900">
                  {data.patientAnalytics.patientFeedback}/100
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
