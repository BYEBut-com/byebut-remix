'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { 
  Sparkles, 
  Cpu, 
  Download, 
  Zap,
  Box,
  Settings,
  CheckCircle2,
  ArrowRight,
  Code2,
  Image as ImageIcon,
  Layers,
  Wrench
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollAnimatedSection, StaggeredList } from '@/components/ui/ScrollAnimatedSection';
import { cn } from '@/lib/utils';

interface PreviewMesh {
  rotation: [number, number, number];
}

// Componente de preview 3D simplificado con Three.js directo
function Preview3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !canvasRef.current) return;

    // Lazy load Three.js
    import('three').then((THREE) => {
      const canvas = canvasRef.current!;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
      camera.position.set(2.5, 2.5, 2.5);
      camera.lookAt(0, 0, 0);

      const renderer = new THREE.WebGLRenderer({ 
        canvas, 
        antialias: true, 
        alpha: true 
      });
      renderer.setSize(320, 320);
      renderer.setClearColor(0x000000, 0);

      // Crear engranaje simplificado
      const geometry = new THREE.CylinderGeometry(1, 1, 0.3, 24);
      const material = new THREE.MeshStandardMaterial({ 
        color: 0x6366f1,
        metalness: 0.85,
        roughness: 0.3
      });
      const gear = new THREE.Mesh(geometry, material);
      scene.add(gear);

      // Iluminación
      const light1 = new THREE.DirectionalLight(0xffffff, 1);
      light1.position.set(5, 5, 5);
      scene.add(light1);
      const light2 = new THREE.AmbientLight(0x404040, 0.5);
      scene.add(light2);

      setLoaded(true);

      // Animación
      let animationId: number;
      function animate() {
        animationId = requestAnimationFrame(animate);
        gear.rotation.y += 0.005;
        gear.rotation.z += 0.002;
        renderer.render(scene, camera);
      }
      animate();

      return () => {
        cancelAnimationFrame(animationId);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
      };
    }).catch(() => {
      // Fallback si Three.js no carga
      setLoaded(false);
    });
  }, []);

  return (
    <div className="relative w-80 h-80 mx-auto rounded-2xl bg-gradient-to-br from-slate-900/50 to-slate-800/30 border border-slate-700/50 overflow-hidden backdrop-blur-sm">
      <canvas 
        ref={canvasRef} 
        className={cn(
          "absolute inset-0 m-auto transition-opacity duration-700",
          loaded ? "opacity-100" : "opacity-0"
        )}
      />
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-16 w-16 rounded-full border-4 border-indigo-500/30 border-t-indigo-500 animate-spin" />
        </div>
      )}
      {/* Efecto de spotlight */}
      <div className="absolute inset-0 bg-gradient-radial from-indigo-500/10 via-transparent to-transparent" />
    </div>
  );
}

