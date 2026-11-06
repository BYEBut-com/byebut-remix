'use client';

import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

interface DisruptiveStatCardProps {
  icon: LucideIcon;
  title: string;
  value: string;
  description: string;
  trend: string;
  color?: 'emerald' | 'purple' | 'blue' | 'amber' | 'rose';
  delay?: number;
}

const colorStyles = {
  emerald: {
    bg: 'from-emerald-500/10 to-emerald-500/5',
    border: 'border-emerald-500/20',
    icon: 'text-emerald-500',
    glow: 'shadow-emerald-500/20',
  },
  purple: {
    bg: 'from-purple-500/10 to-purple-500/5',
    border: 'border-purple-500/20',
    icon: 'text-purple-500',
    glow: 'shadow-purple-500/20',
  },
  blue: {
    bg: 'from-blue-500/10 to-blue-500/5',
    border: 'border-blue-500/20',
    icon: 'text-blue-500',
    glow: 'shadow-blue-500/20',
  },
  amber: {
    bg: 'from-amber-500/10 to-amber-500/5',
    border: 'border-amber-500/20',
    icon: 'text-amber-500',
    glow: 'shadow-amber-500/20',
  },
  rose: {
    bg: 'from-rose-500/10 to-rose-500/5',
    border: 'border-rose-500/20',
    icon: 'text-rose-500',
    glow: 'shadow-rose-500/20',
  },
};

export function DisruptiveStatCard({
  icon: Icon,
  title,
  value,
  description,
  trend,
  color = 'emerald',
  delay = 0,
}: DisruptiveStatCardProps) {
  const styles = colorStyles[color];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      whileHover={{ scale: 1.02, y: -4 }}
      className={`relative group overflow-hidden rounded-2xl bg-gradient-to-br ${styles.bg} border ${styles.border} backdrop-blur-sm p-6 shadow-lg ${styles.glow} hover:shadow-xl transition-all duration-300`}
    >
      {/* Ambient glow effect */}
      <div
        className={`absolute -top-10 -right-10 w-32 h-32 rounded-full bg-gradient-to-br ${styles.bg} blur-3xl opacity-50 group-hover:opacity-75 transition-opacity duration-500`}
      />

      <div className="relative z-10">
        <div className="flex items-start justify-between mb-4">
          <div className={`p-3 rounded-xl bg-gradient-to-br ${styles.bg} ${styles.border} border`}>
            <Icon className={`h-6 w-6 ${styles.icon}`} />
          </div>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: delay + 0.2, type: 'spring' }}
            className="text-xs font-semibold px-2 py-1 rounded-full bg-white/10 text-white/80 backdrop-blur-sm"
          >
            LIVE
          </motion.div>
        </div>

        <h3 className="text-sm font-semibold text-slate-600 mb-1">{title}</h3>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: delay + 0.3 }}
          className="text-3xl font-bold text-slate-900 mb-1"
        >
          {value}
        </motion.p>

        <p className="text-xs text-slate-500 mb-2">{description}</p>

        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: delay + 0.4 }}
          className={`text-xs font-medium ${styles.icon}`}
        >
          {trend}
        </motion.div>
      </div>

      {/* Hover effect overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
    </motion.div>
  );
}
