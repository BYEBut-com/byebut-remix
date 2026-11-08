/**
 * PHASE 6: Segment Themes
 * Multi-tenant theming system for different business segments
 */

export interface SegmentColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  text: string;
  border?: string;
  hover?: string;
}

export interface SegmentTheme {
  id: string;
  name: string;
  description: string;
  colors: SegmentColors;
  darkColors?: SegmentColors; // Optional dark mode variant
  icon?: string;
  gradient?: string;
}

/**
 * Predefined segment themes for different business verticals
 */
export const SEGMENT_THEMES: Record<string, SegmentTheme> = {
  corporate: {
    id: 'corporate',
    name: 'Corporate',
    description: 'Professional and trustworthy for enterprise businesses',
    colors: {
      primary: '#1a56db',
      secondary: '#7e3af2',
      accent: '#0e7490',
      background: '#ffffff',
      text: '#111827',
      border: '#e5e7eb',
      hover: '#1e40af',
    },
    darkColors: {
      primary: '#3b82f6',
      secondary: '#a78bfa',
      accent: '#06b6d4',
      background: '#0f172a',
      text: '#f8fafc',
      border: '#334155',
      hover: '#60a5fa',
    },
    icon: '🏢',
    gradient: 'linear-gradient(135deg, #1a56db 0%, #7e3af2 100%)',
  },
  
  education: {
    id: 'education',
    name: 'Education',
    description: 'Inspiring and accessible for schools and universities',
    colors: {
      primary: '#047857',
      secondary: '#0891b2',
      accent: '#f59e0b',
      background: '#f9fafb',
      text: '#1f2937',
      border: '#d1d5db',
      hover: '#059669',
    },
    darkColors: {
      primary: '#10b981',
      secondary: '#06b6d4',
      accent: '#fbbf24',
      background: '#111827',
      text: '#f3f4f6',
      border: '#374151',
      hover: '#34d399',
    },
    icon: '🎓',
    gradient: 'linear-gradient(135deg, #047857 0%, #0891b2 100%)',
  },
  
  healthcare: {
    id: 'healthcare',
    name: 'Healthcare',
    description: 'Clean and calming for medical and wellness services',
    colors: {
      primary: '#0e7490',
      secondary: '#0891b2',
      accent: '#06b6d4',
      background: '#ecfeff',
      text: '#164e63',
      border: '#cffafe',
      hover: '#0891b2',
    },
    darkColors: {
      primary: '#06b6d4',
      secondary: '#22d3ee',
      accent: '#67e8f9',
      background: '#083344',
      text: '#e0f2fe',
      border: '#155e75',
      hover: '#22d3ee',
    },
    icon: '⚕️',
    gradient: 'linear-gradient(135deg, #0e7490 0%, #06b6d4 100%)',
  },
  
  nonprofit: {
    id: 'nonprofit',
    name: 'Non-Profit',
    description: 'Warm and mission-driven for charitable organizations',
    colors: {
      primary: '#059669',
      secondary: '#10b981',
      accent: '#34d399',
      background: '#f0fdf4',
      text: '#064e3b',
      border: '#d1fae5',
      hover: '#047857',
    },
    darkColors: {
      primary: '#10b981',
      secondary: '#34d399',
      accent: '#6ee7b7',
      background: '#064e3b',
      text: '#d1fae5',
      border: '#065f46',
      hover: '#34d399',
    },
    icon: '💚',
    gradient: 'linear-gradient(135deg, #059669 0%, #34d399 100%)',
  },
  
  technology: {
    id: 'technology',
    name: 'Technology',
    description: 'Modern and innovative for tech companies',
    colors: {
      primary: '#6366f1',
      secondary: '#8b5cf6',
      accent: '#ec4899',
      background: '#faf5ff',
      text: '#3730a3',
      border: '#e9d5ff',
      hover: '#4f46e5',
    },
    darkColors: {
      primary: '#818cf8',
      secondary: '#a78bfa',
      accent: '#f472b6',
      background: '#1e1b4b',
      text: '#e0e7ff',
      border: '#4338ca',
      hover: '#a5b4fc',
    },
    icon: '💻',
    gradient: 'linear-gradient(135deg, #6366f1 0%, #ec4899 100%)',
  },
  
  retail: {
    id: 'retail',
    name: 'Retail',
    description: 'Vibrant and engaging for e-commerce',
    colors: {
      primary: '#dc2626',
      secondary: '#ea580c',
      accent: '#f59e0b',
      background: '#fef2f2',
      text: '#7f1d1d',
      border: '#fee2e2',
      hover: '#b91c1c',
    },
    darkColors: {
      primary: '#ef4444',
      secondary: '#f97316',
      accent: '#fbbf24',
      background: '#450a0a',
      text: '#fecaca',
      border: '#991b1b',
      hover: '#f87171',
    },
    icon: '🛍️',
    gradient: 'linear-gradient(135deg, #dc2626 0%, #f59e0b 100%)',
  },
};

