'use client';

/**
 * DeviceBreakdown Component
 *
 * Displays CO₂ savings breakdown by device in a card format.
 * Task: 3.5 Create carbon dashboard page
 */

import { CarbonStatsResult, formatCO2 } from '@/lib/carbon-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Smartphone, Tablet, Monitor, Tv, Gamepad2 } from 'lucide-react';

interface DeviceBreakdownProps {
  stats: CarbonStatsResult | null;
  isLoading: boolean;
}

/**
 * Get icon for device type
 */
function getDeviceIcon(deviceName: string) {
  const name = deviceName.toLowerCase();
  if (name.includes('tablet')) return <Tablet className="h-4 w-4 text-blue-500" />;
  if (name.includes('phone') || name.includes('mobile'))
    return <Smartphone className="h-4 w-4 text-green-500" />;
  if (name.includes('tv') || name.includes('television'))
    return <Tv className="h-4 w-4 text-purple-500" />;
  if (name.includes('game') || name.includes('console'))
    return <Gamepad2 className="h-4 w-4 text-orange-500" />;
  return <Monitor className="h-4 w-4 text-gray-500" />;
}

export function DeviceBreakdown({ stats, isLoading }: DeviceBreakdownProps) {
  const devices = (stats?.device_breakdown ?? [])
    .sort((a, b) => b.co2_saved_kg - a.co2_saved_kg)
    .slice(0, 10); // Limit to top 10

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Device Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // If no data, show empty state
  if (devices.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Device Breakdown</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-40 text-muted-foreground">
          <p>No device data available</p>
        </CardContent>
      </Card>
    );
  }

  // Calculate total for percentages
  const total = devices.reduce((sum, device) => sum + device.co2_saved_kg, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Device Breakdown</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {devices.map((device) => {
            const percentage = ((device.co2_saved_kg / total) * 100).toFixed(1);
            return (
              <div
                key={device.device_id}
                className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {getDeviceIcon(device.device_name)}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{device.device_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatCO2(device.co2_saved_kg)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 ml-4">
                  <div className="w-24 bg-muted rounded-full h-2">
                    <div
                      className="bg-green-500 h-2 rounded-full"
                      style={{ width: `${Math.min(100, Number(percentage))}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium w-10 text-right">{percentage}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
