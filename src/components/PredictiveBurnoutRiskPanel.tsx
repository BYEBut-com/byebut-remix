import { useState } from 'react';
import { AlertTriangle, ShieldAlert, Sparkles, TrendingUp, HeartPulse, Clock, ArrowRight, CheckCircle2, UserX, MessageSquare } from 'lucide-react';
import { EnterpriseBrandClient } from '../types';
import confetti from 'canvas-confetti';

interface PredictiveBurnoutRiskPanelProps {
  selectedClient: EnterpriseBrandClient;
}

interface DepartmentBurnoutRisk {
  department: string;
  totalSeats: number;
  riskScorePercentage: number;
  riskLevel: 'critical' | 'moderate' | 'low';
  topBurnoutDriver: string;
  lateNightMessagingRatio: string;
  skippedErgonomicBreaksRatio: string;
  aiSuggestedAction: string;
}

export default function PredictiveBurnoutRiskPanel({ selectedClient }: PredictiveBurnoutRiskPanelProps) {
  const [selectedDeptIndex, setSelectedDeptIndex] = useState<number>(0);
  const [actionAppliedStatus, setActionAppliedStatus] = useState<string | null>(null);

  // Departmental breakdown logic for predictive burnout risk
  const departmentRisks: DepartmentBurnoutRisk[] = [
    {
      department: 'Operaciones & Soporte Noche',
      totalSeats: Math.round(selectedClient.totalEmployees * 0.28),
      riskScorePercentage: 28,
      riskLevel: 'critical',
      topBurnoutDriver: 'WhatsApp & Guardias fuera de horario (20:00 - 02:00)',
      lateNightMessagingRatio: '42% de mensajes nocturnos',
      skippedErgonomicBreaksRatio: '65% de pausas posturales omitidas',
      aiSuggestedAction: 'Activar Curfew de Desconexión Nocturna estricto de 20:00 a 08:00hs y reasignar guardias en turnos rotativos.'
    },
    {
      department: 'Ventas & Marketing LATAM',
      totalSeats: Math.round(selectedClient.totalEmployees * 0.32),
      riskScorePercentage: 22,
      riskLevel: 'moderate',
      topBurnoutDriver: 'Sobrecarga de reuniones back-to-back (Promedio 6.2h en Meet/Zoom)',
      lateNightMessagingRatio: '24% de mensajes nocturnos',
      skippedErgonomicBreaksRatio: '48% de pausas posturales omitidas',
      aiSuggestedAction: 'Implementar el protocolo "Viernes de Tarde Sin Reuniones" y bloques obligatorios de 10 min entre llamadas.'
    },
    {
      department: 'Ingeniería & IT Systems',
      totalSeats: Math.round(selectedClient.totalEmployees * 0.25),
      riskScorePercentage: 12,
      riskLevel: 'low',
      topBurnoutDriver: 'Sesiones extensas de código sin pausas de estiramiento de muñeca',
      lateNightMessagingRatio: '12% de mensajes nocturnos',
      skippedErgonomicBreaksRatio: '20% de pausas posturales omitidas',
      aiSuggestedAction: 'Programar recordatorios ergonómicos flotantes con bio-feedback de estiramiento de columna cada 50 minutos.'
    },
    {
      department: 'Recursos Humanos & Administración',
      totalSeats: Math.round(selectedClient.totalEmployees * 0.15),
      riskScorePercentage: 9,
      riskLevel: 'low',
      topBurnoutDriver: 'Procesamiento continuo de solicitudes de vacaciones y consultas',
      lateNightMessagingRatio: '8% de mensajes nocturnos',
      skippedErgonomicBreaksRatio: '15% de pausas posturales omitidas',
      aiSuggestedAction: 'Mantener hábitos actuales y recompensar con +100 ByeBut Coins por mantener 0 mensajes los fines de semana.'
    }
  ];

  const currentDept = departmentRisks[selectedDeptIndex];

  const handleApplyAiProtocol = () => {
    setActionAppliedStatus(
      `¡Protocolo Preventivo de Desconexión desplegado para ${currentDept.department}! Se notificó a los managers y se activó el filtro anti-estrés.`
    );
    confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } });
    setTimeout(() => setActionAppliedStatus(null), 4000);
  };

  const [lateNightThreshold, setLateNightThreshold] = useState<number>(20);
  const [skippedBreaksThreshold, setSkippedBreaksThreshold] = useState<number>(40);
  const [signalAlertSent, setSignalAlertSent] = useState<string | null>(null);

  // Check if current department breaches threshold
  const currentLateNightPct = parseInt(currentDept.lateNightMessagingRatio);
  const isLateNightBreached = currentLateNightPct >= lateNightThreshold;

  const currentSkippedPct = parseInt(currentDept.skippedErgonomicBreaksRatio);
  const isSkippedBreaksBreached = currentSkippedPct >= skippedBreaksThreshold;

  const isAnySignalTriggered = isLateNightBreached || isSkippedBreaksBreached;

  const handleDispatchManagerAlert = () => {
    setSignalAlertSent(
      `¡Notificación de Alerta de Burnout enviada por Slack/Email a los líderes de ${currentDept.department}! Recomendación: ${currentDept.aiSuggestedAction}`
    );
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setSignalAlertSent(null), 4000);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="predictive-burnout-risk-panel">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-2xl text-rose-600">
            <ShieldAlert className="w-5 h-5 animate-bounce" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">
                Panel de Riesgo Predictivo & Sistema de Señales de Alerta de Burnout
              </h3>
              <span className="text-[10px] font-mono font-extrabold bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full uppercase">
                Predictive AI Engine
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Detección temprana de fatiga digital, sobrecarga de reuniones y desacoplamiento de desconexión nocturna.
            </p>
          </div>
        </div>

        <div className="bg-slate-900 text-white p-3 rounded-2xl border border-slate-800 text-right shrink-0">
          <span className="text-[9px] font-mono font-bold text-slate-400 block uppercase">
            Riesgo Promedio Organización
          </span>
          <span className="text-lg font-black font-mono text-emerald-400">
            {100 - selectedClient.complianceIndex}% (Zona Controlada)
          </span>
        </div>
      </div>

      {/* Applied notification */}
      {actionAppliedStatus && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-sans text-emerald-900 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-bold">{actionAppliedStatus}</span>
        </div>
      )}

      {signalAlertSent && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-sans text-rose-950 flex items-center gap-2 animate-fadeIn">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <span className="font-bold">{signalAlertSent}</span>
        </div>
      )}

      {/* Department Selectors & Detailed Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left 5 Cols: Department Risk Roster */}
        <div className="lg:col-span-5 space-y-2">
          <label className="text-xs font-mono font-bold text-slate-500 uppercase block mb-1">
            Seleccionar Departamento:
          </label>
          {departmentRisks.map((d, idx) => (
            <button
              key={idx}
              onClick={() => setSelectedDeptIndex(idx)}
              className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                selectedDeptIndex === idx
                  ? 'bg-slate-900 text-white border-slate-900 shadow-md scale-[1.01]'
                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800'
              }`}
            >
              <div className="space-y-0.5">
                <span className="font-bold text-xs block font-display">{d.department}</span>
                <span className={`text-[10px] font-mono ${selectedDeptIndex === idx ? 'text-slate-300' : 'text-slate-500'}`}>
                  {d.totalSeats} colaboradores
                </span>
              </div>

              <div className="text-right shrink-0">
                <span className={`text-xs font-black font-mono px-2.5 py-1 rounded-full ${
                  d.riskLevel === 'critical'
                    ? 'bg-rose-500 text-white'
                    : d.riskLevel === 'moderate'
                    ? 'bg-amber-500 text-white'
                    : 'bg-emerald-500 text-white'
                }`}>
                  {d.riskScorePercentage}% Riesgo
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Right 7 Cols: Detailed Predictive Analysis & AI Protocol */}
        <div className="lg:col-span-7 bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h4 className="text-sm font-black font-display text-slate-900">
                  Diagnóstico Predictivo: {currentDept.department}
                </h4>
                <p className="text-[11px] text-slate-500 font-sans">
                  Monitoreo de señales tempranas acumuladas en los últimos 30 días.
                </p>
              </div>

              <span className={`text-[10px] font-mono font-extrabold uppercase px-3 py-1 rounded-full ${
                currentDept.riskLevel === 'critical'
                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                  : currentDept.riskLevel === 'moderate'
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
              }`}>
                Nivel: {currentDept.riskLevel}
              </span>
            </div>

            {/* Drivers metrics */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] font-mono text-slate-400 uppercase font-bold block">
                  Mensajes Nocturnos
                </span>
                <span className="text-sm font-black text-rose-600 font-mono">
                  {currentDept.lateNightMessagingRatio}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] font-mono text-slate-400 uppercase font-bold block">
                  Pausas Posturales Omitidas
                </span>
                <span className="text-sm font-black text-amber-600 font-mono">
                  {currentDept.skippedErgonomicBreaksRatio}
                </span>
              </div>
            </div>

            <div className="bg-amber-50/80 p-3.5 rounded-xl border border-amber-200 text-xs text-amber-950 space-y-1">
              <span className="font-mono font-extrabold uppercase text-[10px] text-amber-800 block">
                Factor Principal Detectado (Burnout Driver):
              </span>
              <p className="font-sans font-medium text-slate-800">
                {currentDept.topBurnoutDriver}
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-900 font-bold">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Recomendación del Motor ByeBut AI:</span>
              </div>
              <p className="text-slate-600 font-sans leading-relaxed">
                {currentDept.aiSuggestedAction}
              </p>
            </div>
          </div>

          <button
            onClick={handleApplyAiProtocol}
            className="w-full py-3 bg-slate-900 hover:bg-slate-950 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider font-mono"
          >
            <Sparkles className="w-4 h-4 text-orange-400" />
            Desplegar Protocolo Preventivo AI
          </button>
        </div>
      </div>

      {/* BURNOUT SIGNAL NOTIFICATION SYSTEM & ALERT THRESHOLDS */}
      <div className="p-6 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            <div>
              <h4 className="text-sm font-black font-display text-white">
                Sistema de Señales de Alerta Temprana & Umbrales de Disparo
              </h4>
              <p className="text-xs text-slate-400 font-sans">
                Ajuste los umbrales de tolerancia de la organización para notificar proactivamente a los directores de área.
              </p>
            </div>
          </div>

          <span className={`text-[10px] font-mono font-bold px-3 py-1 rounded-full uppercase ${
            isAnySignalTriggered ? 'bg-rose-500 text-white animate-pulse' : 'bg-emerald-500 text-white'
          }`}>
            {isAnySignalTriggered ? '⚡ ALERTA ACTIVADA' : '✅ NIVELES NORMALES'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-sans">
          {/* Slider 1: Late Night threshold */}
          <div className="space-y-2 bg-slate-950 p-4 rounded-xl border border-slate-800">
            <div className="flex items-center justify-between font-mono">
              <span className="text-slate-300 font-bold">Umbral Mensajes Nocturnos:</span>
              <span className="text-amber-400 font-black">{lateNightThreshold}%</span>
            </div>
            <input
              type="range"
              min="10"
              max="60"
              step="5"
              value={lateNightThreshold}
              onChange={(e) => setLateNightThreshold(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>Actual Dept: {currentDept.lateNightMessagingRatio}</span>
              <span className={isLateNightBreached ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                {isLateNightBreached ? 'Supera Umbral!' : 'Dentro de Rango'}
              </span>
            </div>
          </div>

          {/* Slider 2: Skipped Breaks threshold */}
          <div className="space-y-2 bg-slate-950 p-4 rounded-xl border border-slate-800">
            <div className="flex items-center justify-between font-mono">
              <span className="text-slate-300 font-bold">Umbral Pausas Posturales Omitidas:</span>
              <span className="text-amber-400 font-black">{skippedBreaksThreshold}%</span>
            </div>
            <input
              type="range"
              min="15"
              max="80"
              step="5"
              value={skippedBreaksThreshold}
              onChange={(e) => setSkippedBreaksThreshold(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>Actual Dept: {currentDept.skippedErgonomicBreaksRatio}</span>
              <span className={isSkippedBreaksBreached ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                {isSkippedBreaksBreached ? 'Supera Umbral!' : 'Dentro de Rango'}
              </span>
            </div>
          </div>
        </div>

        {/* Action Button to Alert Managers */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <span className="text-xs text-slate-300 font-sans">
            Recomendación del motor AI: {currentDept.aiSuggestedAction}
          </span>

          <button
            onClick={handleDispatchManagerAlert}
            className="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-mono font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 uppercase"
          >
            <AlertTriangle className="w-4 h-4 text-amber-300" />
            Notificar a Managers ({currentDept.department})
          </button>
        </div>
      </div>
    </div>
  );
}
