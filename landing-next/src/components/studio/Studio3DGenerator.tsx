'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Code2,
  Zap,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Volume2,
  Mic,
  Upload,
  Settings,
  RefreshCw,
  Copy,
  Download,
  Eye,
  ChevronDown,
  ChevronUp,
  Maximize2,
  X,
  Info,
  TrendingUp,
  Layers,
  Palette,
  RotateCw
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type GenerationStage = 'idle' | 'parsing' | 'template' | 'geometry' | 'materials' | 'export' | 'render' | 'complete' | 'error';
type WarningLevel = 'info' | 'warning' | 'error';

interface GenerationEvent {
  timestamp: number;
  stage: GenerationStage;
  message: string;
  level: WarningLevel;
}

interface SpecPreview {
  vertices: number;
  faces: number;
  estimatedTime: number;
  format: string;
  texturePreset?: string;
  useInstancing?: boolean;
}

interface GenerationResult {
  vertices: number;
  faces: number;
  fileSize: string;
  generationTime: number;
  format: string;
  url: string;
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

const TEXTURE_PRESETS = [
  { id: 'matte', label: 'Mate', color: '#808080' },
  { id: 'metal', label: 'Metal brillante', color: '#c0c0c0' },
  { id: 'wood', label: 'Madera', color: '#8b4513' },
  { id: 'plastic', label: 'Plástico', color: '#1f77b4' },
  { id: 'glass', label: 'Vidrio', color: '#87ceeb' },
  { id: 'gold', label: 'Oro', color: '#ffd700' },
];

const OUTPUT_FORMATS = [
  { id: 'glb', label: 'GLB (Web)', description: 'Formato optimizado para web' },
  { id: 'obj', label: 'OBJ (Universal)', description: 'Formato universal 3D' },
  { id: 'stl', label: 'STL (Impresión 3D)', description: 'Para impresoras 3D' },
  { id: 'step', label: 'STEP (CAD)', description: 'Para software CAD' },
];

export function Studio3DGenerator() {
  // Estado de entrada
  const [prompt, setPrompt] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<keyof typeof TEMPLATES_BY_CATEGORY>('primitivas');
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState('glb');
  const [selectedTexture, setSelectedTexture] = useState('matte');
  const [useInstancing, setUseInstancing] = useState(false);

  // Estado de grabación de voz
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // Estado de generación
  const [stage, setStage] = useState<GenerationStage>('idle');
  const [events, setEvents] = useState<GenerationEvent[]>([]);
  const [specPreview, setSpecPreview] = useState<SpecPreview | null>(null);
  const [generationStartTime, setGenerationStartTime] = useState<number | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);

