import { CheckCircle2 } from 'lucide-react';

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
      <div className="space-y-2 animate-pulse">
        <div className="h-5 w-40 bg-gray-200 rounded" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-4 w-3/4 bg-gray-200 rounded" />
        ))}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">Logros clave</h3>
      {achievements.length === 0 ? (
        <p className="text-sm text-gray-400">Sin logros registrados aún.</p>
      ) : (
        <ul className="space-y-2">
          {achievements.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
