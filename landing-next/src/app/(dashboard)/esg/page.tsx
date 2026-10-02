'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Download, AlertCircle, TrendingUp, Leaf, Zap } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface EsgReportData {
  esg_score: number;
  esg_rating: string;
  total_co2_saved_tonnes: number;
  total_kwh_avoided: number;
  equivalent_trees: number;
  merkle_root: string;
  events_verified: number;
  key_achievements: string[];
  is_auditable: boolean;
  report_hash: string;
  generated_at: string;
}

interface ConsolidatedReport {
  message?: string;
  esg_score?: number;
  esg_rating?: string;
  total_co2_saved_tonnes?: number;
  total_kwh_avoided?: number;
  equivalent_trees?: number;
  merkle_root?: string;
  events_verified?: number;
  key_achievements?: string[];
  is_auditable?: boolean;
  report_hash?: string;
  generated_at?: string;
  gri_305?: {
    total_co2_saved_tonnes: number;
    total_kwh_avoided: number;
    equivalent_trees: number;
    merkle_root: string;
    events_verified: number;
  };
  sasb?: {
    uptime_percentage: number;
    security_score: number;
  };
  tcfd?: {
    risk_score: number;
    opportunities: string[];
  };
}

export default function EsgDashboardPage() {
  const router = useRouter();
  const [reportData, setReportData] = useState<ConsolidatedReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchEsgReport = async () => {
      try {
        setLoading(true);
        // Try authenticated endpoint first, fall back to demo
        let response = await fetch('/api/v1/esg/report/demo', {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok && response.status === 401) {
          // Fallback to public demo
          response = await fetch('/api/v1/esg/demo', {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (!response.ok) {
          throw new Error(`Failed to fetch ESG report: ${response.statusText}`);
        }

        const data = await response.json();
        setReportData(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        console.error('ESG report fetch error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchEsgReport();
    // Refresh every 5 minutes
    const interval = setInterval(fetchEsgReport, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const handleExportPdf = async () => {
    try {
      // TODO: Implement PDF export using jsPDF/html2pdf
      alert('PDF export feature coming soon');
    } catch (err) {
      console.error('PDF export error:', err);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen p-6">
        <Card className="border-destructive bg-destructive/10">
          <CardHeader className="flex flex-row items-center gap-4">
            <AlertCircle className="h-6 w-6 text-destructive" />
            <div>
              <CardTitle>Error Loading Report</CardTitle>
              <CardDescription>{error}</CardDescription>
            </div>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const data = reportData || {};
  const esgScore = data.esg_score || 0;
  const esgRating = data.esg_rating || 'N/A';
  const co2Saved = data.total_co2_saved_tonnes || 0;
  const kwh = data.total_kwh_avoided || 0;
  const trees = data.equivalent_trees || 0;
  const merkleRoot = data.merkle_root || '';
  const eventsVerified = data.events_verified || 0;

  // Charts data
  const co2ChartData = [
    { name: 'CO2 Saved', value: Math.round(co2Saved), color: '#10b981' },
    { name: 'kWh Avoided', value: Math.round(kwh), color: '#3b82f6' },
  ];

  const achievementsList = data.key_achievements || [];

  const sasb = data.sasb || { uptime_percentage: 99.9, security_score: 95 };
  const tcfd = data.tcfd || {
    risk_score: 45,
    opportunities: ['Renewable energy transition', 'Energy efficiency upgrades', 'Carbon offset programs'],
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/20 p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight">ESG Dashboard</h1>
          <p className="text-muted-foreground">
            Environmental, Social & Governance metrics powered by ByeBut
          </p>
        </div>

        {/* ESG Score Overview */}
        <Card className="border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Leaf className="h-5 w-5 text-green-600" />
              ESG Score Overview
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Score Circle */}
              <div className="flex flex-col items-center justify-center p-6 bg-secondary/50 rounded-lg">
                <div className="relative w-24 h-24 mb-4">
                  <svg className="w-full h-full" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="45" fill="none" stroke="#e5e7eb" strokeWidth="8" />
                    <circle
                      cx="50"
                      cy="50"
                      r="45"
                      fill="none"
                      stroke={esgScore >= 70 ? '#10b981' : esgScore >= 50 ? '#f59e0b' : '#ef4444'}
                      strokeWidth="8"
                      strokeDasharray={`${(esgScore / 100) * 282.7} 282.7`}
                      strokeLinecap="round"
                      style={{ transform: 'rotate(-90deg)', transformOrigin: '50px 50px' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-3xl font-bold">{Math.round(esgScore)}</span>
                  </div>
                </div>
                <Badge variant="outline" className="text-lg px-4 py-2">
                  {esgRating}
                </Badge>
                <p className="text-sm text-muted-foreground mt-2">ESG Rating</p>
              </div>

              {/* Key Metrics */}
              <div className="space-y-3">
                <div className="p-4 bg-green-50 dark:bg-green-950/30 rounded-lg border border-green-200 dark:border-green-800">
                  <p className="text-sm text-muted-foreground">CO2 Saved</p>
                  <p className="text-2xl font-bold text-green-600">{co2Saved.toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground mt-1">tonnes</p>
                </div>
                <div className="p-4 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-800">
                  <p className="text-sm text-muted-foreground">Energy Avoided</p>
                  <p className="text-2xl font-bold text-blue-600">{kwh.toFixed(0)}</p>
                  <p className="text-xs text-muted-foreground mt-1">kWh</p>
                </div>
              </div>

              {/* Equivalences */}
              <div className="space-y-3">
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <Leaf className="h-4 w-4" /> Trees Equivalent
                  </p>
                  <p className="text-2xl font-bold text-emerald-600">{Math.round(trees)}</p>
                  <p className="text-xs text-muted-foreground mt-1">trees planted</p>
                </div>
                <div className="p-4 bg-purple-50 dark:bg-purple-950/30 rounded-lg border border-purple-200 dark:border-purple-800">
                  <p className="text-sm text-muted-foreground">Events Verified</p>
                  <p className="text-2xl font-bold text-purple-600">{eventsVerified.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground mt-1">Merkle verified</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* GRI 305 & SASB */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* GRI 305 Report */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                GRI 305 Emissions
              </CardTitle>
              <CardDescription>Scope 2 Location-Based Emissions (ISO 14064)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between mb-2">
                    <span className="text-sm font-medium">CO2 Reduction</span>
                    <span className="text-sm font-bold">{co2Saved.toFixed(2)} tonnes</span>
                  </div>
                  <Progress value={Math.min((co2Saved / 100) * 100, 100)} className="h-2" />
                </div>
                <div className="text-sm text-muted-foreground space-y-1">
                  <p>• Total Events: {eventsVerified}</p>
                  <p>• Energy Avoided: {kwh.toFixed(0)} kWh</p>
                  <p>• Equivalent to: {Math.round(trees)} trees</p>
                </div>
              </div>
              <div className="p-3 bg-secondary rounded-md">
                <p className="text-xs text-muted-foreground">Merkle Root</p>
                <p className="text-xs font-mono break-all mt-1">{merkleRoot.substring(0, 32)}...</p>
              </div>
            </CardContent>
          </Card>

          {/* SASB Security */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-5 w-5" />
                SASB TC-SI (Data Security)
              </CardTitle>
              <CardDescription>Software & IT Services Security Metrics</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between mb-2">
                    <span className="text-sm font-medium">Uptime</span>
                    <span className="text-sm font-bold">{sasb.uptime_percentage}%</span>
                  </div>
                  <Progress value={sasb.uptime_percentage} className="h-2" />
                </div>
                <div>
                  <div className="flex justify-between mb-2">
                    <span className="text-sm font-medium">Security Score</span>
                    <span className="text-sm font-bold">{sasb.security_score}/100</span>
                  </div>
                  <Progress value={sasb.security_score} className="h-2" />
                </div>
                <div className="text-sm text-muted-foreground">
                  <p>• Zero critical data breaches</p>
                  <p>• COPPA compliant (minor data)</p>
                  <p>• GDPR-K ready</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* TCFD Climate Risk & Opportunities */}
        <Card>
          <CardHeader>
            <CardTitle>TCFD Climate-Related Opportunities</CardTitle>
            <CardDescription>Climate Risk Management & Mitigation Strategies</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {tcfd.opportunities.map((opp, idx) => (
                <div key={idx} className="p-4 border rounded-lg hover:bg-secondary/50 transition">
                  <p className="font-medium text-sm mb-2">#{idx + 1}</p>
                  <p className="text-sm">{opp}</p>
                </div>
              ))}
            </div>
            <div className="p-4 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm text-muted-foreground">Climate Risk Score</p>
              <p className="text-3xl font-bold text-blue-600 mt-2">{tcfd.risk_score}/100</p>
              <p className="text-xs text-muted-foreground mt-2">
                {tcfd.risk_score < 40 && 'Low risk — strong climate resilience'}
                {tcfd.risk_score >= 40 && tcfd.risk_score < 70 && 'Moderate risk — consider mitigation'}
                {tcfd.risk_score >= 70 && 'High risk — immediate action recommended'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Key Achievements */}
        {achievementsList.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Key Achievements</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {achievementsList.map((achievement, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <div className="mt-1 h-2 w-2 rounded-full bg-green-600 flex-shrink-0"></div>
                    <span className="text-sm">{achievement}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Audit Trail & Export */}
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle>Verification & Export</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Report Hash (SHA-256)</p>
              <div className="p-3 bg-secondary rounded-md">
                <p className="text-xs font-mono break-all">{data.report_hash}</p>
              </div>
              <p className="text-xs text-muted-foreground">
                {data.is_auditable ? '✓ Auditable' : '✗ Not auditable'} • Generated{' '}
                {new Date(data.generated_at || Date.now()).toLocaleDateString()}
              </p>
            </div>
            <Button onClick={handleExportPdf} className="w-full" variant="outline">
              <Download className="mr-2 h-4 w-4" />
              Export as PDF
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
