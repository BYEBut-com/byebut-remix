import { describe, it, expect } from 'vitest';
import {
  GRADIENTS,
  COLORS,
  CTA_STYLES,
  getGradient,
  getColors,
  getCtaButtonClass,
  getSegmentColor,
} from './design-constants';

describe('Design Constants', () => {
  describe('GRADIENTS', () => {
    it('should have gradients for all 8 segments', () => {
      const segments = [
        'families',
        'schools',
        'enterprise',
        'government',
        'healthcare',
        'casino',
        'retail',
        'office',
      ] as const;

      segments.forEach((segment) => {
        expect(GRADIENTS[segment]).toBeDefined();
        expect(GRADIENTS[segment].hero).toBeDefined();
        expect(GRADIENTS[segment].light).toBeDefined();
        expect(GRADIENTS[segment].accent).toBeDefined();
      });
    });

    it('should have families gradient with emerald colors', () => {
      expect(GRADIENTS.families.hero).toContain('emerald');
      expect(GRADIENTS.families.light).toContain('emerald');
    });

    it('should have eco timing gradient with cyan energy colors', () => {
      expect(GRADIENTS.casino.hero).toContain('cyan');
      expect(GRADIENTS.casino.hero).toContain('sky');
    });
  });

  describe('COLORS', () => {
    it('should have colors for all 8 segments', () => {
      const segments = [
        'families',
        'schools',
        'enterprise',
        'government',
        'healthcare',
        'casino',
        'retail',
        'office',
      ] as const;

      segments.forEach((segment) => {
        expect(COLORS[segment]).toBeDefined();
        expect(COLORS[segment].primary).toBeDefined();
        expect(COLORS[segment].primaryLight).toBeDefined();
        expect(COLORS[segment].text).toBeDefined();
        expect(COLORS[segment].button).toBeDefined();
      });
    });

    it('should have families colors with emerald palette', () => {
      expect(COLORS.families.primary).toBe('#059669');
      expect(COLORS.families.button).toBe('#10b981');
    });

    it('should have eco timing colors with orange palette', () => {
      expect(COLORS.casino.primary).toBe('#EA580C');
      expect(COLORS.casino.button).toBe('#f97316');
    });

    it('should have retail colors with red palette', () => {
      expect(COLORS.retail.primary).toBe('#DC2626');
      expect(COLORS.retail.button).toBe('#ef4444');
    });
  });

  describe('CTA_STYLES', () => {
    it('should have high-contrast primary CTA (orange)', () => {
      expect(CTA_STYLES.primary).toContain('bg-orange-500');
      expect(CTA_STYLES.primary).toContain('text-white');
    });

    it('should have urgency CTA (red)', () => {
      expect(CTA_STYLES.urgency).toContain('bg-red-500');
      expect(CTA_STYLES.urgency).toContain('text-white');
    });

    it('should have secondary CTA styles', () => {
      expect(CTA_STYLES.secondary).toContain('border-2');
      expect(CTA_STYLES.secondaryWhite).toContain('border-white');
    });

    it('should have brand-colored CTAs for all segments', () => {
      const segments = [
        'families',
        'schools',
        'enterprise',
        'government',
        'healthcare',
        'casino',
        'retail',
        'office',
      ] as const;

      segments.forEach((segment) => {
        const coloredKey =
          `colored${segment.charAt(0).toUpperCase() + segment.slice(1)}` as keyof typeof CTA_STYLES;
        expect(CTA_STYLES[coloredKey]).toBeDefined();
      });
    });
  });

  describe('getGradient', () => {
    it('should return gradient for valid segment and type', () => {
      const result = getGradient('families', 'hero');
      expect(result).toBe(GRADIENTS.families.hero);
    });

    it('should default to hero type when not specified', () => {
      const result = getGradient('enterprise');
      expect(result).toBe(GRADIENTS.enterprise.hero);
    });

    it('should return light gradient for light type', () => {
      const result = getGradient('schools', 'light');
      expect(result).toBe(GRADIENTS.schools.light);
    });
  });

  describe('getColors', () => {
    it('should return colors for valid segment', () => {
      const result = getColors('families');
      expect(result).toEqual(COLORS.families);
    });

    it('should have all color variants for families', () => {
      const result = getColors('families');
      expect(result.primary).toBe('#059669');
      expect(result.primaryLight).toBe('#d1fae5');
      expect(result.text).toBe('#047857');
      expect(result.button).toBe('#10b981');
    });
  });

  describe('getCtaButtonClass', () => {
    it('should return primary CTA for primary variant', () => {
      const result = getCtaButtonClass('families', 'primary');
      expect(result).toBe(CTA_STYLES.primary);
    });

    it('should return secondary CTA for secondary variant', () => {
      const result = getCtaButtonClass('enterprise', 'secondary');
      expect(result).toBe(CTA_STYLES.secondary);
    });

    it('should return urgency CTA for urgency variant', () => {
      const result = getCtaButtonClass('schools', 'urgency');
      expect(result).toBe(CTA_STYLES.urgency);
    });

    it('should return brand-colored CTA for colored variant', () => {
      const result = getCtaButtonClass('casino', 'colored');
      expect(result).toBe(CTA_STYLES.coloredCasino);
    });

    it('should default to primary when variant not specified', () => {
      const result = getCtaButtonClass('retail');
      expect(result).toBe(CTA_STYLES.primary);
    });
  });

  describe('getSegmentColor', () => {
    it('should return primary color by default', () => {
      const result = getSegmentColor('families');
      expect(result).toBe(COLORS.families.primary);
    });

    it('should return primaryLight when specified', () => {
      const result = getSegmentColor('schools', 'primaryLight');
      expect(result).toBe(COLORS.schools.primaryLight);
    });

    it('should return text when specified', () => {
      const result = getSegmentColor('enterprise', 'text');
      expect(result).toBe(COLORS.enterprise.text);
    });

    it('should return button when specified', () => {
      const result = getSegmentColor('healthcare', 'button');
      expect(result).toBe(COLORS.healthcare.button);
    });

    it('should work for all 8 segments', () => {
      const segments = [
        'families',
        'schools',
        'enterprise',
        'government',
        'healthcare',
        'casino',
        'retail',
        'office',
      ] as const;

      segments.forEach((segment) => {
        const result = getSegmentColor(segment);
        expect(result).toBeDefined();
        expect(typeof result).toBe('string');
      });
    });
  });
});
