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
  sm: 28,
  md: 40,
  lg: 52,
  xl: 68,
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
        className={`shrink-0 select-none cursor-pointer transition-transform hover:scale-105 rounded-xl ${className}`}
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
        className={`shrink-0 select-none cursor-pointer transition-transform group-hover:scale-105 ${className}`}
        style={{ 
          height: `${pixelSize}px`, 
          width: 'auto',
          objectFit: 'contain'
        }}
      />
    );
  }

  // Default 'full' or horizontal header variant: Official Squircle Icon + Crisp Typography
  return (
    <div 
      onClick={onClick}
      className={`inline-flex items-center gap-2.5 shrink-0 select-none cursor-pointer group ${className}`}
      aria-label={ariaLabel}
    >
      <img
        src="/byebut-icon-official.png"
        alt={ariaLabel}
        width={pixelSize}
        height={pixelSize}
        className="shrink-0 transition-transform group-hover:scale-105 rounded-xl"
        style={{ 
          width: `${pixelSize}px`, 
          height: `${pixelSize}px`,
          objectFit: 'contain'
        }}
      />
      <span className={`font-black tracking-tight font-display transition-colors ${
        isWhiteTheme ? 'text-white' : 'text-slate-900'
      }`} style={{ fontSize: `${Math.round(pixelSize * 0.58)}px` }}>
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
