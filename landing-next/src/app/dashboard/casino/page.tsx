'use client';

import { useState, useEffect } from 'react';
import { Zap, Clock, CheckCircle, Activity, TrendingUp, Monitor } from 'lucide-react';

export default function CasinoDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    energy: { kwhSaved: 567.8, co2Avoided: 132.1, costSavings: 85.17 },
    ecoDimming: { currentLevel: 45, scheduleStatus: 'active', complianceStatus: 'compliant' },
    regulatory: { complianceScore: 94, auditLogs: 23, certificateStatus: 'certified' },
    machineAnalytics: { energyPerMachine: 125.6, topConsumers: 15, maintenanceAlerts: 3 },
    playerExperience: { lightingQuality: 82, playerFeedback: 76, optimizationSuggestions: 8 },
    energyForecast: { predictedUsage: 589.2, costForecast: 88.38, optimizationOpportunities: 5 },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/casino/casino-id')
    //   .then(res => res.json())
    //   .then(setData)
    //   .finally(() => setLoading(false));
    setLoading(false);
  }, []);

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Cargando...</div>
      </div>
    );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Casino</h1>
          <p className="text-gray-600">
            Energy efficiency + eco-dimming compliance + player experience
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-2 gap-6">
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

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Clock className="w-5 h-5 mr-2" />
              Eco-Dimming Status
            </h2>
            <div className="space-y-3">
              <div className="bg-yellow-50 rounded-lg p-3">
                <div className="text-sm text-yellow-700">Current Dimming Level</div>
                <div className="text-xl font-bold text-yellow-900">
                  {data.ecoDimming.currentLevel}%
                </div>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">Schedule Status</div>
                <div className="text-xl font-bold text-green-900 capitalize">
                  {data.ecoDimming.scheduleStatus}
                </div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">Compliance Status</div>
                <div className="text-xl font-bold text-blue-900 capitalize">
                  {data.ecoDimming.complianceStatus}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <CheckCircle className="w-5 h-5 mr-2" />
              Regulatory Compliance
            </h2>
            <div className="space-y-3">
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">Compliance Score</div>
                <div className="text-xl font-bold text-green-900">
                  {data.regulatory.complianceScore}/100
                </div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">Audit Logs</div>
                <div className="text-xl font-bold text-blue-900">{data.regulatory.auditLogs}</div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Monitor className="w-5 h-5 mr-2" />
              Machine Analytics
            </h2>
            <div className="space-y-3">
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Energy per Machine</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.machineAnalytics.energyPerMachine} kWh
                </div>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <div className="text-sm text-red-700">Top Energy Consumers</div>
                <div className="text-xl font-bold text-red-900">
                  {data.machineAnalytics.topConsumers}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mt-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Activity className="w-5 h-5 mr-2" />
              Player Experience
            </h2>
            <div className="space-y-3">
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Lighting Quality</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.playerExperience.lightingQuality}/100
                </div>
              </div>
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="text-sm text-pink-700">Player Feedback</div>
                <div className="text-xl font-bold text-pink-900">
                  {data.playerExperience.playerFeedback}/100
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <TrendingUp className="w-5 h-5 mr-2" />
              Energy Forecast
            </h2>
            <div className="space-y-3">
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">Predicted Usage</div>
                <div className="text-xl font-bold text-blue-900">
                  {data.energyForecast.predictedUsage} kWh
                </div>
              </div>
              <div className="bg-yellow-50 rounded-lg p-3">
                <div className="text-sm text-yellow-700">Cost Forecast</div>
                <div className="text-xl font-bold text-yellow-900">
                  ${data.energyForecast.costForecast}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
