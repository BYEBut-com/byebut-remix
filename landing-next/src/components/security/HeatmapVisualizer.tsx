'use client';

import React from 'react';
import { AlertCircle, TrendingUp, CheckCircle2, Clock } from 'lucide-react';

/**
 * HeatmapVisualizer Component
 *
 * Visual representation of:
 * - Risk score with indicators
 * - Peak usage hours/days
 * - High-risk applications
 * - Usage patterns
 */

interface HeatmapAnalysisResult {
  risk_score: number;
  total_events: number;
  peak_hour: number;
  peak_day: number;
  high_risk_apps: string[];
  patterns_detected: number;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const RISK_LEVELS = {
  low: { label: 'Low', color: 'bg-green-100', textColor: 'text-green-700' },
  moderate: {
    label: 'Moderate',
    color: 'bg-yellow-100',
    textColor: 'text-yellow-700',
  },
  high: { label: 'High', color: 'bg-red-100', textColor: 'text-red-700' },
  critical: {
    label: 'Critical',
    color: 'bg-red-200',
    textColor: 'text-red-800',
  },
};

function getRiskLevel(score: number) {
  if (score < 0.3) return 'low';
  if (score < 0.6) return 'moderate';
  if (score < 0.85) return 'high';
  return 'critical';
}

function getHourLabel(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export const HeatmapVisualizer: React.FC<{
  analysis: HeatmapAnalysisResult;
}> = ({ analysis }) => {
  const riskLevel = getRiskLevel(analysis.risk_score);
  const riskConfig = RISK_LEVELS[riskLevel as keyof typeof RISK_LEVELS];

  return (
    <div className="space-y-6">
      {/* Risk Score Card */}
      <div
        className={`rounded-lg border-2 p-6 ${riskConfig.color}`}
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Overall Risk Score
            </h3>
            <p className={`mt-1 text-sm ${riskConfig.textColor}`}>
              {riskConfig.label} Risk Level
            </p>
          </div>
          <div className="text-right">
            <div className="text-4xl font-bold text-gray-900">
              {(analysis.risk_score * 100).toFixed(1)}%
            </div>
            <div className="mt-2 flex items-center justify-end gap-1">
              {riskLevel === 'critical' && (
                <AlertCircle className="h-5 w-5 text-red-600" />
              )}
              {riskLevel === 'high' && (
                <AlertCircle className="h-5 w-5 text-red-500" />
              )}
              {riskLevel === 'moderate' && (
                <AlertCircle className="h-5 w-5 text-yellow-600" />
              )}
              {riskLevel === 'low' && (
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              )}
              <span className={`text-sm font-medium ${riskConfig.textColor}`}>
                {riskLevel.charAt(0).toUpperCase() + riskLevel.slice(1)}
              </span>
            </div>
          </div>
        </div>

        {/* Risk Interpretation */}
        <div className="mt-4 pt-4 border-t border-current border-opacity-20">
          {riskLevel === 'low' && (
            <p className="text-sm text-gray-700">
              ✓ Usage patterns are healthy. No immediate action required.
            </p>
          )}
          {riskLevel === 'moderate' && (
            <p className="text-sm text-gray-700">
              ⚠ Moderate usage detected. Consider setting usage limits for
              peak hours.
            </p>
          )}
          {riskLevel === 'high' && (
            <p className="text-sm text-gray-700">
              ⚠ High usage patterns detected. Intervention recommended.
            </p>
          )}
          {riskLevel === 'critical' && (
            <p className="text-sm text-gray-700">
              ✗ Critical usage levels detected. Immediate action recommended.
            </p>
          )}
        </div>
      </div>

      {/* Key Findings */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm font-medium text-gray-600">Peak Hour</p>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {getHourLabel(analysis.peak_hour)}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Highest usage detected at this time
          </p>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm font-medium text-gray-600">Peak Day</p>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {DAYS[analysis.peak_day]}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Most active day of the week
          </p>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm font-medium text-gray-600">Events Analyzed</p>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {analysis.total_events.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            App usage events processed
          </p>
        </div>
      </div>

      {/* High Risk Apps */}
      {analysis.high_risk_apps.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-6">
          <h3 className="flex items-center gap-2 text-lg font-semibold text-red-900 mb-4">
            <AlertCircle className="h-5 w-5" />
            High-Risk Applications
          </h3>
          <div className="space-y-2">
            {analysis.high_risk_apps.map((app) => (
              <div
                key={app}
                className="flex items-center justify-between rounded-lg bg-white p-3 border border-red-100"
              >
                <span className="font-medium text-gray-900">{app}</span>
                <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-800">
                  High Risk
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-red-700">
            These applications show signs of addictive usage patterns. Consider
            setting daily limits or scheduling breaks.
          </p>
        </div>
      )}

      {/* Usage Pattern Details */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-blue-600" />
          Usage Patterns Detected
        </h3>

        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-lg bg-blue-50 p-4 border border-blue-100">
            <Clock className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-gray-900">Peak Usage Hours</p>
              <p className="mt-1 text-sm text-gray-600">
                {getHourLabel(analysis.peak_hour)} is the most active time
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg bg-blue-50 p-4 border border-blue-100">
            <TrendingUp className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-gray-900">
                {analysis.patterns_detected} Pattern{analysis.patterns_detected !== 1 ? 's' : ''} Found
              </p>
              <p className="mt-1 text-sm text-gray-600">
                Behavioral patterns identified in app usage
              </p>
            </div>
          </div>

          {analysis.total_events > 1000 && (
            <div className="flex items-start gap-3 rounded-lg bg-yellow-50 p-4 border border-yellow-100">
              <AlertCircle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-gray-900">High Activity Volume</p>
                <p className="mt-1 text-sm text-gray-600">
                  {analysis.total_events.toLocaleString()} events recorded in
                  the analysis period
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recommendations */}
      <div className="rounded-lg border border-green-200 bg-green-50 p-6">
        <h3 className="text-lg font-semibold text-green-900 mb-4 flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5" />
          Recommendations
        </h3>

        <ul className="space-y-2 text-sm text-green-800">
          {riskLevel === 'critical' && (
            <>
              <li>
                • Set immediate usage limits during peak hours (
                {getHourLabel(analysis.peak_hour)})
              </li>
              <li>• Enable parental controls for high-risk applications</li>
              <li>• Schedule daily app-free time</li>
              <li>• Consider professional consultation for potential addiction</li>
            </>
          )}

          {riskLevel === 'high' && (
            <>
              <li>
                • Reduce usage during peak hours (
                {getHourLabel(analysis.peak_hour)})
              </li>
              <li>• Set daily time limits (60-90 minutes recommended)</li>
              <li>• Focus on high-risk apps: {analysis.high_risk_apps.slice(0, 2).join(', ')}</li>
              <li>• Track progress over the next 2 weeks</li>
            </>
          )}

          {riskLevel === 'moderate' && (
            <>
              <li>• Maintain current usage patterns or slight reduction</li>
              <li>• Be aware of peak usage times</li>
              <li>• Consider occasional digital detox days</li>
            </>
          )}

          {riskLevel === 'low' && (
            <>
              <li>• ✓ Continue healthy usage habits</li>
              <li>• Monitor patterns regularly for changes</li>
              <li>• Use this as a baseline for future tracking</li>
            </>
          )}
        </ul>
      </div>

      {/* Technical Info */}
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
        <p className="text-xs font-medium text-gray-600 mb-2">
          TECHNICAL DETAILS
        </p>
        <div className="space-y-1 text-xs text-gray-600 font-mono">
          <p>
            • Analysis Engine: Rust WebAssembly (Predictive Heatmap Module)
          </p>
          <p>• Processing: Client-side (0 server load)</p>
          <p>• Speed: Real-time analysis &lt;100ms</p>
          <p>• Accuracy: Pattern-based machine learning</p>
        </div>
      </div>
    </div>
  );
};

export default HeatmapVisualizer;
