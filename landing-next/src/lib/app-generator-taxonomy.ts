/**
 * Comprehensive Industry, Market, and Business Taxonomy
 * For ByeBut Disruptive App Generator
 *
 * Integrated with Multiverse Router, Quantum Swarm & Unified Prediction Engine
 */

export interface IndustryDefinition {
  id: string;
  name: string;
  category: 'Tech & Digital' | 'Finance & Commerce' | 'Health & Life Sciences' | 'Industrial & Resources' | 'Services & Creative' | 'Public & Impact';
  icon: string;
  badge: string;
  complexity: 'High' | 'Medium' | 'Extreme';
  quantumSpeed: string;
  recommendedMarkets: string[];
  techStackTags: string[];
}

export interface MarketDefinition {
  id: string;
  name: string;
  description: string;
  dynamics: string;
  riskFactor: 'Low' | 'Medium' | 'High';
}

export interface BusinessModelDefinition {
  id: string;
  name: string;
  description: string;
  marginPotential: string;
  scalabilityFactor: string;
}

export const INDUSTRIES_TAXONOMY: IndustryDefinition[] = [
  // 1-10
  { id: 'tecnologia', name: 'Tecnología', category: 'Tech & Digital', icon: '💻', badge: 'Core', complexity: 'High', quantumSpeed: '4.8x', recommendedMarkets: ['saas', 'b2b', 'api-economy'], techStackTags: ['Next.js', 'Rust', 'GraphQL', 'Tailwind'] },
  { id: 'finanzas', name: 'Finanzas', category: 'Finance & Commerce', icon: '💳', badge: 'High-Yield', complexity: 'Extreme', quantumSpeed: '5.2x', recommendedMarkets: ['b2b', 'b2c', 'marketplace'], techStackTags: ['Ledger', 'Encryption', 'PCI-DSS', 'Microservices'] },
  { id: 'salud', name: 'Salud', category: 'Health & Life Sciences', icon: '🏥', badge: 'Critical', complexity: 'Extreme', quantumSpeed: '4.5x', recommendedMarkets: ['b2b', 'b2g', 'b2c'], techStackTags: ['HIPAA', 'FHIR', 'Zero-Trust', 'IoT'] },
  { id: 'educacion', name: 'Educación', category: 'Services & Creative', icon: '🎓', badge: 'Scalable', complexity: 'Medium', quantumSpeed: '4.1x', recommendedMarkets: ['b2c', 'b2b', 'platform'], techStackTags: ['WebRTC', 'LMS', 'Gamification', 'Audio-Video'] },
  { id: 'retail', name: 'Retail', category: 'Finance & Commerce', icon: '🛍️', badge: 'Omnichannel', complexity: 'Medium', quantumSpeed: '3.9x', recommendedMarkets: ['b2c', 'b2b', 'marketplace'], techStackTags: ['Inventory API', 'Stripe', 'Algolia', 'CDN'] },
  { id: 'manufactura', name: 'Manufactura', category: 'Industrial & Resources', icon: '🏭', badge: 'Industry 4.0', complexity: 'Extreme', quantumSpeed: '3.5x', recommendedMarkets: ['b2b', 'enterprise'], techStackTags: ['SCADA', 'Telemetry', 'Rust Edge', 'MQTT'] },
  { id: 'logistica', name: 'Logística', category: 'Industrial & Resources', icon: '🚚', badge: 'Realtime', complexity: 'High', quantumSpeed: '4.2x', recommendedMarkets: ['b2b', 'platform', 'marketplace'], techStackTags: ['GPS Tracking', 'GeoJSON', 'Routing Engine'] },
  { id: 'hospitality', name: 'Hospitality', category: 'Services & Creative', icon: '🏨', badge: 'Experience', complexity: 'Medium', quantumSpeed: '3.8x', recommendedMarkets: ['b2c', 'b2b'], techStackTags: ['Booking Engine', 'Calendar Sync', 'Stripe'] },
  { id: 'gobierno', name: 'Gobierno', category: 'Public & Impact', icon: '🏛️', badge: 'GovTech', complexity: 'Extreme', quantumSpeed: '3.2x', recommendedMarkets: ['b2g'], techStackTags: ['Sovereignty', 'EAL6+', 'Zero Trust', 'Audit Trails'] },
  { id: 'non-profit', name: 'Non-profit', category: 'Public & Impact', icon: '🤝', badge: 'Impact', complexity: 'Medium', quantumSpeed: '4.0x', recommendedMarkets: ['b2c', 'c2c', 'sharing-economy'], techStackTags: ['Donations', 'Impact Analytics', 'Transparency Ledger'] },
  
  // 11-20
  { id: 'entretenimiento', name: 'Entretenimiento', category: 'Services & Creative', icon: '🎭', badge: 'High Viral', complexity: 'High', quantumSpeed: '4.7x', recommendedMarkets: ['b2c', 'creator-economy'], techStackTags: ['HLS Streaming', 'WebSockets', 'P2P Media'] },
  { id: 'media', name: 'Media', category: 'Services & Creative', icon: '📰', badge: 'Publisher', complexity: 'Medium', quantumSpeed: '4.3x', recommendedMarkets: ['b2c', 'subscription'], techStackTags: ['SSR', 'Edge Cache', 'Dynamic Paywall'] },
  { id: 'deportes', name: 'Deportes', category: 'Services & Creative', icon: '⚽', badge: 'Fan-Tech', complexity: 'Medium', quantumSpeed: '4.4x', recommendedMarkets: ['b2c', 'platform'], techStackTags: ['Live Stats', 'Biometrics', 'Gamification'] },
  { id: 'automotriz', name: 'Automotriz', category: 'Industrial & Resources', icon: '🚗', badge: 'Smart Mobility', complexity: 'Extreme', quantumSpeed: '3.7x', recommendedMarkets: ['b2b', 'b2c'], techStackTags: ['CAN Bus', 'Edge AI', 'Telematics'] },
  { id: 'aerospacial', name: 'Aerospacial', category: 'Industrial & Resources', icon: '🚀', badge: 'Mission Critical', complexity: 'Extreme', quantumSpeed: '3.9x', recommendedMarkets: ['b2b', 'b2g'], techStackTags: ['Fault-Tolerance', 'Realtime OS', 'Rust Core'] },
  { id: 'energia', name: 'Energía', category: 'Industrial & Resources', icon: '⚡', badge: 'Smart Grid', complexity: 'Extreme', quantumSpeed: '4.0x', recommendedMarkets: ['b2b', 'b2g'], techStackTags: ['Time-Series', 'Predictor Engine', 'IoT Gateway'] },
  { id: 'telecomunicaciones', name: 'Telecomunicaciones', category: 'Tech & Digital', icon: '📡', badge: 'Infrastructure', complexity: 'Extreme', quantumSpeed: '4.6x', recommendedMarkets: ['b2b', 'b2c', 'iaas'], techStackTags: ['5G Edge', 'WebRTC Mesh', 'High Throughput'] },
  { id: 'consultoria', name: 'Consultoría', category: 'Services & Creative', icon: '💼', badge: 'Knowledge', complexity: 'Medium', quantumSpeed: '4.0x', recommendedMarkets: ['b2b', 'remote-work'], techStackTags: ['Client Portal', 'Document Synthesis', 'AI Assistant'] },
  { id: 'legal', name: 'Legal', category: 'Services & Creative', icon: '⚖️', badge: 'Compliance', complexity: 'High', quantumSpeed: '4.1x', recommendedMarkets: ['b2b', 'saas'], techStackTags: ['Semantic Search', 'Contract Diff', 'Digital Signatures'] },
  { id: 'arquitectura', name: 'Arquitectura', category: 'Industrial & Resources', icon: '📐', badge: '3D Spatial', complexity: 'High', quantumSpeed: '3.8x', recommendedMarkets: ['b2b'], techStackTags: ['Three.js', 'BIM Parser', 'WebGL'] },

  // 21-30
  { id: 'construccion', name: 'Construcción', category: 'Industrial & Resources', icon: '🏗️', badge: 'Field-Ops', complexity: 'High', quantumSpeed: '3.6x', recommendedMarkets: ['b2b'], techStackTags: ['Offline PWA', 'Gantt Engine', 'Inspection Forms'] },
  { id: 'agricultura', name: 'Agricultura', category: 'Industrial & Resources', icon: '🌾', badge: 'Agritech', complexity: 'High', quantumSpeed: '3.9x', recommendedMarkets: ['b2b'], techStackTags: ['Satellite Imagery', 'Soil Telemetry', 'Weather Forecast'] },
  { id: 'alimentos-bebidas', name: 'Alimentos y Bebidas', category: 'Finance & Commerce', icon: '🍷', badge: 'FoodTech', complexity: 'Medium', quantumSpeed: '4.1x', recommendedMarkets: ['b2c', 'b2b', 'marketplace'], techStackTags: ['POS Sync', 'Food Delivery API', 'Traceability'] },
  { id: 'moda', name: 'Moda', category: 'Services & Creative', icon: '👗', badge: 'Aesthetic', complexity: 'Medium', quantumSpeed: '4.2x', recommendedMarkets: ['b2c', 'marketplace'], techStackTags: ['Visual Search', 'Virtual Fitting Room', 'Micro-drops'] },
  { id: 'belleza', name: 'Belleza', category: 'Services & Creative', icon: '💄', badge: 'Personalized', complexity: 'Medium', quantumSpeed: '4.0x', recommendedMarkets: ['b2c', 'subscription'], techStackTags: ['Face Mesh', 'Recommendation AI', 'Subscription Engine'] },
  { id: 'fitness', name: 'Fitness', category: 'Services & Creative', icon: '🏋️', badge: 'Wellbeing', complexity: 'Medium', quantumSpeed: '4.5x', recommendedMarkets: ['b2c', 'subscription'], techStackTags: ['HealthKit Sync', 'Pose Detection', 'Streak Engine'] },
  { id: 'turismo', name: 'Turismo', category: 'Services & Creative', icon: '✈️', badge: 'TravelTech', complexity: 'High', quantumSpeed: '4.3x', recommendedMarkets: ['b2c', 'marketplace'], techStackTags: ['Dynamic Itinerary', 'GDS API', 'Currency FX'] },
  { id: 'bienes-raices', name: 'Bienes Raíces', category: 'Finance & Commerce', icon: '🏢', badge: 'PropTech', complexity: 'High', quantumSpeed: '4.0x', recommendedMarkets: ['b2b', 'b2c', 'marketplace'], techStackTags: ['Virtual Tours 360', 'Escrow Engine', 'Mapbox GL'] },
  { id: 'seguros', name: 'Seguros', category: 'Finance & Commerce', icon: '🛡️', badge: 'InsurTech', complexity: 'Extreme', quantumSpeed: '3.8x', recommendedMarkets: ['b2b', 'b2c'], techStackTags: ['Actuarial Models', 'Claim OCR', 'Fraud Detection'] },
  { id: 'pharmaceutical', name: 'Pharmaceutical', category: 'Health & Life Sciences', icon: '💊', badge: 'Bio-Regulated', complexity: 'Extreme', quantumSpeed: '3.5x', recommendedMarkets: ['b2b', 'b2g'], techStackTags: ['Clinical Trials Pipeline', 'GMP Compliance', 'FDA Vault'] },

  // 31-40
  { id: 'biotech', name: 'Biotech', category: 'Health & Life Sciences', icon: '🧬', badge: 'Deep Tech', complexity: 'Extreme', quantumSpeed: '4.4x', recommendedMarkets: ['b2b', 'paas'], techStackTags: ['Genomic Sequences', 'Molecular 3D Mol*', 'AlphaFold Bridge'] },
  { id: 'gaming', name: 'Gaming', category: 'Services & Creative', icon: '🎮', badge: 'Web3 & Realtime', complexity: 'Extreme', quantumSpeed: '5.0x', recommendedMarkets: ['b2c', 'c2c', 'platform'], techStackTags: ['WebGL Canvas', 'WebTransport', 'State Sync 60fps'] },
  { id: 'ecommerce', name: 'E-commerce', category: 'Finance & Commerce', icon: '🛒', badge: 'Direct-to-Consumer', complexity: 'Medium', quantumSpeed: '4.3x', recommendedMarkets: ['b2c', 'marketplace'], techStackTags: ['Checkout Fast-lane', 'Cart Abandonment', 'Inventory Sync'] },
  { id: 'fintech', name: 'Fintech', category: 'Finance & Commerce', icon: '💰', badge: 'Disruptive', complexity: 'Extreme', quantumSpeed: '5.1x', recommendedMarkets: ['b2b', 'b2c', 'saas'], techStackTags: ['Banking API', 'Multi-currency', 'KYC & AML Automations'] },
  { id: 'healthtech', name: 'Healthtech', category: 'Health & Life Sciences', icon: '🩺', badge: 'Digital Health', complexity: 'Extreme', quantumSpeed: '4.7x', recommendedMarkets: ['b2b', 'b2c', 'saas'], techStackTags: ['Telemedicine', 'Wearables Sync', 'Biometric Alerting'] },
  { id: 'edtech', name: 'Edtech', category: 'Services & Creative', icon: '📚', badge: 'Future Learning', complexity: 'High', quantumSpeed: '4.6x', recommendedMarkets: ['b2c', 'b2b', 'saas'], techStackTags: ['Adaptive Learning', 'AI Tutoring', 'Certification Verifier'] },
  { id: 'agritech', name: 'Agritech', category: 'Industrial & Resources', icon: '🌱', badge: 'Precision Ag', complexity: 'High', quantumSpeed: '4.0x', recommendedMarkets: ['b2b', 'saas'], techStackTags: ['Field Maps', 'Sensor Telemetry', 'Yield Forecasting'] },
  { id: 'cleantech', name: 'Cleantech', category: 'Industrial & Resources', icon: '♻️', badge: 'Zero Emission', complexity: 'High', quantumSpeed: '4.2x', recommendedMarkets: ['b2b', 'b2g'], techStackTags: ['Carbon Credit API', 'Emission Tracking', 'ESG Reporting'] },
  { id: 'greentech', name: 'Greentech', category: 'Industrial & Resources', icon: '🌲', badge: 'Sustainability', complexity: 'High', quantumSpeed: '4.3x', recommendedMarkets: ['b2b', 'b2c'], techStackTags: ['Life-cycle Assessment', 'Renewable Energy Sync', 'Verifiable ESG'] },
  { id: 'spacetech', name: 'Spacetech', category: 'Industrial & Resources', icon: '🌌', badge: 'Frontier Tech', complexity: 'Extreme', quantumSpeed: '5.5x', recommendedMarkets: ['b2b', 'b2g', 'paas'], techStackTags: ['Orbital Trajectory', 'Satellite Downlink', 'Radiation Hardened Rust'] }
];

