'use client';

/**
 * ActivityBreakdown Component
 *
 * Displays CO₂ savings breakdown by activity type using a pie chart.
 * Task: 3.5 Create carbon dashboard page
 */

import {
  PieChart,
  Pie,
  Cell,
  Legend,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CarbonStatsResult, getActivityTypeLabel, formatCO2 } from '@/lib/carbon-client';

interface ActivityBreakdownProps {
  stats: CarbonStatsResult | null;
  isLoading: boolean;
}

// Color palette for pie chart
const COLORS = [
  '#22c55e', // green-500
  '#3b82f6', // blue-500
  '#f59e0b', // amber-500
  '#ef4444', // red-500
  '#8b5cf6', // violet-500
  '#ec4899', // pink-500
];

export function ActivityBreakdown({ stats, isLoading }: ActivityBreakdownProps) {
  const activityBreakdown = stats?.activity_breakdown ?? {};

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Activity Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="w-full h-80" />
        </CardContent>
      </Card>
    );
  }

  // Convert breakdown to chart data
  const chartData = Object.entries(activityBreakdown)
    .map(([activity, co2]) => ({
      name: getActivityTypeLabel(activity),
      value: Math.round(co2 * 1000) / 1000,
      activity,
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  // If no data, show empty state
  if (chartData.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Activity Breakdown</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-80 text-muted-foreground">
          <p>No activity data available</p>
        </CardContent>
      </Card>
    );
  }

  // Calculate total for percentages
  const total = chartData.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity Breakdown</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <ResponsiveContainer width="100%" height={350}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ name, value }) => `${name}: ${formatCO2(value)}`}
              outerRadius={100}
              fill="#8884d8"
              dataKey="value"
              isAnimationActive={true}
            >
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: any) => formatCO2(value as number)}
              contentStyle={{
                backgroundColor: 'hsl(var(--background))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.5rem',
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Activity Legend with percentages */}
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Activities</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {chartData.map((item, index) => (
              <div key={item.activity} className="flex items-center gap-2 text-sm">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                />
                <span className="flex-1 truncate">{item.name}</span>
                <span className="font-medium whitespace-nowrap">
                  {((item.value / total) * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
