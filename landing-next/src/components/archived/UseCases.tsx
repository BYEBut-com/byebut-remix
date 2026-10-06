import { ScrollReveal } from '@/components/ui/ScrollReveal';

const useCases = [
  {
    emoji: '🏢',
    title: 'Grandes Empresas y Oficinas',
    situation:
      'El multitasking continuo y las alertas fuera de horario en laptops corporativas generan fatiga digital y reducen la productividad del equipo.',
    value:
      'ByeBut protege el foco en horas de trabajo y habilita la desconexión digital al finalizar la jornada en flotas de computadoras, respetando el descanso real sin espionaje.',
    features: [
      'Modos de foco para trabajo analítico',
      'Límites saludables post-jornada laboral',
      'Métricas agregadas sin monitorización invasiva',
      'Despliegue silencioso (MSI/PKG)',
    ],
    color: 'blue',
    gradient: 'from-blue-500/8 to-blue-600/4',
    border: 'border-blue-200 hover:border-blue-300',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    emoji: '🎓',
    title: 'Colegios e Instituciones Educativas',
    situation:
      'Los alumnos se distraen en clase con Chromebooks y tablets de la institución. Los docentes necesitan enfocar la atención en las lecciones activas.',
    value:
      "ByeBut permite activar el 'Modo Clase' con un clic. Los alumnos se concentran en las aplicaciones aprobadas durante el bloque lectivo con gamificación positiva.",
    features: [
      'Modo Clase activable en 1 clic',
      'Pausa de distracciones web y juegos',
      'Gestión masiva de tablets y Chromebooks',
      'Acompañamiento digital formativo',
    ],
    color: 'emerald',
    gradient: 'from-emerald-500/8 to-emerald-600/4',
    border: 'border-emerald-200 hover:border-emerald-300',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    emoji: '🏛️',
    title: 'Sector Público y Organizaciones',
    situation:
      'Las computadoras de gestión necesitan optimizar el tiempo de servicio al ciudadano y mantener altos estándares de seguridad y eficiencia operativa.',
    value:
      'ByeBut mantiene el software y la navegación en dispositivos institucionales orientados al servicio público y la atención eficaz durante los turnos de atención.',
    features: [
      'Filtro de distracciones en horario de atención',
      'Horarios por turnos de servicio',
      'Reportes de uso de recursos de IT',
      'Cumplimiento y privacidad estricta',
    ],
    color: 'blue',
    gradient: 'from-blue-500/8 to-blue-600/4',
    border: 'border-blue-200 hover:border-blue-300',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    emoji: '👨‍👩‍👧‍👦',
    title: 'Hogares y Familias',
    situation:
      'Poner límites de pantalla en casa suele generar discusiones. Los padres buscan cuidar la salud digital de sus hijos con confianza y respeto a su privacidad.',
    value:
      'ByeBut ofrece un espacio de bienestar familiar donde los horarios se construyen juntos. Sin leer mensajes ni espiar fotos; con metas y logros gamificados.',
    features: [
      'Horarios consensuados en familia',
      'Privacidad 100% (cero espionaje)',
      'Rachas y medallas compartidas',
      'Modo cenas y descanso nocturno',
    ],
    color: 'violet',
    gradient: 'from-violet-500/8 to-violet-600/4',
    border: 'border-violet-200 hover:border-violet-300',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  {
    emoji: '💻',
    title: 'Profesionales y Equipos Remotos',
    situation:
      'Al trabajar desde casa en la misma computadora, las herramientas de trabajo y el ocio se mezclan y la jornada nunca parece terminar.',
    value:
      'ByeBut separa tus entornos digitales de trabajo y descanso en tu computadora, permitiéndote cerrar la jornada automáticamente y recuperar tu tiempo.',
    features: [
      'Separación de perfiles (trabajo / ocio)',
      'Bloques de deep work autogestionados',
      'Ritual de cierre digital de jornada',
      'Compatible con Windows, macOS y Linux',
    ],
    color: 'emerald',
    gradient: 'from-emerald-500/8 to-emerald-600/4',
    border: 'border-emerald-200 hover:border-emerald-300',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
];

export function UseCases() {
  return (
    <section id="use-cases" className="py-24 bg-white relative overflow-hidden">
      <div className="max-w-6xl mx-auto px-5 relative z-10">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              ADAPTABILIDAD UNIVERSAL
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Una sola plataforma para cada entorno
            </h2>
            <p className="text-lg text-slate-600">
              La misma tecnología en la que confían empresas e instituciones líderes, disponible
              para tu aula, equipo o familia.
            </p>
          </ScrollReveal>
        </div>

        {/* Use Cases Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          {useCases.slice(0, 3).map((uc, idx) => (
            <ScrollReveal key={uc.title} direction="up" delay={idx * 100}>
              <article
                className={`bg-gradient-to-br ${uc.gradient} rounded-3xl p-8 border ${uc.border} hover:shadow-xl transition-all duration-300 h-full flex flex-col justify-between`}
              >
                <div>
                  <div className="text-4xl mb-4" role="img" aria-label={uc.title}>
                    {uc.emoji}
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-3">{uc.title}</h3>
                  <p className="text-xs text-slate-500 mb-3 leading-relaxed">{uc.situation}</p>
                  <p className="text-xs text-slate-700 font-medium mb-6 leading-relaxed bg-white/70 p-3.5 rounded-2xl border border-slate-200/60">
                    {uc.value}
                  </p>
                </div>
                <div className="space-y-2 pt-4 border-t border-slate-200/50">
                  {uc.features.map((f) => (
                    <div key={f} className="text-xs text-slate-600 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>

        {/* Bottom 2 Centered */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
          {useCases.slice(3, 5).map((uc, idx) => (
            <ScrollReveal key={uc.title} direction="up" delay={(idx + 3) * 100}>
              <article
                className={`bg-gradient-to-br ${uc.gradient} rounded-3xl p-8 border ${uc.border} hover:shadow-xl transition-all duration-300 h-full flex flex-col justify-between`}
              >
                <div>
                  <div className="text-4xl mb-4" role="img" aria-label={uc.title}>
                    {uc.emoji}
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-3">{uc.title}</h3>
                  <p className="text-xs text-slate-500 mb-3 leading-relaxed">{uc.situation}</p>
                  <p className="text-xs text-slate-700 font-medium mb-6 leading-relaxed bg-white/70 p-3.5 rounded-2xl border border-slate-200/60">
                    {uc.value}
                  </p>
                </div>
                <div className="space-y-2 pt-4 border-t border-slate-200/50">
                  {uc.features.map((f) => (
                    <div key={f} className="text-xs text-slate-600 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
