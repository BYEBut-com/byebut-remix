'use client';

import React, { useState } from 'react';

interface TooltipProps {
  content: string;
  children: React.ReactNode;
}

export const Tooltip: React.FC<TooltipProps> = ({ content, children }) => {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div 
      className="relative flex items-center justify-center"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
    >
      {children}
      {isVisible && (
        <div className="absolute bottom-full mb-2 px-3 py-1.5 text-xs font-medium text-white bg-zinc-800 border border-zinc-700 rounded-md shadow-xl whitespace-nowrap z-50 animate-in fade-in zoom-in-95 duration-200">
          {content}
          <div className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-2 h-2 bg-zinc-800 border-r border-b border-zinc-700 transform rotate-45"></div>
        </div>
      )}
    </div>
  );
};