  // Estado de UI
  const [showAdvanced, setShowAdvanced] = useState(false);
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
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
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
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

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
      addEvent('Por favor, selecciona una imagen válida', 'error', 'error');
      return;
    }

    addEvent('Procesando imagen...', 'parsing', 'info');
    // Aquí iría la lógica de llamada a /api/v1/assets/image-to-3d
    setPrompt(`Generar modelo 3D desde imagen: ${file.name}`);
  };

  const generateSpec = async () => {
    if (!prompt.trim() && !selectedTemplate) {
      addEvent('Escribí un prompt o selecciona un template', 'error', 'error');
      return;
    }

    addEvent('Parsing prompt...', 'parsing', 'info');

    // Simulación de parsing
    await new Promise((resolve) => setTimeout(resolve, 300));

    addEvent('Resolviendo template...', 'template', 'info');
    await new Promise((resolve) => setTimeout(resolve, 300));

    // Generar spec simulado
    const mockSpec = {
      type: selectedTemplate || 'custom',
      prompt: prompt || 'custom geometry',
      format: selectedFormat,
      texture: selectedTexture,
      instancing: useInstancing,
      parameters: {
        resolution: 'high',
        smoothness: 2,
        detailLevel: 'medium',
      },
    };

    const mockPreview: SpecPreview = {
      vertices: Math.floor(Math.random() * 50000) + 5000,
      faces: Math.floor(Math.random() * 100000) + 10000,
      estimatedTime: Math.floor(Math.random() * 300) + 150,
      format: selectedFormat.toUpperCase(),
      texturePreset: selectedTexture,
      useInstancing: useInstancing,
    };

    setSpecCode(JSON.stringify(mockSpec, null, 2));
    setSpecPreview(mockPreview);
    setShowPreview(true);
  };

  const executeGeneration = async () => {
    if (!specPreview) return;

    setStage('geometry');
    setGenerationStartTime(Date.now());
    setResult(null);
    setShowResult(false);
    setEvents([]);

    addEvent('Generando geometría...', 'geometry', 'info');
    await new Promise((resolve) => setTimeout(resolve, 500));

    addEvent('Aplicando materiales...', 'materials', 'info');
    await new Promise((resolve) => setTimeout(resolve, 400));

    addEvent('Exportando...', 'export', 'info');
    await new Promise((resolve) => setTimeout(resolve, 300));

    addEvent('Renderizando preview...', 'render', 'info');
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Simulación de resultado
    const generationTime = Date.now() - generationStartTime;
    const mockResult: GenerationResult = {
      vertices: specPreview.vertices,
      faces: specPreview.faces,
      fileSize: `${(Math.random() * 2 + 1).toFixed(2)} MB`,
      generationTime,
      format: specPreview.format,
      url: '/api/v1/assets/mock-' + Date.now() + '.glb',
    };

    // Validación y warnings
    const newWarnings = [];
    if (mockResult.vertices > 500000) {
      newWarnings.push({ message: 'Alta densidad de geometría - puede afectar performance', level: 'warning' as WarningLevel });
    }
    if (generationTime > 1000) {
      newWarnings.push({ message: 'Tiempo de generación más largo de lo esperado', level: 'warning' as WarningLevel });
    }

    setWarnings(newWarnings);
    setResult(mockResult);

    addEvent('Completado exitosamente', 'complete', 'info');
    setStage('complete');
    setShowResult(true);
  };

  const handleRegenerateWithAdjustments = (adjustments: any) => {
    // Reintentar generación con ajustes
    const originalPrompt = prompt;
    setPrompt(`${originalPrompt} [scale: ${adjustments.scale}, smoothness: ${adjustments.smoothness}]`);
    executeGeneration();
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
          <p className="text-slate-400">Creá modelos 3D complejos desde lenguaje natural, con transparencia total en cada paso</p>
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
                    <Mic className={cn('w-4 h-4 mr-2', isRecording && 'animate-pulse text-red-400')} />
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
                    {(Object.keys(TEMPLATES_BY_CATEGORY) as Array<keyof typeof TEMPLATES_BY_CATEGORY>).map((cat) => (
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
                      <label key={fmt.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-700/30 cursor-pointer">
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

                {/* Advanced Options */}
                <div className="space-y-3 border-t border-slate-700/50 pt-4">
                  <button
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    className="flex items-center justify-between w-full text-sm font-semibold text-slate-300 hover:text-slate-100"
                  >
                    <span className="flex items-center gap-2">
                      <Settings className="w-4 h-4" />
                      Opciones avanzadas
                    </span>
                    {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {showAdvanced && (
                    <div className="space-y-4 pl-4 border-l border-slate-700/50">
                      {/* Texture Preset */}
                      <div>
                        <label className="text-xs font-semibold text-slate-400 uppercase">Textura</label>
                        <div className="grid grid-cols-3 gap-2 mt-2">
                          {TEXTURE_PRESETS.map((tx) => (
                            <button
                              key={tx.id}
                              onClick={() => setSelectedTexture(tx.id)}
                              className={cn(
                                'p-3 rounded-lg border-2 transition flex flex-col items-center gap-1',
                                selectedTexture === tx.id
                                  ? 'border-indigo-500 bg-indigo-500/10'
                                  : 'border-slate-600 hover:border-slate-500'
                              )}
                              title={tx.label}
                            >
                              <div
                                className="w-6 h-6 rounded-full border border-slate-500"
                                style={{ backgroundColor: tx.color }}
                              />
                              <span className="text-xs text-center">{tx.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Instancing */}
                      <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-700/30 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useInstancing}
                          onChange={(e) => setUseInstancing(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-600 bg-slate-900"
                        />
                        <div>
                          <div className="text-sm font-medium text-slate-200">Usar instancing</div>
                          <div className="text-xs text-slate-400">Para escenas con múltiples objetos</div>
                        </div>
                      </label>
                    </div>
                  )}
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
                    <button onClick={() => setShowSpecEditor(!showSpecEditor)} className="text-xs px-2 py-1 rounded bg-slate-700/50 hover:bg-slate-700">
                      {showSpecEditor ? 'Ocultar' : 'Ver'} spec
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">📐 Vértices</div>
                      <div className="text-lg font-bold text-cyan-300">{specPreview.vertices.toLocaleString()}</div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">🔷 Caras</div>
                      <div className="text-lg font-bold text-blue-300">{specPreview.faces.toLocaleString()}</div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">⏱️ Tiempo est.</div>
                      <div className="text-lg font-bold text-emerald-300">{specPreview.estimatedTime}ms</div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">📦 Formato</div>
                      <div className="text-lg font-bold text-purple-300">{specPreview.format}</div>
                    </div>
                  </div>

                  {/* Spec Code Editor */}
                  {showSpecEditor && (
                    <div className="space-y-2">
                      <div className="text-sm font-semibold text-slate-300">Especificación byebut-sculpt</div>
                      <div className="bg-slate-900/80 rounded-lg border border-slate-700/50 overflow-hidden">
                        <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-48 leading-relaxed">
                          <code>{specCode}</code>
                        </pre>
                        <div className="flex gap-2 p-3 border-t border-slate-700/50 bg-slate-900/50">
                          <Button size="sm" variant="outline" className="flex-1 border-slate-600" onClick={() => navigator.clipboard.writeText(specCode)}>
                            <Copy className="w-3 h-3 mr-1" />
                            Copiar
                          </Button>
                          <Button size="sm" variant="outline" className="flex-1 border-slate-600" onClick={() => setShowSpecEditor(false)}>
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
                    <Button onClick={executeGeneration} className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500">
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
                      <span className="text-slate-400 font-mono">{GENERATION_STAGES[stage].percentage}%</span>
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
                      const isComplete = Object.keys(GENERATION_STAGES).indexOf(stageKey) < Object.keys(GENERATION_STAGES).indexOf(stage);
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
                          <span className={isActive || isComplete ? 'text-slate-100' : 'text-slate-500'}>{stageInfo.label}</span>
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
                            <span className="text-slate-500">[{new Date(event.timestamp).toLocaleTimeString()}]</span>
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
              <Card className={cn('border-slate-700/50 backdrop-blur', warnings.length > 0 ? 'bg-amber-900/20 border-amber-700/50' : 'bg-emerald-900/20 border-emerald-700/50')}>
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
                      <div className="text-xs text-slate-400 mb-1">📐 Vértices</div>
                      <div className="text-lg font-bold text-cyan-300">{result.vertices.toLocaleString()}</div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">🔷 Caras</div>
                      <div className="text-lg font-bold text-blue-300">{result.faces.toLocaleString()}</div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">💾 Tamaño</div>
                      <div className="text-lg font-bold text-purple-300">{result.fileSize}</div>
                    </div>
                    <div className="bg-slate-900/50 rounded-lg p-4">
                      <div className="text-xs text-slate-400 mb-1">⏱️ Tiempo</div>
                      <div className="text-lg font-bold text-emerald-300">{result.generationTime}ms</div>
                    </div>
                  </div>

                  {/* Warnings */}
                  {warnings.length > 0 && (
                    <div className="space-y-2">
                      {warnings.map((warning, idx) => (
                        <div key={idx} className="flex items-start gap-3 p-3 bg-slate-900/50 rounded-lg border border-amber-700/50">
                          <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
                          <span className="text-sm text-amber-200">{warning.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" className="border-slate-600" onClick={() => handleRegenerateWithAdjustments({ scale: 1.2, smoothness: 2 })}>
                      <TrendingUp className="w-4 h-4 mr-2" />
                      Mayor resolución
                    </Button>
                    <Button variant="outline" className="border-slate-600" onClick={() => setPrompt(`${prompt} [textura diferente]`)}>
                      <Palette className="w-4 h-4 mr-2" />
                      Otra textura
                    </Button>
                    <Button className="col-span-2 bg-emerald-600 hover:bg-emerald-500">
                      <Download className="w-4 h-4 mr-2" />
                      Descargar {result.format}
                    </Button>
                    <Button variant="outline" className="col-span-2 border-slate-600" onClick={() => { setStage('idle'); setShowResult(false); setResult(null); }}>
                      <RotateCw className="w-4 h-4 mr-2" />
                      Crear otro modelo
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Refinement Panel (Post-Generation) */}
            {result && (
              <Card className="bg-slate-800/60 border-slate-700/50 backdrop-blur">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-violet-400" />
                    Ajustes rápidos
                  </CardTitle>
                  <CardDescription>Refina el modelo con estos parámetros</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Scale Slider */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-semibold text-slate-300">Escala</label>
                      <span className="text-sm text-slate-400 font-mono">1.0x</span>
                    </div>
                    <input type="range" min="0.5" max="2" step="0.1" defaultValue="1" className="w-full" />
                  </div>

                  {/* Smoothness Slider */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-semibold text-slate-300">Suavidad</label>
                      <span className="text-sm text-slate-400 font-mono">2</span>
                    </div>
                    <input type="range" min="0" max="4" step="1" defaultValue="2" className="w-full" />
                  </div>

                  {/* Detail Level */}
                  <div>
                    <label className="text-sm font-semibold text-slate-300 mb-3 block">Nivel de detalle</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['low', 'medium', 'high'] as const).map((level) => (
                        <button
                          key={level}
                          className={cn(
                            'px-3 py-2 rounded-lg text-sm font-medium transition',
                            level === 'medium'
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-700/50 text-slate-300 hover:bg-slate-700'
                          )}
                        >
                          {level.charAt(0).toUpperCase() + level.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Comparison */}
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-300">Comparación</label>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="aspect-square bg-slate-900/50 rounded-lg border border-slate-700 flex items-center justify-center text-sm text-slate-500">
                        Original
                      </div>
                      <div className="aspect-square bg-slate-900/50 rounded-lg border border-indigo-700/50 flex items-center justify-center text-sm text-indigo-400">
                        Refinado
                      </div>
                    </div>
                  </div>

                  <Button
                    onClick={() => handleRegenerateWithAdjustments({ scale: 1, smoothness: 2 })}
                    className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500"
                  >
                    <Zap className="w-4 h-4 mr-2" />
                    Regenerar con ajustes
                  </Button>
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
