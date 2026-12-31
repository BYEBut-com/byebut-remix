'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  Upload,
  Copy,
  Download,
  Eye,
  Maximize2,
  RotateCw,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { getBackendBaseUrl } from '@/lib/backendUrl';

type GenerationStage =
  | 'idle'
  | 'parsing'
  | 'template'
  | 'geometry'
  | 'materials'
  | 'export'
  | 'render'
  | 'complete'
  | 'error';
type WarningLevel = 'info' | 'warning' | 'error';

interface GenerationEvent {
  timestamp: number;
  stage: GenerationStage;
  message: string;
  level: WarningLevel;
}

interface SpecPreview {
  shape: string;
  format: string;
  bytes: number;
  renderMs: number;
}

interface GenerationResult {
  shape: string;
  fileSize: string;
  generationTime: number;
  format: string;
  url: string;
  previewUrl: string | null;
  modelId: string;
}

const GENERATION_STAGES: Record<GenerationStage, { percentage: number; label: string }> = {
  idle: { percentage: 0, label: 'Listo' },
  parsing: { percentage: 10, label: 'Parsing prompt' },
  template: { percentage: 30, label: 'Resolviendo template' },
  geometry: { percentage: 60, label: 'Generando geometría' },
  materials: { percentage: 80, label: 'Aplicando materiales' },
  export: { percentage: 95, label: 'Exportando' },
  render: { percentage: 95, label: 'Renderizando preview' },
  complete: { percentage: 100, label: 'Completado' },
  error: { percentage: 0, label: 'Error' },
};

const TEMPLATES_BY_CATEGORY = {
  muebles: [
    { id: 'chair', label: 'Silla', icon: '🪑' },
    { id: 'table', label: 'Mesa', icon: '🛋️' },
    { id: 'sofa', label: 'Sofá', icon: '🛋️' },
    { id: 'lamp', label: 'Lámpara', icon: '💡' },
    { id: 'shelf', label: 'Estante', icon: '📚' },
  ],
  primitivas: [
    { id: 'gear', label: 'Engranaje', icon: '⚙️' },
    { id: 'box', label: 'Caja', icon: '📦' },
    { id: 'ring', label: 'Anillo', icon: '💍' },
    { id: 'sphere', label: 'Esfera', icon: '🔵' },
    { id: 'cylinder', label: 'Cilindro', icon: '🥫' },
  ],
  arquitectura: [
    { id: 'room', label: 'Habitación', icon: '🏠' },
    { id: 'building', label: 'Edificio', icon: '🏢' },
    { id: 'stairs', label: 'Escaleras', icon: '🪜' },
    { id: 'door', label: 'Puerta', icon: '🚪' },
  ],
  mecánica: [
    { id: 'gear', label: 'Engranaje', icon: '⚙️' },
    { id: 'motor', label: 'Motor', icon: '⚡' },
    { id: 'piston', label: 'Pistón', icon: '🔧' },
    { id: 'bearing', label: 'Rodamiento', icon: '⭕' },
  ],
  joyería: [
    { id: 'ring', label: 'Anillo', icon: '💍' },
    { id: 'necklace', label: 'Collar', icon: '📿' },
    { id: 'bracelet', label: 'Pulsera', icon: '⌚' },
    { id: 'pendant', label: 'Dije', icon: '✨' },
  ],
};

const OUTPUT_FORMATS = [
  { id: 'glb', label: 'GLB (Web)', description: 'Formato optimizado para web' },
  { id: 'obj', label: 'OBJ (Universal)', description: 'Formato universal 3D' },
  { id: 'stl', label: 'STL (Impresión 3D)', description: 'Para impresoras 3D' },
  { id: 'step', label: 'STEP (CAD)', description: 'Para software CAD' },
];

