'use client';

import Link from 'next/link';
import { useState, useEffect, useRef, memo } from 'react';
import {
  ArrowRight,
  Building2,
  GraduationCap,
  Building,
  Shield,
  Sparkles,
  Store,
  Briefcase,
  Leaf,
  ChevronRight,
  Globe,
  Users,
  Zap,
} from 'lucide-react';
import { GRADIENTS, SPACING, CTA_STYLES, A11Y, COLORS } from '@/lib/design-constants';
import { useLandingMetrics } from '@/hooks/useLandingMetrics';

// Type definitions
type SegmentType = 'families' | 'enterprise' | 'schools' | null;
type ProductCategory =
  | 'Para Familias'
  | 'Para Empresas'
  | 'Para Escuelas'
  | 'Diferenciadores'
  | 'Bienestar Digital'
  | 'Sostenibilidad'
  | 'Impacto Medible'
  | 'Enterprise & ESG';

interface Product {
  id: string;
  name: string;
  description: string;
  icon: any;
  gradient: string;
  subdomain: string;
  route: string;
  featured: boolean;
  category: ProductCategory;
}

interface EcosystemShowcaseProps {
  segment?: SegmentType;
}

// Helper function to get categories based on segment
function getCategoriesBySegment(segment: SegmentType): ProductCategory[] {
  switch (segment) {
    case 'families':
      return ['Para Familias', 'Diferenciadores'] as const;
    case 'enterprise':
      return ['Para Empresas', 'Diferenciadores'] as const;
    case 'schools':
      return ['Para Escuelas', 'Diferenciadores'] as const;
    case null:
    default:
      return ['Bienestar Digital', 'Sostenibilidad', 'Impacto Medible'] as const;
  }
}

// Validate that a category is valid for the current segment
function isValidCategoryForSegment(
  category: ProductCategory,
  segment: SegmentType | undefined
): boolean {
  const validCategories = getCategoriesBySegment(segment ?? null);
  return validCategories.includes(category);
}

// Products mapped by segment and category
const ALL_PRODUCTS: Product[] = [
  // Para Familias
  {
    id: 'familydigital',
    name: 'Familias',
    description: 'Control parental y bienestar digital para el hogar',
    icon: Users,
    gradient: 'from-emerald-500 to-teal-600',
    subdomain: 'familydigital.byebut.com',
    route: '/families',
    featured: true,
    category: 'Para Familias',
  },
  // Para Empresas
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Bienestar corporativo + ESG Reporting + Carbon Footprint',
    icon: Building2,
    gradient: 'from-slate-700 to-teal-600',
    subdomain: 'enterprise.byebut.com',
    route: '/enterprise',
    featured: true,
    category: 'Para Empresas',
  },
  {
    id: 'office',
    name: 'Productividad Office',
    description: 'Prevención de burnout y productividad corporativa',
    icon: Briefcase,
    gradient: 'from-indigo-500 to-blue-600',
    subdomain: 'office.byebut.com',
    route: '/office',
    featured: false,
    category: 'Para Empresas',
  },
  // Para Escuelas
  {
    id: 'school',
    name: 'Educación',
    description: 'Aulas productivas con bienestar estudiantil',
    icon: GraduationCap,
    gradient: 'from-blue-500 to-indigo-600',
    subdomain: 'school.byebut.com',
    route: '/schools',
    featured: true,
    category: 'Para Escuelas',
  },
  // Diferenciadores (ESG/Sostenibilidad - para todos los segmentos)
  {
    id: 'esg-carbon',
    name: 'ESG & Carbon Reporting',
    description: 'Medición de huella de carbono y reportes ESG certificados',
    icon: Leaf,
    gradient: 'from-amber-500 to-yellow-600',
    subdomain: 'esg.byebut.com',
    route: '/enterprise',
    featured: true,
    category: 'Diferenciadores',
  },
  // Default/Neutral products (shown when segment=null)
  {
    id: 'government',
    name: 'Gobierno',
    description: 'Compliance digital y bienestar público',
    icon: Building,
    gradient: 'from-red-500 to-orange-600',
    subdomain: 'government.byebut.com',
    route: '/government',
    featured: false,
    category: 'Sostenibilidad',
  },
  {
    id: 'healthcare',
    name: 'Healthcare',
    description: 'Burnout detection y bienestar médico',
    icon: Shield,
    gradient: 'from-pink-500 to-rose-600',
    subdomain: 'healthcare.byebut.com',
    route: '/healthcare',
    featured: false,
    category: 'Bienestar Digital',
  },
  {
    id: 'casino',
    name: 'Casino Eco-Dimming',
    description: 'Gestión energética de displays 4K',
    icon: Sparkles,
    gradient: 'from-cyan-500 to-blue-600',
    subdomain: 'casino.byebut.com',
    route: '/casino',
    featured: true,
    category: 'Impacto Medible',
  },
  {
    id: 'retail',
    name: 'Retail',
    description: 'Eficiencia operativa y bienestar comercial',
    icon: Store,
    gradient: 'from-green-500 to-emerald-600',
    subdomain: 'retail.byebut.com',
    route: '/retail',
    featured: false,
    category: 'Enterprise & ESG',
  },
];

