import React from 'react';

export interface LogoProps {
  variant?: 'full' | 'icon' | 'app-icon' | 'stacked';
  size?: 'sm' | 'md' | 'lg' | 'xl' | number;
  theme?: 'default' | 'white' | 'dark' | 'mono';
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

const sizeMap = {
  sm: 32,   // Aumentado de 28 para mejor legibilidad
  md: 44,   // Aumentado de 40 para equilibrio visual
  lg: 56,   // Aumentado de 52 para presencia
  xl: 72,   // Aumentado de 68 para impacto
};

const Logo: React.FC<LogoProps> = ({
  variant = 'full',
  size = 'md',
  theme = 'default',
  className = '',
  onClick,
  ariaLabel = 'ByeBut Logo',
}) => {
  const pixelSize = typeof size === 'number' ? size : sizeMap[size];
  const isWhiteTheme = theme === 'white' || theme === 'dark';

  // Render the exact user-uploaded App Icon squircle image
  if (variant === 'icon' || variant === 'app-icon') {
    return (
      <img
        src="/byebut-icon-official.png"
        alt={ariaLabel}
        width={pixelSize}
        height={pixelSize}
        onClick={onClick}
        className={`shrink-0 select-none transition-all duration-300 hover:scale-110 hover:rotate-3 rounded-2xl shadow-lg ${
          onClick ? 'cursor-pointer' : ''
        } ${className}`}
        style={{ 
          width: `${pixelSize}px`, 
          height: `${pixelSize}px`,
          objectFit: 'contain'
        }}
      />
    );
  }

  // Render stacked vertical official logo PNG
  if (variant === 'stacked') {
    return (
      <img
        src="/byebut-logo-official.png"
        alt={ariaLabel}
        height={pixelSize}
        onClick={onClick}
        className={`shrink-0 select-none transition-all duration-300 group-hover:scale-105 ${
          onClick ? 'cursor-pointer' : ''
        } ${className}`}
        style={{ 
          height: `${pixelSize}px`, 
          width: 'auto',
          objectFit: 'contain'
        }}
      />
    );
  }

  // Default 'full' or horizontal header variant: Official Squircle Icon + Crisp Typography
  // Optimizado para equilibrio perfecto isotipo/tipografía
  return (
    <div 
      onClick={onClick}
      className={`inline-flex items-center gap-3 shrink-0 select-none group ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
      aria-label={ariaLabel}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {/* Isotipo con efecto premium */}
      <div className="relative">
        <img
          src="/byebut-icon-official.png"
          alt=""
          width={pixelSize}
          height={pixelSize}
          className="shrink-0 transition-all duration-300 group-hover:scale-110 group-hover:rotate-3 rounded-2xl shadow-lg"
          style={{ 
            width: `${pixelSize}px`, 
            height: `${pixelSize}px`,
            objectFit: 'contain'
          }}
        />
        {/* Glow sutil en hover */}
        <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-teal-400/0 to-emerald-400/0 group-hover:from-teal-400/20 group-hover:to-emerald-400/20 transition-all duration-300 pointer-events-none" />
      </div>

      {/* Tipografía optimizada - Balance perfecto con isotipo */}
      <span 
        className={`font-black tracking-tight font-display transition-all duration-300 group-hover:text-teal-600 ${
          isWhiteTheme ? 'text-white' : 'text-slate-900'
        }`} 
        style={{ 
          fontSize: `${Math.round(pixelSize * 0.62)}px`,  // Aumentado de 0.58 a 0.62 para mejor equilibrio
          lineHeight: '1',
          letterSpacing: '-0.02em'  // Tracking más apretado para solidez
        }}
      >
        ByeBut
      </span>
    </div>
  );
};

export default Logo;

// Standalone exports
export const Isotipo: React.FC<Omit<LogoProps, 'variant'>> = (props) => (
  <Logo {...props} variant="icon" />
);

export const AppIcon: React.FC<Omit<LogoProps, 'variant'>> = (props) => (
  <Logo {...props} variant="app-icon" />
);
