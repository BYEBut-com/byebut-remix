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
  SkeletonTable,
  DeviceCardSkeleton,
} from './skeleton';

export { ProgressBar, CircularProgress } from './ProgressBar';

// Primitives (shadcn-style)
export { Button } from './button';
export type { ButtonProps } from './button';
export { Input } from './input';
export type { InputProps } from './input';
export { Label } from './label';
export { Textarea } from './textarea';
export type { TextareaProps } from './textarea';
export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent } from './card';
export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from './dialog';
export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
} from './select';
export { Tabs, TabsList, TabsTrigger, TabsContent } from './tabs';
export { Slider } from './slider';
export { Progress } from './progress';
export { Badge, badgeVariants } from './badge';
export type { BadgeProps } from './badge';
export { Alert, AlertTitle, AlertDescription } from './alert';

// Interactive Components
export { RippleButton } from './RippleButton';

// Animation Components
export { ScrollAnimatedSection, StaggeredList } from './ScrollAnimatedSection';
export { ScrollReveal } from './ScrollReveal';
export { FloatingParticles } from './FloatingParticles';

// Error/State Illustrations
export { ErrorIllustration } from '../errors/ErrorIllustration';
export type { IllustrationType } from '../errors/ErrorIllustration';
