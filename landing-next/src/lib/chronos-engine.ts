/**
 * Chronos-UI 3026 — Motor Universal de Atmósfera, Física, Transiciones
 * y Descubrimiento Multi-IA para ByeBut.
 *
 * Una única fuente de verdad legible tanto por humanos (UI, Command Palette ⌘K,
 * transiciones direccionales, atmósferas por vertical) como por cualquier IA
 * (Claude, Gemini, Devin, ChatGPT y el swarm Rust de ByeBut) vía
 * `window.__BYEBUT_CHRONOS__`, `/api/chronos/manifest` y `/llms-full.txt`.
 *
 * Doctrina:
 * - GPU-only (transform, opacity, clip-path). Nunca animar propiedades de layout.
 * - Respetar prefers-reduced-motion en cada transición y primitiva.
 * - Cero datos inventados: cada ruta/endpoint registrado existe en disco.
 */

export const CHRONOS_VERSION = '2026.12.chronos-3026' as const;

export const CHRONOS_OMNI_EVENT = 'byebut:chronos-omni' as const;

export type SpringProfile = 'crisp' | 'fluid' | 'tactile' | 'calm';

export type VerticalAtmosphereKey =
  | 'default'
  | 'family'
  | 'enterprise'
  | 'school'
  | 'government'
  | 'healthcare'
  | 'retail'
  | 'office'
  | 'eco-timing'
  | 'agro'
  | 'energy'
  | 'fintech'
  | 'logistics'
  | 'manufacturing'
  | 'real-estate'
  | 'legal'
  | 'hospitality'
  | 'sports'
  | 'video-studio'
  | 'developers'
  | 'casino'
  | 'carbon'
  | 'esg';

export interface VerticalAtmosphere {
  key: VerticalAtmosphereKey;
  label: string;
  tagline: string;
  accentHex: string;
  accentRgb: string;
  secondaryRgb: string;
  springProfile: SpringProfile;
  onboardingHref?: string;
  dashboardHref?: string;
  publicHref?: string;
}

export interface ChronosSpringSpec {
  name: SpringProfile;
  durationMs: number;
  fallbackBezier: string;
  linearStops: string;
  description: string;
}

export const CHRONOS_SPRINGS: Record<SpringProfile, ChronosSpringSpec> = {
  crisp: {
    name: 'crisp',
    durationMs: 280,
    fallbackBezier: 'cubic-bezier(0.22, 1, 0.36, 1)',
    linearStops: 'linear(0, 0.42 14%, 0.88 34%, 1.03 55%, 0.99 78%, 1)',
    description: 'Respuesta inmediata con leve overshoot controlado para tabs, pills y CTAs.',
  },
  fluid: {
    name: 'fluid',
    durationMs: 420,
    fallbackBezier: 'cubic-bezier(0.16, 1, 0.3, 1)',
    linearStops: 'linear(0, 0.24 10%, 0.63 26%, 0.89 44%, 0.98 64%, 1)',
    description: 'Desaceleración exponencial suave para paneles, drawers y transiciones de ruta.',
  },
  tactile: {
    name: 'tactile',
    durationMs: 360,
    fallbackBezier: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    linearStops: 'linear(0, 0.36 12%, 0.96 32%, 1.07 49%, 0.98 70%, 1)',
    description: 'Física de resorte táctil para botones magnéticos, cards y confirmaciones.',
  },
  calm: {
    name: 'calm',
    durationMs: 340,
    fallbackBezier: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
    linearStops: 'linear(0, 0.19 15%, 0.56 38%, 0.84 62%, 0.96 82%, 1)',
    description: 'Sin rebote para verticales clínicas, públicas y legales.',
  },
};

