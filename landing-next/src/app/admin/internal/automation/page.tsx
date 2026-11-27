'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Loader2,
  AlertCircle,
  CheckCircle,
  TrendingUp,
  TrendingDown,
  Activity,
  Brain,
  Shield,
  FileText,
} from 'lucide-react';

interface AutomationMetrics {
  prediction_accuracy: number;
  healing_success_rate: number;
  total_predictions: number;
  total_healings: number;
  lessons_learned_count: number;
}

interface CurrentThresholds {
  failure_threshold: number;
  quality_threshold: number;
}

interface ThresholdOptimizationResult {
  failure_threshold_changed: boolean;
  quality_threshold_changed: boolean;
  new_failure_threshold: number;
  new_quality_threshold: number;
  reason: string;
}

interface ConsoleAlert {
  id: string;
  alert_type: string;
  severity: string;
  source: string;
  message: string;
  timestamp: string;
  details?: string[];
}

// El backend envuelve todo en { success, data } — desenvolver antes de usar.
// Tolera también shapes anidados ({ data: { data: {...} } }) por las dudas.
function unwrap<T>(payload: unknown): T {
  let v = payload as Record<string, unknown> | null;
  while (
    v &&
    typeof v === 'object' &&
    'data' in v &&
    (v as { success?: boolean }).success !== false
  ) {
    v = (v as { data: unknown }).data as Record<string, unknown> | null;
  }
  return v as T;
}

