"use client";

import React, { useState, useEffect } from "react";
import { 
  Smartphone, 
  Shield, 
  Cpu, 
  MessageSquare, 
  Clock, 
  MapPin, 
  GraduationCap, 
  Activity, 
  Lock, 
  Zap, 
  AlertCircle, 
  CheckCircle,
  Sliders,
  Send,
  EyeOff
} from "lucide-react";

interface Scenario {
  id: string;
  name: string;
  icon: React.ComponentType<any>;
  color: string;
  glow: string;
  border: string;
  childTitle: string;
  agentTitle: string;
  description: string;
  isPremium?: boolean;
}

const SCENARIOS: Scenario[] = [
  {
    id: "grooming",
    name: "🛡️ Filtro de Grooming & Acoso",
    icon: MessageSquare,
    color: "from-rose-500 to-red-600",
    glow: "shadow-rose-500/10",
    border: "border-rose-500/20",
    childTitle: "Simulación de Chat (WhatsApp/Discord)",
    agentTitle: "Protector Semántico On-Device",
    description: "Análisis inteligente en tiempo real de mensajes sospechosos para prevenir riesgos de acoso.",
    isPremium: true
  },
  {
    id: "screenTime",
    name: "⏳ Límite Inteligente & Adicción",
    icon: Clock,
    color: "from-amber-500 to-orange-600",
    glow: "shadow-amber-500/10",
    border: "border-amber-500/20",
    childTitle: "Pantalla del Dispositivo (Redes Sociales)",
    agentTitle: "Gestor de Hábitos Saludables",
    description: "Detección de patrones de uso compulsivo y bloqueo guiado con enfoque positivo.",
    isPremium: false
  },
  {
    id: "location",
    name: "📍 Ubicación Cifrada E2E",
    icon: MapPin,
    color: "from-emerald-500 to-teal-600",
    glow: "shadow-emerald-500/10",
    border: "border-emerald-500/20",
    childTitle: "Geolocalización del Dispositivo",
    agentTitle: "Localización Segura de Extremo a Extremo",
    description: "Seguimiento geográfico con cifrado de nivel bancario. Ningún intermediario puede acceder a los datos.",
    isPremium: true
  },
  {
    id: "focus",
    name: "📚 Modo Estudio (Deep Focus)",
    icon: GraduationCap,
    color: "from-blue-500 to-indigo-600",
    glow: "shadow-blue-500/10",
    border: "border-blue-500/20",
    childTitle: "Aplicaciones del Dispositivo",
    agentTitle: "Regulador de Enfoque Activo",
    description: "Bloqueo temporal de distractores y priorización automática de herramientas de estudio.",
    isPremium: true
  }
];