export const MARKETS_TAXONOMY: MarketDefinition[] = [
  { id: 'b2b', name: 'B2B (Business-to-Business)', description: 'Soluciones enterprise, flujos transaccionales y contratos corporativos.', dynamics: 'Ticket alto, ciclo de ventas consultivo.', riskFactor: 'Medium' },
  { id: 'b2c', name: 'B2C (Business-to-Consumer)', description: 'Aplicaciones masivas de consumo, onboarding sin fricción y alta viralidad.', dynamics: 'Gran escala, retención y engagement continuo.', riskFactor: 'High' },
  { id: 'b2g', name: 'B2G (Business-to-Government)', description: 'Sistemas institucionales con estricta gobernanza, soberanía y auditoría.', dynamics: 'Procesos de licitación y SLAs inquebrantables.', riskFactor: 'Low' },
  { id: 'c2c', name: 'C2C (Consumer-to-Consumer)', description: 'Intercambio directo y redes peer-to-peer con reputación descentralizada.', dynamics: 'Efectos de red y moderación comunitaria.', riskFactor: 'High' },
  { id: 'marketplace', name: 'Marketplace', description: 'Plataformas bilaterales o multilaterales conectando oferta y demanda.', dynamics: 'Desafío del huevo y la gallina, liquidación transaccional.', riskFactor: 'High' },
  { id: 'saas', name: 'SaaS (Software as a Service)', description: 'Software en la nube con cobro recurrente predecible y retención neta.', dynamics: 'Métricas MRR/ARR, churn bajo y continuous delivery.', riskFactor: 'Low' },
  { id: 'paas', name: 'PaaS (Platform as a Service)', description: 'Entornos de ejecución y herramientas para desarrolladores e integradores.', dynamics: 'Adopción de desarrolladores, escalabilidad vertical.', riskFactor: 'Medium' },
  { id: 'iaas', name: 'IaaS (Infrastructure as a Service)', description: 'Cómputo, almacenamiento y redes de alta disponibilidad y rendimiento.', dynamics: 'Capex intensivo, optimización de márgenes de cómputo.', riskFactor: 'High' },
  { id: 'api-economy', name: 'API Economy', description: 'Monetización directa de interfaces programables y microservicios modulares.', dynamics: 'Facturación por uso, cuotas y latencia submilisegundo.', riskFactor: 'Low' },
  { id: 'platform-economy', name: 'Platform Economy', description: 'Ecosistemas multifacéticos que crean valor a través de terceros e integraciones.', dynamics: 'Gobernanza de APIs y SDKs de terceros.', riskFactor: 'Medium' },
  { id: 'sharing-economy', name: 'Sharing Economy', description: 'Optimización y utilización compartida de activos físicos o digitales subutilizados.', dynamics: 'Logística inversa, seguros integrados y geolocalización.', riskFactor: 'High' },
  { id: 'gig-economy', name: 'Gig Economy', description: 'Asignación dinámica de tareas, micro-trabajos y liquidación instantánea.', dynamics: 'Matching algorítmico y retención de talento flexible.', riskFactor: 'Medium' },
  { id: 'creator-economy', name: 'Creator Economy', description: 'Herramientas de monetización, suscripciones directas y comunidades soberanas.', dynamics: 'Vínculo emocional creador-audiencia, productos digitales.', riskFactor: 'Medium' },
  { id: 'digital-nomad', name: 'Digital Nomad', description: 'Productos diseñados para personas con movilidad global y estilo de vida remoto.', dynamics: 'Multi-zona horaria, monedas cruzadas y portabilidad.', riskFactor: 'Low' },
  { id: 'remote-work', name: 'Remote Work', description: 'Infraestructura de colaboración asíncrona, seguridad perimetral y bienestar.', dynamics: 'Reducción de fatiga de pantalla y sinergia asíncrona.', riskFactor: 'Low' },
  { id: 'hybrid-work', name: 'Hybrid Work', description: 'Sincronización entre espacios físicos inteligentes y plataformas virtuales.', dynamics: 'Reserva de espacios, telepresencia y métricas de desempeño.', riskFactor: 'Low' }
];

