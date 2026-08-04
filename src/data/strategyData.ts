import { StrategySection, LATAMDifferentiator, ProductFlowStep, Testimonial, PricingPlan, FamilyChallenge, KidHabit, Recommendation } from '../types';

export const valueProposition = {
  mainPhrase: "Transformamos el tiempo de pantalla de un motivo de pelea en un juego de equipo familiar.",
  shortDescription: "ByeBut es la plataforma de bienestar digital familiar que reemplaza los bloqueos autoritarios por desafíos colaborativos, gamificación positiva y hábitos reales adaptados a la cultura latinoamericana.",
  latamHook: "En LATAM, la familia es un equipo. No controlamos; crecemos juntos.",
};

export const differentiators: LATAMDifferentiator[] = [
  {
    concept: "Filosofía de Control",
    traditionalWay: "Punitiva y basada en el espionaje silencioso de chats y bloqueos automáticos hostiles.",
    byeButWay: "Formativa y transparente, basada en acuerdos negociados y alertas preventivas negociables.",
    whyLatam: "El control extremo fractura la confianza. El diálogo y la mediación forman carácter y responsabilidad."
  },
  {
    concept: "Dinámica Diaria",
    traditionalWay: "Discusiones a la hora de comer o dormir: 'Apaga el celular' -> Gritos -> Frustración.",
    byeButWay: "Desafíos gamificados: 'Cena sin Pantallas' en el que todos (padres e hijos) participan para ganar XP familiar.",
    whyLatam: "En LATAM, las comidas y las reuniones son sagradas. La desconexión debe ser colectiva, no un castigo individual."
  },
  {
    concept: "Sistema de Recompensas",
    traditionalWay: "Ninguno, o simplemente 'devolución' del tiempo confiscado si se portan bien.",
    byeButWay: "Economía de fichas familiar: los hijos acumulan 'ByeButs' por hábitos desconectados y los canjean por premios reales acordados.",
    whyLatam: "Fomenta la negociación sana de prioridades y el esfuerzo recompensado en lugar del derecho automático."
  },
  {
    concept: "Adaptación Cultural",
    traditionalWay: "Apps en inglés, rígidas, diseñadas para hogares hiper-individualistas anglosajones.",
    byeButWay: "Integración de abuelos/tíos, desafíos de fútbol o domingos de asado, y recomendaciones empáticas escritas en español local.",
    whyLatam: "La crianza en América Latina es de red extendida. El bienestar digital requiere la participación de todo el entorno familiar."
  }
];

export const landingSections = {
  problem: {
    title: "¿El tiempo de pantalla se convirtió en el principal conflicto de tu hogar?",
    subtitle: "La crianza en la era digital no tiene por qué ser una batalla constante.",
    painPoints: [
      {
        title: "El círculo de la culpa familiar",
        desc: "Ponés límites estrictos, tus hijos se frustran y buscan formas de saltárselos, vos te sentís culpable y terminás cediendo. Nadie gana."
      },
      {
        title: "La desatención reactiva",
        desc: "Padres trabajando pegados al celular mientras exigen a los niños que lo apaguen. Falta un ejemplo coherente que inspire cambio."
      },
      {
        title: "Las aplicaciones que parecen cárceles",
        desc: "Herramientas frías que vigilan a tus hijos como sospechosos, destruyendo la confianza mutua y enseñándoles solo a ocultar cosas."
      }
    ]
  },
  solution: {
    title: "La Alternativa Positiva: Bienestar Co-creado",
    subtitle: "ByeBut reinventa las reglas del juego digital para que tu familia viva más presente.",
    features: [
      {
        title: "Desafíos Familiares Gamificados",
        desc: "Misiones semanales como 'Desconexión Deportiva' o 'Lectura Nocturna'. Si el equipo familiar cumple, todos desbloquean beneficios."
      },
      {
        title: "Reportes Inteligentes Sin Espionaje",
        desc: "Estadísticas claras de uso presentadas de forma didáctica para sentarse a conversar el domingo, no para castigar el lunes."
      },
      {
        title: "Asistente de Crianza Empático",
        desc: "Consejos prácticos en audio y texto adaptados a cada edad, redactados por psicólogos especialistas en la cultura latinoamericana."
      }
    ]
  },
  howItWorks: [
    {
      step: "01",
      title: "Creen el Equipo Familiar",
      desc: "Instalan ByeBut, configuran los perfiles de padres e hijos y definen juntos un nombre divertido para el equipo familiar."
    },
    {
      step: "02",
      title: "Negocien los Acuerdos",
      desc: "La app guía una dinámica interactiva de 5 minutos para acordar zonas libres de pantallas (almuerzos, tareas y antes de dormir)."
    },
    {
      step: "03",
      title: "Jueguen y Sumen Puntos",
      desc: "Los chicos registran hábitos saludables del mundo real. Cumplir los acuerdos les otorga XP y 'ByeBut Coins' para su catálogo de premios."
    },
    {
      step: "04",
      title: "Celebren el Éxito",
      desc: "Revisen los reportes conjuntos, aprueben las recompensas bien ganadas y ajusten el nivel de dificultad familiar."
    }
  ]
};

