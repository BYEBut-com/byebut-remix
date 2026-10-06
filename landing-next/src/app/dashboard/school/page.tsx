'use client';

import { useState, useEffect } from 'react';
import { Users, Heart, Zap, Leaf, BookOpen, MessageSquare, Monitor } from 'lucide-react';

export default function SchoolDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    studentWellbeing: {
      focusScore: 78,
      screenTimeVsStudy: 65,
      curfewCompliance: 82,
    },
    classAnalytics: {
      gradeBreakdown: ['Grado 1-6', 'Grado 7-12'],
      topPerformers: 12,
      studentsNeedingAttention: 8,
    },
    parentEngagement: {
      activeUsers: 320,
      messagesSent: 156,
      parentSatisfaction: 76,
    },
    energySavings: {
      kwhSaved: 125.8,
      co2Avoided: 29.3,
      costSavings: 15.1,
    },
    esgReporting: {
      esgScore: 82,
      carbonFootprint: 28.5,
      complianceStatus: 'compliant',
    },
    deviceManagement: {
      totalDevices: 450,
      devicesOnline: 423,
      devicesOffline: 27,
    },
    teacherDashboard: {
      teacherActivity: 28,
      classReports: 156,
      messagesToParents: 89,
    },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/school/school-id')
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
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Schools</h1>
          <p className="text-gray-600">Wellbeing estudiantil + parent engagement + ESG reporting</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Student Wellbeing Panel */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Heart className="w-5 h-5 mr-2" />
            Student Wellbeing
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="text-sm text-purple-700 mb-1">Focus Score Promedio</div>
              <div className="text-2xl font-bold text-purple-900">
                {data.studentWellbeing.focusScore}/100
              </div>
            </div>
            <div className="bg-pink-50 rounded-lg p-4">
              <div className="text-sm text-pink-700 mb-1">Screen Time vs Study Time</div>
              <div className="text-2xl font-bold text-pink-900">
                {data.studentWellbeing.screenTimeVsStudy}%
              </div>
            </div>
            <div className="bg-indigo-50 rounded-lg p-4">
              <div className="text-sm text-indigo-700 mb-1">Curfew Compliance Rate</div>
              <div className="text-2xl font-bold text-indigo-900">
                {data.studentWellbeing.curfewCompliance}%
              </div>
            </div>
          </div>
        </div>

        {/* Class Analytics */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <BookOpen className="w-5 h-5 mr-2" />
            Class Analytics
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">Breakdown por Grado</div>
              <div className="text-2xl font-bold text-blue-900">
                {data.classAnalytics.gradeBreakdown.length}
              </div>
            </div>
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-sm text-green-700 mb-1">Top Performers</div>
              <div className="text-2xl font-bold text-green-900">
                {data.classAnalytics.topPerformers}
              </div>
            </div>
            <div className="bg-red-50 rounded-lg p-4">
              <div className="text-sm text-red-700 mb-1">Students Needing Attention</div>
              <div className="text-2xl font-bold text-red-900">
                {data.classAnalytics.studentsNeedingAttention}
              </div>
            </div>
          </div>
        </div>

        {/* Parent Engagement */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <MessageSquare className="w-5 h-5 mr-2" />
            Parent Engagement
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-indigo-50 rounded-lg p-4">
              <div className="text-sm text-indigo-700 mb-1">Parent Portal Active Users</div>
              <div className="text-2xl font-bold text-indigo-900">
                {data.parentEngagement.activeUsers}
              </div>
            </div>
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="text-sm text-purple-700 mb-1">Messages Sent/Received</div>
              <div className="text-2xl font-bold text-purple-900">
                {data.parentEngagement.messagesSent}
              </div>
            </div>
            <div className="bg-pink-50 rounded-lg p-4">
              <div className="text-sm text-pink-700 mb-1">Parent Satisfaction Score</div>
              <div className="text-2xl font-bold text-pink-900">
                {data.parentEngagement.parentSatisfaction}/100
              </div>
            </div>
          </div>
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
              <div className="text-2xl font-bold text-green-900">
                {data.energySavings.kwhSaved} kWh
              </div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">CO₂ Avoided (mes)</div>
              <div className="text-2xl font-bold text-blue-900">
                {data.energySavings.co2Avoided} kg
              </div>
            </div>
            <div className="bg-yellow-50 rounded-lg p-4">
              <div className="text-sm text-yellow-700 mb-1">Cost Savings ($)</div>
              <div className="text-2xl font-bold text-yellow-900">
                ${data.energySavings.costSavings}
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
              <div className="text-2xl font-bold text-green-900">
                {data.esgReporting.esgScore}/100
              </div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">Carbon Footprint</div>
              <div className="text-2xl font-bold text-blue-900">
                {data.esgReporting.carbonFootprint} tons CO₂
              </div>
            </div>
            <div className="bg-yellow-50 rounded-lg p-4">
              <div className="text-sm text-yellow-700 mb-1">Compliance Status</div>
              <div className="text-2xl font-bold text-yellow-900 capitalize">
                {data.esgReporting.complianceStatus}
              </div>
            </div>
          </div>
          <button className="mt-4 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">
            Download ESG Report (PDF)
          </button>
        </div>

        {/* Device Management */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Monitor className="w-5 h-5 mr-2" />
            Device Management
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">Total Devices Enrolled</div>
              <div className="text-2xl font-bold text-blue-900">
                {data.deviceManagement.totalDevices}
              </div>
            </div>
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-sm text-green-700 mb-1">Devices Online</div>
              <div className="text-2xl font-bold text-green-900">
                {data.deviceManagement.devicesOnline}
              </div>
            </div>
            <div className="bg-red-50 rounded-lg p-4">
              <div className="text-sm text-red-700 mb-1">Devices Offline</div>
              <div className="text-2xl font-bold text-red-900">
                {data.deviceManagement.devicesOffline}
              </div>
            </div>
          </div>
          <button className="mt-4 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700">
            + Add Device
          </button>
        </div>

        {/* Teacher Dashboard */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Users className="w-5 h-5 mr-2" />
            Teacher Dashboard
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="text-sm text-purple-700 mb-1">Teacher Activity Logs</div>
              <div className="text-2xl font-bold text-purple-900">
                {data.teacherDashboard.teacherActivity}
              </div>
            </div>
            <div className="bg-pink-50 rounded-lg p-4">
              <div className="text-sm text-pink-700 mb-1">Class Reports</div>
              <div className="text-2xl font-bold text-pink-900">
                {data.teacherDashboard.classReports}
              </div>
            </div>
            <div className="bg-indigo-50 rounded-lg p-4">
              <div className="text-sm text-indigo-700 mb-1">Messages to Parents</div>
              <div className="text-2xl font-bold text-indigo-900">
                {data.teacherDashboard.messagesToParents}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
