/**
 * UI Components Index
 * 
 * Central export point for all UI components.
 * Import from here instead of individual files.
 * 
 * @example
 * import { Spinner, Skeleton, RippleButton } from '@/components/ui';
 */

// Loading Components
export { Spinner, FullPageSpinner } from './Spinner';
export type { SpinnerSize } from './Spinner';

export { 
  Skeleton, 
  SkeletonCard, 
  SkeletonText, 
  SkeletonAvatar,
  SkeletonTable 
} from './Skeleton';

export { 
  ProgressBar, 
  CircularProgress 
} from './ProgressBar';

// Interactive Components
export { RippleButton } from './RippleButton';

// Animation Components
export { 
  ScrollAnimatedSection,
  StaggeredList 
} from './ScrollAnimatedSection';

// Error/State Illustrations
export { ErrorIllustration } from '../errors/ErrorIllustration';
export type { IllustrationType } from '../errors/ErrorIllustration';