export const productFlows = {
  parent: [
    {
      actor: 'padre',
      title: "Configuración Inicial de Acuerdos",
      desc: "El padre selecciona plantillas sugeridas en lugar de crear prohibiciones vacías. Ejemplo: 'Cena sin pantallas'.",
      action: "Establecer Desafío 'Almuerzo Familiar'"
    },
    {
      actor: 'padre',
      title: "Recepción de Alertas Inteligentes",
      desc: "Recibe un consejo constructivo en vez de un aviso de bloqueo: 'Tu hijo lleva 2 horas jugando. Sugiérele el desafío de dibujo de 15 minutos'.",
      action: "Enviar Sugerencia Positiva"
    },
    {
      actor: 'padre',
      title: "Aprobación de Recompensas",
      desc: "Aprueba las recompensas solicitadas por el hijo usando las monedas que este ganó legítimamente con sus buenos hábitos.",
      action: "Validar Premio 'Tarde de Helado'"
    }
  ] as ProductFlowStep[],
  child: [
    {
      actor: 'hijo',
      title: "Personalización de Avatar y Rol",
      desc: "El niño crea su personaje y elige su rol en la familia (ej. 'Guardián del Almuerzo Sin Pantallas').",
      action: "Personalizar Avatar"
    },
    {
      actor: 'hijo',
      title: "Cumplimiento de Hábitos Desconectados",
      desc: "Marca hábitos completados del mundo real (como leer, hacer ejercicio, o pasear a la mascota) para ganar XP.",
      action: "Marcar 'Hacer la Cama (+15 XP)'"
    },
    {
      actor: 'hijo',
      title: "Canje del Botín",
      desc: "Visita la tienda familiar para solicitar un premio físico o de tiempo extra con las monedas ganadas.",
      action: "Solicitar Recompensa 'Elegir Película el Sábado'"
    }
  ] as ProductFlowStep[],
  collaboration: [
    {
      actor: 'colaboracion',
      title: "El Acuerdo del Fin de Semana",
      desc: "Ambas partes firman un 'Pacto de Pantallas' interactivo donde también los padres se comprometen a dejar el celular a ciertas horas.",
      action: "Firmar Pacto Semanal"
    },
    {
      actor: 'colaboracion',
      title: "La Caza del Tesoro de XP",
      desc: "Desafío colectivo de fin de semana donde si la familia acumula 1000 XP sin exceder el tiempo de ocio digital, ganan una pizza familiar.",
      action: "Iniciar Desafío Familiar"
    }
  ] as ProductFlowStep[]
};

