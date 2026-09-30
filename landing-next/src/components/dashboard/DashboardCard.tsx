/**
 * DashboardCard.tsx
 * Reusable stats/metric card component using design-system-v2 tokens
 */

import React from 'react';
import { COLORS, MOTION } from '@/lib/design-system-v2';

export interface DashboardCardProps {
  title: string;
  value: string | number;
  description?: string;
  variant?: 'primary' | 'accent' | 'cta' | 'luxury' | 'neutral';
  icon?: React.ReactNode;
  onClick?: () => void;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  className?: string;
}

export default function DashboardCard({
  title,
  value,
  description,
  variant = 'primary',
  icon,
  onClick,
  trend,
  trendValue,
  className = '',
}: DashboardCardProps) {
  const variantColorMap: Record<string, string> = {
    primary: COLORS.primary,
    accent: COLORS.accent,
    cta: COLORS.cta,
    luxury: COLORS.luxury,
    neutral: COLORS.lightGray,
  };

  const borderColor = variantColorMap[variant] || COLORS.primary;
  const trendColor =
    trend === 'up' ? '#10b981' : trend === 'down' ? '#ef4444' : COLORS.textSecondary;

  return (
    <div
      onClick={onClick}
      className={`p-4 rounded-lg border-2 transition-all duration-300 ${onClick ? 'cursor-pointer hover:shadow-lg' : ''} ${className}`}
      style={{
        borderColor,
        backgroundColor: COLORS.white,
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
      }}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <p style={{ color: COLORS.textSecondary, fontSize: '14px' }}>
            {title}
          </p>
        </div>
        {icon && <div className="ml-2 flex-shrink-0">{icon}</div>}
      </div>

      <div className="flex items-baseline gap-2 mb-2">
        <p style={{ color: COLORS.textPrimary, fontSize: '28px', fontWeight: 'bold' }}>
          {value}
        </p>
        {trendValue && (
          <p style={{ color: trendColor, fontSize: '12px' }}>
            {trend === 'up' ? '↑' : trend === 'down' ? '↓' : ''} {trendValue}
          </p>
        )}
      </div>

      {description && (
        <p style={{ color: COLORS.textSecondary, fontSize: '12px' }}>
          {description}
        </p>
      )}
    </div>
  );
}