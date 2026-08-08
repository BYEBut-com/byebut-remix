/**
 * Core Web Vitals Monitoring
 * 
 * Tracks Google's Core Web Vitals:
 * - LCP (Largest Contentful Paint)
 * - FID (First Input Delay)
 * - CLS (Cumulative Layout Shift)
 * 
 * Data is sent to PostHog for analysis.
 */

import { trackEvent } from './posthog';

// Type definitions for performance entries
interface WebVitalsMetric {
  name: string;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  delta: number;
  id: string;
}

// Thresholds for Core Web Vitals
const thresholds = {
  LCP: { good: 2500, poor: 4000 },
  FID: { good: 100, poor: 300 },
  CLS: { good: 0.1, poor: 0.25 },
  FCP: { good: 1800, poor: 3000 },
  TTFB: { good: 800, poor: 1800 },
};

function getRating(metricName: string, value: number): 'good' | 'needs-improvement' | 'poor' {
  const threshold = thresholds[metricName as keyof typeof thresholds];
  if (!threshold) return 'good';
  
  if (value <= threshold.good) return 'good';
  if (value <= threshold.poor) return 'needs-improvement';
  return 'poor';
}

function reportWebVitals(metric: WebVitalsMetric) {
  const rating = getRating(metric.name, metric.value);
  
  trackEvent('web_vital', {
    metric: metric.name,
    value: metric.value,
    rating,
    delta: metric.delta,
    id: metric.id,
    url: window.location.href,
  });
  
  // Log in development
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Web Vitals] ${metric.name}: ${metric.value}ms (${rating})`);
  }
}

// Largest Contentful Paint (LCP)
export function observeLCP() {
  if (typeof window === 'undefined' || !('PerformanceObserver' in window)) return;
  
  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const lastEntry = entries[entries.length - 1] as PerformanceEntry;
      
      reportWebVitals({
        name: 'LCP',
        value: lastEntry.startTime,
        rating: getRating('LCP', lastEntry.startTime),
        delta: 0,
        id: `lcp-${Date.now()}`,
      });
    });
    
    observer.observe({ entryTypes: ['largest-contentful-paint'] });
  } catch (error) {
    console.error('Failed to observe LCP:', error);
  }
}

// First Input Delay (FID)
export function observeFID() {
  if (typeof window === 'undefined' || !('PerformanceObserver' in window)) return;
  
  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const entry = entries[0] as any;
      
      reportWebVitals({
        name: 'FID',
        value: entry.processingStart - entry.startTime,
        rating: getRating('FID', entry.processingStart - entry.startTime),
        delta: 0,
        id: `fid-${Date.now()}`,
      });
    });
    
    observer.observe({ entryTypes: ['first-input'] });
  } catch (error) {
    console.error('Failed to observe FID:', error);
  }
}

// Cumulative Layout Shift (CLS)
export function observeCLS() {
  if (typeof window === 'undefined' || !('PerformanceObserver' in window)) return;
  
  try {
    let clsValue = 0;
    let sessionValue = 0;
    let sessionEntries: PerformanceEntry[] = [];
    
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      
      for (const entry of entries) {
        if (!(entry as any).hadRecentInput) {
          sessionValue += (entry as any).value;
          sessionEntries.push(entry);
        }
      }
      
      if (sessionValue > clsValue) {
        clsValue = sessionValue;
        
        reportWebVitals({
          name: 'CLS',
          value: clsValue,
          rating: getRating('CLS', clsValue),
          delta: sessionValue - clsValue,
          id: `cls-${Date.now()}`,
        });
      }
    });
    
    observer.observe({ entryTypes: ['layout-shift'] });
  } catch (error) {
    console.error('Failed to observe CLS:', error);
  }
}

// First Contentful Paint (FCP)
export function observeFCP() {
  if (typeof window === 'undefined' || !('PerformanceObserver' in window)) return;
  
  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const entry = entries[0];
      
      reportWebVitals({
        name: 'FCP',
        value: entry.startTime,
        rating: getRating('FCP', entry.startTime),
        delta: 0,
        id: `fcp-${Date.now()}`,
      });
    });
    
    observer.observe({ entryTypes: ['paint'] });
  } catch (error) {
    console.error('Failed to observe FCP:', error);
  }
}

// Time to First Byte (TTFB)
export function observeTTFB() {
  if (typeof window === 'undefined') return;
  
  if (window.performance && window.performance.timing) {
    const timing = window.performance.timing;
    const ttfb = timing.responseStart - timing.navigationStart;
    
    reportWebVitals({
      name: 'TTFB',
      value: ttfb,
      rating: getRating('TTFB', ttfb),
      delta: 0,
      id: `ttfb-${Date.now()}`,
    });
  }
}

// Initialize all observers
export function initWebVitals() {
  if (typeof window === 'undefined') return;
  
  // Wait for page to be fully loaded
  if (document.readyState === 'complete') {
    observeLCP();
    observeFID();
    observeCLS();
    observeFCP();
    observeTTFB();
  } else {
    window.addEventListener('load', () => {
      observeLCP();
      observeFID();
      observeCLS();
      observeFCP();
      observeTTFB();
    });
  }
}
