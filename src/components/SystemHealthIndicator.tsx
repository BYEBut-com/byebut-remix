/**
 * SystemHealthIndicator - Displays system health status including fallback count
 * 
 * This component shows the current health status of the Rust sidecar system,
 * including the number of fallback operations (which indicates degraded system state).
 */

import { useState, useEffect } from 'react';
import { ShieldCheck, AlertTriangle, Activity, XCircle } from 'lucide-react';

interface HealthStatus {
  status: 'healthy' | 'warning' | 'degraded';
  fallback_count: number;
  system_health: string;
  version: string;
  timestamp: string;
}

export default function SystemHealthIndicator() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const response = await fetch('http://localhost:8080/health');
        if (!response.ok) {
          throw new Error('Failed to fetch health status');
        }
        const data = await response.json();
        setHealth(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch health status');
        setHealth(null);
      } finally {
        setLoading(false);
      }
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 30000); // Poll every 30 seconds

    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/50 border border-slate-800 rounded-lg">
        <Activity className="w-4 h-4 text-slate-500 animate-pulse" />
        <span className="text-xs text-slate-500">Checking system health...</span>
      </div>
    );
  }

  if (error || !health) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-red-900/20 border border-red-800/50 rounded-lg">
        <XCircle className="w-4 h-4 text-red-500" />
        <span className="text-xs text-red-400">System status unavailable</span>
      </div>
    );
  }

  const getStatusColor = () => {
    switch (health.status) {
      case 'healthy':
        return 'bg-emerald-900/20 border-emerald-800/50 text-emerald-400';
      case 'warning':
        return 'bg-amber-900/20 border-amber-800/50 text-amber-400';
      case 'degraded':
        return 'bg-red-900/20 border-red-800/50 text-red-400';
      default:
        return 'bg-slate-900/50 border-slate-800 text-slate-400';
    }
  };

  const getStatusIcon = () => {
    switch (health.status) {
      case 'healthy':
        return <ShieldCheck className="w-4 h-4" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4" />;
      case 'degraded':
        return <XCircle className="w-4 h-4" />;
      default:
        return <Activity className="w-4 h-4" />;
    }
  };

  return (
    <div className={`flex items-center gap-2 px-3 py-2 border rounded-lg ${getStatusColor()}`}>
      {getStatusIcon()}
      <div className="flex flex-col">
        <span className="text-xs font-medium capitalize">{health.status}</span>
        {health.fallback_count > 0 && (
          <span className="text-[10px] opacity-80">
            {health.fallback_count} fallback{health.fallback_count > 1 ? 's' : ''} active
          </span>
        )}
      </div>
    </div>
  );
}