export const BUSINESS_TYPES_TAXONOMY: BusinessModelDefinition[] = [
  { id: 'startup', name: 'Startup', description: 'Modelo ágil de alto crecimiento enfocado en Product-Market Fit veloz.', marginPotential: 'Medio a Ultra-alto', scalabilityFactor: '10x-100x' },
  { id: 'scale-up', name: 'Scale-up', description: 'Operación validada en proceso de hiper-crecimiento y expansión multinacional.', marginPotential: 'Alto', scalabilityFactor: '5x-20x' },
  { id: 'enterprise', name: 'Enterprise', description: 'Corporación consolidada con estructuras complejas y estándares de cumplimiento.', marginPotential: 'Muy Sólido', scalabilityFactor: 'Predecible' },
  { id: 'smb', name: 'SMB (Pequeña y Mediana Empresa)', description: 'Negocio enfocado en rentabilidad directa y cercanía con sus clientes.', marginPotential: 'Moderado', scalabilityFactor: 'Lineal' },
  { id: 'micro-business', name: 'Micro-business', description: 'Estructura ultraligera y eficiente con costes operacionales mínimos.', marginPotential: 'Sostenible', scalabilityFactor: 'Ágil' },
  { id: 'solopreneur', name: 'Solopreneur', description: 'Negocio operado al 100% por un fundador potenciado con IA autónoma.', marginPotential: 'Ultra-alto (hasta 85%)', scalabilityFactor: '10x asistido' },
  { id: 'agency', name: 'Agency', description: 'Prestación de servicios especializados, creativos y de desarrollo bajo demanda.', marginPotential: 'Medio (25-45%)', scalabilityFactor: 'Por cuentas' },
  { id: 'consultancy', name: 'Consultancy', description: 'Servicios de alto valor cognitivo, estratégico y asesoría transformadora.', marginPotential: 'Alto (50-70%)', scalabilityFactor: 'Boutique' },
  { id: 'marketplace-biz', name: 'Marketplace', description: 'Toma de comisión porcentual (take-rate) sobre el GMV transaccionado.', marginPotential: '15-25% Take-Rate', scalabilityFactor: 'Exponencial' },
  { id: 'platform-biz', name: 'Platform', description: 'Cobro por licencias de ecosistema, extensiones y catálogo de partners.', marginPotential: 'Alto', scalabilityFactor: 'Viral' },
  { id: 'product-biz', name: 'Product', description: 'Venta directa de propiedad intelectual, licencias empaquetadas o hardware.', marginPotential: 'Margen Unitario', scalabilityFactor: 'Escalable' },
  { id: 'service-biz', name: 'Service', description: 'Servicios gestionados con acuerdos de nivel de servicio (SLAs) garantizados.', marginPotential: 'Predecible', scalabilityFactor: 'Estructurado' },
  { id: 'subscription-biz', name: 'Subscription', description: 'Ingresos recurrentes mensuales o anuales (MRR/ARR) con renovación automática.', marginPotential: '70-85% Gross Margin', scalabilityFactor: 'Compounding' },
  { id: 'freemium-biz', name: 'Freemium', description: 'Capa gratuita de rápida adopción con conversión estratégica a tiers premium.', marginPotential: 'Conversión 3-8%', scalabilityFactor: 'Extremo' },
  { id: 'transactional-biz', name: 'Transactional', description: 'Cobro fijo o porcentual por cada evento, pago o micro-operación realizada.', marginPotential: 'Margen por Volumen', scalabilityFactor: 'Directo al uso' }
];

