export function DashboardMockup({
  _glow,
  _variant,
  className,
}: {
  _glow?: boolean;
  _variant?: string;
  className?: string;
}) {
  return (
    <div className={`bg-slate-900 rounded-lg border border-slate-700 p-4 ${className}`}>
      <div className="h-48 bg-slate-800 rounded animate-pulse" />
    </div>
  );
}

export function FloatingParticles({ _count }: { _count?: number }) {
  return null;
}

export function ScrollReveal({
  children,
  _direction,
  _delay,
}: {
  children: React.ReactNode;
  _direction?: string;
  _delay?: number;
}) {
  return <>{children}</>;
}

export function DigitalWellbeingIcon() {
  return null;
}

export function ScrollToTop() {
  return null;
}
