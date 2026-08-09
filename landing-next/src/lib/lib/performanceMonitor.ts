/**
 * Performance Monitor
 * 
 * Client-side performance monitoring for the ByeBut application.
 * Tracks Core Web Vitals, custom metrics, and user interactions.
 */

// Declare global gtag function (injected by Google Analytics)
declare function gtag(command: string, event: string, params?: Record<string, unknown>): void;

interface PerformanceMetric {
  name: string;
  value: number;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

interface PerformanceData {
  metrics: PerformanceMetric[];
  sessionStart: number;
  pageLoads: number;
  errors: number;
}

class PerformanceMonitor {
  private metrics: PerformanceMetric[] = [];
  private sessionStart: number = Date.now();
  private pageLoads: number = 0;
  private errors: number = 0;
  private isInitialized: boolean = false;

  initialize(): void {
    if (this.isInitialized) return;

    if (typeof window !== 'undefined' && 'performance' in window) {
      // Track page load
      window.addEventListener('load', this.handlePageLoad.bind(this));
      
      // Track Core Web Vitals
      this.trackCoreWebVitals();
      
      // Track custom metrics
      this.trackCustomMetrics();
      
      // Track errors
      window.addEventListener('error', this.handleError.bind(this));
      window.addEventListener('unhandledrejection', this.handleUnhandledRejection.bind(this));
      
      this.isInitialized = true;
      console.log('[PerformanceMonitor] Initialized');
    }
  }

  private handlePageLoad(): void {
    const perfData = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    
    this.recordMetric('page_load_time', perfData.loadEventEnd - perfData.fetchStart, {
      domContentLoaded: perfData.domContentLoadedEventEnd - perfData.fetchStart,
      firstPaint: this.getMetric('first_paint'),
      firstContentfulPaint: this.getMetric('first_contentful_paint'),
    });
    
    this.pageLoads++;
  }

  private trackCoreWebVitals(): void {
    // LCP (Largest Contentful Paint)
    if ('PerformanceObserver' in window) {
      try {
        const lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const lastEntry = entries[entries.length - 1] as any;
          this.recordMetric('largest_contentful_paint', lastEntry.startTime);
        });
        lcpObserver.observe({ entryTypes: ['largest-contentful-paint'] });
      } catch (e) {
        console.warn('[PerformanceMonitor] LCP observer not supported');
      }

