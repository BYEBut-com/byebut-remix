import { CheckCircle2, Star } from 'lucide-react';

interface KeyAchievementsSectionProps {
  achievements: string[];
  loading?: boolean;
}

export default function KeyAchievementsSection({
  achievements,
  loading,
}: KeyAchievementsSectionProps) {
  if (loading) {
    return (
      <div
        className="rounded-2xl p-6 space-y-3 animate-pulse"
        style={{ background: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.7)' }}
      >
        <div className="h-5 w-40 bg-slate-200 rounded" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-4 w-3/4 bg-slate-200 rounded" />
        ))}
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl p-6"
      style={{
        background: 'rgba(255,255,255,0.85)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.7)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
      }}
    >
      <div className="flex items-center gap-2 mb-5">
        <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center">
          <Star className="w-4 h-4 text-amber-500" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-700">Logros Clave ESG</h3>
          <p className="text-xs text-slate-400">Hitos del período reportado</p>
        </div>
      </div>

      {achievements.length === 0 ? (
        <p className="text-sm text-slate-400">Sin logros registrados aún.</p>
      ) : (
        <ul className="space-y-3">
          {achievements.map((item, i) => (
            <li
              key={i}
              className="flex items-start gap-3 p-3 rounded-xl transition-colors hover:bg-white/[0.04]"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
              <span className="text-sm text-slate-400 leading-relaxed">{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
