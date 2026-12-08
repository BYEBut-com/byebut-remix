'use client';

/**
 * WellnessHeroPanel — Panel Hero Premium del Dashboard
 *
 * Panel de bienvenida con:
 * - Saludo dinámico según hora del día
 * - Racha de bienestar con animación de llama  
 * - Anillo de progreso circular animado (SVG)
 * - Frase inspiradora rotativa
 * - Mini-stats contextuales adaptables
 * - Aurora gradient animado de fondo
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Flame, Zap, TrendingUp, Star, Target, Award } from 'lucide-react';
import { useContextTheme, useInspirationalPhrase } from '@/contexts/context-theme';

interface WellnessHeroPanelProps {
  userName?: string;
  streakDays?: number;
  weeklyProgress?: number; // 0-100
  totalPoints?: number;
  completedToday?: number;
  totalHabitsToday?: number;
}

// ── Greeting Logic ─────────────────────────────────────────────────────────────
function getGreeting(name: string): { emoji: string; greeting: string } {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return { emoji: '☀️', greeting: `Buenos días, ${name}` };
  if (hour >= 12 && hour < 18) return { emoji: '🌤️', greeting: `Buenas tardes, ${name}` };
  if (hour >= 18 && hour < 22) return { emoji: '🌆', greeting: `Buenas noches, ${name}` };
  return { emoji: '🌙', greeting: `Hola de nuevo, ${name}` };
}

// ── Animated Ring ──────────────────────────────────────────────────────────────
function ProgressRing({
  progress,
  size = 120,
  strokeWidth = 8,
  color = '#3b82f6',
}: {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progress / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="rotate-[-90deg]">
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={strokeWidth}
        />
        {/* Progress arc */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 1.5, ease: 'easeOut', delay: 0.3 }}
          style={{
            filter: `drop-shadow(0 0 6px ${color}80)`,
          }}
        />
      </svg>
      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.8, type: 'spring' }}
          className="text-2xl font-bold text-white"
        >
          {Math.round(progress)}%
        </motion.span>
        <span className="text-xs text-white/60">semanal</span>
      </div>
    </div>
  );
}

