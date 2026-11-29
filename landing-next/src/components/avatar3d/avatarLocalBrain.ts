/**
 * avatarLocalBrain — respuestas locales del Avatar3D sin LLM.
 *
 * En producción el rust-llm-sidecar (:8092) no existe (es un servicio
 * local del monorepo), así que /api/llm/chat siempre cae al fallback
 * genérico. Este módulo responde FAQs de la landing de forma instantánea
 * y honesta: nunca inventa precios ni funciones — deriva a /pricing,
 * /contact, etc. Solo se usa para la mascota de la landing (soul != code).
 */

interface LocalBrainContext {
  page?: string;
  hint?: string;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

interface Rule {
  re: RegExp;
  reply: string | ((ctx: LocalBrainContext) => string);
}

const RULES: Rule[] = [
  {
    re: /^(hola+|buenas?|buen dia|buenos dias|que tal|qiubo|ey)\b/,
    reply:
      '¡Hola! Soy Bye, la mascota de ByeBut. Preguntame por planes, funciones o cómo funciona la plataforma.',
  },
  {
    re: /quien sos|tu nombre|como te llamas|quien eres/,
    reply:
      'Soy Bye, la mascota 3D de ByeBut. Te acompaño por la landing y puedo contarte qué hace la plataforma.',
  },
  {
    re: /^(chau|adios|nos vemos|hasta luego|bye)\b/,
    reply: '¡Gracias por pasar! Cuando quieras, estoy por acá.',
  },
  {
    re: /gracias|genial|perfecto|bárbaro|genialazo/,
    reply: 'De nada, para eso estoy.',
  },
  {
    re: /que es byebut|que es esto|en que consiste|de que se trata|plataforma|proyecto/,
    reply:
      'ByeBut es una plataforma de bienestar digital: ayuda a familias, escuelas y empresas a equilibrar pantallas, crear hábitos saludables y medir ahorro energético real. Probá el selector de segmentos para ver el camino de tu contexto.',
  },
  {
    re: /como funciona|como se usa|por donde empiezo|primeros pasos/,
    reply:
      'Elegí tu segmento en la home, mirá los beneficios y los planes en Precios. Si querés probarla, tocá Crear Cuenta arriba a la derecha.',
  },
  {
    re: /precio|pricing|plan|cuanto|valor|cuesta|suscripcion|pagar|tarifa/,
    reply:
      'Los planes y precios están en la sección Precios (link en el menú). Hay opciones para familias, escuelas y empresas — no te quiero tirar un número de memoria, mejor lo ves ahí actualizado.',
  },
  {
    re: /familia|hijos|niños|parental|control parental|menores/,
    reply:
      'Para familias ByeBut ofrece control parental y equilibrio de pantallas: horarios, límites y reportes claros. Está en Soluciones → Familias.',
  },
  {
    re: /escuela|aula|colegio|docente|alumno|estudiante/,
    reply:
      'Para escuelas hay gestión de dispositivos en aula, foco y reportes para docentes. Mirá Soluciones → Escuelas.',
  },
  {
    re: /empresa|trabajo|empleados|oficina|productividad|laburo/,
    reply:
      'Para empresas ByeBut mide bienestar laboral y ahorro energético del equipo. Hay paneles de ESG y ROI. Mirá Soluciones → Empresas o el ROI Calculator en Producto.',
  },
  {
    re: /salud|hospital|clinic|medico/,
    reply: 'ByeBut tiene una vertical de salud con compliance sanitario. Está en Soluciones → Salud.',
  },
  {
    re: /gobierno|municipio|estado|institucion/,
    reply:
      'Hay una vertical para gobierno con despliegue institucional. Está en Soluciones → Gobierno.',
  },
  {
    re: /retail|tienda|comercio|local/,
    reply: 'Para retail hay experiencia en punto de venta. Está en Soluciones → Retail.',
  },
  {
    re: /casino|juego|apuesta|gambling/,
    reply:
      'ByeBut tiene una vertical de gaming responsable para casino: herramientas de juego seguro. Está en Soluciones → Casino.',
  },
  {
    re: /esg|carbono|huella|energia|sostenibilidad|eco/,
    reply:
      'Medimos huella de carbono y ahorro energético de dispositivos y equipos — hay certificados ESG y un Energy Discovery en Producto.',
  },
  {
    re: /privacidad|datos|seguridad|encript|gdpr|cumplimiento/,
    reply:
      'La privacidad es central: cifrado de extremo a extremo y cumplimiento GDPR/COPPA. Hay políticas legales en el footer del sitio.',
  },
  {
    re: /api|developer|integrar|sdk|documentacion/,
    reply:
      'Para developers está la sección Developers con APIs y documentación. También hay un FactCheck API en Producto.',
  },
  {
    re: /contacto|contact|hablar|soporte|ayuda|email|mail/,
    reply: 'Podés escribirnos desde la página de Contacto — el link está en el menú Empresa.',
  },
  {
    re: /registr|crear cuenta|signup|sign up|cuenta nueva/,
    reply: 'Para crear tu cuenta tocá el botón Crear Cuenta arriba a la derecha, o entrá a /signup.',
  },
  {
    re: /login|iniciar|ingresar|entrar|sesion|log in|sign in/,
    reply: 'Para ingresar tocá Iniciar Sesión arriba a la derecha, o entrá a /login.',
  },
  {
    re: /blog|novedades|noticias|articulo/,
    reply: 'Las últimas publicaciones están en el Blog — link en Recursos.',
  },
  {
    re: /roadmap|futuro|proximamente|novedades/,
    reply: 'El Roadmap público está en Recursos → Roadmap.',
  },
  {
    re: /quien esta detras|equipo|about|nosotros|empresa|startup/,
    reply: 'Información de la empresa y el equipo está en Nosotros — link en el menú Empresa.',
  },
  {
    re: /video|studio|generar video|ia generativa/,
    reply:
      'ByeBut tiene un Video Studio con generación de video por agentes — está en Producto → Video Studio.',
  },
  {
    re: /fact.?check|verific|fake|noticia/,
    reply:
      'Hay un FactCheck API de verificación factual soberana, pensado para B2B — está en Producto.',
  },
  {
    re: /web3|crypto|nft|wallet|blockchain|solana/,
    reply:
      'Hay exploración Web3: wallet, NFTs y mineros con micro-yield. Mirá el segmento Tecnología e impacto en la home.',
  },
  {
    re: /oferta|descuento|promo|gratis|free|trial/,
    reply:
      'Hay un plan gratuito para empezar — los detalles de cada plan están en Precios.',
  },
];

/**
 * Devuelve una respuesta local si el mensaje matchea una FAQ de la
 * landing; null si no — en ese caso sigue el camino del LLM/fallback.
 */
export function tryAvatarLocalReply(
  message: string,
  _context?: LocalBrainContext
): string | null {
  const m = normalize(message.trim());
  if (!m) return null;
  for (const rule of RULES) {
    if (rule.re.test(m)) {
      return typeof rule.reply === 'function' ? rule.reply(_context ?? {}) : rule.reply;
    }
  }
  return null;
}
