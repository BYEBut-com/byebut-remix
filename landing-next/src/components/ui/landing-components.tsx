export function DashboardMockup({ glow, variant, className }: { glow?: boolean; variant?: string; className?: string }) {
  return (
    <div className={`bg-slate-900 rounded-lg border border-slate-700 p-4 ${className}`}>
      <div className="h-48 bg-slate-800 rounded animate-pulse" />
    </div>
  );
}

export function FloatingParticles({ count }: { count: number }) {
  return null;
}

export function ScrollReveal({ children, direction, delay }: { children: React.ReactNode; direction?: string; delay?: number }) {
  return <>{children}</>;
}

export function DigitalWellbeingIcon() {
  return null;
}

export function ScrollToTop() {
  return null;
}