export const testimonials: Testimonial[] = [
  {
    name: "Gabriela Mendoza",
    location: "Guadalajara, México",
    role: "Madre de Mateo (11) y Sofía (14)",
    text: "Antes de ByeBut, la hora de la comida era un ring de boxeo. Apagar los teléfonos generaba portazos. Ahora, jugamos a ver quién acumula más puntos de desconexión. La dinámica de equipo cambió por completo nuestra comunicación.",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=120"
  },
  {
    name: "Andrés Silva",
    location: "Santiago, Chile",
    role: "Padre de Joaquín (9)",
    text: "Lo que más valoro es que la app no espía. Joaquín sabe exactamente qué mide y por qué. Él mismo me recuerda cuando yo rompo el acuerdo familiar de no usar el celular en la mesa. Nos educamos mutuamente.",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120"
  },
  {
    name: "Dra. Liliana Restrepo",
    location: "Bogotá, Colombia",
    role: "Psicóloga Infantil y Consultora Escolar",
    text: "El control parental tradicional genera adolescentes expertos en burlar sistemas y resentimiento. ByeBut se basa en la autorregulación y la economía de fichas, metodologías que de verdad construyen hábitos sanos a largo plazo.",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=120"
  }
];

export const pricingPlans: PricingPlan[] = [
  {
    name: "Plan Familiar Gratuito",
    price: "$0",
    period: "para siempre",
    description: "Para dar los primeros pasos en equipo y sembrar la semilla del bienestar digital.",
    features: [
      "Hasta 2 dispositivos familiares",
      "Tablero básico de logros y XP",
      "Pacto familiar interactivo básico",
      "Reportes semanales en pantalla",
      "Catálogo de recompensas personalizado"
    ],
    isPopular: false,
    ctaText: "Comenzar Gratis"
  },
  {
    name: "Premium Familiar LATAM",
    price: "$4.99",
    period: "mes",
    description: "Desbloquea el poder completo de la gamificación y las recomendaciones inteligentes adaptadas.",
    features: [
      "Dispositivos ilimitados (¡incluye tíos y abuelos!)",
      "Asistente de Inteligencia Empática para padres",
      "Desafíos colaborativos premium ilimitados",
      "Módulo de exportación de reportes PDF/Excel",
      "Alertas preventivas y notificaciones humanizadas",
      "Acceso prioritario a talleres con psicopedagogos"
    ],
    isPopular: true,
    badge: "SÚPER FAMILIAR",
    ctaText: "Prueba 14 días gratis"
  },
  {
    name: "Alianza Escuela + Comunidad",
    price: "Consultar",
    period: "institución",
    description: "Para colegios comprometidos con la ciudadanía digital y la reducción del cyberbullying.",
    features: [
      "Plataforma unificada para docentes y familias",
      "Desafíos inter-escolares de bienestar digital",
      "Talleres de formación para padres y estudiantes",
      "Reportes anónimos de salud digital escolar",
      "Soporte pedagógico personalizado continuo"
    ],
    isPopular: false,
    ctaText: "Agendar Demo"
  }
];

export const defaultSimulatorChallenges: FamilyChallenge[] = [
  {
    id: "c1",
    title: "Almuerzo en Sagrado",
    description: "Cero pantallas en la mesa durante la comida familiar. Toda la familia debe comprometerse.",
    xpReward: 250,
    durationDays: 7,
    category: "almuerzos",
    completedParents: false,
    completedKids: false,
    status: "active"
  },
  {
    id: "c2",
    title: "Lectores del Mañana",
    description: "Cambiar 30 minutos de TikTok/YouTube por 30 minutos de lectura analógica antes de dormir.",
    xpReward: 300,
    durationDays: 5,
    category: "lectura",
    completedParents: false,
    completedKids: false,
    status: "active"
  },
  {
    id: "c3",
    title: "Caminata Deportiva Colectiva",
    description: "Salir al parque sin celulares por 45 minutos a caminar o jugar fútbol en familia.",
    xpReward: 400,
    durationDays: 3,
    category: "movimiento",
    completedParents: false,
    completedKids: false,
    status: "pending"
  }
];