/**
 * Apply a segment theme to the document
 */
export function applySegmentTheme(segmentId: string, isDarkMode = false): void {
  const theme = SEGMENT_THEMES[segmentId];
  if (!theme) {
    console.warn(`Segment theme "${segmentId}" not found`);
    return;
  }
  
  const colors = isDarkMode && theme.darkColors ? theme.darkColors : theme.colors;
  const root = document.documentElement;
  
  // Apply CSS custom properties
  root.style.setProperty('--color-primary', colors.primary);
  root.style.setProperty('--color-secondary', colors.secondary);
  root.style.setProperty('--color-accent', colors.accent);
  root.style.setProperty('--color-background', colors.background);
  root.style.setProperty('--color-text', colors.text);
  
  if (colors.border) {
    root.style.setProperty('--color-border', colors.border);
  }
  
  if (colors.hover) {
    root.style.setProperty('--color-hover', colors.hover);
  }
  
  if (theme.gradient) {
    root.style.setProperty('--gradient-primary', theme.gradient);
  }
  
  // Store preference
  try {
    localStorage.setItem('segment-theme', segmentId);
  } catch (error) {
    console.error('Failed to save segment theme:', error);
  }
  
  // Dispatch event for other components
  window.dispatchEvent(
    new CustomEvent('segment-theme-change', {
      detail: { segmentId, theme, isDarkMode },
    })
  );
}

/**
 * Load segment theme from localStorage
 */
export function loadSegmentTheme(isDarkMode = false): string | null {
  try {
    const savedSegment = localStorage.getItem('segment-theme');
    if (savedSegment && SEGMENT_THEMES[savedSegment]) {
      applySegmentTheme(savedSegment, isDarkMode);
      return savedSegment;
    }
  } catch (error) {
    console.error('Failed to load segment theme:', error);
  }
  return null;
}

/**
 * Reset to default theme
 */
export function resetSegmentTheme(): void {
  const root = document.documentElement;
  
  // Remove custom properties
  root.style.removeProperty('--color-primary');
  root.style.removeProperty('--color-secondary');
  root.style.removeProperty('--color-accent');
  root.style.removeProperty('--color-background');
  root.style.removeProperty('--color-text');
  root.style.removeProperty('--color-border');
  root.style.removeProperty('--color-hover');
  root.style.removeProperty('--gradient-primary');
  
  // Remove from storage
  try {
    localStorage.removeItem('segment-theme');
  } catch (error) {
    console.error('Failed to remove segment theme:', error);
  }
}

/**
 * Get theme by ID
 */
export function getSegmentTheme(segmentId: string): SegmentTheme | undefined {
  return SEGMENT_THEMES[segmentId];
}

/**
 * Get all available themes
 */
export function getAllSegmentThemes(): SegmentTheme[] {
  return Object.values(SEGMENT_THEMES);
}

/**
 * Type guard for segment theme IDs
 */
export function isValidSegmentId(id: string): id is keyof typeof SEGMENT_THEMES {
  return id in SEGMENT_THEMES;
}
