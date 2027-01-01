/**
 * dominio-heuristics.ts — Registro heurístico de blueprints de dominio,
 * detección por similitud de tokens (Jaccard + alias de marca),
 * construcción híbrida de entidades/páginas y scraping semántico opcional.
 */

import type { EntitySpec, PageSpec } from './generatorEngine.js';

export interface DomainBlueprintDef {
  domain: string;
  defaultName: string;
  entities: EntitySpec[];
  pages: PageSpec[];
  capabilities: string[];
  keywords: string[];
  /** Brand/app aliases ("como uber", "like airbnb") that strongly signal this domain. */
  aliases: string[];
  /** Optional extra capabilities inferred when an alias matches. */
  aliasExtraCaps?: Record<string, string[]>;
}

const DEFAULT_FIELDS: EntitySpec['fields'] = [
  { name: 'name', type: 'string' },
  { name: 'description', type: 'string', optional: true },
  { name: 'status', type: 'string', optional: true },
  { name: 'created_at', type: 'date' },
];

function makeEntity(name: string, extraFields?: EntitySpec['fields']): EntitySpec {
  return {
    name,
    fields: extraFields ?? DEFAULT_FIELDS.map((f) => ({ ...f })),
  };
}

function makePage(route: string, title: string, layout: PageSpec['layout']): PageSpec {
  return { route, title, layout, components: [] };
}

