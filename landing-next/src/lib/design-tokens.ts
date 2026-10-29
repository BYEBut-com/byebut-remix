export const DASHBOARD_TOKENS = {
  surfaces: {
    background: 'bg-[#0B0F19]',
    card: 'bg-slate-900/70 backdrop-blur-md border border-slate-800/80 hover:border-slate-700/80',
    cardSubtle: 'bg-slate-800/40 border border-slate-700/50',
    headerGradient: 'linear-gradient(135deg, #0B0F19 0%, #111827 50%, #0F172A 100%)',
  },
  status: {
    healthy: { text: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30' },
    warning: { text: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/30' },
    critical: { text: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/30' },
    neutral: { text: 'text-slate-400', bg: 'bg-slate-800/50', border: 'border-slate-700/50' },
  },
  accents: {
    quantum: 'from-cyan-500 to-blue-600',
    energy: 'from-emerald-500 to-teal-600',
    ai: 'from-purple-500 to-indigo-600',
    carbon: 'from-emerald-600 to-green-700',
  },
} as const;