export const VERTICAL_ATMOSPHERES: Record<VerticalAtmosphereKey, VerticalAtmosphere> = {
  default: {
    key: 'default',
    label: 'ByeBut Sovereign',
    tagline: 'Control, ahorro medible y soberanía de datos.',
    accentHex: '#10b981',
    accentRgb: '16, 185, 129',
    secondaryRgb: '6, 182, 212',
    springProfile: 'fluid',
    publicHref: '/',
    dashboardHref: '/dashboard',
  },
  family: {
    key: 'family',
    label: 'Hogar & Familia',
    tagline: 'Límites sanos, dispositivos conectados y Puntos Eco.',
    accentHex: '#10b981',
    accentRgb: '16, 185, 129',
    secondaryRgb: '52, 211, 153',
    springProfile: 'tactile',
    onboardingHref: '/onboarding/family',
    dashboardHref: '/dashboard/family',
  },
  enterprise: {
    key: 'enterprise',
    label: 'Enterprise',
    tagline: 'Flota conectada, eficiencia operativa y reportes ESG.',
    accentHex: '#06b6d4',
    accentRgb: '6, 182, 212',
    secondaryRgb: '99, 102, 241',
    springProfile: 'crisp',
    onboardingHref: '/onboarding/enterprise',
    dashboardHref: '/dashboard/enterprise',
    publicHref: '/enterprise',
  },
  school: {
    key: 'school',
    label: 'Educación',
    tagline: 'Aulas conectadas y uso responsable por turno.',
    accentHex: '#14b8a6',
    accentRgb: '20, 184, 166',
    secondaryRgb: '16, 185, 129',
    springProfile: 'tactile',
    onboardingHref: '/onboarding/school',
    dashboardHref: '/dashboard/school',
  },
  government: {
    key: 'government',
    label: 'Sector Público',
    tagline: 'Trazabilidad energética y auditoría determinista.',
    accentHex: '#38bdf8',
    accentRgb: '56, 189, 248',
    secondaryRgb: '148, 163, 184',
    springProfile: 'calm',
    onboardingHref: '/onboarding/government',
    dashboardHref: '/dashboard/government',
  },
  healthcare: {
    key: 'healthcare',
    label: 'Salud & Clínicas',
    tagline: 'Continuidad operativa de terminales críticas.',
    accentHex: '#2dd4bf',
    accentRgb: '45, 212, 191',
    secondaryRgb: '56, 189, 248',
    springProfile: 'calm',
    onboardingHref: '/onboarding/healthcare',
    dashboardHref: '/dashboard/healthcare',
  },
  retail: {
    key: 'retail',
    label: 'Retail & Comercios',
    tagline: 'Pantallas comerciales y ahorro por sucursal.',
    accentHex: '#f59e0b',
    accentRgb: '245, 158, 11',
    secondaryRgb: '251, 146, 60',
    springProfile: 'crisp',
    onboardingHref: '/onboarding/retail',
    dashboardHref: '/dashboard/retail',
  },
  office: {
    key: 'office',
    label: 'Oficinas & Coworking',
    tagline: 'Automatización de puestos y apagado inteligente.',
    accentHex: '#818cf8',
    accentRgb: '129, 140, 248',
    secondaryRgb: '6, 182, 212',
    springProfile: 'crisp',
    onboardingHref: '/onboarding/office',
    dashboardHref: '/dashboard/office',
  },
  'eco-timing': {
    key: 'eco-timing',
    label: 'Eco-Timing',
    tagline: 'Eficiencia temporal, dimming y pausas activas.',
    accentHex: '#a3e635',
    accentRgb: '163, 230, 53',
    secondaryRgb: '16, 185, 129',
    springProfile: 'tactile',
    onboardingHref: '/onboarding/eco-timing',
    dashboardHref: '/dashboard/eco-timing',
    publicHref: '/eco-timing',
  },
  agro: {
    key: 'agro',
    label: 'Agro Hub',
    tagline: 'Monitoreo, alertas, scouting y proyección de rendimiento.',
    accentHex: '#22c55e',
    accentRgb: '34, 197, 94',
    secondaryRgb: '234, 179, 8',
    springProfile: 'fluid',
    dashboardHref: '/dashboard/agro',
  },
  energy: {
    key: 'energy',
    label: 'Energy BEDS',
    tagline: 'Eficiencia energética de dispositivos y Smart TV.',
    accentHex: '#eab308',
    accentRgb: '234, 179, 8',
    secondaryRgb: '16, 185, 129',
    springProfile: 'crisp',
    dashboardHref: '/dashboard/energy',
    publicHref: '/energy',
  },
  fintech: {
    key: 'fintech',
    label: 'Fintech',
    tagline: 'Control financiero, billing auditable y métricas.',
    accentHex: '#10b981',
    accentRgb: '16, 185, 129',
    secondaryRgb: '56, 189, 248',
    springProfile: 'crisp',
    dashboardHref: '/dashboard/fintech',
  },
  logistics: {
    key: 'logistics',
    label: 'Logística',
    tagline: 'Coordinación de flota, rutas y continuidad.',
    accentHex: '#3b82f6',
    accentRgb: '59, 130, 246',
    secondaryRgb: '6, 182, 212',
    springProfile: 'crisp',
    dashboardHref: '/dashboard/logistics',
  },
  manufacturing: {
    key: 'manufacturing',
    label: 'Manufactura',
    tagline: 'Operaciones de planta y monitoreo energético.',
    accentHex: '#f97316',
    accentRgb: '249, 115, 22',
    secondaryRgb: '148, 163, 184',
    springProfile: 'calm',
    dashboardHref: '/dashboard/manufacturing',
  },
  'real-estate': {
    key: 'real-estate',
    label: 'Inmobiliario',
    tagline: 'Indicadores macroeconómicos UY y operación de activos.',
    accentHex: '#0ea5e9',
    accentRgb: '14, 165, 233',
    secondaryRgb: '20, 184, 166',
    springProfile: 'fluid',
    dashboardHref: '/dashboard/real-estate',
  },
  legal: {
    key: 'legal',
    label: 'Legal & Compliance',
    tagline: 'Trazabilidad verificable y gobernanza normativa.',
    accentHex: '#cbd5e1',
    accentRgb: '203, 213, 225',
    secondaryRgb: '212, 175, 55',
    springProfile: 'calm',
    dashboardHref: '/dashboard/legal',
    publicHref: '/legal',
  },
  hospitality: {
    key: 'hospitality',
    label: 'Hospitality',
    tagline: 'Gestión inteligente de habitaciones y pantallas.',
    accentHex: '#fb923c',
    accentRgb: '251, 146, 60',
    secondaryRgb: '251, 191, 36',
    springProfile: 'fluid',
    dashboardHref: '/dashboard/hospitality',
  },
  sports: {
    key: 'sports',
    label: 'Deportes & Clubes',
    tagline: 'Instalaciones, eventos y eficiencia de energía.',
    accentHex: '#4ade80',
    accentRgb: '74, 222, 128',
    secondaryRgb: '6, 182, 212',
    springProfile: 'tactile',
    dashboardHref: '/dashboard/sports',
  },
  'video-studio': {
    key: 'video-studio',
    label: 'Video Studio',
    tagline: 'Producción, edición, programación e IA de video.',
    accentHex: '#a78bfa',
    accentRgb: '167, 139, 250',
    secondaryRgb: '16, 185, 129',
    springProfile: 'tactile',
    dashboardHref: '/admin/internal/video-studio',
    publicHref: '/video-studio',
  },
  developers: {
    key: 'developers',
    label: 'Developers & Swarm',
    tagline: 'APIs, CLI, Duo Engine y verificación determinista.',
    accentHex: '#6366f1',
    accentRgb: '99, 102, 241',
    secondaryRgb: '6, 182, 212',
    springProfile: 'crisp',
    publicHref: '/developers',
  },
  casino: {
    key: 'casino',
    label: 'Games & Juego Responsable',
    tagline: 'Límites verificables en UYU y pausas activas.',
    accentHex: '#c084fc',
    accentRgb: '192, 132, 252',
    secondaryRgb: '245, 197, 66',
    springProfile: 'tactile',
    publicHref: '/games',
  },
  carbon: {
    key: 'carbon',
    label: 'Carbon Intelligence',
    tagline: 'Huella de carbono y ahorro medido en kg CO₂.',
    accentHex: '#10b981',
    accentRgb: '16, 185, 129',
    secondaryRgb: '132, 204, 22',
    springProfile: 'fluid',
    dashboardHref: '/dashboard/carbon',
    publicHref: '/carbon',
  },
  esg: {
    key: 'esg',
    label: 'ESG & Certificados',
    tagline: 'Reportes auditables y certificados verificables.',
    accentHex: '#2dd4bf',
    accentRgb: '45, 212, 191',
    secondaryRgb: '16, 185, 129',
    springProfile: 'calm',
    dashboardHref: '/dashboard/esg',
  },
};

