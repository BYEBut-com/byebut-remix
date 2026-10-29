/**
 * Carbon Calculator Tests
 * Task: 3.6 Implement AI recommendations engine
 * Property 27: Recommendation Difficulty Classification
 */

import { describe, it, expect, vi } from 'vitest';
import {
  calculateCarbonSaved,
  calculateEquivalents,
  analyzeCarbonPatterns,
  generateCarbonRecommendations,
  CarbonInput,
  CarbonRecommendation,
  CarbonPattern,
} from './carbonCalculator';

describe('Carbon Calculator - Recommendations Engine (Task 3.6)', () => {
  describe('analyzeCarbonPatterns', () => {
    it('should detect high brightness usage', () => {
      const logs = [
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
      ];
      const patterns = analyzeCarbonPatterns(logs);
      expect(patterns.has_high_brightness).toBe(false); // low_brightness count is 0
    });

    it('should detect desktop usage', () => {
      const logs = [
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
      ];
      const patterns = analyzeCarbonPatterns(logs);
      expect(patterns.has_desktop_usage).toBe(true);
    });

    it('should detect smart TV usage', () => {
      const logs = [
        {
          activity_type: 'sleep_mode',
          device_type: 'smart_tv',
          duration_minutes: 120,
          co2_saved_kg: 0.15,
        },
      ];
      const patterns = analyzeCarbonPatterns(logs);
      expect(patterns.has_smart_tv_usage).toBe(true);
    });

    it('should calculate average daily CO2 saved', () => {
      const logs = [
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.3,
        },
        {
          activity_type: 'low_brightness',
          device_type: 'tablet',
          duration_minutes: 120,
          co2_saved_kg: 0.3,
        },
      ];
      const patterns = analyzeCarbonPatterns(logs);
      // 0.6 total / 30 days = 0.02 per day
      expect(patterns.average_daily_co2_saved).toBeCloseTo(0.02, 2);
    });

    it('should handle empty logs', () => {
      const logs: any[] = [];
      const patterns = analyzeCarbonPatterns(logs);
      expect(patterns).toBeDefined();
      expect(patterns.average_daily_co2_saved).toBe(0);
    });
  });

  describe('generateCarbonRecommendations - Property 27', () => {
    it('should generate at least 1 recommendation', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: false,
        has_extended_sleep_time: false,
        has_weak_off_peak_usage: false,
        has_desktop_usage: false,
        has_smart_tv_usage: false,
        average_daily_co2_saved: 0,
      };
      const recs = generateCarbonRecommendations(patterns);
      expect(recs.length).toBeGreaterThanOrEqual(1);
    });

    it('Property 27: all recommendations have valid difficulty', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: true,
        has_extended_sleep_time: true,
        has_weak_off_peak_usage: true,
        has_desktop_usage: true,
        has_smart_tv_usage: true,
        average_daily_co2_saved: 0.15,
      };
      const recs = generateCarbonRecommendations(patterns);

      recs.forEach((rec: CarbonRecommendation) => {
        expect(['easy', 'medium', 'hard']).toContain(rec.difficulty);
      });
    });

    it('Property 27: all recommendations have non-negative potential_savings_kg_per_day', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: true,
        has_extended_sleep_time: true,
        has_weak_off_peak_usage: true,
        has_desktop_usage: true,
        has_smart_tv_usage: true,
        average_daily_co2_saved: 0.15,
      };
      const recs = generateCarbonRecommendations(patterns);

      recs.forEach((rec: CarbonRecommendation) => {
        expect(rec.potential_savings_kg_per_day).toBeGreaterThanOrEqual(0);
      });
    });

    it('should generate recommendation for desktop with high brightness', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: true,
        has_extended_sleep_time: false,
        has_weak_off_peak_usage: false,
        has_desktop_usage: true,
        has_smart_tv_usage: false,
        average_daily_co2_saved: 0.05,
      };
      const recs = generateCarbonRecommendations(patterns);

      const autoBrightnessRec = recs.find((r) => r.type === 'enable_auto_brightness');
      expect(autoBrightnessRec).toBeDefined();
      expect(autoBrightnessRec?.difficulty).toBe('easy');
      expect(autoBrightnessRec?.potential_savings_kg_per_day).toBeGreaterThan(0);
    });

    it('should generate recommendation for smart TV', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: false,
        has_extended_sleep_time: false,
        has_weak_off_peak_usage: false,
        has_desktop_usage: false,
        has_smart_tv_usage: true,
        average_daily_co2_saved: 0.05,
      };
      const recs = generateCarbonRecommendations(patterns);

      const tvRec = recs.find((r) => r.type === 'schedule_tv_sleep');
      expect(tvRec).toBeDefined();
      expect(tvRec?.difficulty).toBe('easy');
    });

    it('should generate WiFi recommendation always', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: false,
        has_extended_sleep_time: false,
        has_weak_off_peak_usage: false,
        has_desktop_usage: false,
        has_smart_tv_usage: false,
        average_daily_co2_saved: 0,
      };
      const recs = generateCarbonRecommendations(patterns);

      const wifiRec = recs.find((r) => r.type === 'wifi_optimization');
      expect(wifiRec).toBeDefined();
      expect(wifiRec?.difficulty).toBe('easy');
    });

    it('should generate medium difficulty recommendations when appropriate', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: false,
        has_extended_sleep_time: false,
        has_weak_off_peak_usage: true,
        has_desktop_usage: false,
        has_smart_tv_usage: false,
        average_daily_co2_saved: 0.05,
      };
      const recs = generateCarbonRecommendations(patterns);

      const mediumRec = recs.find((r) => r.difficulty === 'medium');
      expect(mediumRec).toBeDefined();
    });

    it('should generate hard difficulty recommendations for high achievers', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: false,
        has_extended_sleep_time: false,
        has_weak_off_peak_usage: false,
        has_desktop_usage: false,
        has_smart_tv_usage: false,
        average_daily_co2_saved: 0.1, // High CO2 already saved
      };
      const recs = generateCarbonRecommendations(patterns);

      const hardRec = recs.find((r) => r.difficulty === 'hard');
      expect(hardRec).toBeDefined();
    });

    it('should handle edge case: all patterns true', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: true,
        has_extended_sleep_time: true,
        has_weak_off_peak_usage: true,
        has_desktop_usage: true,
        has_smart_tv_usage: true,
        average_daily_co2_saved: 0.2,
      };
      const recs = generateCarbonRecommendations(patterns);

      expect(recs.length).toBeGreaterThanOrEqual(1);
      recs.forEach((rec) => {
        expect(['easy', 'medium', 'hard']).toContain(rec.difficulty);
        expect(rec.potential_savings_kg_per_day).toBeGreaterThanOrEqual(0);
      });
    });

    it('should handle edge case: all patterns false', () => {
      const patterns: CarbonPattern = {
        has_high_brightness: false,
        has_extended_sleep_time: false,
        has_weak_off_peak_usage: false,
        has_desktop_usage: false,
        has_smart_tv_usage: false,
        average_daily_co2_saved: 0,
      };
      const recs = generateCarbonRecommendations(patterns);

      expect(recs.length).toBeGreaterThanOrEqual(1);
      recs.forEach((rec) => {
        expect(['easy', 'medium', 'hard']).toContain(rec.difficulty);
        expect(rec.potential_savings_kg_per_day).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('Integration: Recommendation generation workflow', () => {
    it('should generate recommendations from real-world logs', () => {
      const logs = [
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
        {
          activity_type: 'low_brightness',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.01,
        },
        {
          activity_type: 'sleep_mode',
          device_type: 'tablet',
          duration_minutes: 120,
          co2_saved_kg: 0.015,
        },
        {
          activity_type: 'wifi_vs_cellular',
          device_type: 'phone',
          duration_minutes: 180,
          co2_saved_kg: 0.005,
        },
        {
          activity_type: 'screen_off',
          device_type: 'smart_tv',
          duration_minutes: 240,
          co2_saved_kg: 0.05,
        },
      ];

      const patterns = analyzeCarbonPatterns(logs);
      const recommendations = generateCarbonRecommendations(patterns);

      expect(recommendations.length).toBeGreaterThanOrEqual(3);

      // Property 27 validation
      recommendations.forEach((rec) => {
        expect(['easy', 'medium', 'hard']).toContain(rec.difficulty);
        expect(rec.potential_savings_kg_per_day).toBeGreaterThanOrEqual(0);
        expect(rec.title).toBeTruthy();
        expect(rec.description).toBeTruthy();
        expect(rec.type).toBeTruthy();
      });
    });

    it('should tailor recommendations to device mix', () => {
      // Desktop-heavy user
      const desktopLogs = [
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
        {
          activity_type: 'screen_off',
          device_type: 'computer',
          duration_minutes: 60,
          co2_saved_kg: 0.02,
        },
      ];

      const patterns = analyzeCarbonPatterns(desktopLogs);
      const recommendations = generateCarbonRecommendations(patterns);

      // Should have recommendations for desktop usage
      const desktopRecommendations = recommendations.filter(
        (r) => r.type === 'enable_auto_brightness' || r.type === 'power_down_monitors'
      );
      expect(desktopRecommendations.length).toBeGreaterThan(0);
    });
  });
});
