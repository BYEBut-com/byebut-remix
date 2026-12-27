'use client';

import React from 'react';

export interface IDEIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

const baseProps = (size: number, className = '') => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
});

export const FileTextIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
  </svg>
);

export const TerminalIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <polyline points="4 17 10 11 4 5" />
    <line x1="12" y1="19" x2="20" y2="19" />
  </svg>
);

export const FolderIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
  </svg>
);

export const SearchIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);

export const GitBranchIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <line x1="6" x2="6" y1="3" y2="15" />
    <circle cx="18" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M18 9a9 9 0 0 1-9 9" />
  </svg>
);

export const ActivityIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

export const SparklesIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
  </svg>
);

export const CheckCircleIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const AlertCircleIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

export const CloseIcon = ({ size = 16, className = '', ...props }: IDEIconProps) => (
  <svg {...baseProps(size, className)} {...props}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);
