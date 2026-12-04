export interface Author {
  name: string;
  role: string;
  avatar: string;
  bio?: string;
  twitter?: string;
  linkedin?: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category:
    'Control Parental' | 'Bienestar Digital' | 'Seguridad' | 'Familia' | 'Inteligencia Artificial';
  categoryColor: {
    bg: string;
    text: string;
    border: string;
    glow: string;
  };
  date: string;
  publishedAt: string;
  readTime: string;
  author: Author;
  coverImage?: string;
  featured?: boolean;
  tags: string[];
  keyTakeaways: string[];
  segment?:
    | 'families'
    | 'enterprise'
    | 'schools'
    | 'government'
    | 'healthcare'
    | 'casino'
    | 'retail'
    | 'office'
    | 'video-studio'
    | 'tech-startups'
    | 'web3'
    | 'esg';
  content: {
    introduction: string;
    sections: {
      heading: string;
      paragraphs: string[];
      callout?: {
        type: 'info' | 'warning' | 'tip' | 'quote';
        title?: string;
        text: string;
      };
      bulletPoints?: string[];
    }[];
    conclusion: string;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
    keywords: string[];
  };
}

export const BLOG_AUTHORS: Record<string, Author> = {
  diego: {
    name: 'Dr. Diego Morales',
    role: 'Especialista en Ciberseguridad & Arquitectura Local-First',
    avatar:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&auto=format&fit=crop&q=80',
    bio: 'Investigador en privacidad de datos infantil y sistemas criptográficos distribuidos con más de 12 años de trayectoria.',
    twitter: 'https://twitter.com/byebut',
    linkedin: 'https://linkedin.com/company/byebut',
  },
  valeria: {
    name: 'Lic. Valeria Benítez',
    role: 'Psicóloga Infantil & Consultora de Bienestar Digital',
    avatar:
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    bio: 'Especialista en desarrollo cognitivo infantil, mediación de pantallas y dinámicas familiares en la era digital.',
    twitter: 'https://twitter.com/byebut',
    linkedin: 'https://linkedin.com/company/byebut',
  },
  martin: {
    name: 'Martín Soria',
    role: 'Lead AI Engineer en ByeBut',
    avatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    bio: 'Ingeniero de software especializado en modelos de lenguaje ligeros on-device y sistemas embebidos de alto rendimiento.',
    twitter: 'https://twitter.com/byebut',
    linkedin: 'https://linkedin.com/company/byebut',
  },
};

