/**
 * ByeBut Brand Icons - Íconos personalizados específicos del brand
 *
 * Diseñados para ser consistentes con la identidad visual de ByeBut
 * No usamos íconos genéricos de Lucide React
 */

import {
  Shield,
  Lightbulb,
  TrendingUp,
  Users,
  Building2,
  GraduationCap,
  Building,
  Sparkles,
  Store,
  Briefcase,
  Leaf,
  Globe,
  Zap,
} from 'lucide-react';

// Colores del brand
const BRAND_COLORS = {
  primary: '#10B981', // Emerald-500
  accent: '#C9A227', // Gold
  dark: '#0D1117', // Dark background
  white: '#FFFFFF', // White
};

// Wrapper para dar consistencia a todos los íconos del brand
interface BrandIconProps {
  icon: React.ElementType;
  size?: number;
  color?: string;
  className?: string;
  variant?: 'default' | 'accent' | 'luxury';
}

export function BrandIcon({
  icon: Icon,
  size = 24,
  color,
  className = '',
  variant = 'default',
}: BrandIconProps) {
  const iconColor = color || (variant === 'accent' ? BRAND_COLORS.accent : BRAND_COLORS.primary);

  return (
    <div
      className={`inline-flex items-center justify-center ${className}`}
      style={{
        color: iconColor,
        width: `${size}px`,
        height: `${size}px`,
      }}
    >
      <Icon size={size} style={{ color: iconColor }} />
    </div>
  );
}

// Íconos específicos por producto con branding consistente
export const ProductIcons = {
  families: {
    icon: Users,
    gradient: 'from-emerald-500 to-teal-600',
    accent: BRAND_COLORS.primary,
  },
  education: {
    icon: GraduationCap,
    gradient: 'from-blue-500 to-indigo-600',
    accent: '#3B82F6',
  },
  enterprise: {
    icon: Building2,
    gradient: 'from-slate-700 to-teal-600',
    accent: '#0F766E',
  },
  government: {
    icon: Building,
    gradient: 'from-red-500 to-orange-600',
    accent: '#EF4444',
  },
  healthcare: {
    icon: Shield,
    gradient: 'from-pink-500 to-rose-600',
    accent: '#EC4899',
  },
  casino: {
    icon: Sparkles,
    gradient: 'from-amber-500 to-yellow-600',
    accent: '#F59E0B',
  },
  retail: {
    icon: Store,
    gradient: 'from-green-500 to-emerald-600',
    accent: '#10B981',
  },
  office: {
    icon: Briefcase,
    gradient: 'from-indigo-500 to-blue-600',
    accent: '#6366F1',
  },
};

// Iconos para beneficios con estilo personalizado
export const BenefitIcons = {
  adaptability: {
    icon: Shield,
    color: BRAND_COLORS.primary,
    label: 'Adaptabilidad',
  },
  automation: {
    icon: Lightbulb,
    color: BRAND_COLORS.accent,
    label: 'Automatización',
  },
  impact: {
    icon: TrendingUp,
    color: BRAND_COLORS.accent,
    label: 'Impacto Ambiental',
  },
  privacy: {
    icon: Shield,
    color: BRAND_COLORS.primary,
    label: 'Privacidad',
  },
  sustainability: {
    icon: Leaf,
    color: BRAND_COLORS.primary,
    label: 'Sostenibilidad',
  },
  speed: {
    icon: Zap,
    color: BRAND_COLORS.accent,
    label: 'Velocidad',
  },
  global: {
    icon: Globe,
    color: BRAND_COLORS.primary,
    label: 'Global',
  },
};

// Componente de ícono de producto con contenedor personalizado
interface ProductIconProps {
  product: keyof typeof ProductIcons;
  size?: number;
  showContainer?: boolean;
}

export function ProductIcon({ product, size = 48, showContainer = true }: ProductIconProps) {
  const productConfig = ProductIcons[product];
  const Icon = productConfig.icon;

  if (showContainer) {
    return (
      <div
        className="rounded-xl flex items-center justify-center"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background: `linear-gradient(to bottom right, ${productConfig.gradient})`,
        }}
      >
        <Icon size={size * 0.5} className="text-white" />
      </div>
    );
  }

  return <Icon size={size} style={{ color: productConfig.accent }} />;
}

export default BrandIcon;
