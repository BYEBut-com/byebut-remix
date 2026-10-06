/**
 * DashboardTable.tsx
 * Table component with design-system-v2 tokens
 */

import React from 'react';
import { COLORS } from '@/lib/design-system-v2';

export interface DashboardTableProps {
  headers: string[];
  rows: (React.ReactNode | string)[][];
  className?: string;
  striped?: boolean;
}

export default function DashboardTable({
  headers,
  rows,
  className = '',
  striped = true,
}: DashboardTableProps) {
  return (
    <div className={`overflow-x-auto rounded-lg border border-gray-200 ${className}`}>
      <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: COLORS.white }}>
        <thead>
          <tr
            style={{
              backgroundColor: COLORS.lightGray,
              borderBottom: `2px solid ${COLORS.primary}`,
            }}
          >
            {headers.map((header, idx) => (
              <th
                key={idx}
                style={{
                  padding: '12px 16px',
                  textAlign: 'left',
                  color: COLORS.textPrimary,
                  fontSize: '14px',
                  fontWeight: 600,
                }}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              style={{
                backgroundColor:
                  striped && rowIdx % 2 === 1 ? 'rgba(5, 150, 105, 0.02)' : COLORS.white,
                borderBottom: `1px solid #e2e8f0`,
              }}
            >
              {row.map((cell, cellIdx) => (
                <td
                  key={cellIdx}
                  style={{
                    padding: '12px 16px',
                    color: COLORS.textPrimary,
                    fontSize: '14px',
                  }}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
