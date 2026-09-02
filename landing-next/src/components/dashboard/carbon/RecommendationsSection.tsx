'use client';

/**
 * RecommendationsSection Component
 *
 * Displays carbon reduction recommendations based on user activity.
 * Currently shows placeholder recommendations; AI recommendations engine coming in task 3.6.
 * Task: 3.5 Create carbon dashboard page
 */

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Lightbulb, CheckCircle2, AlertCircle } from 'lucide-react';
import { CarbonStatsResult } from '@/lib/carbon-client';

interface RecommendationsSectionProps {
  stats: CarbonStatsResult | null;
  isLoading: boolean;
}

interface Recommendation {
  id: string;
  title: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  potentialSavings: number; // kg CO₂
  icon: React.ReactNode;
}

export function RecommendationsSection({
  stats,
  isLoading,
}: RecommendationsSectionProps) {
  // Placeholder recommendations - will be replaced with AI-generated ones in task 3.6
  const recommendations: Recommendation[] = [
    {
      id: 'brightness',
      title: 'Enable Auto-Brightness',
      description: 'Let your device automatically adjust screen brightness based on ambient light.',
      difficulty: 'easy',
      potentialSavings: 0.15,
      icon: <Lightbulb className="h-4 w-4 text-yellow-500" />,
    },
    {
      id: 'sleep',
      title: 'Set Screen Sleep Timer',
      description: 'Reduce screen time by setting a 5-minute sleep timer when idle.',
      difficulty: 'easy',
      potentialSavings: 0.22,
      icon: <CheckCircle2 className="h-4 w-4 text-blue-500" />,
    },
    {
      id: 'wifi',
      title: 'Optimize WiFi Usage',
      description: 'Disable WiFi when not needed to reduce power consumption.',
      difficulty: 'medium',
      potentialSavings: 0.08,
      icon: <AlertCircle className="h-4 w-4 text-orange-500" />,
    },
  ];

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'easy':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      case 'hard':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5" />
            Recommendations
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-muted rounded animate-pulse" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="h-5 w-5" />
          Recommendations
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {recommendations.map((rec) => (
            <div
              key={rec.id}
              className="p-4 border rounded-lg hover:border-primary/50 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3">
                <div className="mt-1">{rec.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-medium">{rec.title}</h4>
                    <span
                      className={`text-xs px-2 py-1 rounded-full font-medium ${getDifficultyColor(
                        rec.difficulty
                      )}`}
                    >
                      {rec.difficulty.charAt(0).toUpperCase() + rec.difficulty.slice(1)}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mb-2">{rec.description}</p>
                  <div className="flex items-center gap-1 text-xs text-green-600 font-medium">
                    <span>💚 Potential savings: {rec.potentialSavings} kg CO₂/week</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Info box */}
        <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
          <p className="text-sm text-blue-900 dark:text-blue-100">
            ℹ️ These are placeholder recommendations. Personalized recommendations based on your activity
            patterns will be available in the next update (Task 3.6).
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
