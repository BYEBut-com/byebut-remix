/**
 * Quality Metrics Service
 * 
 * Calculates quality scores for screen time usage based on:
 * - Productivity ratio (productive vs non-productive apps)
 * - Focus quality (context switches, session length)
 * - Time of day patterns
 * - App diversity
 */

import { supabaseAdmin } from './supabaseClient.js';

export interface QualityScore {
  overall_score: number; // 0-100
  productivity_ratio: number; // 0-1
  focus_score: number; // 0-100
  time_efficiency: number; // 0-100
  app_diversity_score: number; // 0-100
  breakdown: {
    productive_minutes: number;
    non_productive_minutes: number;
    neutral_minutes: number;
    total_minutes: number;
    context_switches: number;
    avg_session_length: number;
  };
  recommendations: string[];
}

export interface AppCategory {
  name: string;
  category: 'productive' | 'non_productive' | 'neutral';
  weight: number; // Impact on quality score
}

// Comprehensive app categorization
const APP_CATEGORIES: Record<string, AppCategory> = {
  // Productive apps
  'vscode': { name: 'VS Code', category: 'productive', weight: 1.0 },
  'visual studio code': { name: 'Visual Studio Code', category: 'productive', weight: 1.0 },
  'intellij idea': { name: 'IntelliJ IDEA', category: 'productive', weight: 1.0 },
  'pycharm': { name: 'PyCharm', category: 'productive', weight: 1.0 },
  'android studio': { name: 'Android Studio', category: 'productive', weight: 1.0 },
  'xcode': { name: 'Xcode', category: 'productive', weight: 1.0 },
  'figma': { name: 'Figma', category: 'productive', weight: 0.9 },
  'sketch': { name: 'Sketch', category: 'productive', weight: 0.9 },
  'adobe photoshop': { name: 'Adobe Photoshop', category: 'productive', weight: 0.8 },
  'adobe illustrator': { name: 'Adobe Illustrator', category: 'productive', weight: 0.8 },
  'microsoft word': { name: 'Microsoft Word', category: 'productive', weight: 0.8 },
  'microsoft excel': { name: 'Microsoft Excel', category: 'productive', weight: 0.8 },
  'microsoft powerpoint': { name: 'Microsoft PowerPoint', category: 'productive', weight: 0.7 },
  'google docs': { name: 'Google Docs', category: 'productive', weight: 0.8 },
  'google sheets': { name: 'Google Sheets', category: 'productive', weight: 0.8 },
  'google slides': { name: 'Google Slides', category: 'productive', weight: 0.7 },
  'notion': { name: 'Notion', category: 'productive', weight: 0.9 },
  'obsidian': { name: 'Obsidian', category: 'productive', weight: 0.9 },
  'evernote': { name: 'Evernote', category: 'productive', weight: 0.8 },
  'zoom': { name: 'Zoom', category: 'productive', weight: 0.7 },
  'microsoft teams': { name: 'Microsoft Teams', category: 'productive', weight: 0.7 },
  'slack': { name: 'Slack', category: 'productive', weight: 0.6 },
  'discord': { name: 'Discord', category: 'productive', weight: 0.5 },
  
  // Non-productive apps
  'instagram': { name: 'Instagram', category: 'non_productive', weight: 1.0 },
  'facebook': { name: 'Facebook', category: 'non_productive', weight: 1.0 },
  'twitter': { name: 'Twitter', category: 'non_productive', weight: 1.0 },
  'x': { name: 'X (Twitter)', category: 'non_productive', weight: 1.0 },
  'tiktok': { name: 'TikTok', category: 'non_productive', weight: 1.0 },
  'snapchat': { name: 'Snapchat', category: 'non_productive', weight: 1.0 },
  'reddit': { name: 'Reddit', category: 'non_productive', weight: 0.9 },
  'youtube': { name: 'YouTube', category: 'non_productive', weight: 0.8 },
  'netflix': { name: 'Netflix', category: 'non_productive', weight: 0.9 },
  'spotify': { name: 'Spotify', category: 'non_productive', weight: 0.7 },
  'twitch': { name: 'Twitch', category: 'non_productive', weight: 0.9 },
  'candy crush': { name: 'Candy Crush', category: 'non_productive', weight: 1.0 },
  'clash royale': { name: 'Clash Royale', category: 'non_productive', weight: 1.0 },
  'fortnite': { name: 'Fortnite', category: 'non_productive', weight: 1.0 },
  'minecraft': { name: 'Minecraft', category: 'non_productive', weight: 0.8 },
  'roblox': { name: 'Roblox', category: 'non_productive', weight: 1.0 },
  'among us': { name: 'Among Us', category: 'non_productive', weight: 1.0 },
  
  // Neutral apps
  'chrome': { name: 'Chrome', category: 'neutral', weight: 0.5 },
  'firefox': { name: 'Firefox', category: 'neutral', weight: 0.5 },
  'safari': { name: 'Safari', category: 'neutral', weight: 0.5 },
  'edge': { name: 'Edge', category: 'neutral', weight: 0.5 },
  'file explorer': { name: 'File Explorer', category: 'neutral', weight: 0.3 },
  'finder': { name: 'Finder', category: 'neutral', weight: 0.3 },
  'settings': { name: 'Settings', category: 'neutral', weight: 0.2 },
  'system preferences': { name: 'System Preferences', category: 'neutral', weight: 0.2 },
  'calculator': { name: 'Calculator', category: 'neutral', weight: 0.3 },
  'calendar': { name: 'Calendar', category: 'neutral', weight: 0.4 },
  'clock': { name: 'Clock', category: 'neutral', weight: 0.2 },
  'weather': { name: 'Weather', category: 'neutral', weight: 0.2 },
  'mail': { name: 'Mail', category: 'neutral', weight: 0.5 },
  'messages': { name: 'Messages', category: 'neutral', weight: 0.4 },
  'photos': { name: 'Photos', category: 'neutral', weight: 0.3 },
};

