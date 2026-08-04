/**
 * FeatureProgression - Visual Progress System
 *
 * Shows users which features are unlocked vs locked
 * with visual indicators and upgrade prompts.
 */

import { Lock, CheckCircle, Sparkles } from 'lucide-react';

interface Feature {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  icon: string;
}

interface FeatureProgressionProps {
  features: Feature[];
  totalFeatures?: number;
  currentLang?: 'es' | 'en' | 'pt';
}

export default function FeatureProgression({ 
  features, 
  totalFeatures = 10,
  currentLang = 'es' 
}: FeatureProgressionProps) {
  const unlockedCount = features.filter(f => f.unlocked).length;
  const progressPercentage = Math.round((unlockedCount / totalFeatures) * 100);

  return (
    <div className="bg-slate-900/60 backdrop-blur-md rounded-2xl border border-slate-800 p-6">
      {/* Progress Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-400" />
            Progreso de Features
          </h3>
          <span className="text-sm font-bold text-teal-400">
            {unlockedCount}/{totalFeatures}
          </span>
        </div>
        
        {/* Progress Bar */}
        <div className="h-3 bg-slate-800 rounded-full overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-500 ease-out"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
        <p className="text-xs text-slate-400 mt-2">
          {progressPercentage}% desbloqueado
        </p>
      </div>

      {/* Features Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {features.map((feature) => (
          <div
            key={feature.id}
            className={`p-4 rounded-xl border transition-all ${
              feature.unlocked
                ? 'bg-teal-500/10 border-teal-500/30'
                : 'bg-slate-800/60 border-slate-700/60 opacity-60'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl ${
                feature.unlocked
                  ? 'bg-teal-500/20'
                  : 'bg-slate-700/50'
              }`}>
                {feature.unlocked ? (
                  <CheckCircle className="w-5 h-5 text-teal-400" />
                ) : (
                  <Lock className="w-5 h-5 text-slate-500" />
                )}
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-lg">{feature.icon}</span>
                  <h4 className={`font-semibold text-sm ${
                    feature.unlocked ? 'text-white' : 'text-slate-400'
                  }`}>
                    {feature.name}
                  </h4>
                </div>
                <p className="text-xs text-slate-400 line-clamp-2">
                  {feature.description}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Upgrade CTA for locked features */}
      {unlockedCount < totalFeatures && (
        <div className="mt-6 p-4 bg-gradient-to-r from-amber-500/10 to-orange-500/10 rounded-xl border border-amber-500/20 text-center">
          <p className="text-sm text-slate-300 mb-3">
            Desbloquea {totalFeatures - unlockedCount} features más registrándote
          </p>
          <button className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-sm rounded-lg hover:from-amber-600 hover:to-orange-600 transition-all">
            Desbloquear Todo
          </button>
        </div>
      )}
    </div>
  );
}
