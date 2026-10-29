'use client';

import Image from 'next/image';
import React from 'react';

interface OptimizedThumbnailProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  onClick?: () => void;
}

export function OptimizedThumbnail({
  src,
  alt,
  width,
  height,
  className = '',
  onClick,
}: OptimizedThumbnailProps) {
  return (
    <div
      className={`relative overflow-hidden bg-gray-200 rounded-lg ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
      onClick={onClick}
    >
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        placeholder="blur"
        blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iI2VmZWZlZiIvPjwvc3ZnPg=="
        loading="lazy"
        quality={75}
        className="w-full h-full object-cover"
        onError={(e) => {
          console.error('Failed to load image:', alt, e);
        }}
      />
    </div>
  );
}

export default OptimizedThumbnail;