/**
 * Categorize an app based on its name
 */
function categorizeApp(appName: string): AppCategory {
  const lowerAppName = appName.toLowerCase();
  
  // Direct match
  if (APP_CATEGORIES[lowerAppName]) {
    return APP_CATEGORIES[lowerAppName];
  }
  
  // Partial match
  for (const [key, category] of Object.entries(APP_CATEGORIES)) {
    if (lowerAppName.includes(key)) {
      return category;
    }
  }
  
  // Default to neutral for unknown apps
  return { name: appName, category: 'neutral', weight: 0.5 };
}

/**
 * Calculate quality score for a device over a time period
 */
export async function calculateQualityScore(
  childDeviceId: string,
  startDate: Date,
  endDate: Date
): Promise<QualityScore> {
  // Fetch screen time sessions for the period
  const { data: sessions, error } = await supabaseAdmin
    .from('screen_time_sessions')
    .select('*')
    .eq('child_device_id', childDeviceId)
    .gte('start_time', startDate.toISOString())
    .lte('end_time', endDate.toISOString())
    .order('start_time', { ascending: true });

  if (error || !sessions || sessions.length === 0) {
    return getDefaultQualityScore();
  }

  // Analyze sessions
  let productiveMinutes = 0;
  let nonProductiveMinutes = 0;
  let neutralMinutes = 0;
  let contextSwitches = 0;
  const sessionLengths: number[] = [];
  let previousApp: string | null = null;

  for (const session of sessions) {
    const duration = session.duration_minutes || 0;
    const appName = session.app_name || 'unknown';
    const category = categorizeApp(appName);

    // Categorize time
    switch (category.category) {
      case 'productive':
        productiveMinutes += duration * category.weight;
        break;
      case 'non_productive':
        nonProductiveMinutes += duration * category.weight;
        break;
      case 'neutral':
        neutralMinutes += duration * category.weight;
        break;
    }

    // Track context switches
    if (previousApp && previousApp !== appName) {
      contextSwitches++;
    }
    previousApp = appName;

    // Track session lengths
    sessionLengths.push(duration);
  }

  const totalMinutes = productiveMinutes + nonProductiveMinutes + neutralMinutes;
  const avgSessionLength = sessionLengths.length > 0 
    ? sessionLengths.reduce((a, b) => a + b, 0) / sessionLengths.length 
    : 0;

  // Calculate productivity ratio (0-1)
  const productivityRatio = totalMinutes > 0 
    ? productiveMinutes / totalMinutes 
    : 0.5;

  // Calculate focus score (fewer context switches + longer sessions = better focus)
  const maxExpectedSwitches = Math.max(sessions.length * 0.5, 1); // Expect some switches
  const switchScore = Math.max(0, 1 - (contextSwitches / maxExpectedSwitches));
  const sessionLengthScore = Math.min(1, avgSessionLength / 30); // 30 min sessions = ideal
  const focusScore = (switchScore * 0.6 + sessionLengthScore * 0.4) * 100;

  // Calculate time efficiency (productive hours during peak hours)
  const peakHoursProductive = sessions
    .filter(s => {
      const hour = new Date(s.start_time).getHours();
      return (hour >= 9 && hour <= 17) && categorizeApp(s.app_name || 'unknown').category === 'productive';
    })
    .reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
  
  const timeEfficiency = totalMinutes > 0 
    ? (peakHoursProductive / totalMinutes) * 100 
    : 50;

  // Calculate app diversity (good balance of different app types)
  const uniqueApps = new Set(sessions.map(s => s.app_name)).size;
  const diversityScore = Math.min(100, uniqueApps * 10); // 10+ different apps = max score

  // Calculate overall score
  const overallScore = (
    productivityRatio * 40 + // 40% weight on productivity
    focusScore * 25 + // 25% weight on focus
    timeEfficiency * 20 + // 20% weight on timing
    diversityScore * 0.15 // 15% weight on diversity
  );

  // Generate recommendations
  const recommendations = generateRecommendations({
    productivityRatio,
    focusScore,
    timeEfficiency,
    diversityScore,
    contextSwitches: contextSwitches,
    avgSessionLength: avgSessionLength,
  });

  return {
    overall_score: Math.round(overallScore),
    productivity_ratio: Math.round(productivityRatio * 100) / 100,
    focus_score: Math.round(focusScore),
    time_efficiency: Math.round(timeEfficiency),
    app_diversity_score: Math.round(diversityScore),
    breakdown: {
      productive_minutes: Math.round(productiveMinutes),
      non_productive_minutes: Math.round(nonProductiveMinutes),
      neutral_minutes: Math.round(neutralMinutes),
      total_minutes: Math.round(totalMinutes),
      context_switches: contextSwitches,
      avg_session_length: Math.round(avgSessionLength),
    },
    recommendations,
  };
}