// ── Streak Badge ───────────────────────────────────────────────────────────────
function StreakBadge({ days, label }: { days: number; label: string }) {
  const isHot = days >= 7;
  const isOnFire = days >= 14;

  return (
    <motion.div
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ delay: 0.5, type: 'spring', stiffness: 300 }}
      className="flex flex-col items-center gap-1"
    >
      <div className="relative">
        <motion.div
          animate={
            isHot
              ? {
                  scale: [1, 1.15, 1],
                  rotate: [-2, 2, -2],
                }
              : {}
          }
          transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
        >
          <Flame
            className={`w-8 h-8 ${
              isOnFire ? 'text-orange-400' : isHot ? 'text-amber-400' : 'text-slate-500'
            }`}
            style={
              isHot
                ? { filter: `drop-shadow(0 0 8px ${isOnFire ? '#fb923c' : '#fbbf24'}80)` }
                : undefined
            }
          />
        </motion.div>
      </div>
      <motion.span
        key={days}
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="text-2xl font-bold text-white"
      >
        {days}
      </motion.span>
      <span className="text-xs text-white/60 text-center">{label}</span>
    </motion.div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function WellnessHeroPanel({
  userName = 'Usuario',
  streakDays = 0,
  weeklyProgress = 0,
  totalPoints = 0,
  completedToday = 0,
  totalHabitsToday = 0,
}: WellnessHeroPanelProps) {
  const { config } = useContextTheme();
  const { greeting, emoji } = getGreeting(userName);
  const phrase = useInspirationalPhrase(config);
  const { palette } = config.option;
  const term = config.terminology;

  const [currentPhrase, setCurrentPhrase] = useState(phrase);
  const [phraseKey, setPhraseKey] = useState(0);

  // Rotate phrase every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      const phrases = config.inspirationalPhrases;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      const next = phrases[Math.floor(Math.random() * phrases.length)];
      setCurrentPhrase(next);
      setPhraseKey((k) => k + 1);
    }, 30000);
    return () => clearInterval(interval);
  }, [config.inspirationalPhrases]);

  const miniStats = [
    {
      icon: Zap,
      value: totalPoints.toLocaleString(),
      label: term.pointsLabel,
      color: palette.primary,
    },
    {
      icon: Target,
      value: `${completedToday}/${totalHabitsToday}`,
      label: 'hábitos hoy',
      color: '#10B981',
    },
    {
      icon: TrendingUp,
      value: `+${Math.round(weeklyProgress)}%`,
      label: 'vs semana pasada',
      color: '#8B5CF6',
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="relative overflow-hidden rounded-3xl p-6 md:p-8"
      style={{
        background: `linear-gradient(135deg, ${palette.gradientFrom}ee, ${palette.gradientTo}ee)`,
        minHeight: 200,
      }}
    >
      {/* Aurora animated background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          className="absolute -top-20 -left-20 w-80 h-80 rounded-full opacity-20"
          style={{
            background: `radial-gradient(circle, ${palette.primaryLight}, transparent 70%)`,
          }}
          animate={{ x: [0, 30, 0], y: [0, -20, 0], scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 8, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute -bottom-10 -right-10 w-60 h-60 rounded-full opacity-15"
          style={{ background: `radial-gradient(circle, ${palette.accent}, transparent 70%)` }}
          animate={{ x: [0, -20, 0], y: [0, 15, 0], scale: [1, 1.05, 1] }}
          transition={{ repeat: Infinity, duration: 10, ease: 'easeInOut', delay: 2 }}
        />
        {/* Shimmer overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(45deg, transparent 30%, rgba(255,255,255,0.04) 50%, transparent 70%)',
            backgroundSize: '200% 200%',
            animation: 'shimmer 6s ease-in-out infinite',
          }}
        />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center gap-6">
        {/* Left: greeting + phrase */}
        <div className="flex-1">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="flex items-center gap-2 mb-1"
          >
            <span className="text-2xl">{emoji}</span>
            <h2 className="text-xl md:text-2xl font-bold text-white">{greeting}</h2>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35 }}
            className="text-white/60 text-sm mb-3"
          >
            {term.greetingContext}
          </motion.p>

          {/* Inspirational phrase */}
          <div className="relative h-8 overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.p
                key={phraseKey}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.5 }}
                className="text-white/80 text-sm italic font-medium absolute inset-0 flex items-center"
              >
                ✦ {currentPhrase}
              </motion.p>
            </AnimatePresence>
          </div>

          {/* Mini stats row */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="flex items-center gap-4 mt-5"
          >
            {miniStats.map((stat, i) => {
              const Icon = stat.icon;
              return (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.6 + i * 0.1, type: 'spring' }}
                  className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-xl px-3 py-2"
                >
                  <Icon className="w-3.5 h-3.5" style={{ color: stat.color }} />
                  <div>
                    <p className="text-white font-bold text-sm leading-none">{stat.value}</p>
                    <p className="text-white/55 text-xs mt-0.5">{stat.label}</p>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>

        {/* Right: Progress ring + streak */}
        <div className="flex items-center gap-6 shrink-0">
          <div className="flex flex-col items-center gap-2">
            <ProgressRing
              progress={weeklyProgress}
              size={110}
              strokeWidth={8}
              color={palette.primaryLight}
            />
            <span className="text-xs text-white/50">{term.progressLabel}</span>
          </div>

          <div className="h-20 w-px bg-white/20" />

          <StreakBadge days={streakDays} label={term.streakLabel} />
        </div>
      </div>

      {/* Context badge */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.9 }}
        className="absolute top-4 right-4 md:top-6 md:right-6"
      >
        <div
          className="px-3 py-1 rounded-full text-xs font-semibold text-white flex items-center gap-1.5"
          style={{ background: 'rgba(255,255,255,0.15)', backdropFilter: 'blur(8px)' }}
        >
          <span>{config.option.icon}</span>
          <span>{config.option.label}</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
