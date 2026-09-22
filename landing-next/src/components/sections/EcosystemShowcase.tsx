"use client";

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\EcosystemShowcase.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import Link from 'next/link';
import { useState, useEffect, useRef, memo } from 'react';
import {
  ArrowRight, Building2, GraduationCap, Building,
  Shield, Sparkles, Store, Briefcase, Leaf,
  ChevronRight, Globe, Users, Zap
} from 'lucide-react';
import { GRADIENTS, SPACING, CTA_STYLES, A11Y } from '@/lib/design-constants';

// Type definitions
type ProductCategory = 'Bienestar Digital' | 'Sostenibilidad' | 'Impacto Medible';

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

// Constants
const PRODUCT_CATEGORIES: ProductCategory[] = ['Bienestar Digital', 'Sostenibilidad', 'Impacto Medible'] as const;

/**
 * EcosystemShowcase - Muestra los 8 productos del ecosistema ByeBut
 *
 * Flujo narrativo: Bienestar Digital → Sostenibilidad → Impacto Medible
 * Cada producto diseñado para resolver necesidades específicas del usuario
 * Navegación clara a soluciones personalizadas
 */
const PRODUCTS: Product[] = [
  {
    id: 'familydigital',
    name: 'Familias',
    description: 'Control parental y bienestar digital para el hogar',
    icon: Users,
    gradient: 'from-emerald-500 to-teal-600',
    subdomain: 'familydigital.byebut.com',
    route: '/families',
    featured: true,
    category: 'Bienestar Digital'
  },
  {
    id: 'school',
    name: 'Educación',
    description: 'Aulas productivas con bienestar estudiantil',
    icon: GraduationCap,
    gradient: 'from-blue-500 to-indigo-600',
    subdomain: 'school.byebut.com',
    route: '/schools',
    featured: false,
    category: 'Bienestar Digital'
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Bienestar corporativo + ESG Reporting + Carbon Footprint',
    icon: Building2,
    gradient: 'from-purple-500 to-pink-600',
    subdomain: 'enterprise.byebut.com',
    route: '/enterprise',
    featured: true,
    category: 'Enterprise & ESG'
  },
  {
    id: 'government',
    name: 'Gobierno',
    description: 'Compliance digital y bienestar público',
    icon: Building,
    gradient: 'from-red-500 to-orange-600',
    subdomain: 'government.byebut.com',
    route: '/government',
    featured: false,
    category: 'Enterprise & ESG'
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
    category: 'Bienestar Digital'
  },
  {
    id: 'casino',
    name: 'Casino Eco-Dimming',
    description: 'Gestión energética de displays 4K',
    icon: Sparkles,
    gradient: 'from-amber-500 to-yellow-600',
    subdomain: 'casino.byebut.com',
    route: '/casino',
    featured: true,
    category: 'Sostenibilidad'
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
    category: 'Enterprise & ESG'
  },
  {
    id: 'office',
    name: 'Productividad Office',
    description: 'Prevención de burnout y productividad',
    icon: Briefcase,
    gradient: 'from-indigo-500 to-blue-600',
    subdomain: 'office.byebut.com',
    route: '/office',
    featured: false,
    category: 'Bienestar Digital'
  }
];

const CARBON_ESG_HIGHLIGHT = {
  title: 'Impacto Ambiental y Reportes ESG',
  description: 'Rastreo de huella de carbono en tiempo real + Reportes ESG automatizados para tu empresa',
  benefits: [
    'Reducción de CO₂ medible y certificada en tiempo real',
    'Reportes ESG automáticos listos para stakeholders',
    'Certificados de sostenibilidad auditables para compliance',
    'Cálculo de impacto ambiental sin configuración compleja'
  ],
  route: '/enterprise',
  subdomain: 'enterprise.byebut.com'
};

// Memoized component for individual product cards to prevent unnecessary re-renders
const ProductCard = memo(({ product, index }: { product: typeof PRODUCTS[0]; index: number }) => (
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
));

ProductCard.displayName = 'ProductCard';

