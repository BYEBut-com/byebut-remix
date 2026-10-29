export function FloatingParticles({
  count = 20,
  className = '',
}: {
  count?: number;
  className?: string;
}) {
  // Pre-computed positions and styles for SSG compatibility
  const particles = [
    {
      left: '5%',
      top: '15%',
      size: 4,
      opacity: 0.3,
      delay: '0s',
      duration: '12s',
      anim: 'particle-1',
    },
    {
      left: '10%',
      top: '45%',
      size: 3,
      opacity: 0.2,
      delay: '1s',
      duration: '15s',
      anim: 'particle-2',
    },
    {
      left: '15%',
      top: '70%',
      size: 5,
      opacity: 0.25,
      delay: '2s',
      duration: '18s',
      anim: 'particle-3',
    },
    {
      left: '20%',
      top: '25%',
      size: 3,
      opacity: 0.35,
      delay: '0.5s',
      duration: '14s',
      anim: 'particle-1',
    },
    {
      left: '28%',
      top: '55%',
      size: 4,
      opacity: 0.2,
      delay: '3s',
      duration: '16s',
      anim: 'particle-2',
    },
    {
      left: '35%',
      top: '80%',
      size: 6,
      opacity: 0.15,
      delay: '1.5s',
      duration: '20s',
      anim: 'particle-3',
    },
    {
      left: '42%',
      top: '10%',
      size: 3,
      opacity: 0.3,
      delay: '2.5s',
      duration: '13s',
      anim: 'particle-1',
    },
    {
      left: '48%',
      top: '35%',
      size: 5,
      opacity: 0.2,
      delay: '0.8s',
      duration: '17s',
      anim: 'particle-2',
    },
    {
      left: '55%',
      top: '65%',
      size: 4,
      opacity: 0.25,
      delay: '3.5s',
      duration: '15s',
      anim: 'particle-3',
    },
    {
      left: '62%',
      top: '20%',
      size: 3,
      opacity: 0.3,
      delay: '1.2s',
      duration: '19s',
      anim: 'particle-1',
    },
    {
      left: '68%',
      top: '50%',
      size: 5,
      opacity: 0.2,
      delay: '4s',
      duration: '14s',
      anim: 'particle-2',
    },
    {
      left: '72%',
      top: '75%',
      size: 4,
      opacity: 0.15,
      delay: '2.8s',
      duration: '16s',
      anim: 'particle-3',
    },
    {
      left: '78%',
      top: '30%',
      size: 3,
      opacity: 0.35,
      delay: '0.3s',
      duration: '18s',
      anim: 'particle-1',
    },
    {
      left: '83%',
      top: '60%',
      size: 6,
      opacity: 0.2,
      delay: '1.8s',
      duration: '12s',
      anim: 'particle-2',
    },
    {
      left: '88%',
      top: '15%',
      size: 4,
      opacity: 0.25,
      delay: '3.2s',
      duration: '15s',
      anim: 'particle-3',
    },
    {
      left: '92%',
      top: '40%',
      size: 3,
      opacity: 0.3,
      delay: '0.7s',
      duration: '17s',
      anim: 'particle-1',
    },
    {
      left: '95%',
      top: '70%',
      size: 5,
      opacity: 0.2,
      delay: '2.3s',
      duration: '20s',
      anim: 'particle-2',
    },
    {
      left: '8%',
      top: '85%',
      size: 4,
      opacity: 0.15,
      delay: '4.5s',
      duration: '13s',
      anim: 'particle-3',
    },
    {
      left: '50%',
      top: '90%',
      size: 3,
      opacity: 0.25,
      delay: '1.6s',
      duration: '16s',
      anim: 'particle-1',
    },
    {
      left: '38%',
      top: '5%',
      size: 5,
      opacity: 0.2,
      delay: '3.8s',
      duration: '14s',
      anim: 'particle-2',
    },
  ];

  const visibleParticles = particles.slice(0, count);

  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {visibleParticles.map((p, i) => (
        <div
          key={i}
          className="particle"
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            opacity: p.opacity,
            background: `radial-gradient(circle, rgba(59, 130, 246, 0.6), rgba(139, 92, 246, 0.3))`,
            animationName: p.anim,
            animationDuration: p.duration,
            animationDelay: p.delay,
            animationTimingFunction: 'ease-in-out',
            animationIterationCount: 'infinite',
          }}
        />
      ))}
    </div>
  );
}
