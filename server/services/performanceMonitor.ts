/**
 * Backend Performance Monitor
 *
 * Server-side performance monitoring for request handling,
 * database operations, and external service calls.
 */

interface PerformanceMetric {
  name: string;
  value: number;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

class BackendPerformanceMonitor {
  private metrics: PerformanceMetric[] = [];
  private maxMetrics: number = 1000;

  recordMetric(name: string, value: number, metadata?: Record<string, unknown>): void {
    const metric: PerformanceMetric = {
      name,
      value,
      timestamp: Date.now(),
      metadata,
    };

    this.metrics.push(metric);

    // Keep only recent metrics
    if (this.metrics.length > this.maxMetrics) {
      this.metrics = this.metrics.slice(-this.maxMetrics);
    }

    // Log slow operations
    if (this.isSlowOperation(name, value)) {
      console.warn(`[Performance] Slow operation: ${name} took ${value}ms`);
    }
  }

  private isSlowOperation(name: string, value: number): boolean {
    const thresholds: Record<string, number> = {
      database_query: 1000,
      external_api: 5000,
      rust_sidecar: 2000,
      file_operation: 1000,
    };

    const threshold = thresholds[name];
    return threshold !== undefined && value > threshold;
  }

  getMetrics(): PerformanceMetric[] {
    return [...this.metrics];
  }

  getAverageMetric(name: string): number {
    const nameMetrics = this.metrics.filter((m) => m.name === name);
    if (nameMetrics.length === 0) return 0;

    const sum = nameMetrics.reduce((acc, m) => acc + m.value, 0);
    return sum / nameMetrics.length;
  }

  clear(): void {
    this.metrics = [];
  }

  getSummary(): Record<string, any> {
    return {
      totalMetrics: this.metrics.length,
      averageResponseTime: this.getAverageMetric('request'),
      slowOperations: this.metrics.filter((m) => this.isSlowOperation(m.name, m.value)).length,
      recentMetrics: this.metrics.slice(-10),
    };
  }
}

export const backendPerformanceMonitor = new BackendPerformanceMonitor();
export default backendPerformanceMonitor;
