'use client';

import Link from 'next/link';
import { useState, useEffect, useRef, memo } from 'react';
import { GRADIENTS, SPACING, CTA_STYLES, A11Y, COLORS } from '@/lib/design-constants';
import { PREMIUM_SHADOWS, getGlowShadow } from '@/lib/design-system-v2';
import type { LandingMetrics } from '@/hooks/useLandingMetrics';
import { type Segment } from '@/lib/segments';

// Type definitions
type SegmentType = Segment | null;
type ProductCategory =
  | 'Para Familias'
  | 'Para Empresas'
  | 'Para Escuelas'
  | 'Diferenciadores'
  | 'Bienestar Digital'
  | 'Sostenibilidad'
  | 'Impacto Medible'
  | 'Enterprise & ESG';

const ALL_PRODUCT_CATEGORIES: ProductCategory[] = [
  'Para Familias',
  'Para Empresas',
  'Para Escuelas',
  'Diferenciadores',
  'Bienestar Digital',
  'Sostenibilidad',
  'Impacto Medible',
  'Enterprise & ESG',
];

interface Product {
  id: string;
  name: string;
  description: string;
  gradient: string;
  subdomain: string;
  route: string;
  featured: boolean;
  category: ProductCategory;
}

interface EcosystemShowcaseProps {
  segment?: SegmentType;
  metrics: LandingMetrics | null;
  isRealTime: boolean;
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
      return ALL_PRODUCT_CATEGORIES;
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
    description: 'Calculadora de escenarios de energía y huella de carbono para organizaciones',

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

    gradient: 'from-green-500 to-emerald-600',
    subdomain: 'retail.byebut.com',
    route: '/retail',
    featured: false,
    category: 'Enterprise & ESG',
  },
];

// Memoized component for individual product cards to prevent unnecessary re-renders
const ProductCard = memo(
  ({ product, index }: { product: (typeof ALL_PRODUCTS)[0]; index: number }) => (
    <Link
      key={product.id}
      href={product.route}
      className={`group relative bg-[#161B22] border backdrop-blur-xl rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:scale-[1.02] ${
        product.featured ? 'ring-2 ring-[#10B981]/30' : ''
      }`}
      style={{
        borderColor: 'rgba(255, 255, 255, 0.08)',
        boxShadow: PREMIUM_SHADOWS.base,
      }}
    >
      {product.featured && (
        <div className="absolute top-3 right-3">
          <div
            className="bg-[#10B981]/20 text-[#10B981] text-xs font-semibold px-2 py-1 rounded-full backdrop-blur-xl"
            style={{ boxShadow: getGlowShadow('#10B981', 'subtle') }}
          >
            Destacado
          </div>
        </div>
      )}

      <h3
        className="text-lg font-bold text-white mb-2"
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
      >
        {product.name}
      </h3>
      <p
        className="text-white/60 text-sm mb-4 leading-relaxed"
        style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif", lineHeight: 1.6 }}
      >
        {product.description}
      </p>

      <div className="flex items-center gap-2 text-[#10B981] text-sm font-medium">
        <span>Explorar solución</span>
      </div>

      <div className="mt-4 pt-4 border-t border-white/5">
        <span className="text-white/30 text-xs">{product.category}</span>
      </div>
    </Link>
  )
);

ProductCard.displayName = 'ProductCard';

export function EcosystemShowcase({ segment, metrics, isRealTime }: EcosystemShowcaseProps) {
  const [visible, setVisible] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const sectionRef = useRef<HTMLDivElement>(null);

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
      id="ecosistema"
      ref={sectionRef}
      className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] py-20 sm:py-24"
    >
      {/* Glowing background effects */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {/* Subtle grid pattern */}
        <div
          className="absolute inset-0 opacity-[0.02]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px)
            `,
            backgroundSize: '40px 40px',
          }}
        />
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
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 mb-6 backdrop-blur-xl"
            style={{
              backgroundColor: `${COLORS.families.primary}20`,
              borderColor: `${COLORS.families.primary}40`,
              border: '1px solid',
            }}
          >
            <span
              className="text-xs font-semibold tracking-wide"
              style={{ color: COLORS.families.primary, fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
            >
              {segment
                ? `Soluciones para ${segment === 'families' ? 'Familias' : segment === 'schools' ? 'Escuelas' : 'Empresas'}`
                : 'Soluciones para distintos espacios y sectores'}
            </span>
          </div>

          <h2
            className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-6 leading-tight"
            style={{ letterSpacing: '-0.04em', fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
          >
            {segment ? (
              <>
                {segment === 'families' && 'Control parental + Sostenibilidad Familiar.'}
                {segment === 'enterprise' && 'Bienestar Corporativo + ESG Reporting.'}
                {segment === 'schools' && 'Aulas seguras + Educación Digital.'}
              </>
            ) : (
              <>
                Una plataforma. Distintas formas de bienestar digital.
                <span className="block mt-2" style={{ color: COLORS.families.primary }}>
                  Empieza por el espacio que quieres cuidar.
                </span>
              </>
            )}
          </h2>

          <p
            className="text-white/60 text-lg max-w-3xl mx-auto leading-relaxed"
            style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif", lineHeight: 1.7 }}
          >
            {segment ? (
              <>
                {segment === 'families' &&
                  'Herramientas de límites y hábitos para acompañar el bienestar digital en casa.'}
                {segment === 'enterprise' &&
                  'Explora opciones de bienestar digital y estimación de impacto para organizaciones.'}
                {segment === 'schools' &&
                  'Soluciones de bienestar digital orientadas a aulas y comunidades educativas.'}
              </>
            ) : (
              'Explora soluciones para familias, equipos, educación, salud, sector público, comercios y gestión energética.'
            )}
          </p>
        </div>

        {/* Category Filter - Dynamic based on segment */}
        <div
          className={`flex flex-wrap justify-center gap-3 mb-12 transition-all duration-700 delay-200 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
        >
          {displayCategories.map((category) => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 hover:scale-105 ${
                activeCategory === category ? 'text-white' : 'text-white/70 hover:bg-white/10'
              }`}
              style={{
                backgroundColor:
                  activeCategory === category ? COLORS.families.primary : 'rgba(255,255,255,0.05)',
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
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
            <span className="text-xs font-semibold" style={{ color: COLORS.families.primary }}>
              Ocho verticales de producto y un módulo ambiental opcional. Explora el alcance de cada solución.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
