import { useState } from 'react';
import { Bell, AlertTriangle, MessageSquare, PhoneCall, ShieldAlert, CheckCircle2, Plus, Trash2, Send } from 'lucide-react';
import confetti from 'canvas-confetti';

interface EscalationStep {
  id: string;
  order: number;
  channel: 'SLACK_WEBHOOK' | 'TEAMS_WEBHOOK' | 'TWILIO_SMS' | 'WHATSAPP_API' | 'PAGERDUTY';
  destination: string;
  delayMinutes: number;
  recipientRole: string;
}

export default function IncidentResponseProtocol() {
  const [criticalThresholdPct, setCriticalThresholdPct] = useState<number>(85); // Trigger at 85% burnout signal
  const [escalationSteps, setEscalationSteps] = useState<EscalationStep[]>([
    {
      id: 'step_1',
      order: 1,
      channel: 'SLACK_WEBHOOK',
      destination: '#rrhh-alertas-emergencia',
      delayMinutes: 0,
      recipientRole: 'Líder de Salud Ocupacional'
    },
    {
      id: 'step_2',
      order: 2,
      channel: 'TEAMS_WEBHOOK',
      destination: 'Canal Medicos de Guardia ICU',
      delayMinutes: 5,
      recipientRole: 'Jefe de Servicio / Director Médico'
    },
    {
      id: 'step_3',
      order: 3,
      channel: 'TWILIO_SMS',
      destination: '+52 55 9988 7766',
      delayMinutes: 15,
      recipientRole: 'VP de Recursos Humanos (On-Call)'
    }
  ]);

  const [testNotificationNotice, setTestNotificationNotice] = useState<string | null>(null);

  const handleAddStep = () => {
    const newStep: EscalationStep = {
      id: `step_${Date.now()}`,
      order: escalationSteps.length + 1,
      channel: 'SLACK_WEBHOOK',
      destination: '#alerta-critica-canal',
      delayMinutes: 10,
      recipientRole: 'Supervisor Turno'
    };
    setEscalationSteps(prev => [...prev, newStep]);
  };

  const handleRemoveStep = (id: string) => {
    setEscalationSteps(prev => prev.filter(s => s.id !== id));
  };

  const handleTriggerTestEmergency = () => {
    setTestNotificationNotice('¡Simulacro de Alerta Crítica Activado! Notificaciones enviadas a Slack, Teams y SMS.');
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setTestNotificationNotice(null), 4000);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="incident-response-protocol">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-2xl text-rose-600">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Protocolo de Respuesta a Incidentes & Árbol de Escalado (Hospitals & HQ)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Configuración de alertas automáticas vía Slack, Teams y SMS cuando la señal de fatiga/burnout supera el umbral crítico.
            </p>
          </div>
        </div>

        <button
          onClick={handleTriggerTestEmergency}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-mono font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Bell className="w-4 h-4 text-rose-200" />
          Probar Simulacro de Emergencia
        </button>
      </div>

      {testNotificationNotice && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-sans text-rose-900 flex items-center gap-2 animate-fadeIn">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-bold">{testNotificationNotice}</span>
        </div>
      )}

      {/* Threshold Selector Slider */}
      <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs font-sans">
        <div className="flex justify-between font-mono font-bold text-slate-800">
          <span>Umbral Crítico de Disparo de Alerta (Burnout Emergency Signal):</span>
          <span className="text-rose-600 font-black text-sm">{criticalThresholdPct}% de Saturación</span>
        </div>
        <input
          type="range"
          min="60"
          max="95"
          step="5"
          value={criticalThresholdPct}
          onChange={(e) => setCriticalThresholdPct(Number(e.target.value))}
          className="w-full accent-rose-600 cursor-pointer"
        />
        <span className="text-[10px] text-slate-500 font-mono block">
          Al superar el {criticalThresholdPct}% de carga en el personal de guardia o departamento, se ejecuta automáticamente la cadena de escalado.
        </span>
      </div>

      {/* Escalation Tree Steps */}
      <div className="space-y-3 font-sans text-xs">
        <div className="flex items-center justify-between">
          <label className="font-mono font-bold text-slate-800 uppercase text-xs">
            Secuencia de Notificación en Cascada:
          </label>
          <button
            onClick={handleAddStep}
            className="text-xs font-mono font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Agregar Nivel de Escalado
          </button>
        </div>

        <div className="space-y-2.5">
          {escalationSteps.map((step, idx) => (
            <div
              key={step.id}
              className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>

                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 font-display">{step.recipientRole}</span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                      T + {step.delayMinutes} min
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono">
                    Canal: {step.channel} ({step.destination})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end md:self-auto">
                <button
                  onClick={() => handleRemoveStep(step.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