export const DOMAIN_BLUEPRINTS: Record<string, DomainBlueprintDef> = {
  family: {
    domain: 'family',
    defaultName: 'Family Control Hub',
    entities: [
      makeEntity('FamilyMember', [
        { name: 'name', type: 'string' },
        { name: 'role', type: 'string' },
        { name: 'age', type: 'number', optional: true },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('ScreenSession', [
        { name: 'device_id', type: 'string' },
        { name: 'duration_minutes', type: 'number' },
        { name: 'app_name', type: 'string', optional: true },
        { name: 'started_at', type: 'date' },
      ]),
      makeEntity('CarbonFootprint', [
        { name: 'energy_kwh', type: 'number' },
        { name: 'co2_grams', type: 'number' },
        { name: 'recorded_at', type: 'date' },
      ]),
      makeEntity('ByeToken', [
        { name: 'amount', type: 'number' },
        { name: 'reason', type: 'string' },
        { name: 'created_at', type: 'date' },
      ]),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/dashboard', 'Dashboard Familiar', 'dashboard'),
      makePage('/screen-time', 'Tiempo de Pantalla', 'dashboard'),
      makePage('/carbon', 'Huella de Carbono', 'dashboard'),
    ],
    capabilities: ['data_visualization', 'crud_api', 'export_reports'],
    keywords: [
      'familia',
      'familiar',
      'family',
      'hogar',
      'padre',
      'madre',
      'hijo',
      'hijos',
      'menor',
      'parental',
      'screen',
      'pantalla',
      'carbono',
      'carbon',
      'huella',
      'byetoken',
      'casa',
    ],
    aliases: ['byebut', 'qustodio', 'bark'],
  },
  school: {
    domain: 'school',
    defaultName: 'School Management Platform',
    entities: [
      makeEntity('Student'),
      makeEntity('Grade', [
        { name: 'student_id', type: 'uuid' },
        { name: 'subject', type: 'string' },
        { name: 'score', type: 'number' },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Attendance', [
        { name: 'student_id', type: 'uuid' },
        { name: 'date', type: 'date' },
        { name: 'present', type: 'boolean' },
      ]),
      makeEntity('Assignment', [
        { name: 'title', type: 'string' },
        { name: 'due_date', type: 'date' },
        { name: 'status', type: 'string', optional: true },
      ]),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/dashboard', 'Panel Escolar', 'dashboard'),
      makePage('/students', 'Estudiantes', 'dashboard'),
      makePage('/grades', 'Calificaciones', 'dashboard'),
    ],
    capabilities: ['data_visualization', 'crud_api', 'search'],
    keywords: [
      'escuela',
      'escolar',
      'school',
      'colegio',
      'alumno',
      'alumnos',
      'estudiante',
      'estudiantes',
      'student',
      'curso',
      'cursos',
      'course',
      'clase',
      'clases',
      'educacion',
      'notas',
      'calificaciones',
      'asistencia',
      'docente',
      'profesor',
      'aula',
    ],
    aliases: ['classroom', 'canvas', 'moodle'],
  },
  healthcare: {
    domain: 'healthcare',
    defaultName: 'Healthcare Clinic Portal',
    entities: [
      makeEntity('Patient'),
      makeEntity('Appointment', [
        { name: 'patient_id', type: 'uuid' },
        { name: 'scheduled_at', type: 'date' },
        { name: 'status', type: 'string' },
        { name: 'notes', type: 'string', optional: true },
      ]),
      makeEntity('Prescription', [
        { name: 'patient_id', type: 'uuid' },
        { name: 'medication', type: 'string' },
        { name: 'dosage', type: 'string' },
        { name: 'issued_at', type: 'date' },
      ]),
      makeEntity('Medication'),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/dashboard', 'Panel Clínico', 'dashboard'),
      makePage('/appointments', 'Turnos', 'dashboard'),
      makePage('/prescriptions', 'Recetas', 'dashboard'),
    ],
    capabilities: ['reservation_public', 'booking_system', 'crud_api'],
    keywords: [
      'salud',
      'health',
      'healthcare',
      'clinica',
      'clinic',
      'hospital',
      'paciente',
      'pacientes',
      'patient',
      'medico',
      'medica',
      'doctor',
      'turno',
      'turnos',
      'receta',
      'recetas',
      'medicamento',
      'consulta',
      'historia',
      'farmacia',
    ],
    aliases: ['doctoralia', 'zocdoc'],
  },
  'e-commerce': {
    domain: 'e-commerce',
    defaultName: 'Commerce Storefront',
    entities: [
      makeEntity('Product', [
        { name: 'name', type: 'string' },
        { name: 'price', type: 'number' },
        { name: 'stock', type: 'number' },
        { name: 'status', type: 'string', optional: true },
      ]),
      makeEntity('Order', [
        { name: 'customer_id', type: 'uuid' },
        { name: 'total', type: 'number' },
        { name: 'status', type: 'string' },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Customer'),
      makeEntity('Review', [
        { name: 'product_id', type: 'uuid' },
        { name: 'rating', type: 'number' },
        { name: 'comment', type: 'string', optional: true },
        { name: 'created_at', type: 'date' },
      ]),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/shop', 'Tienda', 'public'),
      makePage('/cart', 'Carrito', 'public'),
      makePage('/orders', 'Pedidos', 'dashboard'),
    ],
    capabilities: ['mercadopago_integration', 'inventory', 'search'],
    keywords: [
      'tienda',
      'store',
      'shop',
      'ecommerce',
      'e-commerce',
      'producto',
      'productos',
      'product',
      'catalogo',
      'carrito',
      'cart',
      'checkout',
      'venta',
      'ventas',
      'pedido',
      'pedidos',
      'compra',
      'compras',
      'stock',
      'inventario',
    ],
    aliases: ['shopify', 'mercadolibre', 'amazon', 'tiendanube', 'woocommerce'],
  },
  saas: {
    domain: 'saas',
    defaultName: 'SaaS Workspace Platform',
    entities: [
      makeEntity('User', [
        { name: 'email', type: 'string' },
        { name: 'name', type: 'string' },
        { name: 'role', type: 'string' },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Subscription', [
        { name: 'plan_id', type: 'uuid' },
        { name: 'status', type: 'string' },
        { name: 'started_at', type: 'date' },
      ]),
      makeEntity('Plan', [
        { name: 'name', type: 'string' },
        { name: 'price', type: 'number' },
        { name: 'interval', type: 'string' },
      ]),
      makeEntity('Invoice', [
        { name: 'amount', type: 'number' },
        { name: 'status', type: 'string' },
        { name: 'issued_at', type: 'date' },
      ]),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/dashboard', 'Dashboard', 'dashboard'),
      makePage('/billing', 'Facturación', 'dashboard'),
      makePage('/team', 'Equipo', 'dashboard'),
    ],
    capabilities: ['subscription_management', 'billing_system', 'mercadopago_integration'],
    keywords: [
      'saas',
      'suscripcion',
      'suscripciones',
      'subscription',
      'plan',
      'planes',
      'billing',
      'facturacion',
      'panel',
      'admin',
      'crm',
      'software',
      'workspace',
      'equipo',
      'team',
      'cliente',
      'clientes',
      'b2b',
    ],
    aliases: ['slack', 'notion', 'linear', 'hubspot', 'stripe'],
  },
  'real-estate': {
    domain: 'real-estate',
    defaultName: 'Real Estate Listings Portal',
    entities: [
      makeEntity('Property'),
      makeEntity('Listing', [
        { name: 'property_id', type: 'uuid' },
        { name: 'price', type: 'number' },
        { name: 'status', type: 'string' },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Agent'),
      makeEntity('Visit', [
        { name: 'listing_id', type: 'uuid' },
        { name: 'scheduled_at', type: 'date' },
        { name: 'status', type: 'string' },
      ]),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/listings', 'Propiedades', 'public'),
      makePage('/map', 'Mapa', 'public'),
      makePage('/my-visits', 'Mis Visitas', 'dashboard'),
    ],
    capabilities: ['booking_system', 'search', 'maps'],
    keywords: [
      'inmobiliaria',
      'propiedad',
      'propiedades',
      'property',
      'alquiler',
      'alquileres',
      'departamento',
      'casa',
      'casas',
      'real',
      'estate',
      'listing',
      'listings',
      'hospedaje',
      'alojamiento',
      'hotel',
      'departamento',
      'visita',
      'visitas',
    ],
    aliases: ['airbnb', 'zillow', 'infocasas', 'zonaprop', 'booking'],
  },
  events: {
    domain: 'events',
    defaultName: 'Events & Ticketing Hub',
    entities: [
      makeEntity('Event', [
        { name: 'name', type: 'string' },
        { name: 'date', type: 'date' },
        { name: 'venue', type: 'string', optional: true },
        { name: 'status', type: 'string', optional: true },
      ]),
      makeEntity('Ticket', [
        { name: 'event_id', type: 'uuid' },
        { name: 'price', type: 'number' },
        { name: 'status', type: 'string' },
      ]),
      makeEntity('Attendee'),
      makeEntity('Schedule', [
        { name: 'event_id', type: 'uuid' },
        { name: 'title', type: 'string' },
        { name: 'starts_at', type: 'date' },
      ]),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/events', 'Eventos', 'public'),
      makePage('/my-tickets', 'Mis Entradas', 'dashboard'),
      makePage('/schedule', 'Agenda', 'public'),
    ],
    capabilities: ['booking_system', 'email_marketing', 'data_visualization'],
    keywords: [
      'evento',
      'eventos',
      'event',
      'events',
      'entrada',
      'entradas',
      'ticket',
      'tickets',
      'concierto',
      'conferencia',
      'festival',
      'agenda',
      'asistente',
      'asistentes',
      'charla',
      'workshop',
      'peluqueria',
      'restaurante',
      'reserva',
      'reservas',
    ],
    aliases: ['eventbrite', 'meetup', 'ticketmaster'],
  },
  logistics: {
    domain: 'logistics',
    defaultName: 'Logistics & Fleet Platform',
    entities: [
      makeEntity('Shipment', [
        { name: 'origin', type: 'string' },
        { name: 'destination', type: 'string' },
        { name: 'status', type: 'string' },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Route', [
        { name: 'name', type: 'string' },
        { name: 'distance_km', type: 'number', optional: true },
        { name: 'status', type: 'string', optional: true },
      ]),
      makeEntity('Driver'),
      makeEntity('Vehicle'),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/shipments', 'Envíos', 'dashboard'),
      makePage('/tracking', 'Seguimiento', 'public'),
      makePage('/fleet', 'Flota', 'dashboard'),
    ],
    capabilities: ['crud_api', 'data_visualization', 'maps'],
    keywords: [
      'logistica',
      'logistics',
      'envio',
      'envios',
      'shipment',
      'ruta',
      'rutas',
      'route',
      'chofer',
      'conductor',
      'driver',
      'flota',
      'fleet',
      'vehiculo',
      'vehiculos',
      'transporte',
      'delivery',
      'reparto',
      'paquete',
      'tracking',
      'seguimiento',
    ],
    aliases: ['uber', 'cabify', 'pedidosya', 'rappi', 'didi', 'fedex', 'dhl'],
    aliasExtraCaps: {
      uber: ['booking_system', 'maps', 'data_visualization'],
      cabify: ['booking_system', 'maps', 'data_visualization'],
      didi: ['booking_system', 'maps', 'data_visualization'],
    },
  },
  finance: {
    domain: 'finance',
    defaultName: 'Personal Finance Tracker',
    entities: [
      makeEntity('Account', [
        { name: 'name', type: 'string' },
        { name: 'balance', type: 'number' },
        { name: 'currency', type: 'string' },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Transaction', [
        { name: 'account_id', type: 'uuid' },
        { name: 'amount', type: 'number' },
        { name: 'category', type: 'string', optional: true },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Budget', [
        { name: 'name', type: 'string' },
        { name: 'limit_amount', type: 'number' },
        { name: 'spent_amount', type: 'number', optional: true },
      ]),
      makeEntity('Goal', [
        { name: 'name', type: 'string' },
        { name: 'target_amount', type: 'number' },
        { name: 'current_amount', type: 'number', optional: true },
      ]),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/dashboard', 'Resumen Financiero', 'dashboard'),
      makePage('/transactions', 'Movimientos', 'dashboard'),
      makePage('/budgets', 'Presupuestos', 'dashboard'),
    ],
    capabilities: ['data_visualization', 'export_reports', 'crud_api'],
    keywords: [
      'finanza',
      'finanzas',
      'finance',
      'financiero',
      'banco',
      'cuenta',
      'cuentas',
      'transaccion',
      'transacciones',
      'gasto',
      'gastos',
      'ingreso',
      'ingresos',
      'presupuesto',
      'presupuestos',
      'budget',
      'ahorro',
      'ahorros',
      'contabilidad',
      'dinero',
    ],
    aliases: ['mint', 'ynab', 'splitwise', 'revolut'],
  },
  community: {
    domain: 'community',
    defaultName: 'Community Social Network',
    entities: [
      makeEntity('Post', [
        { name: 'title', type: 'string' },
        { name: 'body', type: 'string' },
        { name: 'status', type: 'string', optional: true },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Comment', [
        { name: 'post_id', type: 'uuid' },
        { name: 'body', type: 'string' },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('User', [
        { name: 'name', type: 'string' },
        { name: 'email', type: 'string' },
        { name: 'role', type: 'string', optional: true },
        { name: 'created_at', type: 'date' },
      ]),
      makeEntity('Group'),
    ],
    pages: [
      makePage('/', 'Inicio', 'public'),
      makePage('/feed', 'Feed', 'dashboard'),
      makePage('/profile', 'Perfil', 'dashboard'),
      makePage('/groups', 'Grupos', 'dashboard'),
    ],
    capabilities: ['search', 'crud_api', 'notifications'],
    keywords: [
      'comunidad',
      'community',
      'social',
      'red',
      'foro',
      'forum',
      'post',
      'posts',
      'publicacion',
      'comentario',
      'comentarios',
      'grupo',
      'grupos',
      'feed',
      'perfil',
      'miembros',
    ],
    aliases: ['reddit', 'discord', 'facebook', 'twitter', 'x'],
  },
};

const REFERENCE_URLS: Record<string, string> = {
  airbnb: 'https://www.airbnb.com',
  uber: 'https://www.uber.com',
  netflix: 'https://www.netflix.com',
  spotify: 'https://open.spotify.com',
  shopify: 'https://www.shopify.com',
  stripe: 'https://stripe.com',
  notion: 'https://www.notion.so',
  eventbrite: 'https://www.eventbrite.com',
  meetup: 'https://www.meetup.com',
};

const PRE_MAPPED_REFERENCE_CAPABILITIES: Record<string, string[]> = {
  uber: ['logistics', 'booking_system', 'maps'],
  airbnb: ['real-estate', 'booking_system', 'search'],
  netflix: ['media', 'data_visualization', 'subscription_management'],
  spotify: ['saas', 'subscription_management', 'search'],
};

const CAPABILITY_KEYWORDS: Array<{ id: string; keywords: string[] }> = [
  {
    id: 'data_visualization',
    keywords: [
      'grafico',
      'graficos',
      'chart',
      'charts',
      'analytics',
      'metrica',
      'metricas',
      'dashboard',
    ],
  },
  {
    id: 'mercadopago_integration',
    keywords: ['pago', 'pagos', 'payment', 'mercadopago', 'cobro', 'cobros', 'checkout'],
  },
  {
    id: 'booking_system',
    keywords: ['reserva', 'reservas', 'turno', 'turnos', 'cita', 'citas', 'booking', 'agenda'],
  },
  { id: 'reservation_public', keywords: ['reserva publica', 'reservar online', 'turnos online'] },
  {
    id: 'email_marketing',
    keywords: ['email', 'emails', 'correo', 'newsletter', 'campaña', 'campañas'],
  },
  { id: 'search', keywords: ['buscar', 'busqueda', 'search', 'filtro', 'filtros'] },
  { id: 'export_reports', keywords: ['reporte', 'reportes', 'exportar', 'pdf', 'csv', 'informe'] },
  {
    id: 'notifications',
    keywords: ['notificacion', 'notificaciones', 'alerta', 'alertas', 'aviso'],
  },
  { id: 'landing_only', keywords: ['landing', 'portada', 'presentacion', 'marketing'] },
  {
    id: 'subscription_management',
    keywords: ['suscripcion', 'suscripciones', 'membresia', 'recurring'],
  },
  { id: 'billing_system', keywords: ['factura', 'facturacion', 'billing', 'invoice'] },
  { id: 'auth_system', keywords: ['login', 'registro', 'usuarios', 'autenticacion', 'auth'] },
  { id: 'realtime', keywords: ['tiempo real', 'realtime', 'vivo', 'live', 'websocket'] },
];

const STOPWORDS = new Set([
  'de',
  'la',
  'el',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'para',
  'con',
  'sin',
  'por',
  'en',
  'del',
  'al',
  'que',
  'como',
  'app',
  'aplicacion',
  'sistema',
  'plataforma',
  'web',
  'sitio',
  'crear',
  'hacer',
  'quiero',
  'necesito',
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'like',
  'build',
  'create',
  'make',
  'mi',
  'tu',
  'su',
  'mas',
  'sobre',
  'entre',
  'y',
  'o',
  'a',
  'dashboard',
  'panel',
  'portal',
  'control',
  'gestion',
  'manager',
  'tracker',
  'hub',
]);

// ---------------------------------------------------------------------------
// Text normalization & similarity
// ---------------------------------------------------------------------------

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  return normalizeText(text)
    .split(' ')
    .filter((t) => t.length >= 2);
}

/**
 * Computes a calibrated match score [0..1] between a prompt and a domain definition.
 * Combines alias hits, exact/stem keyword hits, and Jaccard overlap on content tokens.
 */
export function scoreDomainMatch(
  promptTokens: Set<string>,
  normalizedPrompt: string,
  def: DomainBlueprintDef
): { score: number; matchedAlias?: string } {
  // Strong brand/app alias match ("como Uber", "like AirBnB")
  for (const alias of def.aliases) {
    const normAlias = normalizeText(alias);
    if (
      promptTokens.has(normAlias) ||
      normalizedPrompt.includes(`como ${normAlias}`) ||
      normalizedPrompt.includes(`like ${normAlias}`)
    ) {
      return { score: 0.9, matchedAlias: normAlias };
    }
  }

  const keywordSet = new Set(def.keywords.map(normalizeText));
  const contentTokens = [...promptTokens].filter((t) => !STOPWORDS.has(t));
  if (contentTokens.length === 0) return { score: 0 };

  let hits = 0;
  for (const token of contentTokens) {
    if (keywordSet.has(token)) {
      hits += 1;
      continue;
    }
    // Lightweight prefix/stem match (e.g. "familiar" <-> "familia", "estudiantes" <-> "estudiante")
    for (const kw of keywordSet) {
      if (kw.length >= 4 && token.length >= 4 && (token.startsWith(kw) || kw.startsWith(token))) {
        hits += 0.85;
        break;
      }
    }
  }

  if (hits === 0) return { score: 0 };

  // Prompt coverage + Jaccard blend so short prompts like "dashboard familiar" score >= 0.6.
  // Absolute-hit bonus prevents long, detailed prompts from diluting below threshold:
  // a prompt with 5+ domain keyword hits is almost certainly that domain even if it
  // has many other tokens (real-world prompts are verbose).
  const promptCoverage = hits / contentTokens.length;
  const unionSize = new Set([...contentTokens, ...keywordSet]).size;
  const jaccard = hits / Math.max(1, unionSize);
  const hitBonus = Math.min(1, hits / 5) * 0.25;

  const score = Math.min(1, promptCoverage * 0.85 + jaccard * 0.5 + hitBonus);
  return { score };
}

export interface DomainDetectionResult {
  domainDef: DomainBlueprintDef | null;
  confidence: number;
  matchedAlias?: string;
}

export const DOMAIN_MATCH_THRESHOLD = 0.6;

export function detectDomainBlueprint(prompt: string): DomainDetectionResult {
  const normalized = normalizeText(prompt);
  const tokens = new Set(tokenize(prompt));

  let best: DomainBlueprintDef | null = null;
  let bestScore = 0;
  let bestAlias: string | undefined;

  for (const def of Object.values(DOMAIN_BLUEPRINTS)) {
    const { score, matchedAlias } = scoreDomainMatch(tokens, normalized, def);
    if (score > bestScore) {
      bestScore = score;
      best = def;
      bestAlias = matchedAlias;
    }
  }

  if (best && bestScore >= DOMAIN_MATCH_THRESHOLD) {
    return { domainDef: best, confidence: bestScore, matchedAlias: bestAlias };
  }

  return { domainDef: null, confidence: bestScore };
}

// ---------------------------------------------------------------------------
// Heuristic capability, entity & page extraction (hybrid mode)
// ---------------------------------------------------------------------------

export function inferHeuristicCapabilities(prompt: string): string[] {
  const normalized = normalizeText(prompt);
  const caps = new Set<string>();
  for (const entry of CAPABILITY_KEYWORDS) {
    if (entry.keywords.some((kw) => normalized.includes(normalizeText(kw)))) {
      caps.add(entry.id);
    }
  }
  return [...caps];
}

export function extractHybridEntities(prompt: string): EntitySpec[] {
  const tokens = tokenize(prompt).filter((t) => !STOPWORDS.has(t) && t.length >= 4);
  const seen = new Set<string>();
  const entities: EntitySpec[] = [];

  for (const raw of tokens) {
    const singular =
      raw.length > 5 && raw.endsWith('es')
        ? raw.slice(0, -2)
        : raw.length > 4 && raw.endsWith('s')
          ? raw.slice(0, -1)
          : raw;
    const entityName = singular.charAt(0).toUpperCase() + singular.slice(1);
    if (seen.has(entityName)) continue;
    seen.add(entityName);
    entities.push(makeEntity(entityName));
    if (entities.length >= 4) break;
  }

  if (entities.length === 0) {
    return DOMAIN_BLUEPRINTS.saas.entities.map((e) => ({
      name: e.name,
      fields: e.fields.map((f) => ({ ...f })),
    }));
  }
  return entities;
}

export function extractHybridPages(prompt: string, entities: EntitySpec[]): PageSpec[] {
  const normalized = normalizeText(prompt);
  const pages: PageSpec[] = [makePage('/', 'Inicio', 'public')];
  const seenRoutes = new Set<string>(['/']);

  const pageHints: Array<{ kw: string; route: string; title: string; layout: PageSpec['layout'] }> =
    [
      { kw: 'dashboard', route: '/dashboard', title: 'Dashboard', layout: 'dashboard' },
      { kw: 'panel', route: '/dashboard', title: 'Dashboard', layout: 'dashboard' },
      { kw: 'turno', route: '/appointments', title: 'Turnos', layout: 'dashboard' },
      { kw: 'reserva', route: '/bookings', title: 'Reservas', layout: 'public' },
      { kw: 'reporte', route: '/reports', title: 'Reportes', layout: 'dashboard' },
      { kw: 'mapa', route: '/map', title: 'Mapa', layout: 'public' },
      { kw: 'pago', route: '/billing', title: 'Pagos', layout: 'dashboard' },
      { kw: 'tienda', route: '/shop', title: 'Tienda', layout: 'public' },
    ];

  for (const hint of pageHints) {
    if (normalized.includes(hint.kw) && !seenRoutes.has(hint.route)) {
      seenRoutes.add(hint.route);
      pages.push(makePage(hint.route, hint.title, hint.layout));
    }
  }

  for (const e of entities) {
    const slug = e.name.toLowerCase();
    const route = `/${slug.endsWith('s') ? slug : `${slug}s`}`;
    if (!seenRoutes.has(route)) {
      seenRoutes.add(route);
      pages.push(makePage(route, e.name, 'dashboard'));
    }
    if (pages.length >= 5) break;
  }

  return pages;
}

// ---------------------------------------------------------------------------
// Optional semantic scraping (3s timeout, non-blocking)
// ---------------------------------------------------------------------------

export interface ReferenceScrapeResult {
  source: string;
  url: string;
  title?: string;
  description?: string;
  ogImage?: string;
  pages: PageSpec[];
  capabilities: string[];
}

export function detectReferenceUrl(prompt: string): { name: string; url: string } | null {
  const normalized = normalizeText(prompt);
  for (const [name, url] of Object.entries(REFERENCE_URLS)) {
    if (
      normalized.includes(`como ${name}`) ||
      normalized.includes(`like ${name}`) ||
      normalized.includes(`similar a ${name}`)
    ) {
      return { name, url };
    }
  }
  return null;
}

export async function scrapeReferenceStructure(
  prompt: string,
  timeoutMs = 5000
): Promise<ReferenceScrapeResult | null> {
  const ref = detectReferenceUrl(prompt);
  if (!ref) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Fast HEAD probe first to avoid downloading unreachable/huge payloads
    try {
      const headRes = await fetch(ref.url, {
        method: 'HEAD',
        headers: { 'User-Agent': 'ByeBut-PromptInterpreter/1.0' },
        signal: controller.signal,
      });
      if (!headRes.ok && headRes.status !== 405 && headRes.status !== 403) {
        return {
          source: ref.name,
          url: ref.url,
          pages: [],
          capabilities: PRE_MAPPED_REFERENCE_CAPABILITIES[ref.name] || [],
        };
      }
    } catch {
      // Proceed to fallback below if HEAD fails
    }

    const res = await fetch(ref.url, {
      method: 'GET',
      headers: { 'User-Agent': 'ByeBut-PromptInterpreter/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        source: ref.name,
        url: ref.url,
        pages: [],
        capabilities: PRE_MAPPED_REFERENCE_CAPABILITIES[ref.name] || [],
      };
    }
    const html = await res.text();
    return parseReferenceHtml(html, ref.name, ref.url);
  } catch {
    // Offline, blocked, or timed out — fall back to pre-mapped capabilities if known
    const fallbackCaps = PRE_MAPPED_REFERENCE_CAPABILITIES[ref.name];
    if (fallbackCaps) {
      return {
        source: ref.name,
        url: ref.url,
        pages: [],
        capabilities: fallbackCaps,
      };
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function parseReferenceHtml(
  html: string,
  source: string,
  url: string
): ReferenceScrapeResult {
  const pages: PageSpec[] = [];
  const seen = new Set<string>();
  const capabilities = new Set<string>(PRE_MAPPED_REFERENCE_CAPABILITIES[source] || []);

  // Extract meta tags (title, description, og:image)
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : undefined;
  const descMatch = html.match(
    /<meta\s+[^>]*name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i
  );
  const description = descMatch ? descMatch[1].trim() : undefined;
  const ogMatch = html.match(
    /<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["'][^>]*>/i
  );
  const ogImage = ogMatch ? ogMatch[1].trim() : undefined;

  // Extract links inside <nav>...</nav>
  const navBlocks = html.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi) || [];
  for (const nav of navBlocks) {
    const linkMatches = nav.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi);
    for (const m of linkMatches) {
      const rawHref = m[1].trim();
      const label = m[2].replace(/<[^>]+>/g, '').trim();
      if (!label || label.length > 32) continue;
      if (!rawHref.startsWith('/')) continue;
      const route = rawHref.split('?')[0].replace(/\/+$/, '') || '/';
      if (seen.has(route)) continue;
      seen.add(route);
      pages.push(makePage(route, label, 'public'));
      if (pages.length >= 6) break;
    }
    if (pages.length >= 6) break;
  }

  // Detect landing/hero/features/pricing/maps sections
  if (/<header\b/i.test(html) || /hero/i.test(html)) {
    capabilities.add('landing_only');
  }
  if (/feature/i.test(html) || description) {
    capabilities.add('seo_advanced');
  }
  if (/pricing|planes|precios/i.test(html)) {
    capabilities.add('subscription_management');
  }
  if (/map\b|mapa\b|leaflet|mapbox/i.test(html)) {
    capabilities.add('maps');
  }

  return {
    source,
    url,
    title,
    description,
    ogImage,
    pages,
    capabilities: [...capabilities],
  };
}
