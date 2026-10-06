'use client';

import { useState, useEffect } from 'react';
import { TrendingUp, Heart, Zap, Leaf, Users, Calendar } from 'lucide-react';

export default function OfficeDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    staffProductivity: { productivityScore: 76, focusTime: 64, topPerformers: 12 },
    burnoutReduction: { employeeWellbeing: 71, turnoverRate: 11.8, burnoutRiskAlerts: 4 },
    energy: { kwhSaved: 289.3, co2Avoided: 67.3, costSavings: 43.4 },
    esg: { officeEsgScore: 81, carbonFootprint: 56.7, complianceStatus: 'compliant' },
    hybridWork: { officeVsRemote: 58, meetingEffectiveness: 74, collaborationScore: 79 },
    spaceUtilization: { deskUsage: 72, meetingRoomUsage: 65, energyPerSqFt: 14.5 },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/office/office-id')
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
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Office</h1>
          <p className="text-gray-600">
            Staff productivity + burnout reduction + energy efficiency
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <TrendingUp className="w-5 h-5 mr-2" />
              Staff Productivity
            </h2>
            <div className="space-y-3">
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Productivity Score</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.staffProductivity.productivityScore}/100
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Focus Time</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.staffProductivity.focusTime}%
                </div>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">Top Performers</div>
                <div className="text-xl font-bold text-green-900">
                  {data.staffProductivity.topPerformers}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Heart className="w-5 h-5 mr-2" />
              Burnout Reduction
            </h2>
            <div className="space-y-3">
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Employee Wellbeing</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.burnoutReduction.employeeWellbeing}/100
                </div>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <div className="text-sm text-red-700">Turnover Rate</div>
                <div className="text-xl font-bold text-red-900">
                  {data.burnoutReduction.turnoverRate}%
                </div>
              </div>
              <div className="bg-orange-50 rounded-lg p-3">
                <div className="text-sm text-orange-700">Burnout Risk Alerts</div>
                <div className="text-xl font-bold text-orange-900">
                  {data.burnoutReduction.burnoutRiskAlerts}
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

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Leaf className="w-5 h-5 mr-2" />
              ESG Reporting
            </h2>
            <div className="space-y-3">
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">Office ESG Score</div>
                <div className="text-xl font-bold text-green-900">
                  {data.esg.officeEsgScore}/100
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
        </div>

        <div className="grid md:grid-cols-3 gap-6 mt-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Calendar className="w-5 h-5 mr-2" />
              Hybrid Work Analytics
            </h2>
            <div className="space-y-3">
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Office vs Remote</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.hybridWork.officeVsRemote}% office
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Meeting Effectiveness</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.hybridWork.meetingEffectiveness}/100
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Users className="w-5 h-5 mr-2" />
              Space Utilization
            </h2>
            <div className="space-y-3">
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">Desk Usage</div>
                <div className="text-xl font-bold text-blue-900">
                  {data.spaceUtilization.deskUsage}%
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Meeting Room Usage</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.spaceUtilization.meetingRoomUsage}%
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