const CARBON_ESG_HIGHLIGHT = {
  title: 'Nuestro impacto ambiental y reportes ESG',
  description:
    'ByeBut mide y certifica la huella de carbono de cada desconexión. Tu uso diario se transforma en impacto ambiental positivo y reportes ESG automatizados.',
  benefits: [
    'Cada pausa de pantalla se convierte en CO₂ evitado medible',
    'Reportes ESG automáticos listos para compartir con stakeholders',
    'Certificados de sostenibilidad auditables para compliance regulatorio',
    'El impacto ambiental se calcula automáticamente, sin configuración',
  ],
  route: '/enterprise',
  subdomain: 'enterprise.byebut.com',
  useRealTimeData: true, // Flag para usar datos reales de Rust Sidecar
};

// Memoized component for individual product cards to prevent unnecessary re-renders
const ProductCard = memo(
  ({ product, index }: { product: (typeof ALL_PRODUCTS)[0]; index: number }) => (
    <Link
      key={product.id}
      href={product.route}
      className={`group relative bg-[#161B22] border border-white/5 hover:border-white/10 rounded-xl p-6 transition-all duration-300 hover:-translate-y-1 ${
        product.featured ? 'ring-2 ring-[#10B981]/30' : ''
      }`}
    >
      {product.featured && (
        <div className="absolute top-3 right-3">
          <div className="bg-[#10B981]/20 text-[#10B981] text-xs font-semibold px-2 py-1 rounded-full">
            Destacado
          </div>
        </div>
      )}

      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${product.gradient} p-3 mb-4`}>
        <product.icon className="w-6 h-6 text-white" />
      </div>

      <h3 className="text-lg font-bold text-white mb-2">{product.name}</h3>
      <p className="text-white/60 text-sm mb-4 leading-relaxed">{product.description}</p>

      <div className="flex items-center gap-2 text-[#10B981] text-sm font-medium">
        <span className="text-white/40 text-xs">{product.subdomain}</span>
        <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
      </div>

      <div className="mt-4 pt-4 border-t border-white/5">
        <span className="text-white/30 text-xs">{product.category}</span>
      </div>
    </Link>
  )
);

ProductCard.displayName = 'ProductCard';

export function EcosystemShowcase({ segment }: EcosystemShowcaseProps) {
  const [visible, setVisible] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const sectionRef = useRef<HTMLDivElement>(null);
  const { metrics, isRealTime } = useLandingMetrics();

  // Get categories for current segment
  const categories = getCategoriesBySegment(segment ?? null);

  // Ensure categories array is never empty; use first valid category as default
  // This should never happen given the switch statement covers all cases, but explicit for robustness
  const defaultCategory =
    categories && categories.length > 0 ? categories[0] : ('Bienestar Digital' as const);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Filter products based on segment
  const getProductsForSegment = (): Product[] => {
    const categoryList = getCategoriesBySegment(segment ?? null);
    return ALL_PRODUCTS.filter((p) => {
      // Type-safe validation: ensure product category is valid for this segment
      if (!isValidCategoryForSegment(p.category, segment)) {
        console.warn(
          `Product "${p.name}" has invalid category "${p.category}" for segment "${segment || 'null'}"`
        );
        return false;
      }
      return categoryList.includes(p.category);
    });
  };

  const filteredProducts =
    activeCategory === 'all'
      ? getProductsForSegment()
      : getProductsForSegment().filter((p) => p.category === activeCategory);

  const displayCategories = ['all', ...getCategoriesBySegment(segment ?? null)];

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] py-20 sm:py-24"
    >
      {/* Glowing background effects */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className="absolute top-0 right-[10%] w-[500px] h-[500px] rounded-full blur-[150px]"
          style={{ backgroundColor: `${COLORS.families.primary}15` }}
        />
        <div
          className="absolute bottom-0 left-[5%] w-[350px] h-[350px] rounded-full blur-[120px]"
          style={{ backgroundColor: `${COLORS.families.primary}0d` }}
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header - Dynamic title based on segment */}
        <div
          className={`text-center mb-16 transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 mb-6"
            style={{
              backgroundColor: `${COLORS.families.primary}20`,
              borderColor: `${COLORS.families.primary}40`,
              border: '1px solid',
            }}
          >
            <Globe className="w-3.5 h-3.5" style={{ color: COLORS.families.primary }} />
            <span
              className="text-xs font-semibold tracking-wide"
              style={{ color: COLORS.families.primary }}
            >
              {segment
                ? `Soluciones para ${segment === 'families' ? 'Familias' : segment === 'schools' ? 'Escuelas' : 'Empresas'}`
                : 'Soluciones para cualquier tipo de proyecto'}
            </span>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-6 leading-tight">
            {segment ? (
              <>
                {segment === 'families' && 'Control parental + Sostenibilidad Familiar.'}
                {segment === 'enterprise' && 'Bienestar Corporativo + ESG Reporting.'}
                {segment === 'schools' && 'Aulas seguras + Educación Digital.'}
              </>
            ) : (
              <>
                Una plataforma, infinitas posibilidades.
                <span className="block mt-2" style={{ color: COLORS.families.primary }}>
                  Impacto que se mide en cualquier contexto.
                </span>
              </>
            )}
          </h2>

          <p className="text-white/60 text-lg max-w-3xl mx-auto leading-relaxed">
            {segment ? (
              <>
                {segment === 'families' &&
                  'ByeBut controla los dispositivos del hogar con impacto ESG opcional para familias conscientes del ambiente.'}
                {segment === 'enterprise' &&
                  'ByeBut se adapta a tu infraestructura corporativa con reportes ESG automáticos y compliance integrado.'}
                {segment === 'schools' &&
                  'ByeBut gestiona dispositivos de aula y mide el bienestar estudiantil con impacto certificado.'}
              </>
            ) : (
              'ByeBut se adapta a cualquier proyecto, sin límites de segmento. Bienestar digital inteligente con impacto ambiental medible para cualquier necesidad, cualquier escala.'
            )}
          </p>
        </div>

        {/* Carbon Footprint & ESG Highlight - Always visible */}
        <div
          className={`mb-16 transition-all duration-700 delay-150 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          <div className="relative bg-gradient-to-br from-[#1A5F1A]/20 to-[#C9A227]/10 border border-[#238636]/30 rounded-2xl p-8 sm:p-10 overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-[#10B981]/10 rounded-full blur-3xl" />

            <div className="relative grid md:grid-cols-2 gap-8 items-center">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-3 bg-[#10B981]/20 rounded-xl">
                    <Leaf className="w-6 h-6 text-[#10B981]" />
                  </div>
                  <h3 className="text-2xl font-bold text-white">
                    Nuestro impacto ambiental y reportes ESG
                  </h3>
                </div>

                <p className="text-white/70 mb-6 leading-relaxed">
                  ByeBut mide y certifica la huella de carbono de cada desconexión. Tu uso diario se
                  transforma en impacto ambiental positivo y reportes ESG automatizados.
                </p>

                <ul className="space-y-3 mb-8">
                  <li className="flex items-start gap-3">
                    <div className="mt-1 w-1.5 h-1.5 bg-[#10B981] rounded-full flex-shrink-0" />
                    <span className="text-white/80 text-sm">
                      Cada pausa de pantalla se convierte en CO₂ evitado medible
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="mt-1 w-1.5 h-1.5 bg-[#10B981] rounded-full flex-shrink-0" />
                    <span className="text-white/80 text-sm">
                      Reportes ESG automáticos listos para compartir con stakeholders
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="mt-1 w-1.5 h-1.5 bg-[#10B981] rounded-full flex-shrink-0" />
                    <span className="text-white/80 text-sm">
                      Certificados de sostenibilidad auditables para compliance regulatorio
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="mt-1 w-1.5 h-1.5 bg-[#10B981] rounded-full flex-shrink-0" />
                    <span className="text-white/80 text-sm">
                      El impacto ambiental se calcula automáticamente, sin configuración
                    </span>
                  </li>
                </ul>

                <Link
                  href="/enterprise"
                  className={`inline-flex items-center gap-2 bg-[#10B981] hover:bg-[#238636] text-white px-6 py-3 rounded-lg font-semibold text-sm transition-all duration-150 ${A11Y.focusRing}`}
                >
                  Explorar Enterprise ESG
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="relative">
                <div className="bg-[#0D1117] border border-white/10 rounded-xl p-6">
                  {isRealTime && metrics ? (
                    <>
                      <div className="text-center mb-4">
                        <div className="text-4xl font-bold text-[#10B981] mb-1">
                          {metrics.co2_kg.toFixed(1)} kg
                        </div>
                        <div className="text-white/50 text-sm">CO₂ evitado este mes</div>
                      </div>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-white/60 text-sm">Familias conectadas</span>
                          <span className="text-white font-semibold">{metrics.families}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-white/60 text-sm">Horas desconectadas</span>
                          <span className="text-white font-semibold">{metrics.hours_off}h</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-white/60 text-sm">Hábitos formados</span>
                          <span className="text-white font-semibold">{metrics.hours_off}</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-8">
                      <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Leaf className="w-6 h-6 text-white/40" />
                      </div>
                      <p className="text-white/50 text-sm">Datos en tiempo real no disponibles</p>
                      <p className="text-white/30 text-xs mt-2">
                        Conecta el servidor de métricas para ver el impacto real
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Category Filter - Dynamic based on segment */}
        <div
          className={`flex flex-wrap justify-center gap-3 mb-12 transition-all duration-700 delay-200 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          {displayCategories.map((category) => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
                activeCategory === category ? 'text-white' : 'text-white/70 hover:bg-white/10'
              }`}
              style={{
                backgroundColor:
                  activeCategory === category ? COLORS.families.primary : 'rgba(255,255,255,0.05)',
              }}
            >
              {category === 'all' ? 'Todos' : category}
            </button>
          ))}
        </div>

        {/* Products Grid */}
        <div
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 transition-all duration-700 delay-300 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          {filteredProducts.map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} />
          ))}
        </div>

        {/* Platform Power Note */}
        <div
          className={`mt-16 text-center transition-all duration-700 delay-400 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-2"
            style={{
              backgroundColor: `${COLORS.families.primary}10`,
              borderColor: `${COLORS.families.primary}30`,
              border: '1px solid',
            }}
          >
            <Zap className="w-4 h-4" style={{ color: COLORS.families.primary }} />
            <span className="text-xs font-semibold" style={{ color: COLORS.families.primary }}>
              Tecnología que protege nuestra privacidad • Cumple con COPPA/GDPR-K • Datos 100%
              seguros
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
