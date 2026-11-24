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
      <div className="rounded-2xl p-6 space-y-3 animate-pulse bg-[#151B2E] border border-white/[0.08]">
        <div className="h-5 w-40 bg-white/[0.08] rounded" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-4 w-3/4 bg-white/[0.08] rounded" />
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-2xl p-6 bg-[#151B2E] border border-white/[0.08]">
      <div className="flex items-center gap-2 mb-5">
        <div className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center">
          <Star className="w-4 h-4 text-amber-400" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-200">Logros Clave ESG</h3>
          <p className="text-xs text-slate-500">Hitos del período reportado</p>
        </div>
      </div>

      {achievements.length === 0 ? (
        <p className="text-sm text-slate-500">Sin logros registrados aún.</p>
      ) : (
        <ul className="space-y-3">
          {achievements.map((item, i) => (
            <li
              key={i}
              className="flex items-start gap-3 p-3 rounded-xl transition-colors hover:bg-white/[0.04]"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
              <span className="text-sm text-slate-300 leading-relaxed">{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
