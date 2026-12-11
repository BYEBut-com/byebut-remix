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
