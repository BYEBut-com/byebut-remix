'use client';

import { useState, useEffect } from 'react';
import { TrendingUp, Zap, Leaf, Users, Award, Activity } from 'lucide-react';

export default function RetailDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    staffProductivity: { productivityScore: 74, focusTime: 62, topPerformers: 8 },
    energy: { kwhSaved: 234.5, co2Avoided: 54.7, costSavings: 35.18 },
    esg: { retailEsgScore: 76, carbonFootprint: 45.2, complianceStatus: 'compliant' },
    staffAnalytics: {
      departmentBreakdown: ['Sales', 'Inventory', 'Management'],
      employeeEngagement: 71,
      turnoverRate: 15.2,
    },
    deviceManagement: {
      posDeviceStatus: 'active',
      displayEnergyUsage: 125.6,
      maintenanceAlerts: 2,
    },
    performanceMetrics: { salesPerStaffHour: 245, customerSatisfaction: 78, laborCostTrends: 89 },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/retail/store-id')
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
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Retail</h1>
          <p className="text-gray-600">Staff productivity + energy efficiency + ESG compliance</p>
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
                <div className="text-sm text-green-700">Retail ESG Score</div>
                <div className="text-xl font-bold text-green-900">
                  {data.esg.retailEsgScore}/100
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
              Staff Analytics
            </h2>
            <div className="space-y-3">
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Department Breakdown</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.staffAnalytics.departmentBreakdown.length}
                </div>
              </div>
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="text-sm text-pink-700">Employee Engagement</div>
                <div className="text-xl font-bold text-pink-900">
                  {data.staffAnalytics.employeeEngagement}%
                </div>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <div className="text-sm text-red-700">Turnover Rate</div>
                <div className="text-xl font-bold text-red-900">
                  {data.staffAnalytics.turnoverRate}%
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mt-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Activity className="w-5 h-5 mr-2" />
              Device Management
            </h2>
            <div className="space-y-3">
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-sm text-blue-700">POS Device Status</div>
                <div className="text-xl font-bold text-blue-900 capitalize">
                  {data.deviceManagement.posDeviceStatus}
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-sm text-purple-700">Display Energy Usage</div>
                <div className="text-xl font-bold text-purple-900">
                  {data.deviceManagement.displayEnergyUsage} kWh
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Award className="w-5 h-5 mr-2" />
              Performance Metrics
            </h2>
            <div className="space-y-3">
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-sm text-green-700">Sales per Staff Hour</div>
                <div className="text-xl font-bold text-green-900">
                  ${data.performanceMetrics.salesPerStaffHour}
                </div>
              </div>
              <div className="bg-indigo-50 rounded-lg p-3">
                <div className="text-sm text-indigo-700">Customer Satisfaction</div>
                <div className="text-xl font-bold text-indigo-900">
                  {data.performanceMetrics.customerSatisfaction}/100
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
