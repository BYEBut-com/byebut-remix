'use client';

import { useEffect, useRef, useState } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import {
  formatAnalysisResult,
  recordWorkflowRun,
  requestWorkflowAnalysis,
  type WorkflowRunRecord,
} from './workflowAnalytics';
import type { SidebarMode } from './SemanticSidebar';

interface VoiceCommand {
  id: string;
  phrase: string;
  description: string;
  panel?: SidebarMode;
  analysis?: string;
}

const VOICE_COMMANDS: VoiceCommand[] = [
  {
    id: 'open-workflows',
    phrase: 'abrir workflows',
    description: 'Muestra el panel de workflows.',
    panel: 'workflows',
  },
  {
    id: 'open-metrics',
    phrase: 'mostrar métricas',
    description: 'Muestra métricas observadas del orquestador.',
    panel: 'metrics',
  },
  {
    id: 'open-search',
    phrase: 'buscar archivos',
    description: 'Muestra la búsqueda de archivos del IDE.',
    panel: 'search',
  },
  {
    id: 'analyze-example',
    phrase: 'analizar workflow de ejemplo',
    description: 'Solicita sugerencias generales a WorkflowAgent, sin modificar archivos.',
    analysis:
      'Workflow de ejemplo: definir alcance, proponer una implementación y verificarla con pruebas. Solicitar sugerencias generales, sin analizar ni modificar código del repositorio.',
  },
];

interface SpeechRecognitionWindow extends Window {
  webkitSpeechRecognition?: typeof window.SpeechRecognition;
}