export interface ChronosCapability {
  id: string;
  title: string;
  description: string;
  category: 'Superficie' | 'Herramienta' | 'Vertical' | 'Onboarding' | 'IA & API';
  href: string;
  vertical: VerticalAtmosphereKey;
  audience: 'all' | 'family' | 'enterprise' | 'developer';
  keywords: string[];
  shortcut?: string;
}

export const CHRONOS_CAPABILITY_REGISTRY: readonly ChronosCapability[] = [
  {
    id: 'home',
    title: 'Inicio ByeBut',
    description: 'Landing principal del ecosistema',
    category: 'Superficie',
    href: '/',
    vertical: 'default',
    audience: 'all',
    keywords: ['inicio', 'home', 'landing', 'byebut'],
  },
  {
    id: 'pricing',
    title: 'Planes y precios',
    description: 'Comparativa transparente de planes',
    category: 'Superficie',
    href: '/pricing',
    vertical: 'default',
    audience: 'all',
    keywords: ['precios', 'pricing', 'plan', 'costo', 'uy'],
  },
  {
    id: 'dashboard',
    title: 'Dashboard unificado',
    description: 'Panel central de dispositivos, ahorro y verticales',
    category: 'Superficie',
    href: '/dashboard',
    vertical: 'default',
    audience: 'all',
    keywords: ['dashboard', 'panel', 'home', 'control'],
    shortcut: 'G D',
  },
  {
    id: 'status',
    title: 'Estado del sistema',
    description: 'Salud pública de los servicios',
    category: 'Superficie',
    href: '/status',
    vertical: 'default',
    audience: 'all',
    keywords: ['status', 'salud', 'uptime', 'servicios'],
  },
  {
    id: 'accuracy',
    title: 'Calibración del Oráculo',
    description: 'Brier score, ECE y drift medidos en vivo',
    category: 'IA & API',
    href: '/accuracy',
    vertical: 'developers',
    audience: 'all',
    keywords: ['accuracy', 'oraculo', 'brier', 'ece', 'calibracion', 'ia'],
  },
  {
    id: 'factcheck',
    title: 'FactCheck',
    description: 'Verificación factual con fuentes disponibles',
    category: 'Herramienta',
    href: '/factcheck',
    vertical: 'legal',
    audience: 'all',
    keywords: ['factcheck', 'verificar', 'noticias', 'fuentes'],
  },
  {
    id: 'tasacion',
    title: 'Tasación',
    description: 'Valuación interactiva y API comercial',
    category: 'Herramienta',
    href: '/tasacion',
    vertical: 'fintech',
    audience: 'all',
    keywords: ['tasacion', 'valuacion', 'precio', 'dominios'],
  },
  {
    id: 'bench',
    title: 'ByeBut Bench',
    description: 'Benchmarking externo con verificación criptográfica',
    category: 'IA & API',
    href: '/bench',
    vertical: 'developers',
    audience: 'developer',
    keywords: ['bench', 'benchmark', 'api', 'certificado', 'nist'],
  },
  {
    id: 'carbon',
    title: 'Carbon',
    description: 'Consulta de huella digital y eficiencia',
    category: 'Herramienta',
    href: '/carbon',
    vertical: 'carbon',
    audience: 'all',
    keywords: ['carbono', 'co2', 'huella', 'esg'],
  },
  {
    id: 'roi',
    title: 'ROI Energético',
    description: 'Estimación energética para pantallas inactivas',
    category: 'Herramienta',
    href: '/roi',
    vertical: 'energy',
    audience: 'all',
    keywords: ['roi', 'ahorro', 'energia', 'kwh', 'factura'],
  },
  {
    id: 'orbita',
    title: 'Órbita 3D',
    description: 'Visualización global de datos climáticos',
    category: 'Herramienta',
    href: '/orbita',
    vertical: 'agro',
    audience: 'all',
    keywords: ['orbita', '3d', 'clima', 'mapa'],
  },
  {
    id: 'video-studio',
    title: 'Video Studio',
    description: 'Biblioteca, editor y generación de imagen/video',
    category: 'Herramienta',
    href: '/video-studio',
    vertical: 'video-studio',
    audience: 'all',
    keywords: ['video', 'studio', 'imagen', 'editor', 'ia'],
  },
  {
    id: 'studio',
    title: 'ByeBut Studio',
    description: 'Generador de proyectos del ecosistema',
    category: 'Herramienta',
    href: '/studio',
    vertical: 'developers',
    audience: 'developer',
    keywords: ['studio', 'apps', 'generador', 'builder'],
  },
  {
    id: 'energy-public',
    title: 'Energy BEDS',
    description: 'Eficiencia energética de dispositivos y Smart TV',
    category: 'Herramienta',
    href: '/energy',
    vertical: 'energy',
    audience: 'all',
    keywords: ['energy', 'beds', 'tv', 'smart tv'],
  },
  {
    id: 'games',
    title: 'Games & Casino Responsable',
    description: 'Juegos con límites y pausas activas en UYU',
    category: 'Herramienta',
    href: '/games',
    vertical: 'casino',
    audience: 'all',
    keywords: ['games', 'juegos', 'casino', 'responsable'],
  },
  {
    id: 'developers',
    title: 'Developers & APIs',
    description: 'Carbon API, MediaForge, Tasación, Bench y CLI',
    category: 'IA & API',
    href: '/developers',
    vertical: 'developers',
    audience: 'developer',
    keywords: ['api', 'developers', 'cli', 'sdk', 'duo', 'swarm'],
  },
  {
    id: 'chronos-manifest',
    title: 'Chronos AI Manifest (JSON)',
    description: 'Manifiesto legible por Claude, Gemini, Devin y ChatGPT',
    category: 'IA & API',
    href: '/api/chronos/manifest',
    vertical: 'developers',
    audience: 'developer',
    keywords: ['manifest', 'json', 'claude', 'gemini', 'devin', 'chatgpt', 'ia', 'chronos'],
  },
  {
    id: 'llms-full',
    title: 'llms-full.txt',
    description: 'Mapa completo en Markdown para agentes LLM',
    category: 'IA & API',
    href: '/llms-full.txt',
    vertical: 'developers',
    audience: 'developer',
    keywords: ['llms', 'markdown', 'crawler', 'agentes', 'contexto'],
  },
  {
    id: 'v-family',
    title: 'Vertical Familia',
    description: 'Horarios, menores, chat familiar y Puntos Eco',
    category: 'Vertical',
    href: '/dashboard/family',
    vertical: 'family',
    audience: 'family',
    keywords: ['familia', 'hogar', 'hijos', 'control parental', 'eco'],
  },
  {
    id: 'v-enterprise',
    title: 'Vertical Enterprise',
    description: 'Flotas, políticas, CO₂ y reportes ESG',
    category: 'Vertical',
    href: '/dashboard/enterprise',
    vertical: 'enterprise',
    audience: 'enterprise',
    keywords: ['empresa', 'enterprise', 'flota', 'equipo'],
  },
  {
    id: 'v-school',
    title: 'Vertical Escuelas',
    description: 'Aulas conectadas y uso responsable',
    category: 'Vertical',
    href: '/dashboard/school',
    vertical: 'school',
    audience: 'enterprise',
    keywords: ['escuela', 'school', 'aulas', 'educacion'],
  },
  {
    id: 'v-gov',
    title: 'Vertical Gobierno',
    description: 'Trazabilidad energética y auditoría pública',
    category: 'Vertical',
    href: '/dashboard/government',
    vertical: 'government',
    audience: 'enterprise',
    keywords: ['gobierno', 'sector publico', 'agesic', 'compliance'],
  },
  {
    id: 'v-health',
    title: 'Vertical Salud',
    description: 'Terminales críticas y trazabilidad clínica',
    category: 'Vertical',
    href: '/dashboard/healthcare',
    vertical: 'healthcare',
    audience: 'enterprise',
    keywords: ['salud', 'clinica', 'hospital', 'healthcare'],
  },
  {
    id: 'v-retail',
    title: 'Vertical Retail',
    description: 'Sucursales, pantallas comerciales y energía',
    category: 'Vertical',
    href: '/dashboard/retail',
    vertical: 'retail',
    audience: 'enterprise',
    keywords: ['retail', 'comercio', 'tienda', 'sucursal'],
  },
  {
    id: 'v-office',
    title: 'Vertical Oficinas',
    description: 'Puestos de trabajo y apagado inteligente',
    category: 'Vertical',
    href: '/dashboard/office',
    vertical: 'office',
    audience: 'enterprise',
    keywords: ['oficina', 'coworking', 'office'],
  },
  {
    id: 'v-agro',
    title: 'Vertical Agro Hub',
    description: 'Alertas, scouting y ensemble de rendimiento',
    category: 'Vertical',
    href: '/dashboard/agro',
    vertical: 'agro',
    audience: 'enterprise',
    keywords: ['agro', 'campo', 'rendimiento', 'cosecha', 'uruguay'],
  },
  {
    id: 'v-esg',
    title: 'Vertical ESG & Certificados',
    description: 'Reportes auditables y certificados descargables',
    category: 'Vertical',
    href: '/dashboard/esg',
    vertical: 'esg',
    audience: 'enterprise',
    keywords: ['esg', 'certificados', 'auditoria', 'sostenibilidad'],
  },
  {
    id: 'v-realestate',
    title: 'Vertical Inmobiliario',
    description: 'Indicadores BCU/INE y operación de activos',
    category: 'Vertical',
    href: '/dashboard/real-estate',
    vertical: 'real-estate',
    audience: 'enterprise',
    keywords: ['inmobiliario', 'real estate', 'bcu', 'ine'],
  },
  {
    id: 'v-fintech',
    title: 'Vertical Fintech',
    description: 'Operación financiera y métricas',
    category: 'Vertical',
    href: '/dashboard/fintech',
    vertical: 'fintech',
    audience: 'enterprise',
    keywords: ['fintech', 'pagos', 'finanzas', 'mercado pago'],
  },
  {
    id: 'v-logistics',
    title: 'Vertical Logística',
    description: 'Flotas, envíos y continuidad operativa',
    category: 'Vertical',
    href: '/dashboard/logistics',
    vertical: 'logistics',
    audience: 'enterprise',
    keywords: ['logistica', 'envios', 'flota', 'rutas'],
  },
  {
    id: 'ob-family',
    title: 'Onboarding Familia',
    description: 'Configuración guiada para tu hogar',
    category: 'Onboarding',
    href: '/onboarding/family',
    vertical: 'family',
    audience: 'family',
    keywords: ['onboarding', 'wizard', 'familia', 'empezar'],
  },
  {
    id: 'ob-enterprise',
    title: 'Onboarding Enterprise',
    description: 'Configuración guiada para tu organización',
    category: 'Onboarding',
    href: '/onboarding/enterprise',
    vertical: 'enterprise',
    audience: 'enterprise',
    keywords: ['onboarding', 'wizard', 'empresa', 'enterprise'],
  },
  {
    id: 'ob-school',
    title: 'Onboarding Educación',
    description: 'Configuración guiada para instituciones educativas',
    category: 'Onboarding',
    href: '/onboarding/school',
    vertical: 'school',
    audience: 'enterprise',
    keywords: ['onboarding', 'wizard', 'escuela', 'colegio'],
  },
  {
    id: 'ob-gov',
    title: 'Onboarding Sector Público',
    description: 'Configuración guiada para organismos públicos',
    category: 'Onboarding',
    href: '/onboarding/government',
    vertical: 'government',
    audience: 'enterprise',
    keywords: ['onboarding', 'wizard', 'gobierno', 'publico'],
  },
  {
    id: 'ob-health',
    title: 'Onboarding Salud',
    description: 'Configuración guiada para clínicas y hospitales',
    category: 'Onboarding',
    href: '/onboarding/healthcare',
    vertical: 'healthcare',
    audience: 'enterprise',
    keywords: ['onboarding', 'wizard', 'salud', 'clinica'],
  },
  {
    id: 'ob-retail',
    title: 'Onboarding Retail',
    description: 'Configuración guiada para comercios y sucursales',
    category: 'Onboarding',
    href: '/onboarding/retail',
    vertical: 'retail',
    audience: 'enterprise',
    keywords: ['onboarding', 'wizard', 'retail', 'comercio'],
  },
  {
    id: 'ob-office',
    title: 'Onboarding Oficinas',
    description: 'Configuración guiada para oficinas y coworking',
    category: 'Onboarding',
    href: '/onboarding/office',
    vertical: 'office',
    audience: 'enterprise',
    keywords: ['onboarding', 'wizard', 'oficina', 'coworking'],
  },
  {
    id: 'ob-ecotiming',
    title: 'Onboarding Eco-Timing',
    description: 'Configuración guiada de ahorro y dimming',
    category: 'Onboarding',
    href: '/onboarding/eco-timing',
    vertical: 'eco-timing',
    audience: 'all',
    keywords: ['onboarding', 'wizard', 'eco', 'timing', 'ahorro'],
  },
];

