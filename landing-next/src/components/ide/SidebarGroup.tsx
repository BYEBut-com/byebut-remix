'use client';

import { useState } from 'react';

// Local icon components
const ChevronDown = ({ size = 12, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const ChevronRight = ({ size = 12, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
);

interface SidebarGroupProps {
  title: string;
  icon: React.ReactNode;
  color: string;
  children: React.ReactNode;
  defaultExpanded?: boolean;
}

export function SidebarGroup({
  title,
  icon,
  color,
  children,
  defaultExpanded = true,
}: SidebarGroupProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div className="mb-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors hover:bg-slate-800/40 ${expanded ? 'text-white' : 'text-slate-400'}`}
        aria-expanded={expanded}
      >
        <span className={`text-${color}-500`}>{icon}</span>
        <span className="text-xs font-semibold uppercase tracking-wider flex-1 text-left">
          {title}
        </span>
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      {expanded && <div className="ml-2 mt-1 space-y-0.5">{children}</div>}
    </div>
  );
}
