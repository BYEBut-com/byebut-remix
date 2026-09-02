'use client';

/**
 * CarbonChart Component
 *
 * Displays historical CO₂ savings as a line chart using recharts.
 * Task: 3.5 Create carbon dashboard page
 */

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CarbonStatsResult } from '@/lib/carbon-client';
import { format, parseISO } from 'date-fns';

interface CarbonChartProps {
  stats: CarbonStatsResult | null;
  isLoading: boolean;
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
}

/**
 * Format date for display based on period
 */
function formatChartDate(dateString: string, period: string): string {
  try {
    const date = parseISO(dateString);
    switch (period) {
      case 'daily':
        return format(date, 'HH:mm');
      case 'weekly':
        return format(date, 'EEE');
      case 'monthly':
        return format(date, 'MMM d');
      case 'yearly':
        return format(date, 'MMM');
      default:
        return format(date, 'MMM d');
    }
  } catch {
    return dateString;
  }
}

export function CarbonChart({ stats, isLoading, period }: CarbonChartProps) {
  const dailyData = stats?.daily_data ?? [];

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Historical CO₂ Savings</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="w-full h-80" />
        </CardContent>
      </Card>
    );
  }

  // Format data for chart
  const chartData = dailyData.map((entry) => ({
    date: formatChartDate(entry.date, period),
    fullDate: entry.date,
    co2: Math.round(entry.co2_saved_kg * 1000) / 1000,
  }));

  // If no data, show empty state
  if (chartData.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Historical CO₂ Savings</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-80 text-muted-foreground">
          <p>No data available for this period</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historical CO₂ Savings</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={400}>
          <LineChart
            data={chartData}
            margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis
              dataKey="date"
              className="text-xs"
              tick={{ fill: 'currentColor' }}
            />
            <YAxis
              className="text-xs"
              tick={{ fill: 'currentColor' }}
              label={{ value: 'CO₂ (kg)', angle: -90, position: 'insideLeft' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'hsl(var(--background))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.5rem',
              }}
              formatter={(value: any) => [`${(value as number).toFixed(3)} kg`, 'CO₂ Saved']}
              labelFormatter={(label: any) => `Date: ${label}`}
            />
            <Legend
              wrapperStyle={{
                paddingTop: '1rem',
              }}
            />
            <Line
              type="monotone"
              dataKey="co2"
              stroke="rgb(34, 197, 94)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 6 }}
              name="CO₂ Saved (kg)"
              isAnimationActive={true}
            />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