export const defaultKidHabits: KidHabit[] = [
  { id: "h1", name: "Leer 15 páginas de un libro", category: "Lectura", xp: 30, claimedToday: false },
  { id: "h2", name: "Limpiar y ordenar mi cuarto", category: "Responsabilidad", xp: 40, claimedToday: false },
  { id: "h3", name: "Hacer 30 minutos de ejercicio físico", category: "Salud", xp: 50, claimedToday: false },
  { id: "h4", name: "Pasear a la mascota sin el teléfono", category: "Naturaleza", xp: 35, claimedToday: false },
  { id: "h5", name: "Terminar la tarea escolar antes de cenar", category: "Estudio", xp: 45, claimedToday: false }
];

export const defaultRecommendations: Recommendation[] = [
  {
    id: "r1",
    trigger: "Detección de uso prolongado en apps de videos cortos a las 10 PM",
    suggestion: "Hola, mamá/papá. Mateo lleva más de 90 minutos en TikTok hoy. No lo desconectes a la fuerza; invítalo a jugar la 'Trivia Familiar Express de 5 Preguntas' en ByeBut para relajar su mente antes de dormir.",
    tone: "empathy"
  },
  {
    id: "r2",
    trigger: "Finde familiar con clima excelente detectado",
    suggestion: "¡Hola! Se pronostica un fin de semana hermoso. ¿Qué tal si activas el desafío de 'Cazadores de Árboles'? Ganarán doble XP si suben fotos de hojas de árboles locales a su diario familiar.",
    tone: "gamified"
  },
  {
    id: "r3",
    trigger: "Consistencia baja en desafíos de lectura",
    suggestion: "Notamos que el desafío de lectura nocturna ha estado inactivo. Recuerda que los niños aprenden con el ejemplo. Prueba leer junto a Sofía 15 minutos hoy. ¡Tú también sumas puntos para el equipo!",
    tone: "practical"
  }
];

export const extraHighImpactFeatures = [
  {
    id: "extra-1",
    title: "El 'Abuela Mode' (Red de Cuidado Extendida)",
    description: "Permite integrar a tíos, abuelos o cuidadores en la economía familiar de ByeBut. Los abuelos pueden validar hábitos offline (ej. 'Comió toda la sopa' o 'Ayudó en el jardín') y otorgar 'monedas de abuela' especiales que valen el doble de cariño.",
    impact: "Alta Retención y Adopción Colectiva",
    retentionConcept: "En América Latina la crianza es comunitaria. Darle un rol activo a los abuelos fideliza a toda la familia y disminuye la brecha generacional digital."
  },
  {
    id: "extra-2",
    title: "Moneda de Cambio Familiar ('ByeBut Token')",
    description: "Una cripto-simulada educativa. Los niños no solo ganan premios, sino que aprenden finanzas básicas digitales: pueden ahorrar, donar monedas a causas benéficas reales patrocinadas, o invertirlas en desafíos familiares grupales.",
    impact: "Educación Financiera y Propósito Social",
    retentionConcept: "Los adolescentes se cansan rápido de premios básicos. Darle un valor transaccional, de ahorro y con propósito comunitario eleva el compromiso de los 12 a 16 años."
  },
  {
    id: "extra-3",
    title: "Liga de Escuelas Saludables",
    description: "Los colegios inscritos pueden lanzar 'Zonas Libres de Pantallas' durante el recreo. Los alumnos compiten por aulas, no individualmente, para ganar equipamiento deportivo o días de vestimenta libre en el colegio.",
    impact: "Crecimiento Orgánico B2B2C",
    retentionConcept: "Elimina la fricción de la prohibición escolar convirtiéndola en un logro colectivo. Los chicos se motivan entre ellos porque hay orgullo escolar en juego."
  },
  {
    id: "extra-4",
    title: "Pactos de Reciprocidad Padres-Hijos",
    description: "Desafíos cruzados. Si el hijo reduce 1 hora de videojuegos, el padre se compromete a apagar las notificaciones de su correo de trabajo de 6 PM a 9 PM. Si alguno falla, el otro cobra una penalización divertida en la vida real.",
    impact: "Confianza Simétrica Absoluta",
    retentionConcept: "Rompe la asimetría del control parental. Los hijos respetan más las reglas cuando ven que los adultos también se esfuerzan y juegan bajo las mismas condiciones."
  }
];
