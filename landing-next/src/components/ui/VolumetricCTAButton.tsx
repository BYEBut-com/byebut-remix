'use client';

import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import Link from 'next/link';

interface VolumetricCTAButtonProps {
  href: string;
  children: React.ReactNode;
  pulse?: boolean;
  className?: string;
  variant?: 'emerald' | 'purple' | 'cyan';
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export function VolumetricCTAButton({
  href,
  children,
  pulse = false,
  className = '',
  variant = 'emerald',
  onClick,
}: VolumetricCTAButtonProps) {
  const buttonRef = useRef<HTMLAnchorElement>(null);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setMousePos({ x, y });
  };

  const colorVariants = {
    emerald: {
      border: 'border-emerald-500/50',
      glow: 'rgba(16, 185, 129, 0.4)',
      bg: 'from-emerald-500/20 via-emerald-600/10 to-transparent',
      radial: 'rgba(52, 211, 153, 0.35)',
    },
    purple: {
      border: 'border-purple-500/50',
      glow: 'rgba(168, 85, 247, 0.4)',
      bg: 'from-purple-500/20 via-purple-600/10 to-transparent',
      radial: 'rgba(192, 132, 252, 0.35)',
    },
    cyan: {
      border: 'border-cyan-500/50',
      glow: 'rgba(6, 182, 212, 0.4)',
      bg: 'from-cyan-500/20 via-cyan-600/10 to-transparent',
      radial: 'rgba(103, 232, 249, 0.35)',
    },
  };

  const selected = colorVariants[variant] || colorVariants.emerald;

  return (
    <motion.div
      animate={
        pulse
          ? {
              scale: [1, 1.006, 1],
              boxShadow: [
                `0 0 15px ${selected.glow}`,
                `0 0 20px ${selected.glow}`,
                `0 0 15px ${selected.glow}`,
              ],
            }
          : {}
      }
      transition={{
        duration: 4.5,
        repeat: pulse ? Infinity : 0,
        ease: 'easeInOut',
      }}
      className="inline-block relative rounded-xl"
    >
      <Link
        ref={buttonRef}
        href={href}
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`relative inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-semibold text-white overflow-hidden backdrop-blur-md border ${selected.border} bg-slate-950/70 transition-all duration-300 group shadow-lg ${className}`}
      >
        {/* Dynamic Volumetric Cursor-Follow Lighting */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            opacity: isHovered ? 1 : 0.3,
            background: `radial-gradient(circle 90px at ${mousePos.x}% ${mousePos.y}%, ${selected.radial}, transparent 80%)`,
          }}
        />

        {/* Ambient Gradient Fill */}
        <div
          className={`absolute inset-0 bg-gradient-to-b ${selected.bg} opacity-60 group-hover:opacity-100 transition-opacity duration-300`}
        />

        {/* Subtle Specular Top Reflection */}
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />

        {/* Content */}
        <span className="relative z-10 flex items-center gap-2 drop-shadow-md">{children}</span>
      </Link>
    </motion.div>
  );
}
