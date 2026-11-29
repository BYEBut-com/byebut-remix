import type { HTMLAttributes } from 'react';

type AlertVariant = 'default' | 'destructive' | 'secondary';

interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

const variantClasses: Record<AlertVariant, string> = {
  default: 'border-border bg-background text-foreground',
  destructive: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
  secondary: 'border-border bg-secondary text-secondary-foreground',
};

export function Alert({ className = '', variant = 'default', ...props }: AlertProps) {
  return (
    <div
      role="alert"
      className={`flex w-full items-start gap-3 rounded-lg border p-4 ${variantClasses[variant]} ${className}`}
      {...props}
    />
  );
}

export function AlertTitle({ className = '', ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h5 className={`font-medium leading-none ${className}`} {...props} />;
}

export function AlertDescription({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`text-sm [&_p]:leading-relaxed ${className}`} {...props} />;
}