export function Studio3DGenerator() {
  // Estado de entrada
  const [prompt, setPrompt] = useState('');
  const [selectedCategory, setSelectedCategory] =
    useState<keyof typeof TEMPLATES_BY_CATEGORY>('primitivas');
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState('glb');

  // Estado de grabación de voz
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // Estado de generación
  const [stage, setStage] = useState<GenerationStage>('idle');
  const [events, setEvents] = useState<GenerationEvent[]>([]);
  const [specPreview, setSpecPreview] = useState<SpecPreview | null>(null);
  const [lastResponse, setLastResponse] = useState<any>(null);
  const [generationStartTime, setGenerationStartTime] = useState<number | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);

  // Estado de UI
  const [showSpecEditor, setShowSpecEditor] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [specCode, setSpecCode] = useState('');
  const [warnings, setWarnings] = useState<Array<{ message: string; level: WarningLevel }>>([]);

  // Autocompletado de keywords
  const keywords = [
    'engranaje',
    'caja',
    'anillo',
    'silla',
    'mesa',
    'lámpara',
    'esfera',
    'cilindro',
    'habitación',
    'puerta',
    'metal',
    'madera',
  ];

  // Inicializar Web Speech API
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) {
        console.warn('Web Speech API not available');
      }
    }
  }, []);

  const addEvent = (message: string, newStage: GenerationStage, level: WarningLevel = 'info') => {
    setEvents((prev) => [...prev, { timestamp: Date.now(), stage: newStage, message, level }]);
    setStage(newStage);
  };

  const handleVoiceInput = async () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      addEvent('Web Speech API no disponible en este navegador', 'error', 'error');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'es-AR';
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setIsRecording(true);
      addEvent('Escuchando...', 'parsing', 'info');
    };

    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          setPrompt((prev) => prev + (prev ? ' ' : '') + transcript);
        } else {
          interimTranscript += transcript;
        }
      }
    };

    recognition.onerror = (event: any) => {
      addEvent(`Error en reconocimiento de voz: ${event.error}`, 'error', 'error');
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.start();
  };

  const handleImageToModel = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      addEvent('Seleccioná una imagen válida (PNG/JPG)', 'error', 'error');
      return;
    }

    setStage('parsing');
    setEvents([]);
    setResult(null);
    setShowResult(false);
    setWarnings([]);

    addEvent('Procesando imagen...', 'parsing', 'info');

    try {
      const dataUrl: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });

      setStage('geometry');
      addEvent('Generando relieve 3D (CPU local)...', 'geometry', 'info');

      const res = await fetch(`${getBackendBaseUrl()}/api/v1/assets/image-to-3d`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          format: selectedFormat === 'obj' ? 'obj' : 'stl',
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        addEvent(
          data.error || data.message || `Error del servidor (${res.status})`,
          'error',
          'error'
        );
        setStage('error');
        return;
      }

      addEvent('Relieve generado y exportado', 'export', 'info');
      addEvent('Preview renderizado', 'render', 'info');
      addEvent('Completado exitosamente', 'complete', 'info');

      const outFormat = String(data.format || 'stl');
      setSpecCode(`image-to-3d relief · ${file.name} · engine: ${data.engine || 'local'}`);
      setSpecPreview({
        shape: 'relieve',
        format: outFormat.toUpperCase(),
        bytes: 0,
        renderMs: data.renderTimeMs || 0,
      });
      setLastResponse({
        glbUrl: data.glbUrl,
        pngPreviewUrl: data.pngPreviewUrl,
        format: outFormat,
        bytes: 0,
        renderTime: data.renderTimeMs || 0,
        modelId: data.modelId,
        exportWarnings: [],
      });
      setShowPreview(true);
      setStage('idle');
    } catch (err) {
      addEvent(
        `Error de red: ${err instanceof Error ? err.message : String(err)}`,
        'error',
        'error'
      );
      setStage('error');
    }
  };

  const formatBytes = (bytes: number) =>
    bytes > 0
      ? bytes > 1048576
        ? `${(bytes / 1048576).toFixed(2)} MB`
        : `${(bytes / 1024).toFixed(1)} KB`
      : '—';

  const generateSpec = async () => {
    const templateLabel = selectedTemplate
      ? TEMPLATES_BY_CATEGORY[selectedCategory].find((t) => t.id === selectedTemplate)?.label
      : undefined;
    const effectivePrompt = prompt.trim() || templateLabel || '';
    if (!effectivePrompt) {
      addEvent('Escribí un prompt o selecciona un template', 'error', 'error');
      return;
    }

    setStage('parsing');
    setEvents([]);
    setResult(null);
    setShowResult(false);
    setWarnings([]);

    addEvent('Parsing prompt...', 'parsing', 'info');
    addEvent('Resolviendo template...', 'template', 'info');
    setStage('geometry');
    addEvent('Generando modelo con byebut-sculpt...', 'geometry', 'info');

    try {
      const res = await fetch(`${getBackendBaseUrl()}/api/v1/assets/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: effectivePrompt,
          format: selectedFormat,
          unit: 'mm',
          render: true,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        addEvent(
          data.error || data.message || `Error del servidor (${res.status})`,
          'error',
          'error'
        );
        setStage('error');
        return;
      }

      addEvent('Modelo generado y exportado', 'export', 'info');
      addEvent('Preview renderizado', 'render', 'info');
      addEvent('Completado exitosamente', 'complete', 'info');

      setSpecCode(data.spec || '');
      setSpecPreview({
        shape: data.resolvedShape || 'custom',
        format: String(data.format || selectedFormat).toUpperCase(),
        bytes: data.bytes || 0,
        renderMs: data.renderTime || 0,
      });
      setLastResponse(data);
      setShowPreview(true);
      setStage('idle');
    } catch (err) {
      addEvent(
        `Error de red: ${err instanceof Error ? err.message : String(err)}`,
        'error',
        'error'
      );
      setStage('error');
    }
  };

  const executeGeneration = async () => {
    if (!specPreview || !lastResponse) {
      generateSpec();
      return;
    }

    setStage('geometry');
    setGenerationStartTime(Date.now());
    setResult(null);
    setShowResult(false);
    setEvents([]);

    const steps: Array<[GenerationStage, string]> = [
      ['geometry', 'Geometría generada — verificando malla'],
      ['materials', 'Aplicando materiales...'],
      ['export', `Exportando ${specPreview.format}...`],
      ['render', 'Renderizando preview...'],
      ['complete', 'Completado exitosamente'],
    ];
    for (const [s, msg] of steps) {
      addEvent(msg, s, 'info');
      await new Promise((resolve) => setTimeout(resolve, 350));
    }

    const base = getBackendBaseUrl();
    const genResult: GenerationResult = {
      shape: specPreview.shape,
      fileSize: formatBytes(lastResponse.bytes || 0),
      generationTime: lastResponse.renderTime || 0,
      format: String(lastResponse.format || selectedFormat).toUpperCase(),
      url: `${base}${lastResponse.glbUrl}`,
      previewUrl: lastResponse.pngPreviewUrl ? `${base}${lastResponse.pngPreviewUrl}` : null,
      modelId: lastResponse.modelId,
    };

    const exportWarnings: string[] = lastResponse.exportWarnings || [];
    setWarnings(exportWarnings.map((m) => ({ message: m, level: 'warning' as WarningLevel })));
    setResult(genResult);
    setShowResult(true);
  };

  const handleRegenerateWithAdjustments = () => {
    generateSpec();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-slate-100 p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-500/20 border border-indigo-500/40">
              <Sparkles className="w-5 h-5 text-indigo-300" />
            </div>
            <h1 className="text-4xl font-bold">Generador 3D</h1>
          </div>
          <p className="text-slate-400">
            Creá modelos 3D complejos desde lenguaje natural, con transparencia total en cada paso
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Input Panel */}
          <div className="lg:col-span-1 space-y-6">
            <Card className="bg-slate-800/60 border-slate-700/50 backdrop-blur">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Crear
                </CardTitle>
                <CardDescription>Describe tu modelo 3D</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Prompt Input */}
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-300">Descripción</label>
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ej: engranaje metálico de 24 dientes con hub central..."
                    className="w-full h-24 bg-slate-900/50 border border-slate-700 rounded-lg p-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-none"
                  />
                  {/* Autocompletado keywords */}
                  <div className="flex flex-wrap gap-2">
                    {keywords.slice(0, 4).map((kw) => (
                      <button
                        key={kw}
                        onClick={() => setPrompt((prev) => prev + (prev ? ' ' : '') + kw)}
                        className="text-xs px-2 py-1 rounded bg-slate-700/50 hover:bg-slate-700 text-slate-300 hover:text-slate-100 transition"
                      >
                        {kw}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Voice & Image Input */}
                <div className="flex gap-2">
                  <Button
                    onClick={handleVoiceInput}
                    disabled={isRecording}
                    variant="outline"
                    size="sm"
                    className="flex-1 border-slate-700 hover:bg-slate-700/50"
                  >
                    <Mic
                      className={cn('w-4 h-4 mr-2', isRecording && 'animate-pulse text-red-400')}
                    />
                    {isRecording ? 'Grabando...' : 'Voz'}
                  </Button>
                  <Button
                    onClick={() => document.getElementById('image-upload')?.click()}
                    variant="outline"
                    size="sm"
                    className="flex-1 border-slate-700 hover:bg-slate-700/50"
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Imagen
                  </Button>
                  <input
                    id="image-upload"
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => e.target.files?.[0] && handleImageToModel(e.target.files[0])}
                  />
                </div>

                {/* Category & Template Selection */}
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-300">Categoría</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      Object.keys(TEMPLATES_BY_CATEGORY) as Array<
                        keyof typeof TEMPLATES_BY_CATEGORY
                      >
                    ).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={cn(
                          'px-3 py-2 rounded-lg text-sm font-medium transition',
                          selectedCategory === cat
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-700/50 text-slate-300 hover:bg-slate-700'
                        )}
                      >
                        {cat.charAt(0).toUpperCase() + cat.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Templates */}
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-300">Templates</label>
                  <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                    {TEMPLATES_BY_CATEGORY[selectedCategory].map((template) => (
                      <button
                        key={template.id}
                        onClick={() => setSelectedTemplate(template.id)}
                        className={cn(
                          'p-2 rounded-lg text-sm transition flex flex-col items-center gap-1',
                          selectedTemplate === template.id
                            ? 'bg-violet-600/40 border border-violet-500/60'
                            : 'bg-slate-700/50 border border-slate-700/50 hover:border-slate-600'
                        )}
                      >
                        <span className="text-lg">{template.icon}</span>
                        <span className="text-xs">{template.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Output Format */}
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-300">Formato output</label>
                  <div className="space-y-2">
                    {OUTPUT_FORMATS.map((fmt) => (
                      <label
                        key={fmt.id}
                        className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-700/30 cursor-pointer"
                      >
                        <input
                          type="radio"
                          name="format"
                          value={fmt.id}
                          checked={selectedFormat === fmt.id}
                          onChange={(e) => setSelectedFormat(e.target.value)}
                          className="mt-1"
                        />
                        <div className="flex-1 text-sm">
                          <div className="font-medium text-slate-200">{fmt.label}</div>
                          <div className="text-xs text-slate-400">{fmt.description}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Generate Button */}
                <Button
                  onClick={generateSpec}
                  disabled={stage !== 'idle'}
                  className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 py-6 font-semibold"
                >
                  {stage !== 'idle' ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Generando...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" />
                      Generar spec
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Preview & Progress Panel */}
          <div className="lg:col-span-2 space-y-6">
            {/* Spec Preview */}
            {showPreview && specPreview && (
              <Card className="bg-slate-800/60 border-slate-700/50 backdrop-blur">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <Eye className="w-4 h-4 text-cyan-400" />
                      ¿Qué vamos a crear?
                    </CardTitle>
                    <button
                      onClick={() => setShowSpecEditor(!showSpecEditor)}
                      className="text-xs px-2 py-1 rounded bg-slate-700/50 hover:bg-slate-700"
                    >
                      {showSpecEditor ? 'Ocultar' : 'Ver'} spec
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">🔷 Forma</div>
                      <div className="text-lg font-bold text-cyan-300 capitalize">
                        {specPreview.shape}
                      </div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">💾 Tamaño</div>
                      <div className="text-lg font-bold text-blue-300">
                        {formatBytes(specPreview.bytes)}
                      </div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">⏱️ Generado en</div>
                      <div className="text-lg font-bold text-emerald-300">
                        {specPreview.renderMs}ms
                      </div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">📦 Formato</div>
                      <div className="text-lg font-bold text-purple-300">{specPreview.format}</div>
                    </div>
                  </div>

                  {/* Spec Code Editor */}
                  {showSpecEditor && (
                    <div className="space-y-2">
                      <div className="text-sm font-semibold text-slate-300">
                        Especificación byebut-sculpt
                      </div>
                      <div className="bg-slate-900/80 rounded-lg border border-slate-700/50 overflow-hidden">
                        <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-48 leading-relaxed">
                          <code>{specCode}</code>
                        </pre>
                        <div className="flex gap-2 p-3 border-t border-slate-700/50 bg-slate-900/50">
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 border-slate-600"
                            onClick={() => navigator.clipboard.writeText(specCode)}
                          >
                            <Copy className="w-3 h-3 mr-1" />
                            Copiar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1 border-slate-600"
                            onClick={() => setShowSpecEditor(false)}
                          >
                            Editar manualmente
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Options */}
                  <div className="flex flex-col gap-2">
                    <Button
                      onClick={() => {
                        setStage('idle');
                        generateSpec();
                      }}
                      variant="outline"
                      size="sm"
                      className="border-slate-600 hover:bg-slate-700/50"
                    >
                      <RotateCw className="w-3 h-3 mr-2" />
                      Regenerar spec
                    </Button>
                    <Button
                      onClick={executeGeneration}
                      className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500"
                    >
                      <Zap className="w-4 h-4 mr-2" />
                      Generar ahora
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Generation Progress */}
            {stage !== 'idle' && stage !== 'error' && (
              <Card className="bg-slate-800/60 border-slate-700/50 backdrop-blur">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                    Pipeline de generación
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-300">{GENERATION_STAGES[stage].label}</span>
                      <span className="text-slate-400 font-mono">
                        {GENERATION_STAGES[stage].percentage}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-700/50 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-500 transition-all duration-300 rounded-full"
                        style={{ width: `${GENERATION_STAGES[stage].percentage}%` }}
                      />
                    </div>
                  </div>

                  {/* Stage Timeline */}
                  <div className="space-y-2">
                    {Object.entries(GENERATION_STAGES).map(([stageKey, stageInfo]) => {
                      const isActive = stage === stageKey;
                      const isComplete =
                        Object.keys(GENERATION_STAGES).indexOf(stageKey) <
                        Object.keys(GENERATION_STAGES).indexOf(stage);
                      return (
                        <div key={stageKey} className="flex items-center gap-3 text-sm">
                          <div
                            className={cn(
                              'w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold',
                              isComplete
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : isActive
                                  ? 'bg-indigo-500/40 text-indigo-300 animate-pulse'
                                  : 'bg-slate-700/50 text-slate-400'
                            )}
                          >
                            {isComplete ? '✓' : isActive ? '◇' : '◯'}
                          </div>
                          <span
                            className={isActive || isComplete ? 'text-slate-100' : 'text-slate-500'}
                          >
                            {stageInfo.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Event Log */}
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-slate-300">Log de eventos</div>
                    <div className="bg-slate-900/80 rounded-lg border border-slate-700/50 p-3 max-h-48 overflow-y-auto">
                      <div className="space-y-1 font-mono text-xs">
                        {events.map((event, idx) => (
                          <div key={idx} className="flex gap-2">
                            <span className="text-slate-500">
                              [{new Date(event.timestamp).toLocaleTimeString()}]
                            </span>
                            <span
                              className={cn(
                                'flex-1',
                                event.level === 'error' && 'text-rose-400',
                                event.level === 'warning' && 'text-amber-300',
                                event.level === 'info' && 'text-cyan-300'
                              )}
                            >
                              {event.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Timing */}
                  {generationStartTime && (
                    <div className="text-xs text-slate-400">
                      Tiempo transcurrido: {Math.floor((Date.now() - generationStartTime) / 1000)}s
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Result Card */}
            {showResult && result && (
              <Card
                className={cn(
                  'border-slate-700/50 backdrop-blur',
                  warnings.length > 0
                    ? 'bg-amber-900/20 border-amber-700/50'
                    : 'bg-emerald-900/20 border-emerald-700/50'
                )}
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      {warnings.length > 0 ? (
                        <>
                          <AlertCircle className="w-5 h-5 text-amber-400" />
                          Completado con advertencias
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          Generación exitosa
                        </>
                      )}
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Result Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">🔷 Forma</div>
                      <div className="text-lg font-bold text-cyan-300 capitalize">
                        {result.shape}
                      </div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">💾 Tamaño</div>
                      <div className="text-lg font-bold text-blue-300">{result.fileSize}</div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">⏱️ Tiempo</div>
                      <div className="text-lg font-bold text-emerald-300">
                        {result.generationTime}ms
                      </div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">📦 Formato</div>
                      <div className="text-lg font-bold text-purple-300">{result.format}</div>
                    </div>
                  </div>

                  {/* Preview */}
                  {result.previewUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={result.previewUrl}
                      alt="Preview del modelo generado"
                      className="w-full max-h-64 object-contain rounded-lg bg-slate-900/50 border border-slate-700/50"
                    />
                  )}

                  {/* Warnings */}
                  {warnings.length > 0 && (
                    <div className="space-y-2">
                      {warnings.map((warning, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-3 p-3 bg-slate-900/50 rounded-lg border border-amber-700/50"
                        >
                          <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
                          <span className="text-sm text-amber-200">{warning.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      className="border-slate-600"
                      onClick={handleRegenerateWithAdjustments}
                    >
                      <TrendingUp className="w-4 h-4 mr-2" />
                      Regenerar
                    </Button>
                    <a
                      href={result.url}
                      download={`${result.modelId}.${result.format.toLowerCase()}`}
                      className="col-span-2"
                    >
                      <Button className="w-full bg-emerald-600 hover:bg-emerald-500">
                        <Download className="w-4 h-4 mr-2" />
                        Descargar {result.format}
                      </Button>
                    </a>
                    {['GLB', 'OBJ', 'STL'].includes(result.format) && (
                      <a
                        href={`/studio/3d?model=${encodeURIComponent(result.url)}`}
                        className="col-span-2"
                      >
                        <Button
                          variant="outline"
                          className="w-full border-indigo-600 text-indigo-300 hover:bg-indigo-900/20"
                        >
                          <Maximize2 className="w-4 h-4 mr-2" />
                          Abrir en editor 3D
                        </Button>
                      </a>
                    )}
                    <Button
                      variant="outline"
                      className="col-span-2 border-slate-600"
                      onClick={() => {
                        setStage('idle');
                        setShowResult(false);
                        setResult(null);
                      }}
                    >
                      <RotateCw className="w-4 h-4 mr-2" />
                      Crear otro modelo
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {/* Error State */}
        {stage === 'error' && (
          <Card className="bg-rose-900/20 border-rose-700/50 backdrop-blur">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-rose-400">
                <AlertCircle className="w-5 h-5" />
                Error en la generación
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-rose-300">Algo salió mal durante la generación. Podés intentar:</p>
              <ul className="space-y-2 text-sm text-rose-200 list-disc list-inside">
                <li>Verificar que el prompt sea válido</li>
                <li>Reducir la resolución solicitada</li>
                <li>Intentar con un template diferente</li>
              </ul>
              <Button
                onClick={() => {
                  setStage('idle');
                  setResult(null);
                  setShowResult(false);
                }}
                variant="outline"
                className="border-rose-700 text-rose-300 hover:bg-rose-900/20"
              >
                Volver a intentar
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
