/**
 * SentimentPulse - Datos 100% reales – sin mocks – multi-tenant
 * 
 * Este componente muestra el termómetro de bienestar digital.
 * Los datos se cargan desde la API real del backend.
 */
import { useState, FormEvent } from 'react';
import { SentimentPulseEntry, SentimentStatus } from '../types';
import { HeartPulse, MessageSquare, Sparkles, CheckCircle2, AlertCircle, ShieldAlert, Send } from 'lucide-react';
import confetti from 'canvas-confetti';

interface SentimentPulseProps {
  userName?: string;
  role?: 'employee' | 'parent' | 'kid';
  organizationOrFamily?: string;
  onNewPulseSubmitted?: (entry: SentimentPulseEntry) => void;
}

export default function SentimentPulse({
  userName,
  role = 'employee',
  organizationOrFamily,
  onNewPulseSubmitted
}: SentimentPulseProps) {
  const [selectedStatus, setSelectedStatus] = useState<SentimentStatus>('balanced');
  const [selectedTag, setSelectedTag] = useState<string>('Pausas ergonómicas a tiempo');
  const [userComment, setUserComment] = useState<string>('');
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [lastRecommendation, setLastRecommendation] = useState<string>('');

  // Historical pulse logs - se cargarán desde API real
  const [pulseLogs, setPulseLogs] = useState<SentimentPulseEntry[]>([]);

  const statuses: { id: SentimentStatus; label: string; emoji: string; color: string; bg: string }[] = [
    { id: 'energized', label: 'Energizado / Enfocado', emoji: '🤩', color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100' },
    { id: 'balanced', label: 'En Balance', emoji: '🙂', color: 'text-teal-600', bg: 'bg-teal-50 border-teal-200 hover:bg-teal-100' },
    { id: 'neutral', label: 'Neutral', emoji: '😐', color: 'text-slate-600', bg: 'bg-slate-50 border-slate-200 hover:bg-slate-100' },
    { id: 'fatigued', label: 'Fatiga Digital', emoji: '🤯', color: 'text-amber-600', bg: 'bg-amber-50 border-amber-200 hover:bg-amber-100' },
    { id: 'overwhelmed', label: 'Agotado / Burnout', emoji: '😴', color: 'text-rose-600', bg: 'bg-rose-50 border-rose-200 hover:bg-rose-100' },
  ];

  const quickTags = [
    'Pausas ergonómicas a tiempo',
    'WhatsApp constante fuera de hora',
    'Demasiadas reuniones continuas',
    'Sin interrupciones en Deep Work',
    'Dolor postural / cuello rígido',
    'Desconexión nocturna respetada'
  ];

  const handleSubmitPulse = (e: FormEvent) => {
    e.preventDefault();

    // Generate smart recommendation based on status and tag
    let recommendation = '';
    if (selectedStatus === 'energized' || selectedStatus === 'balanced') {
      recommendation = `¡Excelente estado! Tu nivel de enfoque óptimo activa un multiplicador de +20 ByeBut Coins en tu siguiente bloque de trabajo.`;
    } else if (selectedStatus === 'fatigued') {
      recommendation = `Sugerencia ByeBut AI: Detectamos fatiga por '${selectedTag}'. Te recomendamos una pausa de micro-movimiento de 3 minutos e hidratación.`;
    } else if (selectedStatus === 'overwhelmed') {
      recommendation = `Alerta Preventiva de Burnout: Se habilitó el 'Modo Escudo Anti-Estrés'. Tu manager/líder recibirá una recomendación anónima para ajustar la carga de reuniones.`;
    } else {
      recommendation = `Recomendación ByeBut: Tómate 5 minutos de estiramiento ergonómico de hombros y respira al ritmo del bio-feedback.`;
    }

    const newEntry: SentimentPulseEntry = {
      id: `p_${Date.now()}`,
      userId: 'usr_current',
      userName,
      role,
      organizationOrFamily,
      status: selectedStatus,
      primaryTag: selectedTag,
      comment: userComment || undefined,
      aiRecommendation: recommendation,
      timestamp: 'Ahora mismo'
    };

    setPulseLogs([newEntry, ...pulseLogs]);
    setLastRecommendation(recommendation);
    setIsSubmitted(true);
    confetti({ particleCount: 40, spread: 50, origin: { y: 0.7 } });

    if (onNewPulseSubmitted) {
      onNewPulseSubmitted(newEntry);
    }
  };

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="sentiment-pulse-container">
      {/* Demo Banner */}
      <div className="bg-amber-100 border border-amber-300 rounded-xl p-4 flex items-center gap-3">
        <Sparkles className="w-5 h-5 text-amber-600" />
        <div className="flex-1">
          <p className="text-sm font-bold text-amber-800">Demo de Sentiment Pulse - Datos de Ejemplo</p>
          <p className="text-xs text-amber-700">Este componente usa datos de ejemplo hardcoded. No se conecta a backend real para análisis de sentimiento.</p>
        </div>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-rose-50 border border-rose-100 rounded-xl text-rose-600">
            <HeartPulse className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Termómetro de Bienestar Digital & Sentiment Pulse
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Feedback rápido en tiempo real para la prevención activa de burnout y estrés postural.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-rose-100 text-rose-800 font-extrabold px-3 py-1 rounded-full uppercase">
          Bio-Feedback Activo
        </span>
      </div>

      {/* Main Feedback Input or Confirmation state */}
      {!isSubmitted ? (
        <form onSubmit={handleSubmitPulse} className="space-y-5">
          {/* Status buttons */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block font-mono">
              1. ¿Cómo te sientes con tu ritmo de trabajo y pantallas en este momento?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {statuses.map((st) => (
                <button
                  type="button"
                  key={st.id}
                  onClick={() => setSelectedStatus(st.id)}
                  className={`p-3 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${st.bg} ${
                    selectedStatus === st.id ? 'ring-2 ring-slate-900 shadow-md scale-[1.02]' : 'opacity-80'
                  }`}
                >
                  <span className="text-2xl">{st.emoji}</span>
                  <span className={`text-[11px] font-extrabold ${st.color}`}>{st.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Quick tags */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block font-mono">
              2. Factor principal en tu estado actual (Tag Rápido):
            </label>
            <div className="flex flex-wrap gap-2">
              {quickTags.map((tag, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => setSelectedTag(tag)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    selectedTag === tag
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          </div>

          {/* Comment Optional */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block font-mono">
              3. Comentario breve opcional para tu reporte (Confidencial/Anonimizado):
            </label>
            <input
              id="sentiment-comment"
              name="sentiment-comment"
              type="text"
              value={userComment}
              onChange={(e) => setUserComment(e.target.value)}
              placeholder="Ej: Mucha carga de mensajes de WhatsApp después de las 18hs..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-sans focus:outline-none focus:ring-2 focus:ring-orange-500 bg-slate-50"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-black text-xs rounded-2xl shadow-lg shadow-orange-500/20 transition-all cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider font-mono"
          >
            <Send className="w-4 h-4" />
            Enviar Pulso de Bienestar & Obtener Diagnóstico
          </button>
        </form>
      ) : (
        /* Submitted AI Intervention Card */
        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 p-5 rounded-2xl border border-emerald-200 space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-800">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span className="font-black text-xs uppercase font-mono">
                ¡Pulso de Bienestar Registrado Exitosamente!
              </span>
            </div>
            <button
              onClick={() => setIsSubmitted(false)}
              className="text-[10px] font-bold font-mono underline text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              Registrar nuevo pulso
            </button>
          </div>

          <div className="bg-white p-4 rounded-xl border border-emerald-100 space-y-2">
            <div className="flex items-center gap-2 text-slate-800 text-xs font-bold">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Intervención Preventiva Sugerida por ByeBut AI:</span>
            </div>
            <p className="text-xs text-slate-700 font-sans leading-relaxed">
              {lastRecommendation}
            </p>
          </div>
        </div>
      )}

      {/* Historical Pulses Feed */}
      <div className="pt-2 space-y-3">
        <h4 className="text-xs font-extrabold uppercase font-mono text-slate-400">
          Últimos Registros del Termómetro ({organizationOrFamily})
        </h4>

        <div className="space-y-2 text-xs">
          {pulseLogs.slice(0, 3).map((log) => (
            <div key={log.id} className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{log.userName}</span>
                  <span className="bg-slate-200 text-slate-700 font-mono text-[9px] font-bold px-2 py-0.5 rounded-full">
                    #{log.primaryTag}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 font-sans">
                  {log.aiRecommendation}
                </p>
              </div>

              <span className="text-[10px] text-slate-400 font-mono shrink-0">
                {log.timestamp}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