export function resolveVerticalFromPath(
  pathname: string | null | undefined
): VerticalAtmosphereKey {
  if (!pathname) return 'default';
  const clean = pathname.toLowerCase();
  const segments = clean.split('/').filter(Boolean);
  const candidate =
    segments[0] === 'dashboard' || segments[0] === 'onboarding' ? segments[1] : segments[0];

  if (!candidate) return 'default';
  if (candidate === 'games') return 'casino';
  if (candidate === 'esg-certificates') return 'esg';
  if (candidate === 'energy-discovery') return 'energy';
  if (candidate === 'bench' || candidate === 'accuracy' || candidate === 'studio')
    return 'developers';
  if (candidate in VERTICAL_ATMOSPHERES) {
    return candidate as VerticalAtmosphereKey;
  }
  return 'default';
}

export function getAtmosphere(vertical: VerticalAtmosphereKey): VerticalAtmosphere {
  return VERTICAL_ATMOSPHERES[vertical] ?? VERTICAL_ATMOSPHERES.default;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Ejecuta un cambio de vista con View Transitions API direccional.
 * Progressive enhancement: si el navegador no soporta startViewTransition o el
 * usuario prefiere movimiento reducido, ejecuta `update()` de forma inmediata.
 */
export function runDirectionalTransition(
  update: () => void,
  direction: 'forward' | 'backward' = 'forward'
): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    update();
    return;
  }
  const doc = document as Document & {
    startViewTransition?: (callback: (() => void) | { update: () => void; types?: string[] }) => {
      finished?: Promise<unknown>;
    };
  };
  if (typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }
  try {
    doc.startViewTransition({ update, types: [direction] });
  } catch {
    try {
      doc.startViewTransition(update);
    } catch {
      update();
    }
  }
}