export default function Studio3DLanding() {
  const features = [
    {
      icon: Cpu,
      title: 'CPU-only, sin GPU',
      description: 'Generación en 372ms promedio. No necesitás tarjeta gráfica dedicada.',
      highlight: '372ms'
    },
    {
      icon: Box,
      title: '50+ templates paramétricos',
      description: 'Muebles, primitivas, CAD, arquitectura, engranajes, cajas y más.',
      highlight: '50+ presets'
    },
    {
      icon: Download,
      title: 'Export GLB/STL/OBJ/STEP',
      description: 'Formatos para web, impresión 3D, manufactura CNC y CAD.',
      highlight: '4 formatos'
    },
    {
      icon: Layers,
      title: 'Texturas PBR procedurales',
      description: '30+ materiales: madera, metal, piedra, vidrio con metallic/roughness.',
      highlight: '30+ materiales'
    },
    {
      icon: Wrench,
      title: 'Análisis FEM y sheet metal',
      description: 'Verificación estructural y diseño de chapa plegada integrados.',
      highlight: 'CAE integrado'
    },
    {
      icon: Code2,
      title: 'Modo avanzado byebut-sculpt',
      description: 'Lenguaje declarativo para diseñadores con control total de geometría.',
      highlight: 'DSL propio'
    }
  ];

  const comparisons = [
    {
      name: 'ByeBut Studio 3D',
      compute: 'CPU',
      cost: 'Gratis',
      connectivity: 'Offline',
      speed: '372ms',
      templates: '50+',
      highlight: true
    },
    {
      name: 'Meshy',
      compute: 'GPU',
      cost: 'Créditos',
      connectivity: 'Cloud',
      speed: '30-60s',
      templates: 'IA'
    },
    {
      name: 'Spline',
      compute: 'GPU',
      cost: 'Freemium',
      connectivity: 'Cloud',
      speed: 'Editor',
      templates: 'Visual'
    },
    {
      name: 'Blender Web',
      compute: 'GPU',
      cost: 'Gratis',
      connectivity: 'Cloud',
      speed: 'Editor',
      templates: 'Complejo'
    }
  ];

  const examples = [
    { 
      id: 'gear', 
      title: 'Engranaje', 
      format: 'GLB/STL', 
      time: '340ms',
      emoji: '⚙️'
    },
    { 
      id: 'box', 
      title: 'Caja', 
      format: 'GLB/OBJ', 
      time: '285ms',
      emoji: '📦'
    },
    { 
      id: 'ring', 
      title: 'Anillo', 
      format: 'GLB/STL', 
      time: '310ms',
      emoji: '💍'
    },
    { 
      id: 'logo', 
      title: 'Logo 3D', 
      format: 'GLB/STEP', 
      time: '420ms',
      emoji: '🏷️'
    },
    { 
      id: 'room', 
      title: 'Habitación', 
      format: 'GLB/OBJ', 
      time: '890ms',
      emoji: '🏠'
    },
    { 
      id: 'table', 
      title: 'Mesa', 
      format: 'GLB/STL', 
      time: '450ms',
      emoji: '🪑'
    }
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100">
      {/* Gradient Background */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(99,102,241,0.08),_transparent_70%)] pointer-events-none" />
      
      <div className="relative">
        {/* Hero Section */}
        <section className="pt-20 pb-32 px-4 md:px-8">
          <div className="max-w-7xl mx-auto">
            <ScrollAnimatedSection animation="fade-in-up">
              <div className="text-center space-y-8">
                {/* Badges */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 text-sm font-semibold">
                    <Sparkles size={16} />
                    Studio 3D
                  </span>
                  <span className="px-4 py-2 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 text-sm font-medium">
                    Motor propio · byebut-sculpt · 50+ templates
                  </span>
                </div>

                {/* Título */}
                <h1 className="text-5xl md:text-7xl font-bold tracking-tight">
                  Generador de modelos 3D
                  <br />
                  <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-purple-400 bg-clip-text text-transparent">
                    por lenguaje natural
                  </span>
                </h1>

                {/* Subtítulo */}
                <p className="text-xl md:text-2xl text-slate-400 max-w-3xl mx-auto leading-relaxed">
                  Creá assets 3D complejos sin GPU, sin créditos, sin dependencias externas.
                  <br />
                  <span className="text-slate-300 font-semibold">CPU-only, 372ms.</span>
                </p>

                {/* CTAs */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                  <Link href="/studio/generator">
                    <Button 
                      variant="default"
                      size="lg" 
                      className="bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white px-8 py-6 text-lg font-semibold shadow-2xl shadow-indigo-900/50 transition-all hover:scale-105"
                    >
                      Empezar a crear
                      <ArrowRight size={20} className="ml-2" />
                    </Button>
                  </Link>
                  <Link href="/studio/gallery">
                    <Button 
                      variant="outline" 
                      size="lg"
                      className="border-slate-700 bg-slate-900/50 hover:bg-slate-800 text-slate-100 px-8 py-6 text-lg backdrop-blur-sm"
                    >
                      Ver galería
                      <ImageIcon size={20} className="ml-2" />
                    </Button>
                  </Link>
                </div>
              </div>
            </ScrollAnimatedSection>

            {/* Preview 3D Interactivo */}
            <ScrollAnimatedSection animation="scale-in" delay={200}>
              <div className="mt-20">
                <Preview3D />
                <p className="text-center mt-6 text-sm text-slate-500">
                  Preview interactivo · Engranaje de 24 dientes · Generado en 340ms
                </p>
              </div>
            </ScrollAnimatedSection>
          </div>
        </section>

        {/* Features Grid */}
        <section className="py-24 px-4 md:px-8 border-t border-slate-800/50">
          <div className="max-w-7xl mx-auto">
            <ScrollAnimatedSection animation="fade-in-up">
              <div className="text-center mb-16">
                <h2 className="text-4xl md:text-5xl font-bold mb-4">
                  Capacidades del sistema
                </h2>
                <p className="text-lg text-slate-400 max-w-2xl mx-auto">
                  Generación 3D de producción sin dependencias de hardware costoso
                </p>
              </div>
            </ScrollAnimatedSection>

            <StaggeredList staggerDelay={100}>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {features.map((feature) => (
                  <Card 
                    key={feature.title}
                    className="bg-slate-900/50 border-slate-800/70 hover:border-indigo-500/30 transition-all duration-300 hover:shadow-xl hover:shadow-indigo-900/20 backdrop-blur-sm group"
                  >
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 group-hover:bg-indigo-500/20 transition-colors">
                          <feature.icon size={24} className="text-indigo-400" />
                        </div>
                        <span className="text-xs px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono">
                          {feature.highlight}
                        </span>
                      </div>
                      <CardTitle className="text-xl mt-4">{feature.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <CardDescription className="text-slate-400 text-base leading-relaxed">
                        {feature.description}
                      </CardDescription>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </StaggeredList>
          </div>
        </section>

        {/* Comparison Table */}
        <section className="py-24 px-4 md:px-8 border-t border-slate-800/50">
          <div className="max-w-6xl mx-auto">
            <ScrollAnimatedSection animation="fade-in-up">
              <div className="text-center mb-16">
                <h2 className="text-4xl md:text-5xl font-bold mb-4">
                  Comparación competitiva
                </h2>
                <p className="text-lg text-slate-400">
                  Cómo nos diferenciamos de las alternativas
                </p>
              </div>
            </ScrollAnimatedSection>

            <ScrollAnimatedSection animation="fade-in-up" delay={100}>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800">
                      <th className="text-left py-4 px-6 text-sm font-semibold text-slate-400">Plataforma</th>
                      <th className="text-left py-4 px-6 text-sm font-semibold text-slate-400">Compute</th>
                      <th className="text-left py-4 px-6 text-sm font-semibold text-slate-400">Costo</th>
                      <th className="text-left py-4 px-6 text-sm font-semibold text-slate-400">Conectividad</th>
                      <th className="text-left py-4 px-6 text-sm font-semibold text-slate-400">Velocidad</th>
                      <th className="text-left py-4 px-6 text-sm font-semibold text-slate-400">Templates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisons.map((comp, idx) => (
                      <tr 
                        key={comp.name}
                        className={cn(
                          "border-b border-slate-800/50 transition-colors",
                          comp.highlight 
                            ? "bg-indigo-500/5 hover:bg-indigo-500/10" 
                            : "hover:bg-slate-900/50"
                        )}
                      >
                        <td className="py-4 px-6 font-semibold flex items-center gap-2">
                          {comp.name}
                          {comp.highlight && (
                            <CheckCircle2 size={16} className="text-emerald-400" />
                          )}
                        </td>
                        <td className="py-4 px-6 text-slate-300">
                          <span className={cn(
                            "px-2 py-1 rounded text-xs font-medium",
                            comp.compute === 'CPU' 
                              ? "bg-emerald-500/10 text-emerald-300" 
                              : "bg-slate-800 text-slate-400"
                          )}>
                            {comp.compute}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-slate-300">{comp.cost}</td>
                        <td className="py-4 px-6 text-slate-300">{comp.connectivity}</td>
                        <td className="py-4 px-6 text-slate-300">
                          <span className={cn(
                            comp.highlight && "text-emerald-400 font-semibold"
                          )}>
                            {comp.speed}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-slate-300">{comp.templates}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ScrollAnimatedSection>
          </div>
        </section>

        {/* Gallery Preview */}
        <section className="py-24 px-4 md:px-8 border-t border-slate-800/50">
          <div className="max-w-7xl mx-auto">
            <ScrollAnimatedSection animation="fade-in-up">
              <div className="text-center mb-16">
                <h2 className="text-4xl md:text-5xl font-bold mb-4">
                  Galería de ejemplos
                </h2>
                <p className="text-lg text-slate-400">
                  Modelos generados con byebut-sculpt
                </p>
              </div>
            </ScrollAnimatedSection>

            <StaggeredList staggerDelay={80}>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {examples.map((example) => (
                  <Link 
                    key={example.id}
                    href={`/studio/3d?preset=${example.id}`}
                    className="group"
                  >
                    <Card className="bg-slate-900/50 border-slate-800/70 hover:border-indigo-500/40 transition-all duration-300 hover:shadow-2xl hover:shadow-indigo-900/30 cursor-pointer overflow-hidden">
                      <div className="aspect-square bg-gradient-to-br from-slate-800/50 to-slate-900/30 flex items-center justify-center text-6xl relative overflow-hidden">
                        {example.emoji}
                        {/* Spotlight effect on hover */}
                        <div className="absolute inset-0 bg-gradient-radial from-indigo-500/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                      </div>
                      <CardContent className="p-5">
                        <div className="flex items-start justify-between mb-2">
                          <CardTitle className="text-lg">{example.title}</CardTitle>
                          <Zap size={16} className="text-emerald-400 mt-1" />
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-400">{example.format}</span>
                          <span className="text-emerald-400 font-mono font-semibold">{example.time}</span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </StaggeredList>

            <ScrollAnimatedSection animation="fade-in-up" delay={200}>
              <div className="text-center mt-12">
                <Link href="/studio/gallery">
                  <Button 
                    variant="outline"
                    size="lg"
                    className="border-slate-700 bg-slate-900/50 hover:bg-slate-800 text-slate-100 backdrop-blur-sm"
                  >
                    Ver galería completa
                    <ArrowRight size={20} className="ml-2" />
                  </Button>
                </Link>
              </div>
            </ScrollAnimatedSection>
          </div>
        </section>

        {/* CTA Final */}
        <section className="py-24 px-4 md:px-8 border-t border-slate-800/50">
          <div className="max-w-4xl mx-auto text-center">
            <ScrollAnimatedSection animation="scale-in">
              <div className="bg-gradient-to-r from-indigo-600/20 via-violet-600/20 to-purple-600/20 border border-indigo-500/30 rounded-3xl p-12 backdrop-blur-sm">
                <h2 className="text-4xl md:text-5xl font-bold mb-6">
                  Empezá a crear ahora
                </h2>
                <p className="text-xl text-slate-300 mb-8 max-w-2xl mx-auto">
                  Sin instalación, sin GPU, sin créditos. Solo escribí lo que necesitás y obtené tu modelo en segundos.
                </p>
                <Link href="/studio/generator">
                  <Button 
                    variant="default"
                    size="lg"
                    className="bg-white text-slate-900 hover:bg-slate-100 px-10 py-6 text-lg font-bold shadow-2xl hover:scale-105 transition-all"
                  >
                    Crear mi primer modelo 3D
                    <Sparkles size={20} className="ml-2" />
                  </Button>
                </Link>
              </div>
            </ScrollAnimatedSection>
          </div>
        </section>

        {/* Footer Links */}
        <footer className="py-12 px-4 md:px-8 border-t border-slate-800/50">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-slate-400">
              <Link href="/docs/studio-3d" className="hover:text-slate-200 transition">
                Documentación
              </Link>
              <span className="text-slate-700">·</span>
              <Link href="/api/studio-3d" className="hover:text-slate-200 transition">
                API
              </Link>
              <span className="text-slate-700">·</span>
              <Link href="/terms" className="hover:text-slate-200 transition">
                Términos de uso
              </Link>
              <span className="text-slate-700">·</span>
              <Link href="/studio" className="hover:text-slate-200 transition">
                Generador Full-Stack
              </Link>
            </div>
            <p className="text-center mt-6 text-xs text-slate-500">
              byebut-sculpt · Motor propio de generación 3D · CPU-only · Offline-first
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