      // FID (First Input Delay)
      try {
        const fidObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          entries.forEach((entry: any) => {
            this.recordMetric('first_input_delay', entry.processingStart - entry.startTime);
          });
        });
        fidObserver.observe({ entryTypes: ['first-input'] });
      } catch (e) {
        console.warn('[PerformanceMonitor] FID observer not supported');
      }

      // CLS (Cumulative Layout Shift)
      try {
        let clsValue = 0;
        const clsObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          entries.forEach((entry: any) => {
            if (!entry.hadRecentInput) {
              clsValue += entry.value;
              this.recordMetric('cumulative_layout_shift', clsValue);
            }
          });
        });
        clsObserver.observe({ entryTypes: ['layout-shift'] });
      } catch (e) {
        console.warn('[PerformanceMonitor] CLS observer not supported');
      }

      // FCP (First Contentful Paint)
      try {
        const fcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const fcpEntry = entries.find((entry: any) => entry.name === 'first-contentful-paint');
          if (fcpEntry) {
            this.recordMetric('first_contentful_paint', fcpEntry.startTime);
          }
        });
        fcpObserver.observe({ entryTypes: ['paint'] });
      } catch (e) {
        console.warn('[PerformanceMonitor] FCP observer not supported');
      }
    }
  }

  private trackCustomMetrics(): void {
    // Track API response times
    this.trackApiPerformance();
    
    // Track React render times
    this.trackReactPerformance();
    
    // Track memory usage
    this.trackMemoryUsage();
  }

  private trackApiPerformance(): void {
    // This would be integrated with the API client
    // to track request/response times
  }

  private trackReactPerformance(): void {
    // React DevTools Profiler integration
    // This would be used in development
  }

  private trackMemoryUsage(): void {
    if ('memory' in performance) {
      setInterval(() => {
        const memory = (performance as any).memory;
        this.recordMetric('memory_used', memory.usedJSHeapSize, {
          total: memory.totalJSHeapSize,
          limit: memory.jsHeapSizeLimit,
        });
      }, 30000); // Every 30 seconds
    }
  }

  private handleError(event: ErrorEvent): void {
    this.errors++;
    this.recordMetric('error', 1, {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    });
  }

  private handleUnhandledRejection(event: PromiseRejectionEvent): void {
    this.errors++;
    this.recordMetric('unhandled_promise_rejection', 1, {
      reason: String(event.reason),
    });
  }

  recordMetric(name: string, value: number, metadata?: Record<string, unknown>): void {
    const metric: PerformanceMetric = {
      name,
      value,
      timestamp: Date.now(),
      metadata,
    };
    
    this.metrics.push(metric);
    
    // Keep only last 1000 metrics to prevent memory issues
    if (this.metrics.length > 1000) {
      this.metrics = this.metrics.slice(-1000);
    }
    
    // Log slow operations
    if (this.isSlowOperation(name, value)) {
      console.warn(`[PerformanceMonitor] Slow operation: ${name} took ${value}ms`);
    }
  }

  private isSlowOperation(name: string, value: number): boolean {
    const thresholds: Record<string, number> = {
      api_call: 1000,
      page_load_time: 3000,
      largest_contentful_paint: 2500,
      first_input_delay: 100,
      cumulative_layout_shift: 0.1,
    };
    
    const threshold = thresholds[name];
    return threshold !== undefined && value > threshold;
  }

  getMetric(name: string): number | undefined {
    const metric = this.metrics.find(m => m.name === name);
    return metric?.value;
  }

  getMetricsByName(name: string): PerformanceMetric[] {
    return this.metrics.filter(m => m.name === name);
  }

  getAverageMetric(name: string): number {
    const nameMetrics = this.getMetricsByName(name);
    if (nameMetrics.length === 0) return 0;
    
    const sum = nameMetrics.reduce((acc, m) => acc + m.value, 0);
    return sum / nameMetrics.length;
  }

  getPerformanceReport(): PerformanceData {
    return {
      metrics: [...this.metrics],
      sessionStart: this.sessionStart,
      pageLoads: this.pageLoads,
      errors: this.errors,
    };
  }

  getCoreWebVitals(): Record<string, number | undefined> {
    return {
      lcp: this.getMetric('largest_contentful_paint'),
      fid: this.getMetric('first_input_delay'),
      cls: this.getMetric('cumulative_layout_shift'),
      fcp: this.getMetric('first_contentful_paint'),
      ttfb: this.getMetric('time_to_first_byte'),
    };
  }

  getSessionDuration(): number {
    return Date.now() - this.sessionStart;
  }

  reset(): void {
    this.metrics = [];
    this.sessionStart = Date.now();
    this.pageLoads = 0;
    this.errors = 0;
  }

  sendToAnalytics(analyticsService?: string): void {
    const report = this.getPerformanceReport();
    
    // Send to analytics service (Google Analytics, Custom Dashboard, etc.)
    if (analyticsService === 'google') {
      this.sendToGoogleAnalytics(report);
    } else if (analyticsService === 'custom') {
      this.sendToCustomAnalytics(report);
    }
    
    console.log('[PerformanceMonitor] Report sent to analytics', report);
  }

  private sendToGoogleAnalytics(report: PerformanceData): void {
    // Integration with Google Analytics 4
    if (typeof gtag !== 'undefined') {
      const vitals = this.getCoreWebVitals();
      
      if (vitals.lcp) {
        gtag('event', 'LCP', { value: vitals.lcp });
      }
      if (vitals.fid) {
        gtag('event', 'FID', { value: vitals.fid });
      }
      if (vitals.cls) {
        gtag('event', 'CLS', { value: vitals.cls });
      }
    }
  }

  private sendToCustomAnalytics(report: PerformanceData): void {
    // Send to custom analytics endpoint
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
    
    fetch(`${apiBase}/api/performance/report`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(report),
    }).catch(err => {
      console.error('[PerformanceMonitor] Failed to send report:', err);
    });
  }
}

// Export singleton instance
export const performanceMonitor = new PerformanceMonitor();

// Auto-initialize in browser
if (typeof window !== 'undefined') {
  performanceMonitor.initialize();
}

export default performanceMonitor;