// Probe perezoso de soporte real para transición discreta de `display` (Firefox bug 1882408)
let cachedSupportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) return cachedSupportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

/**
 * Cierra un `<dialog>` nativo animando su salida incluso en navegadores sin
 * soporte completo de `overlay` o transición discreta de `display`.
 */
export async function closeTopLayerDialog(dialog: HTMLDialogElement | null): Promise<void> {
  if (!dialog || !dialog.open) return;
  const supportsTopLayerExit =
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay();

  if (!supportsTopLayerExit && !prefersReducedMotion()) {
    dialog.setAttribute('data-closing', '');
    const animations =
      typeof dialog.getAnimations === 'function' ? dialog.getAnimations({ subtree: true }) : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 450)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }

  dialog.close();
}

export function openOmniCommand(initialQuery = ''): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CHRONOS_OMNI_EVENT, { detail: { query: initialQuery } }));
}

export function onOmniCommandOpen(handler: (initialQuery: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const custom = event as CustomEvent<{ query?: string }>;
    handler(typeof custom.detail?.query === 'string' ? custom.detail.query : '');
  };
  window.addEventListener(CHRONOS_OMNI_EVENT, listener);
  return () => window.removeEventListener(CHRONOS_OMNI_EVENT, listener);
}

export interface ChronosManifest {
  protocol: 'chronos-ui-3026';
  version: string;
  principles: string[];
  springs: Record<SpringProfile, ChronosSpringSpec>;
  verticals: Record<VerticalAtmosphereKey, VerticalAtmosphere>;
  capabilities: readonly ChronosCapability[];
  liveEndpoints: Record<string, string>;
}