export function EcosystemShowcase() {
  const [visible, setVisible] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setVisible(true); },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const categories = ['all', 'Bienestar Digital', 'Enterprise & ESG', 'Sostenibilidad'];
  const filteredProducts = activeCategory === 'all' 
    ? PRODUCTS 
    : PRODUCTS.filter(p => p.category === activeCategory);

  return (
    <section 
      ref={sectionRef}
      className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] py-20 sm:py-24"
    >
      {/* Glowing background effects */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute top-0 right-[10%] w-[500px] h-[500px] bg-[#10B981]/6 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 left-[5%] w-[350px] h-[350px] bg-[#C9A227]/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className={`text-center mb-16 transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
          <div className="inline-flex items-center gap-2 bg-[#1A5F1A]/20 border border-[#238636]/30 rounded-full px-4 py-1.5 mb-6">
            <Globe className="w-3.5 h-3.5 text-[#10B981]" />
            <span className="text-[#10B981] text-xs font-semibold tracking-wide">
              Ecosistema Multi-Producto de Bienestar Digital
            </span>
          </div>
          
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-6 leading-tight">
            Bienestar Digital que escala.
            <span className="text-[#10B981] block mt-2">Huella de Carbono que se mide.</span>
          </h2>
          
          <p className="text-white/60 text-lg max-w-3xl mx-auto leading-relaxed">
            8 productos especializados unificados en una plataforma de bienestar digital integral. 
            Desde control parental hasta ESG enterprise reporting, toda la plataforma 
            opera con la misma inteligencia local-first y precisión sub-milisegundo.
          </p>
        </div>

        {/* Carbon Footprint & ESG Highlight */}
        <div className={`mb-16 transition-all duration-700 delay-150 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
          <div className="relative bg-gradient-to-br from-[#1A5F1A]/20 to-[#C9A227]/10 border border-[#238636]/30 rounded-2xl p-8 sm:p-10 overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-[#10B981]/10 rounded-full blur-3xl" />
            
            <div className="relative grid md:grid-cols-2 gap-8 items-center">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-3 bg-[#10B981]/20 rounded-xl">
                    <Leaf className="w-6 h-6 text-[#10B981]" />
                  </div>
                  <h3 className="text-2xl font-bold text-white">
                    {CARBON_ESG_HIGHLIGHT.title}
                  </h3>
                </div>
                
                <p className="text-white/70 mb-6 leading-relaxed">
                  {CARBON_ESG_HIGHLIGHT.description}
                </p>
                
                <ul className="space-y-3 mb-8">
                  {CARBON_ESG_HIGHLIGHT.benefits.map((benefit, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <div className="mt-1 w-1.5 h-1.5 bg-[#10B981] rounded-full flex-shrink-0" />
                      <span className="text-white/80 text-sm">{benefit}</span>
                    </li>
                  ))}
                </ul>
                
                <Link
                  href={CARBON_ESG_HIGHLIGHT.route}
                  className={`inline-flex items-center gap-2 bg-[#10B981] hover:bg-[#238636] text-white px-6 py-3 rounded-lg font-semibold text-sm transition-all duration-150 ${A11Y.focusRing}`}
                >
                  Explorar Enterprise ESG
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              
              <div className="relative">
                <div className="bg-[#0D1117] border border-white/10 rounded-xl p-6">
                  <div className="text-center mb-4">
                    <div className="text-4xl font-bold text-[#10B981] mb-1">+2.4T</div>
                    <div className="text-white/50 text-sm">CO₂ evitado (acumulado)</div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-white/60 text-sm">Empresas activas</span>
                      <span className="text-white font-semibold">127</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-white/60 text-sm">Reportes ESG generados</span>
                      <span className="text-white font-semibold">1,847</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-white/60 text-sm">Certificados Merkle</span>
                      <span className="text-white font-semibold">12,391</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Category Filter */}
        <div className={`flex flex-wrap justify-center gap-3 mb-12 transition-all duration-700 delay-200 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
                activeCategory === category
                  ? 'bg-[#10B981] text-white'
                  : 'bg-white/5 text-white/70 hover:bg-white/10'
              }`}
            >
              {category === 'all' ? 'Todos los Productos' : category}
            </button>
          ))}
        </div>

        {/* Products Grid */}
        <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 transition-all duration-700 delay-300 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
          {filteredProducts.map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} />
          ))}
        </div>

        {/* Platform Power Note */}
        <div className={`mt-16 text-center transition-all duration-700 delay-400 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
          <div className="inline-flex items-center gap-2 bg-[#C9A227]/10 border border-[#C9A227]/30 rounded-full px-4 py-2">
            <Zap className="w-4 h-4 text-[#C9A227]" />
            <span className="text-[#C9A227] text-xs font-semibold">
              Tecnología que protege tu privacidad • Cumple con COPPA/GDPR-K • Datos 100% seguros
            </span>
          </div>
        </div>

      </div>
    </section>
  );
}