export function matchVoiceCommand(
  transcript: string,
  allowWorkflowAnalysis = true
): VoiceCommand | null {
  const normalized = transcript
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();
  const wakePhrase = 'hola byebut';
  if (!normalized.startsWith(wakePhrase)) return null;

  const commandText = normalized
    .slice(wakePhrase.length)
    .replace(/^[,.:;\s]+/, '')
    .trim();
  return (
    VOICE_COMMANDS.find((command) => {
      if (command.analysis && !allowWorkflowAnalysis) return false;
      const normalizedPhrase = command.phrase
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('es');
      return commandText === normalizedPhrase;
    }) ?? null
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

export function VoiceCommandRegistry({
  onPanelSelect,
}: {
  onPanelSelect: (panel: SidebarMode) => void;
}) {
  const featureEnabled = isFeatureEnabled('VOICE_COMMANDS_INTEGRATION');
  const workflowTriggersEnabled = isFeatureEnabled('VOICE_WORKFLOW_TRIGGERS');
  const visualFeedbackEnabled = isFeatureEnabled('VOICE_FEEDBACK_VISUAL');
  const analyticsEnabled = isFeatureEnabled('WORKFLOW_ANALYTICS');
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const lastCommandRef = useRef<string | null>(null);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState('');
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);

  useEffect(() => {
    const speechWindow = window as SpeechRecognitionWindow;
    setSupported(Boolean(window.SpeechRecognition ?? speechWindow.webkitSpeechRecognition));
    return () => recognitionRef.current?.stop();
  }, []);

  const runVoiceAnalysis = async (description: string) => {
    if (
      !window.confirm(
        'Enviar únicamente la descripción del workflow a WorkflowAgent para recibir sugerencias generales? No se enviará código ni se modificarán archivos.'
      )
    ) {
      setFeedback('Análisis cancelado.');
      return;
    }

    setAnalysisResult(null);
    setFeedback('Consultando WorkflowAgent…');
    const startedAt = Date.now();
    try {
      const response = await requestWorkflowAnalysis(description);
      setAnalysisResult(formatAnalysisResult(response.result));
      setFeedback(`Respuesta recibida de ${response.subagent_name}.`);
      try {
        if (analyticsEnabled) {
          const record: WorkflowRunRecord = {
            id: response.task_id,
            workflowName: 'Análisis por voz',
            completedAt: new Date().toISOString(),
            succeeded: true,
            durationMs: Date.now() - startedAt,
          };
          recordWorkflowRun(window.localStorage, record);
        }
      } catch (storageError) {
        setFeedback(
          `Respuesta recibida; no se pudo guardar el historial local: ${errorMessage(storageError)}`
        );
      }
    } catch (error) {
      setFeedback(`No se pudo completar el análisis: ${errorMessage(error)}`);
      if (analyticsEnabled) {
        try {
          recordWorkflowRun(window.localStorage, {
            id: `voice-failed-${crypto.randomUUID()}`,
            workflowName: 'Análisis por voz',
            completedAt: new Date().toISOString(),
            succeeded: false,
            durationMs: Date.now() - startedAt,
          });
        } catch (storageError) {
          setFeedback(
            `No se pudo completar el análisis: ${errorMessage(error)}. Además, falló el historial local: ${errorMessage(storageError)}`
          );
        }
      }
    }
  };

  const handleTranscript = (value: string) => {
    const command = matchVoiceCommand(value, workflowTriggersEnabled);
    if (!command || lastCommandRef.current === command.id) return;

    lastCommandRef.current = command.id;
    setTranscript(value);
    if (command.panel) {
      onPanelSelect(command.panel);
      setFeedback(`Comando reconocido: ${command.phrase}.`);
      return;
    }
    if (command.analysis) void runVoiceAnalysis(command.analysis);
  };

  const startListening = () => {
    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition = window.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setFeedback('Este navegador no ofrece reconocimiento de voz.');
      setSupported(false);
      return;
    }

    const recognition = new Recognition();
    recognition.lang = 'es-ES';
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.isFinal) handleTranscript(result[0]?.transcript ?? '');
      }
    };
    recognition.onerror = (event) => {
      setFeedback(`El reconocimiento de voz falló: ${event.error}.`);
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      lastCommandRef.current = null;
    };

    recognitionRef.current = recognition;
    lastCommandRef.current = null;
    setTranscript('');
    setFeedback('Escuchando. Decí “Hola ByeBut” y un comando disponible.');
    setListening(true);
    try {
      recognition.start();
    } catch (error) {
      setListening(false);
      setFeedback(`No se pudo iniciar el micrófono: ${errorMessage(error)}`);
    }
  };

  if (!featureEnabled) return null;

  return (
    <section className="space-y-3" aria-label="Comandos de voz">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
        Comandos de voz
      </h2>

      <button
        type="button"
        onClick={() => {
          if (listening) {
            recognitionRef.current?.stop();
            setListening(false);
          } else {
            startListening();
          }
        }}
        disabled={!supported}
        className="w-full rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-white hover:border-slate-500 disabled:cursor-not-allowed disabled:text-slate-500"
      >
        {listening ? 'Detener reconocimiento' : 'Iniciar reconocimiento'}
      </button>

      {!supported && (
        <p className="text-[10px] text-amber-300">
          Este navegador no es compatible con Web Speech API.
        </p>
      )}

      <ul className="space-y-2">
        {VOICE_COMMANDS.filter((command) => !command.analysis || workflowTriggersEnabled).map(
          (command) => (
            <li
              key={command.id}
              className="rounded-lg border border-slate-700/50 bg-slate-800/40 p-2"
            >
              <div className="text-[11px] font-medium text-white">
                “Hola ByeBut, {command.phrase}”
              </div>
              <div className="mt-1 text-[10px] text-slate-400">{command.description}</div>
            </li>
          )
        )}
      </ul>

      <div aria-live="polite" className="space-y-1 text-[10px] text-slate-300">
        {visualFeedbackEnabled && transcript && <p>Reconocido: {transcript}</p>}
        {feedback && <p>{feedback}</p>}
      </div>

      {visualFeedbackEnabled && analysisResult && (
        <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/20 p-2">
          <p className="mb-1 text-[10px] text-emerald-200">Sugerencias generales · WorkflowAgent</p>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-[10px] text-slate-200">
            {analysisResult}
          </pre>
        </div>
      )}

      <p className="text-[9px] leading-relaxed text-slate-500">
        El micrófono solo se inicia por acción tuya. El procesamiento de voz depende del navegador;
        ByeBut no guarda el audio. Las solicitudes de análisis requieren confirmación.
      </p>
    </section>
  );
}
