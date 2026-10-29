// LEGACY / UNUSED — no importar en pages; candidato a archive
'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { FloatingParticles } from '@/components/ui/FloatingParticles';
import { ScrollReveal } from '@/components/ui/ScrollReveal';
import AuthModal from '@/components/auth/auth-modal';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  GraduationCap,
  Home,
  UserCheck,
  Shield,
  Sparkles,
  ArrowRight,
  Zap,
  CheckCircle2,
} from 'lucide-react';

interface ContextType {
  id: string;
  label: string;
  badge: string;
  headline: string;
  subheadline: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  gradient: string;
  stat1: { value: string; label: string };
  stat2: { value: string; label: string };
  stat3: { value: string; label: string };
  bullet: string;
}

const CONTEXTS: ContextType[] = [
  {
    id: 'productivity',
    label: '🏢 Productividad',
    badge: 'Confianza Corporativa y Foco Real',
    headline: 'Bienestar digital y productividad en tu empresa',
    subheadline: 'Menos burnout y distracciones. Más trabajo profundo y desconexión garantizada.',
    description:
      'ByeBut ayuda a equipos y corporaciones a regular el tiempo de pantalla en computadoras de trabajo. Protege el descanso post-jornada con opciones de nube o despliegue Local-First para compliance.',
    icon: Building2,
    color: 'blue',
    gradient: 'from-blue-500/20 to-indigo-600/10',
    stat1: { value: '+40%', label: 'Foco en deep work' },
    stat2: { value: '100%', label: 'Desconexión post-jornada' },
    stat3: { value: 'Soberanía', label: 'Cloud o Local' },
    bullet: 'Flotas de laptops corporativas gestionadas sin monitorización invasiva',
  },
  {
    id: 'remote',
    label: '🏠 Trabajo Remoto',
    badge: 'Equilibrio en Home Office',
    headline: 'Límites saludables en laptops corporativas',
    subheadline: 'Separa trabajo y vida personal en la misma computadora.',
    description:
      'Gestión de laptops corporativas en ambientes de trabajo remoto. Cierre automático de jornada y bloques de concentración profunda para equipos distribuidos.',
    icon: UserCheck,
    color: 'emerald',
    gradient: 'from-emerald-500/20 to-blue-600/10',
    stat1: { value: '2 Horas', label: 'Tiempo diario recuperado' },
    stat2: { value: 'Auto', label: 'Cierre de jornada' },
    stat3: { value: '100%', label: 'Compliance' },
    bullet: 'Compatible con Windows, macOS y Linux sin ralentizar tu PC',
  },
  {
    id: 'meetings',
    label: '📞 Reuniones Efectivas',
    badge: 'Productividad en Reuniones',
    headline: 'Reuniones sin distracciones digitales',
    subheadline: 'Participación plena y decisiones más rápidas.',
    description:
      'Políticas de uso de tecnología en reuniones corporativas. Bloqueo de sitios de distracción durante sesiones importantes y seguimiento de productividad de reuniones.',
    icon: Building2,
    color: 'violet',
    gradient: 'from-violet-500/20 to-blue-600/10',
    stat1: { value: '50%', label: 'Más eficiencia' },
    stat2: { value: '100%', label: 'Participación activa' },
    stat3: { value: 'Políticas', label: 'Automáticas' },
    bullet: 'Integración con calendarios y salas de reuniones',
  },
  {
    id: 'callcenter',
    label: '🎧 Call Center',
    badge: 'Calidad de Atención',
    headline: 'Monitoreo de productividad en atención al cliente',
    subheadline: 'Mejora calidad de servicio reduciendo distracciones.',
    description:
      'Gestión de dispositivos en call centers. Monitoreo productivo no invasivo y mejoras en tiempos de respuesta y satisfacción del cliente.',
    icon: Building2,
    color: 'violet',
    gradient: 'from-violet-500/20 to-blue-600/10',
    stat1: { value: '+30%', label: 'Calidad CSAT' },
    stat2: { value: 'Real-time', label: 'Monitoreo' },
    stat3: { value: 'No invasivo', label: 'Privacidad' },
    bullet: 'Integración con sistemas CRM y telefónicos',
  },
  {
    id: 'rrhh',
    label: '👥 RRHH',
    badge: 'Burnout Digital',
    headline: 'Estrategias para equipos saludables',
    subheadline: 'Prevención de burnout y work-life balance.',
    description:
      'Gestión de dispositivos corporativos desde RRHH. Métricas de bienestar digital y programas de desconexión para prevenir burnout.',
    icon: Building2,
    color: 'blue',
    gradient: 'from-blue-500/20 to-violet-600/10',
    stat1: { value: '25%', label: 'Menos burnout' },
    stat2: { value: 'Dashboard', label: 'De bienestar' },
    stat3: { value: 'Proactivo', label: 'Alertas' },
    bullet: 'Programas de educación digital y desconexión',
  },
  {
    id: 'school',
    label: '🎓 Escuela',
    badge: 'Educación Consciente',
    headline: 'Atención plena en clase sin distracciones digitales',
    subheadline: 'Dispositivos educativos al servicio del aprendizaje real.',
    description:
      'Permite a los docentes activar el Modo Clase en Chromebooks y tablets de la institución. Los alumnos se concentran en la materia activa sin distracciones web.',
    icon: GraduationCap,
    color: 'emerald',
    gradient: 'from-emerald-500/20 to-blue-600/10',
    stat1: { value: '1 Clic', label: 'Modo Clase activo' },
    stat2: { value: '95%', label: 'Atención en el aula' },
    stat3: { value: '30 Días', label: 'Prueba sin costo' },
    bullet: 'Gestión centralizada para Chromebooks, tablets y aulas digitales',
  },
  {
    id: 'family',
    label: '🏠 Familia',
    badge: 'Validado por Empresas y Escuelas',
    headline: 'La tecnología que usan las empresas, ahora para tu hogar',
    subheadline: 'Límites saludables acordados en familia. Sin discusiones, con confianza.',
    description:
      'Establece horarios saludables y descansos nocturnos por mutuo acuerdo con registro rápido en 30 segundos. Sin espionaje de fotos ni mensajes, con gamificación positiva.',
    icon: Home,
    color: 'violet',
    gradient: 'from-violet-500/20 to-blue-600/10',
    stat1: { value: '7 Días', label: 'Primeros hábitos logrados' },
    stat2: { value: '30s', label: 'Registro Google/Apple' },
    stat3: { value: 'Gamificado', label: 'Medallas y logros' },
    bullet: 'Acuerdos consensuados y cenas familiares libres de pantallas',
  },
  {
    id: 'government',
    label: '🏛️ Gobierno',
    badge: 'Servicios Públicos',
    headline: 'Mejora de atención ciudadana',
    subheadline: 'Servicios públicos más eficientes sin distracciones digitales.',
    description:
      'Gestión de computadoras gubernamentales para mejorar calidad de servicio. Monitoreo productivo y políticas de uso para funcionarios públicos.',
    icon: Shield,
    color: 'blue',
    gradient: 'from-blue-500/20 to-indigo-600/10',
    stat1: { value: '+35%', label: 'Eficiencia' },
    stat2: { value: 'Compliance', label: 'Normativo' },
    stat3: { value: 'Local-First', label: 'Seguridad' },
    bullet: 'Integración con sistemas de gestión pública',
  },
];

