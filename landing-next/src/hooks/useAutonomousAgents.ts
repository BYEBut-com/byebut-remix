/**
 * useAutonomousAgents - Hook para interacción con subagentes Rust
 *
 * Este hook delega al sidecar autónomo (rust-autonomous-sidecar) para:
 * - Ejecutar DebtTrackerAgent para análisis de deuda técnica
 * - Ejecutar SecurityAgent para auditoría de seguridad
 * - Ejecutar TestExecutionAgent para testing automatizado
 * - Ejecutar AutoRepairAgent para reparación automática
 *
 * Integration with: rust-autonomous-sidecar (puerto 8084)
 * Endpoints:
 * - POST /api/v1/autonomous-rust/agents/debt-tracker/analyze
 * - POST /api/v1/autonomous-rust/agents/security/audit
 * - POST /api/v1/autonomous-rust/agents/test/execute
 * - POST /api/v1/autonomous-rust/agents/auto-repair/fix
 */

'use client';

import { useState, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';

export interface DebtAnalysisRequest {
  codebase_path?: string;
  components?: string[];
  severity_threshold?: string;
}

export interface DebtAnalysisResponse {
  debt_score: number;
  critical_issues: number;
  high_issues: number;
  medium_issues: number;
  low_issues: number;
  recommendations: string[];
  estimated_remediation_time: string;
}

export interface SecurityAuditRequest {
  codebase_path?: string;
  scan_type?: 'full' | 'quick' | 'custom';
  components?: string[];
}

export interface SecurityAuditResponse {
  vulnerabilities_found: number;
  critical_vulnerabilities: number;
  high_vulnerabilities: number;
  medium_vulnerabilities: number;
  low_vulnerabilities: number;
  security_score: number;
  recommendations: string[];
}

export interface TestExecutionRequest {
  test_suite?: string;
  components?: string[];
  parallel?: boolean;
}

export interface TestExecutionResponse {
  tests_run: number;
  tests_passed: number;
  tests_failed: number;
  tests_skipped: number;
  execution_time: number;
  coverage: number;
  flaky_tests: string[];
}

export interface AutoRepairRequest {
  issue_type?: string;
  components?: string[];
  auto_apply?: boolean;
}

export interface AutoRepairResponse {
  issues_fixed: number;
  issues_skipped: number;
  fixes_applied: string[];
  requires_manual_review: string[];
}

export function useAutonomousAgents() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);

  /**
   * Execute DebtTrackerAgent for technical debt analysis
   */
  const analyzeDebt = useCallback(async (request: DebtAnalysisRequest) => {
    setIsLoading(true);
    setError(null);
    setUsingFallback(false);

    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/agents/debt-tracker/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: DebtAnalysisResponse = await res.json();
      console.log('[AutonomousAgents] Debt analysis completed:', data);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze debt');
      console.error('[AutonomousAgents] Debt analysis error:', err);
      setUsingFallback(true);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Execute SecurityAgent for security audit
   */
  const auditSecurity = useCallback(async (request: SecurityAuditRequest) => {
    setIsLoading(true);
    setError(null);
    setUsingFallback(false);

    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/agents/security/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: SecurityAuditResponse = await res.json();
      console.log('[AutonomousAgents] Security audit completed:', data);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to audit security');
      console.error('[AutonomousAgents] Security audit error:', err);
      setUsingFallback(true);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Execute TestExecutionAgent for automated testing
   */
  const executeTests = useCallback(async (request: TestExecutionRequest) => {
    setIsLoading(true);
    setError(null);
    setUsingFallback(false);

    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/agents/test/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: TestExecutionResponse = await res.json();
      console.log('[AutonomousAgents] Test execution completed:', data);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute tests');
      console.error('[AutonomousAgents] Test execution error:', err);
      setUsingFallback(true);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Execute AutoRepairAgent for automatic fixes
   */
  const autoRepair = useCallback(async (request: AutoRepairRequest) => {
    setIsLoading(true);
    setError(null);
    setUsingFallback(false);

    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/agents/auto-repair/fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: AutoRepairResponse = await res.json();
      console.log('[AutonomousAgents] Auto repair completed:', data);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to auto repair');
      console.error('[AutonomousAgents] Auto repair error:', err);
      setUsingFallback(true);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    isLoading,
    error,
    usingFallback,
    analyzeDebt,
    auditSecurity,
    executeTests,
    autoRepair,
  };
}