/**
 * Generate personalized recommendations based on metrics
 */
function generateRecommendations(metrics: {
  productivityRatio: number;
  focusScore: number;
  timeEfficiency: number;
  diversityScore: number;
  contextSwitches: number;
  avgSessionLength: number;
}): string[] {
  const recommendations: string[] = [];

  if (metrics.productivityRatio < 0.4) {
    recommendations.push('Try to increase time spent on productive apps like coding tools or document editors.');
  }

  if (metrics.focusScore < 50) {
    recommendations.push('Your focus is fragmented. Try longer work sessions with fewer app switches.');
  }

  if (metrics.contextSwitches > 20) {
    recommendations.push('High context switching detected. Consider using focus mode or app blocking during work hours.');
  }

  if (metrics.avgSessionLength < 10) {
    recommendations.push('Very short sessions detected. Try to extend focus periods to at least 15-20 minutes.');
  }

  if (metrics.timeEfficiency < 40) {
    recommendations.push('Schedule productive tasks during peak hours (9 AM - 5 PM) for better efficiency.');
  }

  if (metrics.diversityScore < 30) {
    recommendations.push('Limited app variety. Explore new educational or creative apps to improve digital wellness.');
  }

  if (recommendations.length === 0) {
    recommendations.push('Great job! Your digital habits show healthy patterns. Keep up the good work!');
  }

  return recommendations;
}

/**
 * Get default quality score when no data is available
 */
function getDefaultQualityScore(): QualityScore {
  return {
    overall_score: 50,
    productivity_ratio: 0.5,
    focus_score: 50,
    time_efficiency: 50,
    app_diversity_score: 50,
    breakdown: {
      productive_minutes: 0,
      non_productive_minutes: 0,
      neutral_minutes: 0,
      total_minutes: 0,
      context_switches: 0,
      avg_session_length: 0,
    },
    recommendations: ['Start using your device to get personalized quality insights.'],
  };
}

/**
 * Get quality score trends over multiple periods
 */
export async function getQualityTrends(
  childDeviceId: string,
  days: number = 7
): Promise<QualityScore[]> {
  const trends: QualityScore[] = [];
  const now = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - i);
    startDate.setHours(0, 0, 0, 0);

    const endDate = new Date(startDate);
    endDate.setHours(23, 59, 59, 999);

    const score = await calculateQualityScore(childDeviceId, startDate, endDate);
    trends.push(score);
  }

  return trends;
}