/**
 * LoadingSkeleton.tsx
 * Skeleton/placeholder loading state components
 */

import React from 'react';
import { COLORS } from '@/lib/design-system-v2';

export interface LoadingSkeletonProps {
  count?: number;
  className?: string;
}

function Pulse() {
  return (
    <style>{`
      @keyframes skeleton-pulse {
        0%, 100% { opacity: 0.6; }
        50% { opacity: 1; }
      }
      .skeleton-pulse {
        animation: skeleton-pulse 1.5s ease-in-out infinite;
      }
      @media (prefers-reduced-motion: reduce) {
        .skeleton-pulse {
          animation: none;
        }
      }
    `}</style>
  );
}

export function CardSkeleton({ count = 1, className = '' }: LoadingSkeletonProps) {
  return (
    <>
      <Pulse />
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`p-4 rounded-lg mb-4 skeleton-pulse ${className}`}
          style={{
            backgroundColor: COLORS.lightGray,
            height: '120px',
          }}
        />
      ))}
    </>
  );
}

export function TableRowSkeleton({ count = 3, className = '' }: LoadingSkeletonProps) {
  return (
    <>
      <Pulse />
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`flex gap-4 mb-3 skeleton-pulse ${className}`}
          style={{ alignItems: 'center' }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '4px',
              backgroundColor: COLORS.lightGray,
            }}
          />
          <div style={{ flex: 1 }}>
            <div
              style={{
                height: '12px',
                backgroundColor: COLORS.lightGray,
                borderRadius: '4px',
                marginBottom: '8px',
              }}
            />
            <div
              style={{
                height: '12px',
                backgroundColor: COLORS.lightGray,
                borderRadius: '4px',
                width: '70%',
              }}
            />
          </div>
        </div>
      ))}
    </>
  );
}

export function TextSkeleton({ count = 3, className = '' }: LoadingSkeletonProps) {
  return (
    <>
      <Pulse />
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`mb-2 skeleton-pulse ${className}`}
          style={{
            height: idx === 0 ? '20px' : '12px',
            backgroundColor: COLORS.lightGray,
            borderRadius: '4px',
            width: idx === count - 1 ? '80%' : '100%',
          }}
        />
      ))}
    </>
  );
}

export default function LoadingSkeleton({ count = 1 }: LoadingSkeletonProps) {
  return <CardSkeleton count={count} />;
}