export const BLOG_POSTS: BlogPost[] = [
  {
    id: '1',
    slug: 'por-que-elegimos-local-first-para-byebut',
    title: 'Por Qué Elegimos una Arquitectura Local-First para Proteger a tu Familia',
    excerpt:
      'Descubre por qué procesar los datos directamente en el dispositivo (sin enviarlos a la nube) es la única manera éticamente responsable de proteger la privacidad de los menores.',
    category: 'Seguridad',
    categoryColor: {
      bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      text: 'text-emerald-600 dark:text-emerald-400',
      border: 'border-emerald-500/20',
      glow: 'shadow-emerald-500/10',
    },
    date: '14 de Agosto, 2026',
    publishedAt: '2026-08-14T08:00:00Z',
    readTime: '6 min de lectura',
    featured: true,
    segment: 'families',
    author: BLOG_AUTHORS.diego,
    tags: ['Local-First', 'Privacidad', 'Criptografía', 'Seguridad Infantil', 'Zero Knowledge'],
    keyTakeaways: [
      'Las aplicaciones tradicionales de control parental envían historiales, mensajes y capturas a servidores centralizados vulnerables a filtraciones.',
      'El modelo Local-First ejecuta el motor de IA y el análisis semántico 100% dentro del hardware del dispositivo.',
      'Solo se transmiten alertas encriptadas de extremo a extremo (E2E) con llaves que únicamente poseen los padres.',
      'Cumple estrictamente con regulaciones globales como COPPA, GDPR-K y estándares de soberanía digital.',
    ],
    content: {
      introduction:
        'En los últimos años, la industria del software de control parental ha crecido exponencialmente. Sin embargo, detrás de muchas soluciones populares se esconde un secreto incómodo: para ofrecer "monitoreo", suben gigabytes de datos privados, fotos, historiales de chat y ubicaciones de menores a servidores en la nube. En ByeBut, decidimos romper radicalmente con este paradigma mediante una arquitectura Local-First.',
      sections: [
        {
          heading: 'El Dilema de la Privacidad en el Monitoreo Infantil',
          paragraphs: [
            'Cuando un padre busca proteger a su hijo de peligros como el ciberacoso o el grooming, la solución nunca debería ser convertir el teléfono del menor en un dispositivo de espionaje comercial.',
            'Los servidores centrales representan un único punto de fallo (Single Point of Failure). Si una base de datos centralizada sufre una filtración, la vida íntima de miles de niños queda expuesta a ciberdelincuentes.',
          ],
          callout: {
            type: 'warning',
            title: 'El Riesgo Oculto de la Nube',
            text: 'Más de 14 empresas líderes de control parental han sufrido brechas de seguridad exponiendo más de 40 millones de registros de menores entre 2021 y 2025.',
          },
        },
        {
          heading: '¿Qué Significa Realmente "Local-First" en ByeBut?',
          paragraphs: [
            'Local-First no es un simple eslogan de marketing: es un principio fundamental de diseño de software. Significa que todos los cálculos, la indexación de eventos y la inferencia del modelo de IA ocurren en el propio teléfono o tablet.',
            'Utilizamos un micro-motor nativo y modelos neurales optimizados de ultra bajo consumo que procesan texto e interacciones en milisegundos sin consumir batería excesiva.',
          ],
          bulletPoints: [
            'Inferencia Neuronal Local: Análisis semántico en tiempo real con modelos directos en el dispositivo.',
            'Almacenamiento Cifrado Local: Base de datos local blindada con claves protegidas por el hardware de seguridad del dispositivo.',
            'Sincronización Segura: Los reportes de incidentes se transmiten directamente al dispositivo del tutor mediante túneles directos cifrados.',
            'Cero Telemetría Invasiva: Ningún empleado ni servidor de ByeBut puede descifrar o inspeccionar el contenido de tu familia.',
          ],
        },
        {
          heading: 'Beneficios Tangibles para las Familias',
          paragraphs: [
            'Al eliminar la dependencia constante de servidores remotos, ByeBut funciona a la perfección incluso sin conexión a internet, en modo avión o con conectividad limitada.',
            'Además, la latencia de respuesta ante una situación de riesgo es prácticamente instantánea (< 5ms), permitiendo bloquear contenido peligroso antes de que aparezca en pantalla.',
          ],
          callout: {
            type: 'quote',
            text: '"La mejor manera de proteger un secreto es no recolectarlo en primer lugar. ByeBut demuestra que la seguridad infantil y la privacidad absoluta pueden coexistir."',
          },
        },
      ],
      conclusion:
        'Elegir Local-First fue la decisión técnica más desafiante de nuestro equipo, pero también la más satisfactoria. Creemos firmemente que el futuro de la tecnología familiar pertenece a sistemas que respetan la dignidad humana y los derechos digitales de las nuevas generaciones.',
    },
    seo: {
      metaTitle: 'Por Qué Elegimos Local-First para ByeBut | Blog de Seguridad Digital',
      metaDescription:
        'Análisis profundo sobre la arquitectura Local-First de ByeBut: cómo protegemos a los menores con IA on-device sin almacenar datos en la nube.',
      keywords: [
        'local first',
        'control parental seguro',
        'privacidad infantil',
        'ciberseguridad familiar',
        'byebut blog',
      ],
    },
  },
  {
    id: '2',
    slug: '5-estrategias-para-conversaciones-saludables-sobre-pantallas',
    title: '5 Estrategias para Conversaciones Saludables sobre Pantallas sin Conflictos',
    excerpt:
      'Una guía práctica basada en psicología del desarrollo para acordar límites de tiempo digital en familia desde la empatía y la colaboración.',
    category: 'Bienestar Digital',
    categoryColor: {
      bg: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
      text: 'text-violet-600 dark:text-violet-400',
      border: 'border-violet-500/20',
      glow: 'shadow-violet-500/10',
    },
    date: '28 de Julio, 2026',
    publishedAt: '2026-07-28T10:00:00Z',
    readTime: '5 min de lectura',
    featured: false,
    segment: 'families',
    author: BLOG_AUTHORS.valeria,
    tags: ['Crianza Consciente', 'Bienestar Digital', 'Límites Saludables', 'Comunicación'],
    keyTakeaways: [
      'Establecer límites dictatoriales suele generar conductas de ocultamiento y desconfianza en niños y adolescentes.',
      'El co-diseño de acuerdos digitales permite que los hijos se sientan escuchados y asuman responsabilidad activa.',
      'Diferenciar entre "tiempo pasivo" (scrolling infinito) y "tiempo creativo" (programación, arte digital, estudio).',
      'Crear zonas y horarios libres de pantallas para toda la familia fortalece los vínculos afectivos.',
    ],
    content: {
      introduction:
        'Para muchas familias, la hora de apagar la consola o guardar el celular se convierte en el momento más tenso del día. Los gritos, la frustración y los portazos suelen ser el síntoma de una desconexión en cómo nos comunicamos respecto a la tecnología. En esta guía, exploramos 5 estrategias respaldadas por la psicología contemporánea para transformar estos conflictos en acuerdos de respeto mutuo.',
      sections: [
        {
          heading: '1. Pasar del Monitoreo Punitivo a la Alianza de Autocuidado',
          paragraphs: [
            'Los niños y adolescentes perciben el bloqueo abrupto como un castigo injusto. El primer paso es explicar el "por qué" detrás del límite: la necesidad de sueño reparador, el descanso visual y la preservación del estado de ánimo.',
            'Cuando los hijos comprenden que las aplicaciones están diseñadas con bucles dopaminérgicos para retener su atención a la fuerza, entienden que ByeBut no es un policía, sino un escudo que los ayuda a recuperar su libertad.',
          ],
        },
        {
          heading: '2. Co-crear el "Contrato Digital Familiar"',
          paragraphs: [
            'Siéntense juntos a redactar las reglas de convivencia digital. Involucrar a los hijos en la definición de horarios de juego, estudio y desconexión incrementa en un 80% su compromiso a cumplirlas.',
          ],
          bulletPoints: [
            'Definir horarios sin dispositivos durante las comidas y 60 minutos antes de dormir.',
            'Establecer recompensas positivas por completar metas escolares antes del tiempo recreativo.',
            'Regla de reciprocidad: los adultos también deben respetar las zonas libres de pantallas.',
          ],
          callout: {
            type: 'tip',
            title: 'Consejo Práctico',
            text: 'Crea un rincón físico de carga común fuera de las habitaciones para que todos los dispositivos descansen de noche.',
          },
        },
        {
          heading: '3. Distinguir Calidad de Contenido vs. Cantidad de Horas',
          paragraphs: [
            'No todas las horas frente a una pantalla son iguales. Dos horas aprendiendo a programar o editando un video tienen un impacto cognitivo muy diferente a dos horas consumiendo clips automáticos en TikTok.',
            'ByeBut permite categorizar el uso inteligente, otorgando flexibilidad a las actividades creativas mientras limita los algoritmos adictivos.',
          ],
        },
      ],
      conclusion:
        'La tecnología no es el enemigo; es una herramienta poderosa que requiere aprendizaje y guía. Al cultivar una comunicación abierta y transparente, enseñamos a nuestros hijos a desarrollar una relación madura y saludable con el mundo digital.',
    },
    seo: {
      metaTitle: '5 Estrategias para Conversaciones Saludables sobre Pantallas | ByeBut',
      metaDescription:
        'Aprende a establecer límites de tiempo de pantalla en familia sin peleas. Consejos de psicología infantil y bienestar digital.',
      keywords: [
        'bienestar digital',
        'limites de pantalla',
        'crianza digital',
        'control parental positivo',
        'familia y tecnologia',
      ],
    },
  },
  {
    id: '3',
    slug: 'como-funciona-la-encriptacion-e2e-en-byebut',
    title: 'Cómo Funciona la Encriptación de Extremo a Extremo en ByeBut',
    excerpt:
      'Una inmersión conceptual en nuestro protocolo de cifrado de cero conocimiento, generación de claves criptográficas y sincronización segura sin servidores intermedios.',
    category: 'Seguridad',
    categoryColor: {
      bg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
      text: 'text-blue-600 dark:text-blue-400',
      border: 'border-blue-500/20',
      glow: 'shadow-blue-500/10',
    },
    date: '10 de Junio, 2026',
    publishedAt: '2026-06-10T12:00:00Z',
    readTime: '7 min de lectura',
    featured: false,
    segment: 'families',
    author: BLOG_AUTHORS.martin,
    tags: ['Cifrado E2E', 'Criptografía', 'Privacidad', 'Seguridad Digital', 'Protección Familiar'],
    keyTakeaways: [
      'Utilizamos protocolos de cifrado asimétrico avanzados para garantizar que los reportes solo puedan ser leídos por los tutores.',
      'El agente de software nativo de bajo nivel garantiza seguridad, rendimiento óptimo y consumo de batería mínimo.',
      'El servidor de retransmisión actúa como un enrutador ciego que distribuye paquetes cifrados sin conocer su contenido.',
      'Las claves privadas de cifrado se almacenan localmente y nunca salen del hardware físico del usuario.',
    ],
    content: {
      introduction:
        'En la arquitectura de ByeBut, la seguridad no es una capa superficial añadida al final del desarrollo; es el pilar fundamental que garantiza la confidencialidad absoluta de tu familia. En este artículo, explicamos conceptualmente cómo protegen nuestros protocolos criptográficos de grado militar la información sin comprometer el rendimiento.',
      sections: [
        {
          heading: 'Criptografía de Clave Asimétrica y Cero Conocimiento',
          paragraphs: [
            'Cada vez que vinculas un dispositivo familiar, los equipos generan llaves de seguridad únicas protegidas directamente en los componentes físicos de seguridad del propio dispositivo.',
            'La clave privada parental jamás se comparte por la red ni se guarda en ningún servidor. Cuando se detecta un incidente, el agente cifra localmente el paquete y solo el dispositivo autorizado del tutor puede descifrarlo.',
          ],
          callout: {
            type: 'info',
            title: 'Transmisión Segura Blindada',
            text: 'Incluso si un tercero interceptara el tráfico de red, los paquetes son indescifrables y matemáticamente imposibles de leer sin la clave física correspondiente.',
          },
        },
        {
          heading: 'Un Agente Nativo de Ultra Bajo Consumo',
          paragraphs: [
            'El agente que resguarda la seguridad en el dispositivo infantil está diseñado para ser imperceptible: no ralentiza la ejecución de juegos, no consume batería de manera innecesaria y no interfiere con las actividades cotidianas.',
            'Gracias a su compilación nativa de bajo nivel, tiene una eficiencia insuperable sin requerir servicios pesados de ejecución en segundo plano.',
          ],
          bulletPoints: [
            'Tiempo de inicio del agente: instantáneo (< 15 milisegundos).',
            'Uso mínimo de memoria RAM en segundo plano.',
            'Consumo de batería imperceptible en el día a día.',
          ],
        },
      ],
      conclusion:
        'La combinación de diseño nativo de software y criptografía de vanguardia nos permite entregar un producto que es a la vez ultra veloz, extremadamente robusto y 100% respetuoso con la privacidad de los menores.',
    },
    seo: {
      metaTitle: 'Cómo Funciona la Encriptación E2E en ByeBut | Arquitectura de Seguridad',
      metaDescription:
        'Detalles técnicos sobre el cifrado E2E de cero conocimiento y la protección de datos local en ByeBut. Seguridad total para la familia.',
      keywords: [
        'cifrado e2e',
        'seguridad digital',
        'criptografia infantil',
        'arquitectura local-first',
        'byebut tech',
      ],
    },
  },
  {
    id: '4',
    slug: 'el-impacto-del-tiempo-de-pantalla-en-el-desarrollo-infantil',
    title: 'El Impacto del Tiempo de Pantalla en el Desarrollo Cognitivo Infantil',
    excerpt:
      'Qué dice la neurociencia actual sobre el efecto de la estimulación digital temprana en la atención, la corteza prefrontal y el descanso profundo.',
    category: 'Familia',
    categoryColor: {
      bg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      text: 'text-amber-600 dark:text-amber-400',
      border: 'border-amber-500/20',
      glow: 'shadow-amber-500/10',
    },
    date: '18 de Mayo, 2026',
    publishedAt: '2026-05-18T09:00:00Z',
    readTime: '6 min de lectura',
    featured: false,
    segment: 'families',
    author: BLOG_AUTHORS.valeria,
    tags: ['Neurociencia', 'Desarrollo Infantil', 'Atención', 'Crianza Consciente'],
    keyTakeaways: [
      'La corteza prefrontal responsable del autocontrol y la toma de decisiones madura hasta los 25 años.',
      'El micro-estímulo continuo de videos cortos reduce el umbral de tolerancia al aburrimiento.',
      'La luz azul inhibe la síntesis de melatonina, reduciendo las fases de sueño REM esenciales para la consolidación de la memoria.',
      'El uso de herramientas de control adaptativo ayuda a los jóvenes a estructurar sus rutinas de estudio sin agotamiento mental.',
    ],
    content: {
      introduction:
        'El cerebro de un niño se desarrolla a una velocidad asombrosa, forjando millones de conexiones sinápticas cada segundo. La exposición indiscriminada a interfaces optimizadas para maximizar el tiempo de retención plantea interrogantes fundamentales para padres y educadores. Revisamos los hallazgos más sólidos de la neurociencia contemporánea.',
      sections: [
        {
          heading: 'La Plasticidad Neuronal y el Bucle de Gratificación Inmediata',
          paragraphs: [
            'Las redes sociales modernas utilizan algoritmos de refuerzo intermitente similares a los de las máquinas tragamonedas. Cada "swipe" activa descargas rápidas de dopamina.',
            'En cerebros en formación, esta hiperestimulación genera una alta resistencia a actividades de baja estimulación pero alto valor, como la lectura profunda, el dibujo o la resolución de problemas matemáticos.',
          ],
        },
        {
          heading: 'La Importancia Fundamental del Aburrimiento Creativo',
          paragraphs: [
            'Contrario a la creencia popular, el aburrimiento no es un estado negativo que deba eliminarse al instante con un teléfono. El aburrimiento es el catalizador biológico de la imaginación y la iniciativa personal.',
            'Cuando los niños tienen espacios desprovistos de pantallas, se ven impulsados a crear juegos propios, interactuar con su entorno físico y tolerar la frustración.',
          ],
          callout: {
            type: 'quote',
            text: '"Permitir que un niño se aburra es regalarle la oportunidad de descubrir qué cosas realmente le apasionan."',
          },
        },
      ],
      conclusion:
        'La meta no es aislar a los niños del mundo digital, sino brindarles el andamiaje necesario para que sean creadores y usuarios conscientes, no rehenes de los algoritmos.',
    },
    seo: {
      metaTitle: 'El Impacto del Tiempo de Pantalla en el Desarrollo Infantil | ByeBut',
      metaDescription:
        'Hallazgos de neurociencia sobre cómo las pantallas afectan la atención, el sueño y el desarrollo cognitivo en niños y jóvenes.',
      keywords: [
        'tiempo de pantalla',
        'desarrollo infantil',
        'neurociencia ninos',
        'adiccion a pantallas',
        'salud digital',
      ],
    },
  },
  {
    id: '5',
    slug: 'ia-on-device-vs-monitoreo-invasivo',
    title: 'IA On-Device vs. Monitoreo Invasivo: La Nueva Frontera de la Seguridad Parental',
    excerpt:
      'Por qué los detectores de anomalías en el borde superan con creces a las herramientas espía tradicionales en precisión, velocidad y ética.',
    category: 'Inteligencia Artificial',
    categoryColor: {
      bg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
      text: 'text-cyan-600 dark:text-cyan-400',
      border: 'border-cyan-500/20',
      glow: 'shadow-cyan-500/10',
    },
    date: '02 de Agosto, 2026',
    publishedAt: '2026-08-02T14:30:00Z',
    readTime: '6 min de lectura',
    featured: false,
    segment: 'families',
    author: BLOG_AUTHORS.diego,
    tags: ['IA On-Device', 'Inteligencia Artificial', 'Ética Digital', 'Edge Computing'],
    keyTakeaways: [
      'El spyware parental tradicional graba pantallas y pulsaciones de teclas de forma indiscriminada creando graves riesgos de seguridad.',
      'La IA en el borde (Edge AI) evalúa el contexto semántico sin registrar datos personales innecesarios.',
      'Distingue con precisión entre una conversación inocente y un intento de manipulación o intimidación.',
      'Garantiza autonomía y privacidad a los adolescentes mientras mantiene alertas críticas activas para los padres.',
    ],
    content: {
      introduction:
        'Durante décadas, el control parental estuvo dominado por programas intrusivos de tipo "keylogger" y bloqueadores DNS primitivos. Hoy, los avances en Edge AI (inteligencia artificial ejecutada localmente en microprocesadores NPU) permiten un enfoque cualitativamente superior: protección contextual inteligente que respeta la intimidad.',
      sections: [
        {
          heading: 'La Falsa Sensación de Seguridad del Monitoreo Masivo',
          paragraphs: [
            'Grabar todo lo que un hijo escribe genera gigabytes de ruido inmanejable para los padres y destruye la confianza familiar. Además, los filtros por palabras clave simples fallan constantemente ante el lenguaje coloquial, el sarcasmo y los emojis.',
            'Un modelo de lenguaje compacto on-device comprende el significado contextual: sabe si "estoy muriendo" se refiere a una expresión de risa o a una señal real de auxilio.',
          ],
        },
        {
          heading: 'Ventajas de la Inferencia en el Borde',
          paragraphs: [
            'Al correr en la NPU del dispositivo, el modelo analiza el flujo en tiempo real con latencia casi nula y cero costo de ancho de banda.',
          ],
          bulletPoints: [
            'Cero filtraciones en tránsito: La información no sale del procesador local.',
            'Comprensión Semántica Multimodal: Detección de patrones complejos de acoso.',
            'Autonomía Ética: El menor mantiene su privacidad mientras no se detecte un riesgo genuino de seguridad.',
          ],
        },
      ],
      conclusion:
        'La IA on-device transforma la seguridad parental de una herramienta de desconfianza a un asistente invisible y ético que protege lo que más importa.',
    },
    seo: {
      metaTitle: 'IA On-Device vs. Monitoreo Invasivo | ByeBut Blog',
      metaDescription:
        'Descubre las ventajas éticas y técnicas de la IA On-Device frente al spyware parental tradicional. Seguridad inteligente sin invasión.',
      keywords: [
        'ia on device',
        'control parental ia',
        'seguridad en el borde',
        'edge ai',
        'proteccion infantil',
      ],
    },
  },
];

export function getAllBlogPosts(): BlogPost[] {
  return BLOG_POSTS;
}

export function getBlogPostBySlug(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}

export function getFeaturedBlogPost(): BlogPost {
  return BLOG_POSTS.find((post) => post.featured) || BLOG_POSTS[0];
}

export function getRelatedBlogPosts(
  currentSlug: string,
  category: string,
  limit: number = 3
): BlogPost[] {
  const sameCategory = BLOG_POSTS.filter(
    (post) => post.slug !== currentSlug && post.category === category
  );
  if (sameCategory.length >= limit) {
    return sameCategory.slice(0, limit);
  }
  const others = BLOG_POSTS.filter(
    (post) => post.slug !== currentSlug && post.category !== category
  );
  return [...sameCategory, ...others].slice(0, limit);
}
