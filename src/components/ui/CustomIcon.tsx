/**
 * CustomIcon Component - Sistema de Iconografía Premium
 * Familia de íconos outline de línea fina personalizada con grosor uniforme
 * Alineada a la paleta de marca ByeBut
 */
import { forwardRef } from 'react';

export interface CustomIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number;
  className?: string;
}

// ============================================================================
// FAMILIA DE ÍCONOS - Línea Fina Uniforme (strokeWidth: 1.5)
// ============================================================================

/**
 * Ícono: Escudo con Check (Privacidad/Seguridad)
 */
export const ShieldCheckIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M12 2L4 6v5c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V6l-8-4z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  )
);
ShieldCheckIcon.displayName = 'ShieldCheckIcon';

/**
 * Ícono: Corazón Conectado (Conexión Familiar)
 */
export const HeartConnectionIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  )
);
HeartConnectionIcon.displayName = 'HeartConnectionIcon';

/**
 * Ícono: Rayo con Plus (Energía/Desafío)
 */
export const BoltPlusIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" />
      <circle cx="18" cy="6" r="3" />
      <path d="M18 5v2M17 6h2" />
    </svg>
  )
);
BoltPlusIcon.displayName = 'BoltPlusIcon';

/**
 * Ícono: Reloj con Alerta (Tiempo/Urgencia)
 */
export const ClockAlertIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
      <circle cx="19" cy="5" r="2" fill="currentColor" />
    </svg>
  )
);
ClockAlertIcon.displayName = 'ClockAlertIcon';

/**
 * Ícono: Usuarios con Corazón (Familia)
 */
export const UsersHeartIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      <path d="M12 14.5c.83-.56 1.5-1.38 1.88-2.35.12-.3.2-.62.24-.95a3.98 3.98 0 0 0-1.12-3.7" />
    </svg>
  )
);
UsersHeartIcon.displayName = 'UsersHeartIcon';

/**
 * Ícono: Estrella con Brillo (Premium/Destacado)
 */
export const StarSparkleIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      <path d="M5 3l1 2-2 1 2 1-1 2 2-1 1 2v-2l2-1-2-1V3l-1 2-2-1" strokeWidth="1.2" />
    </svg>
  )
);
StarSparkleIcon.displayName = 'StarSparkleIcon';

/**
 * Ícono: Mensaje con Interrogación (FAQ/Ayuda)
 */
export const MessageQuestionIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <circle cx="12" cy="17" r="0.5" fill="currentColor" />
    </svg>
  )
);
MessageQuestionIcon.displayName = 'MessageQuestionIcon';

/**
 * Ícono: Target con Check (Objetivo/Meta)
 */
export const TargetCheckIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
      <path d="M9 12l2 2 4-4" strokeWidth="2" />
    </svg>
  )
);
TargetCheckIcon.displayName = 'TargetCheckIcon';

/**
 * Ícono: Casa con Corazón (Hogar/Familia)
 */
export const HomeHeartIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M15 13.5c0-1.5-1.5-2.5-3-2.5s-3 1-3 2.5c0 2 3 4 3 4s3-2 3-4z" />
    </svg>
  )
);
HomeHeartIcon.displayName = 'HomeHeartIcon';

/**
 * Ícono: Smartphone con Shield (Dispositivo Seguro)
 */
export const PhoneShieldIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
      <line x1="12" y1="18" x2="12.01" y2="18" strokeWidth="2" />
      <path d="M9 6l3 2 3-2v5c0 1.66-1.34 3-3 3s-3-1.34-3-3V6z" />
    </svg>
  )
);
PhoneShieldIcon.displayName = 'PhoneShieldIcon';

/**
 * Ícono: Trofeo con Estrella (Logro/Recompensa)
 */
export const TrophyStarIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
      <path d="M10 6l2 1 2-1v3l-2 1-2-1V6z" />
    </svg>
  )
);
TrophyStarIcon.displayName = 'TrophyStarIcon';

/**
 * Ícono: Gráfico de Tendencia (Analytics/Progreso)
 */
export const ChartTrendIcon = forwardRef<SVGSVGElement, CustomIconProps>(
  ({ size = 24, strokeWidth = 1.5, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M3 3v18h18" />
      <path d="M18 17l-5-5-3 3-4-4" />
      <path d="M18 13v4h-4" />
    </svg>
  )
);
ChartTrendIcon.displayName = 'ChartTrendIcon';

// Exportar todos los íconos como colección
export const CustomIcons = {
  ShieldCheck: ShieldCheckIcon,
  HeartConnection: HeartConnectionIcon,
  BoltPlus: BoltPlusIcon,
  ClockAlert: ClockAlertIcon,
  UsersHeart: UsersHeartIcon,
  StarSparkle: StarSparkleIcon,
  MessageQuestion: MessageQuestionIcon,
  TargetCheck: TargetCheckIcon,
  HomeHeart: HomeHeartIcon,
  PhoneShield: PhoneShieldIcon,
  TrophyStar: TrophyStarIcon,
  ChartTrend: ChartTrendIcon,
};

export default CustomIcons;