export default function AutomationDashboard() {
  const [metrics, setMetrics] = useState<AutomationMetrics | null>(null);
  const [thresholds, setThresholds] = useState<CurrentThresholds | null>(null);
  const [alerts, setAlerts] = useState<ConsoleAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [optimizationResult, setOptimizationResult] = useState<ThresholdOptimizationResult | null>(
    null
  );

  const fetchMetrics = async () => {
    try {
      const response = await fetch('/api/v1/automation/metrics');
      const data = await response.json();
      setMetrics(unwrap<AutomationMetrics>(data));
    } catch (error) {
      console.error('Failed to fetch metrics:', error);
    }
  };

  const fetchThresholds = async () => {
    try {
      const response = await fetch('/api/v1/automation/thresholds');
      const data = await response.json();
      setThresholds(unwrap<CurrentThresholds>(data));
    } catch (error) {
      console.error('Failed to fetch thresholds:', error);
    }
  };

  const fetchAlerts = async () => {
    try {
      const response = await fetch('/api/v1/automation/alerts');
      const data = await response.json();
      const unwrapped = unwrap<ConsoleAlert[] | { alerts?: ConsoleAlert[] }>(data);
      setAlerts(Array.isArray(unwrapped) ? unwrapped : (unwrapped?.alerts ?? []));
    } catch (error) {
      console.error('Failed to fetch alerts:', error);
    }
  };

  const optimizeThresholds = async () => {
    setOptimizing(true);
    try {
      const response = await fetch('/api/v1/automation/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      setOptimizationResult(unwrap<ThresholdOptimizationResult>(data));
      await fetchThresholds();
    } catch (error) {
      console.error('Failed to optimize thresholds:', error);
    } finally {
      setOptimizing(false);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchMetrics(), fetchThresholds(), fetchAlerts()]);
      setLoading(false);
    };

    loadData();

    // Refresh metrics every 30 seconds
    const interval = setInterval(() => {
      fetchMetrics();
      fetchAlerts();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const getSeverityColor = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical':
        return 'destructive';
      case 'high':
        return 'destructive';
      case 'medium':
        return 'default';
      case 'low':
        return 'secondary';
      case 'info':
        return 'secondary';
      default:
        return 'default';
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical':
      case 'high':
        return <AlertCircle className="h-4 w-4" />;
      case 'medium':
      case 'low':
        return <Activity className="h-4 w-4" />;
      case 'info':
        return <CheckCircle className="h-4 w-4" />;
      default:
        return <Activity className="h-4 w-4" />;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Automation Dashboard</h1>
          <p className="text-muted-foreground">Zero-Touch Autonomous Development Loop Metrics</p>
        </div>
        <Button onClick={optimizeThresholds} disabled={optimizing} className="gap-2">
          {optimizing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Optimizing...
            </>
          ) : (
            <>
              <Brain className="h-4 w-4" />
              Optimize Thresholds
            </>
          )}
        </Button>
      </div>

      {optimizationResult && (
        <Alert>
          <CheckCircle className="h-4 w-4" />
          <AlertTitle>Threshold Optimization Complete</AlertTitle>
          <AlertDescription>{optimizationResult.reason}</AlertDescription>
        </Alert>
      )}

      {/* Metrics Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Prediction Accuracy</CardTitle>
            <Brain className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {metrics?.prediction_accuracy
                ? `${(metrics.prediction_accuracy * 100).toFixed(1)}%`
                : 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground">
              {metrics?.total_predictions || 0} predictions total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Healing Success Rate</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {metrics?.healing_success_rate
                ? `${(metrics.healing_success_rate * 100).toFixed(1)}%`
                : 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground">
              {metrics?.total_healings || 0} healings total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Failure Threshold</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {thresholds?.failure_threshold
                ? `${(thresholds.failure_threshold * 100).toFixed(0)}%`
                : 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground">CI/CD prediction threshold</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Quality Threshold</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {thresholds?.quality_threshold ? `${thresholds.quality_threshold.toFixed(0)}` : 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground">Code quality minimum score</p>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Views */}
      <Tabs defaultValue="alerts" className="space-y-4">
        <TabsList>
          <TabsTrigger value="alerts">Console Alerts</TabsTrigger>
          <TabsTrigger value="thresholds">Thresholds</TabsTrigger>
          <TabsTrigger value="metrics">Detailed Metrics</TabsTrigger>
        </TabsList>

        <TabsContent value="alerts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Console Alerts</CardTitle>
              <CardDescription>Real-time alerts from the automation system</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {alerts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No alerts</p>
                ) : (
                  alerts.slice(0, 20).map((alert) => (
                    <Alert key={alert.id} variant={getSeverityColor(alert.severity) as any}>
                      {getSeverityIcon(alert.severity)}
                      <AlertTitle className="flex items-center gap-2">
                        <span>{alert.alert_type}</span>
                        <Badge variant="outline">{alert.severity}</Badge>
                      </AlertTitle>
                      <AlertDescription>
                        <div className="mt-1">
                          <p className="text-sm">{alert.message}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Source: {alert.source} • {new Date(alert.timestamp).toLocaleString()}
                          </p>
                          {alert.details && alert.details.length > 0 && (
                            <ul className="text-xs text-muted-foreground mt-1 list-disc list-inside">
                              {alert.details.map((detail, idx) => (
                                <li key={idx}>{detail}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </AlertDescription>
                    </Alert>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="thresholds" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Current Thresholds</CardTitle>
              <CardDescription>Learning thresholds for autonomous optimization</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Failure Threshold</span>
                  <span className="text-sm text-muted-foreground">
                    {thresholds?.failure_threshold
                      ? `${(thresholds.failure_threshold * 100).toFixed(1)}%`
                      : 'N/A'}
                  </span>
                </div>
                <div className="w-full bg-secondary rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all"
                    style={{
                      width: `${thresholds?.failure_threshold ? thresholds.failure_threshold * 100 : 0}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  If CI/CD failure prediction exceeds this threshold, the push is blocked
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Quality Threshold</span>
                  <span className="text-sm text-muted-foreground">
                    {thresholds?.quality_threshold
                      ? `${thresholds.quality_threshold.toFixed(1)}`
                      : 'N/A'}
                  </span>
                </div>
                <div className="w-full bg-secondary rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all"
                    style={{
                      width: `${thresholds?.quality_threshold ? thresholds.quality_threshold : 0}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Minimum code quality score required for commits
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metrics" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Detailed Metrics</CardTitle>
              <CardDescription>Comprehensive automation system statistics</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Brain className="h-4 w-4" />
                      <span className="text-sm font-medium">Prediction System</span>
                    </div>
                    <div className="text-2xl font-bold">
                      {metrics?.prediction_accuracy
                        ? `${(metrics.prediction_accuracy * 100).toFixed(1)}%`
                        : 'N/A'}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {metrics?.total_predictions || 0} predictions made
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4" />
                      <span className="text-sm font-medium">Self-Healing System</span>
                    </div>
                    <div className="text-2xl font-bold">
                      {metrics?.healing_success_rate
                        ? `${(metrics.healing_success_rate * 100).toFixed(1)}%`
                        : 'N/A'}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {metrics?.total_healings || 0} healing attempts
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      <span className="text-sm font-medium">Lessons Learned</span>
                    </div>
                    <div className="text-2xl font-bold">{metrics?.lessons_learned_count || 0}</div>
                    <p className="text-xs text-muted-foreground">Insights recorded from failures</p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4" />
                      <span className="text-sm font-medium">System Health</span>
                    </div>
                    <div className="text-2xl font-bold">
                      {metrics?.prediction_accuracy && metrics?.healing_success_rate
                        ? `${(((metrics.prediction_accuracy + metrics.healing_success_rate) / 2) * 100).toFixed(1)}%`
                        : 'N/A'}
                    </div>
                    <p className="text-xs text-muted-foreground">Overall system performance</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
