/**
 * SimulatorDemo - DEMO LIMITADO PARA USUARIOS NO AUTENTICADOS
 *
 * Versión reducida del ProductSimulator que muestra solo features de marketing
 * sin exponer funcionalidades premium ni datos persistentes.
 */

import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Play, ArrowRight, Lock, Sparkles, Users, ShieldCheck, Zap } from 'lucide-react';
import { Language, translations } from '../../data/i18n';
import { trackSimulatorDemoViewed, trackSimulatorDemoRegisterClicked, trackSimulatorDemoFeatureInteracted } from '../../lib/analytics';
import FeatureProgression from '../FeatureProgression';
import { savePreferences, trackDemoFeatureView } from '../../lib/preferencesCache';

interface SimulatorDemoProps {
  onTryFamily: () => void;
  currentLang?: Language;
  segment?: 'family' | 'corporate' | 'schools';
}

export default function SimulatorDemo({ onTryFamily, currentLang = 'es', segment = 'family' }: SimulatorDemoProps) {
  const [activeFeature, setActiveFeature] = useState<number>(0);

  // Track demo view on mount and save preferences
  useEffect(() => {
    trackSimulatorDemoViewed();
    savePreferences({ segment, language: currentLang });
  }, [segment, currentLang]);

  const handleFeatureClick = (index: number, featureName: string) => {
    setActiveFeature(index);
    trackSimulatorDemoFeatureInteracted(featureName);
    trackDemoFeatureView(featureName);
  };

  const handleRegisterClick = () => {
    trackSimulatorDemoRegisterClicked();
    onTryFamily();
  };

  // Segment-specific content
  const segmentContent = {
    family: {
      title: 'Experimenta ByeBut en acción',
      subtitle: 'Descubre cómo transformamos el tiempo de pantalla en conexión familiar.',
      features: [
        {
          icon: <Users className="w-8 h-8" />,
          title: 'Pactos Familiares',
          description: 'Crea desafíos colaborativos que unen a toda la familia',
          color: 'from-teal-500 to-emerald-500'
        },
        {
          icon: <ShieldCheck className="w-8 h-8" />,
          title: 'Toque de Queda Digital',
          description: 'Horarios saludables de pantalla con notificaciones empáticas',
          color: 'from-blue-500 to-indigo-500'
        },
        {
          icon: <Zap className="w-8 h-8" />,
          title: 'Sistema de Recompensas',
          description: 'Gamificación con XP y monedas por hábitos saludables',
          color: 'from-orange-500 to-amber-500'
        }
      ],
      allFeatures: [
        { id: 'pactos', name: 'Pactos Familiares', description: 'Desafíos colaborativos para toda la familia', unlocked: true, icon: '🤝' },
        { id: 'toque', name: 'Toque de Queda', description: 'Horarios saludables de pantalla', unlocked: true, icon: '🌙' },
        { id: 'recompensas', name: 'Sistema de Recompensas', description: 'XP y monedas por hábitos saludables', unlocked: true, icon: '🏆' },
        { id: 'mensajes', name: 'Mensajes Familiares', description: 'Comunicación gamificada entre miembros', unlocked: false, icon: '💬' },
        { id: 'quests', name: 'Quests Diarios', description: 'Misiones diarias con recompensas', unlocked: false, icon: '⚔️' },
        { id: 'reportes', name: 'Reportes de Actividad', description: 'Análisis detallado de uso de pantalla', unlocked: false, icon: '📊' },
        { id: 'medallas', name: 'Medallas de Honor', description: 'Logros y reconocimientos familiares', unlocked: false, icon: '🎖️' },
        { id: 'swarm', name: 'Swarm Intelligence', description: 'IA para decisiones familiares', unlocked: false, icon: '🧠' },
        { id: 'escuelas', name: 'Módulo Escuelas', description: 'Integración con instituciones educativas', unlocked: false, icon: '🏫' },
        { id: 'corporativo', name: 'Dashboard Corporativo', description: 'Gestión para empresas', unlocked: false, icon: '🏢' },
      ],
      ctaText: 'REGISTRARME GRATIS'
    },
    corporate: {
      title: 'ByeBut para Empresas',
      subtitle: 'Gestión de bienestar digital para equipos y organizaciones.',
      features: [
        {
          icon: <Users className="w-8 h-8" />,
          title: 'Dashboard Corporativo',
          description: 'Monitoreo de bienestar digital de equipos',
          color: 'from-purple-500 to-indigo-500'
        },
        {
          icon: <ShieldCheck className="w-8 h-8" />,
          title: 'Políticas de Dispositivos',
          description: 'Configuración centralizada de políticas de uso',
          color: 'from-blue-500 to-cyan-500'
        },
        {
          icon: <Zap className="w-8 h-8" />,
          title: 'Reportes Ejecutivos',
          description: 'Analytics detallados para toma de decisiones',
          color: 'from-orange-500 to-red-500'
        }
      ],
      allFeatures: [
        { id: 'dashboard', name: 'Dashboard Corporativo', description: 'Monitoreo de bienestar digital', unlocked: true, icon: '📊' },
        { id: 'politicas', name: 'Políticas de Dispositivos', description: 'Configuración centralizada', unlocked: true, icon: '🔧' },
        { id: 'reportes', name: 'Reportes Ejecutivos', description: 'Analytics para decisiones', unlocked: true, icon: '📈' },
        { id: 'equipos', name: 'Gestión de Equipos', description: 'Organización por departamentos', unlocked: false, icon: '👥' },
        { id: 'integraciones', name: 'Integraciones', description: 'SSO, LDAP, API endpoints', unlocked: false, icon: '🔗' },
        { id: 'compliance', name: 'Compliance', description: 'GDPR, SOC2, certificaciones', unlocked: false, icon: '✅' },
        { id: 'api', name: 'API Empresarial', description: 'Acceso programático completo', unlocked: false, icon: '⚙️' },
        { id: 'soporte', name: 'Soporte Prioritario', description: 'SLA garantizado y dedicado', unlocked: false, icon: '🎧' },
        { id: 'custom', name: 'Customización', description: 'Branding y funcionalidades a medida', unlocked: false, icon: '🎨' },
        { id: 'training', name: 'Training On-site', description: 'Capacitación presencial para equipos', unlocked: false, icon: '📚' },
      ],
      ctaText: 'SOLICITAR DEMO'
    },
    schools: {
      title: 'ByeBut para Escuelas',
      subtitle: 'Herramientas de bienestar digital para estudiantes y docentes.',
      features: [
        {
          icon: <Users className="w-8 h-8" />,
          title: 'Panel de Aula',
          description: 'Gestión de dispositivos por clase',
          color: 'from-green-500 to-teal-500'
        },
        {
          icon: <ShieldCheck className="w-8 h-8" />,
          title: 'Control Parental Escolar',
          description: 'Colaboración escuela-familia',
          color: 'from-blue-500 to-indigo-500'
        },
        {
          icon: <Zap className="w-8 h-8" />,
          title: 'Reportes de Progreso',
          description: 'Seguimiento de hábitos saludables',
          color: 'from-yellow-500 to-orange-500'
        }
      ],
      allFeatures: [
        { id: 'aula', name: 'Panel de Aula', description: 'Gestión por clase', unlocked: true, icon: '🏫' },
        { id: 'parental', name: 'Control Parental', description: 'Colaboración escuela-familia', unlocked: true, icon: '👨‍👩‍👧‍👦' },
        { id: 'progreso', name: 'Reportes de Progreso', description: 'Seguimiento de hábitos', unlocked: true, icon: '📊' },
        { id: 'estudiantes', name: 'Perfiles de Estudiantes', description: 'Gestión individual', unlocked: false, icon: '🎓' },
        { id: 'docentes', name: 'Panel Docentes', description: 'Herramientas para profesores', unlocked: false, icon: '👨‍🏫' },
        { id: 'comunicacion', name: 'Comunicación', description: 'Mensajes escuela-hogar', unlocked: false, icon: '📧' },
        { id: 'actividades', name: 'Actividades Digitales', description: 'Contenido educativo', unlocked: false, icon: '📱' },
        { id: 'seguridad', name: 'Seguridad', description: 'Filtros de contenido', unlocked: false, icon: '🔒' },
        { id: 'integracion', name: 'Integración LMS', description: 'Google Classroom, Canvas', unlocked: false, icon: '🔗' },
        { id: 'admin', name: 'Panel Administrativo', description: 'Gestión institucional', unlocked: false, icon: '⚙️' },
      ],
      ctaText: 'CONTACTAR ESCUELAS'
    }
  };

  const content = segmentContent[segment];
  const demoFeatures = content.features;
  const allFeatures = content.allFeatures;

  const t = translations[currentLang];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/40 text-slate-100">
      {/* Header */}
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-400 text-sm font-bold uppercase tracking-wider mb-6">
            <Sparkles className="w-4 h-4" />
            Vista Previa
          </div>
          <h1 className="text-4xl md:text-5xl font-black text-white mb-4 leading-tight">
            {content.title}
          </h1>
          <p className="text-lg text-slate-300 max-w-2xl mx-auto">
            {content.subtitle}
          </p>
        </div>

        {/* Feature Preview Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {demoFeatures.map((feature, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`relative group bg-slate-800/60 backdrop-blur-md rounded-2xl p-6 border border-slate-700/60 hover:border-teal-500/40 transition-all duration-300 cursor-pointer ${activeFeature === index ? 'ring-2 ring-teal-500/50' : ''}`}
              onClick={() => handleFeatureClick(index, feature.title)}
            >
              <div className={`absolute inset-0 bg-gradient-to-br ${feature.color} opacity-0 group-hover:opacity-10 transition-opacity rounded-2xl`} />
              <div className={`inline-flex items-center justify-center w-16 h-16 rounded-xl bg-gradient-to-br ${feature.color} text-white mb-4`}>
                {feature.icon}
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{feature.title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{feature.description}</p>
            </motion.div>
          ))}
        </div>

        {/* Interactive Preview Area */}
        <div className="bg-slate-900/80 backdrop-blur-xl rounded-3xl border border-slate-700/60 p-8 mb-12 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl" />
          
          <div className="relative">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <div className="w-3 h-3 rounded-full bg-yellow-500" />
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <div className="flex-1 bg-slate-800 rounded-lg px-4 py-2 text-slate-400 text-sm">
                byebut.com/simulator
              </div>
            </div>

            {/* Preview Content based on active feature */}
            <div className="min-h-[300px] flex items-center justify-center">
              {activeFeature === 0 && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center space-y-4"
                >
                  <div className="text-6xl mb-4">🍽️</div>
                  <h3 className="text-2xl font-bold text-white">Cena Sin Pantallas</h3>
                  <p className="text-slate-400 max-w-md mx-auto">
                    "Toda la familia guardó sus celulares por 2 horas durante la cena. 
                    ¡Conversación increíble!"
                  </p>
                  <div className="flex items-center justify-center gap-2 text-teal-400 font-bold">
                    <Zap className="w-5 h-5" />
                    +200 XP Familiar
                  </div>
                </motion.div>
              )}

              {activeFeature === 1 && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center space-y-4"
                >
                  <div className="text-6xl mb-4">🌙</div>
                  <h3 className="text-2xl font-bold text-white">Toque de Queda</h3>
                  <p className="text-slate-400 max-w-md mx-auto">
                    "Las pantallas se apagan automáticamente a las 21:30. 
                    Notificación suave enviada a Mateo."
                  </p>
                  <div className="flex items-center justify-center gap-2 text-blue-400 font-bold">
                    <ShieldCheck className="w-5 h-5" />
                    Modo Sueño Activado
                  </div>
                </motion.div>
              )}

              {activeFeature === 2 && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center space-y-4"
                >
                  <div className="text-6xl mb-4">🎁</div>
                  <h3 className="text-2xl font-bold text-white">Recompensas</h3>
                  <p className="text-slate-400 max-w-md mx-auto">
                    "Mateo completó 7 días de lectura. ¡Desbloqueó medalla de oro!"
                  </p>
                  <div className="flex items-center justify-center gap-2 text-orange-400 font-bold">
                    <Sparkles className="w-5 h-5" />
                    +50 ByeBut Coins
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Feature Progression */}
        <div className="mb-12">
          <FeatureProgression 
            features={allFeatures} 
            totalFeatures={10}
            currentLang={currentLang}
          />
        </div>

        {/* CTA Section */}
        <div className="text-center space-y-6">
          <div className="inline-flex items-center gap-3 px-6 py-3 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-sm font-semibold">
            <Lock className="w-4 h-4" />
            Regístrate para acceder al simulador completo
          </div>
          
          <button
            onClick={handleRegisterClick}
            className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-lg rounded-2xl shadow-xl shadow-teal-500/25 transition-all duration-300 transform hover:scale-[1.03] active:scale-95 border border-teal-400/30"
          >
            <Play className="w-5 h-5 fill-white" />
            <span>{content.ctaText}</span>
            <ArrowRight className="w-5 h-5" />
          </button>

          <div className="flex items-center justify-center gap-6 text-slate-400 text-sm">
            <span className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-teal-400" />
              Sin tarjeta de crédito
            </span>
            <span className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-teal-400" />
              14 días de prueba
            </span>
            <span className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-teal-400" />
              Cancela cuando quieras
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
