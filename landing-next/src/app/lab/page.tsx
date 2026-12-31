'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';

/**
 * ByeBut Landing Page - Extraordinary Experience
 *
 * Narrative: We create experiences that transcend boundaries.
 * NO technical details - only solutions and emotional hooks.
 */

const REALITY_BRANCHES = [
  { id: 'vision', name: 'Visionary', color: 'from-emerald-500 to-pink-500' },
  { id: 'efficiency', name: 'Efficient', color: 'from-emerald-500 to-emerald-500' },
  { id: 'innovation', name: 'Innovative', color: 'from-green-500 to-emerald-500' },
];

const QUANTUM_STATES = [
  { name: 'Convergence', description: 'Multiple paths merge into optimal solution' },
  { name: 'Resonance', description: 'Your intent shapes the experience' },
  { name: 'Evolution', description: 'Every interaction makes it better' },
];

export default function LandingPage() {
  const [activeBranch, setActiveBranch] = useState('vision');
  const [portalOpen, setPortalOpen] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [swarmParticles, setSwarmParticles] = useState(
    Array.from({ length: 50 }, () => ({
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      x: Math.random() * 100,
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      y: Math.random() * 100,
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      vx: (Math.random() - 0.5) * 0.5,
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      vy: (Math.random() - 0.5) * 0.5,
    }))
  );

  useEffect(() => {
    const interval = setInterval(() => {
      setSwarmParticles((prev) =>
        prev.map((p) => ({
          ...p,
          x: (p.x + p.vx + 100) % 100,
          y: (p.y + p.vy + 100) % 100,
        }))
      );
    }, 50);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F3EC] text-[#141210] overflow-hidden relative">
      {/* Quantum Swarm Background */}
      <div className="fixed inset-0 pointer-events-none">
        {swarmParticles.map((p, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 bg-[#E8451E]-500/30 rounded-full"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            animate={{
              scale: [1, 1.5, 1],
              opacity: [0.3, 0.6, 0.3],
            }}
            transition={{
              // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
              duration: 2 + Math.random() * 2,
              repeat: Infinity,
              // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
              delay: Math.random() * 2,
            }}
          />
        ))}
      </div>

      {/* Extraordinary Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#F6F3EC]/80 border-b border-[#DDD6C8]/50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-full bg-[#FAF8F4] from-emerald-500 to-pink-500 animate-pulse" />
            <span className="text-2xl font-bold text-[#E8451E]">ByeBut</span>
          </motion.div>

          <nav className="hidden md:flex items-center gap-8">
            {REALITY_BRANCHES.map((branch) => (
              <motion.button
                key={branch.id}
                onClick={() => setActiveBranch(branch.id)}
                className={`relative px-4 py-2 rounded-full transition-all duration-300 ${
                  activeBranch === branch.id
                    ? 'text-[#141210]'
                    : 'text-[#5C564D] hover:text-[#141210]'
                }`}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                {activeBranch === branch.id && (
                  <motion.div
                    layoutId="activeBranch"
                    className={`absolute inset-0 rounded-full bg-[#FAF8F4] ${branch.color} opacity-20`}
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }}
                  />
                )}
                <span className="relative z-10">{branch.name}</span>
              </motion.button>
            ))}
          </nav>

          <motion.button
            onClick={() => setPortalOpen(!portalOpen)}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="px-6 py-2 rounded-full bg-[#FAF8F4] from-emerald-500 to-pink-500 font-semibold shadow-lg hover:shadow-purple-500/50 transition-all duration-300"
          >
            {portalOpen ? 'Close Portal' : 'Open Portal'}
          </motion.button>
        </div>
      </header>

      {/* Portal Overlay */}
      <AnimatePresence>
        {portalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-[#F6F3EC]/95"
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="max-w-4xl w-full mx-4 p-8 bg-[#FAF8F4]/50 rounded-xl border border-[#E8451E]-500/30"
            >
              <h2 className="text-4xl font-bold mb-6 text-[#E8451E]">Experience Convergence</h2>
              <p className="text-xl text-[#2B2723] mb-8">Your journey awaits. Choose your path.</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {REALITY_BRANCHES.map((branch) => (
                  <motion.button
                    key={branch.id}
                    onClick={() => {
                      setActiveBranch(branch.id);
                      setPortalOpen(false);
                    }}
                    whileHover={{ scale: 1.05, y: -5 }}
                    whileTap={{ scale: 0.95 }}
                    className={`p-6 rounded-2xl bg-[#FAF8F4] ${branch.color} bg-opacity-20 border border-white/20 hover:border-white/40 transition-all duration-300`}
                  >
                    <div className="text-3xl mb-2">🌀</div>
                    <div className="font-semibold">{branch.name}</div>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center justify-center px-6 pt-20">
        <div className="max-w-6xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1 }}
          >
            <h1 className="text-7xl md:text-9xl font-bold mb-6 text-[#E8451E] animate-gradient">
              Beyond Limits
            </h1>
            <p className="text-2xl md:text-4xl mb-8 text-[#2B2723]">
              Experiences that transcend boundaries
            </p>
            <p className="text-lg md:text-xl max-w-3xl mx-auto text-[#5C564D] mb-12">
              We create solutions that adapt, evolve, and resonate with your intent. Every
              interaction makes the experience better.
            </p>
          </motion.div>

          {/* Quantum States */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.3 }}
            className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16"
          >
            {QUANTUM_STATES.map((state, index) => (
              <motion.div
                key={state.name}
                onHoverStart={() => setHoveredCard(state.name)}
                onHoverEnd={() => setHoveredCard(null)}
                whileHover={{ scale: 1.05, y: -10 }}
                className="bg-[#FAF8F4]/50 rounded-2xl p-8 border border-[#DDD6C8] hover:border-[#E8451E]-500/50 transition-all duration-300 cursor-pointer"
              >
                <div className="text-4xl mb-4">✨</div>
                <h3 className="text-xl font-semibold mb-2 text-[#2B2723]">{state.name}</h3>
                <p className="text-[#5C564D]">{state.description}</p>
              </motion.div>
            ))}
          </motion.div>

          <motion.button
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="px-12 py-4 bg-[#FAF8F4] from-emerald-500 to-pink-500 rounded-full text-xl font-semibold shadow-lg hover:shadow-purple-500/50 transition-all duration-300"
          >
            Begin Your Journey
          </motion.button>
        </div>
      </section>

      {/* Experience Section */}
      <section className="py-24 px-6 relative">
        <div className="max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-5xl md:text-6xl font-bold mb-6 text-[#E8451E]">The Experience</h2>
            <p className="text-2xl text-[#5C564D] max-w-3xl mx-auto">
              Not just a product. An experience that evolves with you.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[
              {
                title: 'Intuitive Adaptation',
                description:
                  'The experience learns from every interaction, becoming more personalized over time.',
                icon: '🎯',
              },
              {
                title: 'Seamless Flow',
                description:
                  'Multiple paths converge into your optimal solution, guided by your intent.',
                icon: '🌊',
              },
              {
                title: 'Instant Response',
                description:
                  'Your actions shape the experience in real-time, creating immediate impact.',
                icon: '⚡',
              },
              {
                title: 'Continuous Evolution',
                description: 'Every use makes the experience better, growing with your needs.',
                icon: '🚀',
              },
            ].map((item, index) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                whileHover={{ scale: 1.02, y: -5 }}
                className="bg-[#FAF8F4]/50 rounded-xl p-8 border border-[#DDD6C8] hover:border-[#E8451E]-500/50 transition-all duration-300 cursor-pointer"
              >
                <div className="text-5xl mb-4">{item.icon}</div>
                <h3 className="text-2xl font-semibold mb-3 text-[#2B2723]">{item.title}</h3>
                <p className="text-[#5C564D] text-lg">{item.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Extraordinary Footer */}
      <footer className="py-16 px-6 border-t border-[#DDD6C8] bg-[#F6F3EC]/50">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-12">
            <div>
              <h4 className="text-2xl font-bold mb-4 text-[#E8451E]">ByeBut</h4>
              <p className="text-[#5C564D]">Excellence beyond boundaries.</p>
            </div>
            {[
              {
                title: 'Vision',
                links: [
                  { label: 'About', href: '/about' },
                  { label: 'Mission', href: '/about' },
                  { label: 'Future', href: '/roadmap' },
                ],
              },
              {
                title: 'Experience',
                links: [
                  { label: 'Journey', href: '/' },
                  { label: 'Create', href: '/signup' },
                  { label: 'Evolve', href: '/blog' },
                ],
              },
              {
                title: 'Connect',
                links: [
                  { label: 'Contact', href: '/contact' },
                  { label: 'Community', href: '/community' },
                  { label: 'Support', href: '/faq' },
                ],
              },
            ].map((col) => (
              <div key={col.title}>
                <h4 className="text-lg font-semibold mb-4 text-[#2B2723]">{col.title}</h4>
                <ul className="space-y-2">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-[#5C564D] hover:text-[#141210] transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="pt-8 border-t border-[#DDD6C8] text-center text-[#5C564D]">
            <p>© 2026 ByeBut. Excellence beyond boundaries.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