export function buildChronosManifest(): ChronosManifest {
  return {
    protocol: 'chronos-ui-3026',
    version: CHRONOS_VERSION,
    principles: [
      'GPU-only transitions (transform, opacity, clip-path)',
      'Case-by-case prefers-reduced-motion opt-in (no global 0.01ms resets)',
      'Baseline + progressive enhancement fallbacks (@supports + feature detection)',
      'Zero fabricated metrics or simulated successes',
      'Shared human + multi-AI capability manifest',
    ],
    springs: CHRONOS_SPRINGS,
    verticals: VERTICAL_ATMOSPHERES,
    capabilities: CHRONOS_CAPABILITY_REGISTRY,
    liveEndpoints: {
      manifest: '/api/chronos/manifest',
      llmsIndex: '/llms-full.txt',
      oracleAccuracy: '/api/v1/predictions/accuracy',
      benchCatalog: '/api/v1/bench',
      tasacionOpenApi: '/api/v1/tasacion/openapi.json',
      duoExecute: '/api/v1/autonomous-rust/duo',
    },
  };
}

export function publishChronosAgentBridge(activeVertical: VerticalAtmosphereKey): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as Record<string, unknown>;
  w.__BYEBUT_CHRONOS__ = {
    ...buildChronosManifest(),
    activeVertical,
    reducedMotion: prefersReducedMotion(),
    openCommand: openOmniCommand,
  };
}