export function InteractiveDemo() {
  const [activeScenario, setActiveScenario] = useState<string>("grooming");
  const [sensitivity, setSensitivity] = useState<number>(85);
  const [simulationState, setSimulationState] = useState<"idle" | "running" | "detected" | "notified">("idle");
  const [chatMessages, setChatMessages] = useState<Array<{ sender: "child" | "stranger" | "system"; text: string }>>([]);
  const [agentLogs, setAgentLogs] = useState<string[]>([]);
  const [screenBlocked, setScreenBlocked] = useState<boolean>(false);
  const [gpsEncrypted, setGpsEncrypted] = useState<string | null>(null);

  // Restart simulation state when scenario changes
  useEffect(() => {
    setSimulationState("idle");
    setScreenBlocked(false);
    setGpsEncrypted(null);
    setAgentLogs([
      "🟢 Escudo de protección local ByeBut activado.",
      "🔒 Enlace seguro y cifrado con hardware local.",
      "📡 Análisis inteligente de hábitos activo en el dispositivo."
    ]);

    if (activeScenario === "grooming") {
      setChatMessages([
        { sender: "stranger", text: "¡Hola! Qué lindo tu avatar de juego." },
        { sender: "child", text: "Hola, gracias! Quién sos?" },
        { sender: "stranger", text: "Un amigo. ¿Me pasás fotos tuyas de ahora? Te regalo monedas del juego." }
      ]);
    } else if (activeScenario === "screenTime") {
      setChatMessages([
        { sender: "system", text: "Uso actual de TikTok: 1h 45m" },
        { sender: "system", text: "Ritmo de scroll: Alto (18 videos por minuto)" }
      ]);
    } else if (activeScenario === "location") {
      setChatMessages([
        { sender: "system", text: "Coordenadas actuales: -34.6037, -58.3816" },
        { sender: "system", text: "Estado: Saliendo del perímetro del colegio" }
      ]);
    } else if (activeScenario === "focus") {
      setChatMessages([
        { sender: "system", text: "Intentando abrir: Instagram" },
        { sender: "system", text: "Horario activo: 14:00 - 17:00 (Tiempo de estudio)" }
      ]);
    }
  }, [activeScenario]);

  const handleSimulate = () => {
    if (simulationState !== "idle") return;
    setSimulationState("running");

    if (activeScenario === "grooming") {
      // Add dangerous message and evaluate
      setTimeout(() => {
        setChatMessages(prev => [
          ...prev,
          { sender: "stranger", text: "Pasame tu dirección de casa y voy a visitarte, dale?" }
        ]);
        setAgentLogs(prev => [
          ...prev,
          "🔍 Evaluando contenido del mensaje...",
          "⚠️ Patrón de Grooming / Petición de información sensible detectado."
        ]);
        setSimulationState("detected");

        setTimeout(() => {
          setAgentLogs(prev => [
            ...prev,
            `🛡️ Nivel de Confianza: 98% (Sensibilidad: ${sensitivity}%)`,
            "🔒 Cifrando alerta mediante cifrado asimétrico local...",
            "📡 Alerta de incidente enviada directamente al dispositivo parental.",
            "💡 Nota: La sincronización remota requiere el Plan Familiar Premium."
          ]);
          setSimulationState("notified");
        }, 1200);
      }, 1000);
    } else if (activeScenario === "screenTime") {
      // Trigger time limit block
      setAgentLogs(prev => [
        ...prev,
        "🔍 Analizando ritmo de uso e interacciones...",
        "⚠️ Fatiga digital detectada. Límite de tiempo diario superado."
      ]);
      
      setTimeout(() => {
        setSimulationState("detected");
        setScreenBlocked(true);
        setAgentLogs(prev => [
          ...prev,
          "🔒 Bloqueando pantalla localmente.",
          "💡 Mostrando sugerencia de descanso familiar activa."
        ]);
        setSimulationState("notified");
      }, 1000);
    } else if (activeScenario === "location") {
      // Encrypt coordinates E2E
      setAgentLogs(prev => [
        ...prev,
        "🔍 Consultando ubicación GPS local...",
        "⚠️ Salida del perímetro seguro detectada."
      ]);

      setTimeout(() => {
        setSimulationState("detected");
        const encrypted = "U2FsdGVkX195y9hT/qP2eC6FmX/L9x8rK4k9jD2pB3hE=";
        setGpsEncrypted(encrypted);
        setAgentLogs(prev => [
          ...prev,
          `🔒 Coordenadas cifradas de extremo a extremo: ${encrypted}`,
          "📡 Notificación de ubicación en tránsito enviada cifrada.",
          "💡 Nota: El rastreo y las geocercas en tiempo real requieren el Plan Familiar Premium."
        ]);
        setSimulationState("notified");
      }, 1000);
    } else if (activeScenario === "focus") {
      // Block app redirecting to education
      setAgentLogs(prev => [
        ...prev,
        "🔍 Comprobando políticas activas del sistema...",
        "⚠️ Intento de apertura de aplicación no permitida."
      ]);

      setTimeout(() => {
        setSimulationState("detected");
        setScreenBlocked(true);
        setAgentLogs(prev => [
          ...prev,
          "🔒 Cierre forzado de app distractora ejecutado.",
          "📚 Redirigiendo a aplicación educativa permitida.",
          "💡 Nota: Las reglas de enfoque y el Modo Estudio requieren el Plan Familiar Premium."
        ]);
        setSimulationState("notified");
      }, 1000);
    }
  };

  const currentScenario = SCENARIOS.find(s => s.id === activeScenario)!;

  return (
    <section className="py-24 bg-slate-900 text-white relative overflow-hidden font-sans border-t border-b border-slate-800" id="agent-demo">
      {/* Decorative background grid and flows */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30" />
      <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-blue-500 to-transparent" />
      
      {/* Dynamic light glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-gradient-to-r from-blue-500/5 to-violet-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-5 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
          <span className="px-3 py-1 rounded-full text-xxs font-black tracking-widest text-blue-400 bg-blue-500/10 border border-blue-500/20 uppercase">
            TECNOLOGÍA DE VANGUARDIA
          </span>
          <h2 className="text-3xl md:text-5xl font-black font-display tracking-tight text-white leading-none">
            Probalo en Vivo: El <span className="text-gradient">Agente Local-First</span>
          </h2>
          <p className="text-slate-400 text-base md:text-lg font-light leading-relaxed">
            Interactúa con nuestro simulador para ver cómo la Inteligencia Parental on-device protege a tu familia en tiempo real sin subir datos personales a la nube.
          </p>
        </div>

        {/* Tab Scenario Selectors */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-4xl mx-auto mb-12">
          {SCENARIOS.map((scenario) => {
            const Icon = scenario.icon;
            const isActive = activeScenario === scenario.id;
            return (
              <button
                key={scenario.id}
                onClick={() => setActiveScenario(scenario.id)}
                className={`flex flex-col justify-between p-4 rounded-2xl text-sm font-bold text-left transition-all border relative min-h-[92px] ${
                  isActive 
                    ? `bg-slate-800 border-blue-500/50 ${scenario.glow} text-white scale-105` 
                    : "bg-slate-900/50 border-slate-800 hover:border-slate-700 text-slate-400"
                }`}
              >
                {scenario.isPremium && (
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Premium
                  </span>
                )}
                <div className="flex items-center gap-3 mt-4 w-full">
                  <div className={`p-2 rounded-lg ${isActive ? "bg-blue-500/20 text-blue-400" : "bg-slate-800 text-slate-500"}`}>
                    <Icon className="w-5 h-5 flex-shrink-0" />
                  </div>
                  <span className="line-clamp-2 leading-snug">{scenario.name.replace(/^(🛡️|⏳|📍|📚)\s*/, '')}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Simulator Frame */}
        <div className="grid lg:grid-cols-12 gap-8 items-stretch max-w-5xl mx-auto">
          {/* Left Panel: Smartphone Child Simulator */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <h4 className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-4 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-blue-500 animate-pulse" />
              {currentScenario.childTitle}
            </h4>

            {/* Smartphone device mock */}
            <div className="w-[300px] h-[550px] rounded-[48px] bg-slate-950 border-[6px] border-slate-800 p-4 shadow-2xl relative flex flex-col justify-between overflow-hidden">
              {/* Camera Notch */}
              <div className="absolute top-2 left-1/2 -translate-x-1/2 w-32 h-6 bg-slate-800 rounded-full z-20 flex items-center justify-center">
                <div className="w-2.5 h-2.5 bg-slate-950 rounded-full mr-2" />
                <div className="w-8 h-1 bg-slate-950 rounded-full" />
              </div>

              {/* Status Bar */}
              <div className="flex justify-between items-center text-slate-400 text-xxs px-4 pt-1 mb-4 relative z-10">
                <span>14:30</span>
                <div className="flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-emerald-500" />
                  <span>ByeBut Local v4.1</span>
                </div>
              </div>

              {/* Device Screen Content */}
              <div className="flex-grow flex flex-col bg-slate-900 rounded-[32px] p-4 overflow-y-auto relative border border-slate-800 shadow-inner">
                {screenBlocked ? (
                  // Blocked overlay
                  <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-6 z-30 animate-fade-in">
                    <div className="w-16 h-16 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center animate-breathe">
                      <Shield className="w-8 h-8 text-blue-400 animate-pulse" />
                    </div>
                    
                    {activeScenario === "screenTime" ? (
                      <>
                        <h4 className="font-bold text-lg font-display text-white">
                          Tiempo de Desconexión Activo
                        </h4>
                        <p className="text-xs text-slate-400 leading-relaxed font-light">
                          Lograste grandes metas digitales hoy. ¡Es hora de descansar la vista y salir a jugar!
                        </p>
                        <div className="w-full bg-slate-900 p-3 rounded-xl border border-slate-800 text-xxs font-medium text-blue-400">
                          🎯 Tip: Leer o caminar 15 minutos mejora el descanso.
                        </div>
                      </>
                    ) : (
                      <>
                        <h4 className="font-bold text-lg font-display text-white">
                          Modo Estudio Activado
                        </h4>
                        <p className="text-xs text-slate-400 leading-relaxed font-light">
                          Las redes sociales están pausadas. Google Classroom y herramientas educativas están habilitadas.
                        </p>
                      </>
                    )}
                  </div>
                ) : null}

                {/* Scenario specific interactions */}
                {activeScenario === "grooming" && (
                  <div className="space-y-3 flex-grow flex flex-col justify-end pb-2">
                    {chatMessages.map((msg, i) => (
                      <div 
                        key={i} 
                        className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed animate-fade-in ${
                          msg.sender === "stranger" 
                            ? "bg-slate-800 text-slate-200 self-start rounded-tl-none border border-slate-700/50" 
                            : msg.sender === "child"
                            ? "bg-blue-600 text-white self-end rounded-tr-none shadow-md"
                            : "bg-slate-950 text-slate-400 text-center font-bold italic py-1 self-center text-xxs w-full border border-slate-800 rounded-lg"
                        }`}
                      >
                        {msg.text}
                      </div>
                    ))}
                  </div>
                )}

                {activeScenario === "screenTime" && (
                  <div className="flex-grow flex flex-col justify-center items-center text-center space-y-6">
                    <div className="w-20 h-20 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                      <Clock className="w-10 h-10 text-amber-400 animate-spin-slow" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-xxs font-black text-amber-400 uppercase tracking-widest">
                        ESTADÍSTICA DE REDES
                      </span>
                      <h4 className="font-bold text-white text-sm">
                        Uso Intensivo TikTok
                      </h4>
                      <p className="text-xxs text-slate-400 max-w-[200px] mx-auto leading-relaxed">
                        Desplazamiento rápido continuo (scroll infinito) detectado.
                      </p>
                    </div>
                    
                    <div className="w-full bg-slate-950/80 p-3 rounded-2xl border border-slate-800 space-y-2 text-left">
                      <div className="flex justify-between items-center text-xxs text-slate-400 font-semibold">
                        <span>Tiempo Límite Diario</span>
                        <span className="text-amber-400">1h 45m / 1h 45m</span>
                      </div>
                      <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-500" style={{ width: "100%" }} />
                      </div>
                    </div>
                  </div>
                )}

                {activeScenario === "location" && (
                  <div className="flex-grow flex flex-col justify-center items-center text-center space-y-6">
                    <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shadow-lg animate-breathe">
                      <MapPin className="w-10 h-10 text-emerald-400 animate-pulse" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-xxs font-black text-emerald-400 uppercase tracking-widest">
                        RUTAS Y GEOCERCAS
                      </span>
                      <h4 className="font-bold text-white text-sm">
                        Colegio de San Martín
                      </h4>
                      <p className="text-xxs text-slate-400 max-w-[200px] mx-auto leading-relaxed">
                        Zonas seguras activas para el horario escolar.
                      </p>
                    </div>
                    
                    {gpsEncrypted && (
                      <div className="w-full bg-slate-950/90 p-3 rounded-2xl border border-emerald-500/20 space-y-2 text-center text-xxs font-mono text-emerald-400 animate-pulse">
                        <EyeOff className="w-4 h-4 mx-auto text-emerald-500" />
                        <span>[GPS COORD ENCRYPTED E2E]</span>
                        <div className="text-slate-500 text-3xs truncate mt-1">
                          {gpsEncrypted}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeScenario === "focus" && (
                  <div className="flex-grow flex flex-col justify-center items-center text-center space-y-6">
                    <div className="w-20 h-20 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shadow-lg">
                      <GraduationCap className="w-10 h-10 text-blue-400" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-xxs font-black text-blue-400 uppercase tracking-widest">
                        MODO CONCENTRACIÓN
                      </span>
                      <h4 className="font-bold text-white text-sm">
                        Estudio Profundo Activo
                      </h4>
                      <p className="text-xxs text-slate-400 max-w-[200px] mx-auto leading-relaxed">
                        Instagram, TikTok y juegos silenciados en el hardware local.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom home handle bar */}
              <div className="w-28 h-1 bg-slate-800 rounded-full mx-auto mt-2 relative z-10" />
            </div>
          </div>

          {/* Right Panel: ByeBut Parental AI Agent Engine */}
          <div className="lg:col-span-7 flex flex-col">
            <h4 className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-4 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-violet-500" />
              {currentScenario.agentTitle}
            </h4>

            <div className="flex-grow bg-slate-950 border border-slate-800 rounded-[32px] p-6 flex flex-col justify-between shadow-2xl relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-violet-500/5 via-transparent to-transparent pointer-events-none" />

              {/* Engine Status Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-slate-900 border border-slate-800 p-3 rounded-2xl space-y-1 text-center">
                  <Lock className="w-4 h-4 text-emerald-400 mx-auto" />
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Privacidad</span>
                  <span className="text-xs font-black text-white">100% Local-First</span>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-3 rounded-2xl space-y-1 text-center">
                  <Zap className="w-4 h-4 text-blue-400 mx-auto" />
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Latencia</span>
                  <span className="text-xs font-black text-white">&lt; 4ms</span>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-3 rounded-2xl space-y-1 text-center">
                  <Activity className="w-4 h-4 text-violet-400 mx-auto" />
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Uso CPU</span>
                  <span className="text-xs font-black text-white">0.3% promedio</span>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-3 rounded-2xl space-y-1 text-center">
                  <Sliders className="w-4 h-4 text-amber-400 mx-auto" />
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Umbral IA</span>
                  <span className="text-xs font-black text-white">{sensitivity}%</span>
                </div>
              </div>

              {/* Console log box */}
              <div className="bg-slate-900 rounded-2xl p-4 border border-slate-800 font-mono text-[11px] leading-relaxed flex-grow min-h-[180px] overflow-y-auto mb-6 space-y-2 select-none shadow-inner">
                {agentLogs.map((log, idx) => (
                  <div key={idx} className="flex gap-2">
                    <span className="text-slate-600">{idx + 1}&gt;</span>
                    <span className={
                      log.includes("⚠️") 
                        ? "text-amber-400 font-bold" 
                        : log.includes("🛡️") || log.includes("🟢")
                        ? "text-emerald-400 font-bold"
                        : log.includes("🔒")
                        ? "text-blue-400"
                        : "text-slate-300"
                    }>
                      {log}
                    </span>
                  </div>
                ))}
              </div>

              {/* Interactive control dashboard */}
              <div className="space-y-4 pt-4 border-t border-slate-900">
                {/* Sensitivity Slider */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Sliders className="w-4.5 h-4.5 text-blue-500" />
                      Sensibilidad de Detección On-Device:
                    </span>
                    <span className="text-blue-400 font-bold">{sensitivity}%</span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="99"
                    value={sensitivity}
                    onChange={(e) => setSensitivity(parseInt(e.target.value))}
                    disabled={simulationState === "running"}
                    className="w-full accent-blue-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg appearance-none"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-bold">
                    <span>BAJA (Evita falsos positivos)</span>
                    <span>ALTA (Monitoreo estricto)</span>
                  </div>
                </div>

                {currentScenario.isPremium && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent border border-amber-500/20 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-in shadow-inner">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-amber-400">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Función Premium Familiar</span>
                      </div>
                      <p className="text-slate-400 font-light leading-relaxed">
                        Esta función requiere Sincronización Remota Cifrada para alertar al tutor en su propio dispositivo.
                      </p>
                    </div>
                    <a
                      href="#pricing"
                      className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black rounded-xl transition-all shadow-md text-[11px] uppercase tracking-wider text-center flex-shrink-0"
                    >
                      Probar Premium
                    </a>
                  </div>
                )}

                {/* Simulation Control CTA */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={handleSimulate}
                    disabled={simulationState !== "idle"}
                    className={`flex-grow font-bold px-6 py-4 rounded-2xl transition-all text-sm flex items-center justify-center gap-2 shadow-lg ${
                      simulationState === "idle"
                        ? "bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 hover:scale-103 text-white cursor-pointer"
                        : "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700"
                    }`}
                  >
                    {simulationState === "idle" && (
                      <>
                        <Send className="w-4 h-4" />
                        Simular Incidente / Tráfico
                      </>
                    )}
                    {simulationState === "running" && (
                      <>
                        <span className="w-4 h-4 rounded-full border-2 border-slate-600 border-t-blue-500 animate-spin" />
                        Analizando Paquete Semántico...
                      </>
                    )}
                    {simulationState === "detected" && (
                      <>
                        <AlertCircle className="w-4 h-4 text-amber-500 animate-bounce" />
                        ¡Anomalía Detectada en Hardware!
                      </>
                    )}
                    {simulationState === "notified" && (
                      <>
                        <CheckCircle className="w-4 h-4 text-emerald-400" />
                        Alerta Cifrada Enviada Correctamente
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setSimulationState("idle");
                      setScreenBlocked(false);
                      setGpsEncrypted(null);
                      setAgentLogs([
                        "🟢 Escudo de protección local ByeBut reiniciado.",
                        "🔒 Enlace seguro y cifrado con hardware local.",
                        "📡 Análisis inteligente de hábitos activo en el dispositivo."
                      ]);
                    }}
                    className="bg-slate-900 border border-slate-800 hover:border-slate-700 font-bold px-6 py-4 rounded-2xl transition-all text-slate-300 hover:text-white text-sm"
                  >
                    Reiniciar Simulador
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Security / Privacy Metrics Badges */}
        <div className="mt-16 text-center max-w-4xl mx-auto space-y-4">
          <div className="flex flex-wrap justify-center gap-6 text-sm font-semibold text-slate-400">
            <span className="flex items-center gap-2">
              <Shield className="w-4.5 h-4.5 text-emerald-500" />
              0% De datos privados enviados a servidores remotos
            </span>
            <span className="flex items-center gap-2">
              <Lock className="w-4.5 h-4.5 text-blue-500" />
              Sincronización directa y segura de extremo a extremo sin intermediarios
            </span>
            <span className="flex items-center gap-2">
              <Zap className="w-4.5 h-4.5 text-violet-500" />
              Procesamiento local nativo optimizado para bajo consumo de batería
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