export function Hero() {
  const [selectedContext, setSelectedContext] = useState<string>('productivity');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const activeCtx = CONTEXTS.find((c) => c.id === selectedContext) || CONTEXTS[0];

  const handleAuthClick = () => {
    // Si es contexto empresarial, ir a onboarding empresarial
    if (['productivity', 'remote', 'meetings', 'callcenter', 'rrhh'].includes(selectedContext)) {
      window.location.href = '/onboarding/enterprise';
      return;
    }
    // Si es escuela, ir a onboarding escolar (cuando exista)
    if (selectedContext === 'school') {
      window.location.href = '/onboarding/enterprise'; // Por ahora usar el mismo
      return;
    }
    // Si es familia o gobierno, usar auth modal normal
    setAuthModalOpen(true);
  };

  return (
    <section className="relative bg-slate-950 text-white py-20 md:py-28 overflow-hidden noise-overlay">
      {/* 🌊 Fluid Background Blobs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/15 rounded-full blur-[100px] animate-blob-1" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[60%] h-[60%] bg-violet-600/15 rounded-full blur-[120px] animate-blob-2" />
      <div className="absolute top-[30%] right-[10%] w-[35%] h-[35%] bg-emerald-600/10 rounded-full blur-[90px] animate-blob-1" />

      {/* Ambient Particles */}
      <FloatingParticles count={15} />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        {/* Context Selector Pills (Prominent Strategy) */}
        <ScrollReveal direction="up" delay={0}>
          <div className="flex flex-col items-center mb-8">
            <span className="text-xs uppercase tracking-widest text-slate-400 font-bold mb-3 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              ¿Para qué entorno necesitas ByeBut?
            </span>
            <div className="flex flex-wrap justify-center gap-2 p-1.5 bg-slate-900/90 border border-slate-800 rounded-2xl backdrop-blur-md shadow-2xl">
              {CONTEXTS.map((ctx) => {
                const isSelected = selectedContext === ctx.id;
                return (
                  <button
                    key={ctx.id}
                    onClick={() => setSelectedContext(ctx.id)}
                    className={`px-4 py-2 rounded-xl text-xs md:text-sm font-bold transition-all duration-300 flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/25 scale-105'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    <span>{ctx.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </ScrollReveal>

        {/* Dynamic Context Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Text Column */}
          <div className="lg:col-span-7 text-center lg:text-left">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeCtx.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
              >
                {/* Trust Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-300 text-xs font-semibold mb-6">
                  <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                  {activeCtx.badge}
                </div>

                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black leading-tight tracking-tight mb-4">
                  {activeCtx.headline.split(' ')[0]}{' '}
                  <span
                    className="text-gradient"
                    style={{
                      background: 'linear-gradient(135deg, #38bdf8, #818cf8, #34d399)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text',
                    }}
                  >
                    {activeCtx.headline.split(' ').slice(1, 3).join(' ')}
                  </span>{' '}
                  {activeCtx.headline.split(' ').slice(3).join(' ')}
                </h1>

                <h2 className="text-lg sm:text-xl font-medium mb-5 text-slate-300">
                  {activeCtx.subheadline}
                </h2>

                <p className="text-sm sm:text-base mb-8 text-slate-400 leading-relaxed max-w-xl mx-auto lg:mx-0">
                  {activeCtx.description}
                </p>

                {/* CTAs */}
                <div className="flex gap-4 justify-center lg:justify-start flex-wrap mb-4">
                  <button
                    onClick={handleAuthClick}
                    className="px-8 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold rounded-xl hover:from-blue-500 hover:to-indigo-500 transition-all shadow-lg hover:shadow-blue-500/25 hover:scale-105 flex items-center gap-2 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-emerald-300" />
                    <span>Comenzar gratis en 30 segundos</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#interactive-demo"
                    className="px-6 py-3.5 bg-white/8 border border-white/15 text-white font-semibold rounded-xl hover:bg-white/12 transition-all backdrop-blur-sm"
                  >
                    Ver simulador en vivo
                  </a>
                </div>

                <div className="flex items-center justify-center lg:justify-start gap-3 text-xs text-slate-400 mb-8">
                  <span className="flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> 30 días de prueba sin tarjeta
                  </span>
                  <span>•</span>
                  <span>Google / Apple / Email</span>
                </div>

                {/* Stat Badges */}
                <div className="grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-6 max-w-md mx-auto lg:mx-0 text-left">
                  <div>
                    <div className="text-2xl sm:text-3xl font-black text-white">
                      {activeCtx.stat1.value}
                    </div>
                    <div className="text-xs text-slate-400 font-medium mt-0.5">
                      {activeCtx.stat1.label}
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-black text-emerald-400">
                      {activeCtx.stat2.value}
                    </div>
                    <div className="text-xs text-slate-400 font-medium mt-0.5">
                      {activeCtx.stat2.label}
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-black text-blue-400">
                      {activeCtx.stat3.value}
                    </div>
                    <div className="text-xs text-slate-400 font-medium mt-0.5">
                      {activeCtx.stat3.label}
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Visual Column — Interactive Preview Card */}
          <div className="lg:col-span-5 flex justify-center items-center relative">
            <ScrollReveal direction="scale" delay={150} className="w-full max-w-md relative">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeCtx.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.35 }}
                  className="relative rounded-3xl p-6 md:p-8 border border-white/10 backdrop-blur-xl shadow-2xl overflow-hidden"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(15,23,42,0.95) 0%, rgba(30,41,59,0.95) 100%)',
                    boxShadow: '0 25px 60px rgba(0,0,0,0.5), 0 0 40px rgba(59,130,246,0.15)',
                  }}
                >
                  {/* Card ambient glow */}
                  <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/15 rounded-full blur-2xl pointer-events-none" />

                  {/* Header of Preview */}
                  <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                      <div className="p-3 rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400">
                        <activeCtx.icon className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-base">
                          {activeCtx.label.replace(/^[^\s]+\s/, '')}
                        </h3>
                        <p className="text-xs text-slate-400">Panel de Bienestar Activo</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      ● Sincronizado
                    </span>
                  </div>

                  {/* Visual Preview Item 1 */}
                  <div className="bg-slate-800/60 rounded-2xl p-4 mb-3 border border-slate-700/50">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs text-slate-300 font-semibold">
                        Sesión de Foco & Bienestar
                      </span>
                      <span className="text-xs font-bold text-blue-400">88% En sincronía</span>
                    </div>
                    <div className="h-2 bg-slate-900 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 rounded-full w-[88%]" />
                    </div>
                  </div>

                  {/* Visual Preview Item 2 */}
                  <div className="bg-slate-800/60 rounded-2xl p-4 mb-4 border border-slate-700/50 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-400">Racha de hábitos positivos</p>
                      <p className="text-base font-bold text-white flex items-center gap-1.5 mt-0.5">
                        <span>🔥 14 días consecutivos</span>
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-xl bg-violet-500/10 text-violet-400 border border-violet-500/20">
                      Nivel 5
                    </span>
                  </div>

                  {/* Highlight feature text */}
                  <div className="flex items-center gap-2 text-xs text-slate-300 bg-blue-500/10 border border-blue-500/20 rounded-2xl p-3.5">
                    <Shield className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>{activeCtx.bullet}</span>
                  </div>

                  {/* Flexible Deployment Badge */}
                  <div className="mt-4 text-center">
                    <p className="text-[11px] text-slate-400">
                      ☁️ Nube estándar para máxima comodidad o 🔒 Local-First para soberanía de
                      datos
                    </p>
                  </div>
                </motion.div>
              </AnimatePresence>
            </ScrollReveal>
          </div>
        </div>
      </div>

      {/* Wave bottom decoration */}
      <div className="absolute bottom-0 left-0 w-full overflow-hidden leading-none z-10 rotate-180">
        <svg
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          className="relative block w-full h-12 text-slate-50 fill-current"
        >
          <path d="M0,0 C150,90 350,120 600,90 C850,60 1050,90 1200,0 L1200,120 L0,120 Z" />
        </svg>
      </div>

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultMode="register"
      />
    </section>
  );
}
