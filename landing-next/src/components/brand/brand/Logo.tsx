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
  sm: 32,
  md: 44,
  lg: 56,
  xl: 72,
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
  
  // Color configuration based on theme
  const isDarkOrWhite = theme === 'dark' || theme === 'white';
  const textColor = theme === 'mono' 
    ? (isDarkOrWhite ? '#FFFFFF' : '#000000') 
    : (theme === 'white' ? '#FFFFFF' : theme === 'dark' ? '#FFFFFF' : '#1b859d');

  const squircleFill = theme === 'mono'
    ? '#000000'
    : 'url(#logoTealBgComp)';

  const arrowFill = theme === 'mono'
    ? '#000000'
    : 'url(#logoOrangeArrowComp)';

  // Render App Icon / Standalone Icon
  if (variant === 'icon' || variant === 'app-icon') {
    return (
      <svg
        width={pixelSize}
        height={pixelSize}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        onClick={onClick}
        className={`shrink-0 select-none transition-all duration-300 hover:scale-105 rounded-[24%] ${
          onClick ? 'cursor-pointer' : ''
        } ${className}`}
        style={{ width: `${pixelSize}px`, height: `${pixelSize}px` }}
        role={onClick ? 'button' : undefined}
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id="logoTealBgComp" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1b859d" />
            <stop offset="100%" stopColor="#13697d" />
          </linearGradient>
          <linearGradient id="logoOrangeArrowComp" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ff8a00" />
            <stop offset="100%" stopColor="#e65100" />
          </linearGradient>
          <filter id="arrowShadowComp" x="-20%" y="-20%" width="150%" height="150%" filterUnits="userSpaceOnUse">
            <feDropShadow dx="0.5" dy="1.5" stdDeviation="1.5" flood-color="#0a2540" flood-opacity="0.3" />
          </filter>
        </defs>

        <rect width="100" height="100" rx="24" fill={squircleFill} />
        
        {/* Crisp White Letter B */}
        <path
          d="M 30 22 H 55 C 64.5 22 71 26.5 71 33.5 C 71 37.8 68.2 41.2 64 42.8 C 69.5 44.5 73 48.8 73 54.5 C 73 62.5 65.5 67 55 67 H 30 Z M 41 31 V 40 H 53.5 C 56.5 40 59 38.2 59 35.5 C 59 32.8 56.5 31 53.5 31 Z M 41 48 V 58 H 54.5 C 58 58 61 56 61 53 C 61 50 58 48 54.5 48 Z"
          fill="#FFFFFF"
        />

        {/* Dynamic Curved Arrow */}
        <path
          d="M 21 61.5 C 26.5 45.5 42 33 66.5 20.5 L 59.5 29.5 L 75 18 L 68.5 34.5 L 63 26.5 C 41.5 37 28 48.5 21 61.5 Z"
          fill={arrowFill}
          filter={theme === 'mono' ? undefined : 'url(#arrowShadowComp)'}
          stroke={theme === 'mono' ? '#FFFFFF' : undefined}
          strokeWidth={theme === 'mono' ? 3 : undefined}
        />
      </svg>
    );
  }

  // Render Stacked Layout
  if (variant === 'stacked') {
    return (
      <div
        onClick={onClick}
        className={`inline-flex flex-col items-center select-none group ${
          onClick ? 'cursor-pointer' : ''
        } ${className}`}
        role={onClick ? 'button' : undefined}
        aria-label={ariaLabel}
      >
        <svg
          width={pixelSize * 1.2}
          height={pixelSize * 1.2}
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="transition-transform duration-300 group-hover:scale-105 rounded-[24%]"
        >
          <defs>
            <linearGradient id="logoTealBgCompS" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1b859d" />
              <stop offset="100%" stopColor="#13697d" />
            </linearGradient>
            <linearGradient id="logoOrangeArrowCompS" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ff8a00" />
              <stop offset="100%" stopColor="#e65100" />
            </linearGradient>
            <filter id="arrowShadowCompS" x="-20%" y="-20%" width="150%" height="150%" filterUnits="userSpaceOnUse">
              <feDropShadow dx="0.5" dy="1.5" stdDeviation="1.5" flood-color="#0a2540" flood-opacity="0.3" />
            </filter>
          </defs>

          <rect width="100" height="100" rx="24" fill={squircleFill} />
          <path
            d="M 30 22 H 55 C 64.5 22 71 26.5 71 33.5 C 71 37.8 68.2 41.2 64 42.8 C 69.5 44.5 73 48.8 73 54.5 C 73 62.5 65.5 67 55 67 H 30 Z M 41 31 V 40 H 53.5 C 56.5 40 59 38.2 59 35.5 C 59 32.8 56.5 31 53.5 31 Z M 41 48 V 58 H 54.5 C 58 58 61 56 61 53 C 61 50 58 48 54.5 48 Z"
            fill="#FFFFFF"
          />
          <path
            d="M 21 61.5 C 26.5 45.5 42 33 66.5 20.5 L 59.5 29.5 L 75 18 L 68.5 34.5 L 63 26.5 C 41.5 37 28 48.5 21 61.5 Z"
            fill={arrowFill}
            filter={theme === 'mono' ? undefined : 'url(#arrowShadowCompS)'}
            stroke={theme === 'mono' ? '#FFFFFF' : undefined}
            strokeWidth={theme === 'mono' ? 3 : undefined}
          />
        </svg>

        <span
          className="font-extrabold tracking-tight font-display transition-colors mt-3"
          style={{
            fontSize: `${Math.round(pixelSize * 0.55)}px`,
            lineHeight: '1.2',
            color: textColor,
            letterSpacing: '-0.03em',
          }}
        >
          ByeBut
        </span>

        <span 
          className="text-[9px] font-bold tracking-[0.14em] text-slate-400 dark:text-slate-500 mt-1 uppercase"
          style={{ fontSize: `${Math.max(8, Math.round(pixelSize * 0.16))}px` }}
        >
          HABITS &amp; WELLBEING
        </span>
      </div>
    );
  }

  // Default 'full' or horizontal header variant: Squircle Icon + Crisp Typography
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
      <div className="relative shrink-0">
        <svg
          width={pixelSize}
          height={pixelSize}
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="transition-all duration-300 group-hover:scale-105 rounded-[24%]"
          style={{ width: `${pixelSize}px`, height: `${pixelSize}px` }}
        >
          <defs>
            <linearGradient id="logoTealBgCompH" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1b859d" />
              <stop offset="100%" stopColor="#13697d" />
            </linearGradient>
            <linearGradient id="logoOrangeArrowCompH" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ff8a00" />
              <stop offset="100%" stopColor="#e65100" />
            </linearGradient>
            <filter id="arrowShadowCompH" x="-20%" y="-20%" width="150%" height="150%" filterUnits="userSpaceOnUse">
              <feDropShadow dx="0.5" dy="1.5" stdDeviation="1.5" flood-color="#0a2540" flood-opacity="0.3" />
            </filter>
          </defs>

          <rect width="100" height="100" rx="24" fill={squircleFill} />
          <path
            d="M 30 22 H 55 C 64.5 22 71 26.5 71 33.5 C 71 37.8 68.2 41.2 64 42.8 C 69.5 44.5 73 48.8 73 54.5 C 73 62.5 65.5 67 55 67 H 30 Z M 41 31 V 40 H 53.5 C 56.5 40 59 38.2 59 35.5 C 59 32.8 56.5 31 53.5 31 Z M 41 48 V 58 H 54.5 C 58 58 61 56 61 53 C 61 50 58 48 54.5 48 Z"
            fill="#FFFFFF"
          />
          <path
            d="M 21 61.5 C 26.5 45.5 42 33 66.5 20.5 L 59.5 29.5 L 75 18 L 68.5 34.5 L 63 26.5 C 41.5 37 28 48.5 21 61.5 Z"
            fill={arrowFill}
            filter={theme === 'mono' ? undefined : 'url(#arrowShadowCompH)'}
            stroke={theme === 'mono' ? '#FFFFFF' : undefined}
            strokeWidth={theme === 'mono' ? 3 : undefined}
          />
        </svg>
      </div>

      <span
        className="font-extrabold tracking-tight font-display transition-colors"
        style={{
          fontSize: `${Math.round(pixelSize * 0.58)}px`,
          lineHeight: '1',
          color: textColor,
          letterSpacing: '-0.04em',
        }}
      >
        ByeBut
      </span>
    </div>
  );
};

export default Logo;

export const Isotipo: React.FC<Omit<LogoProps, 'variant'>> = (props) => (
  <Logo {...props} variant="icon" />
);

export const AppIcon: React.FC<Omit<LogoProps, 'variant'>> = (props) => (
  <Logo {...props} variant="app-icon" />
);
