import React from 'react';
import { ArrowRight, ShieldCheck, Leaf, Users, Zap } from 'lucide-react';

interface LandingProps {
  currentLang?: 'es' | 'en' | 'pt';
}

export default function Landing({ currentLang = 'es' }: LandingProps) {
  const content = {
    es: {
      hero: {
        title: 'Bienestar Digital & Sustentabilidad',
        subtitle: 'Convierte el tiempo de pantalla en hábitos saludables y reduce tu huella de carbono digital',
        cta: 'Empezar Gratis'
      },
      features: [
        { icon: ShieldCheck, title: 'Control Parental Inteligente', desc: 'Gamificación ecológica para reducir el tiempo de pantalla' },
        { icon: Leaf, title: 'Huella de Carbono', desc: 'Mide y reduce las emisiones de CO2 de tu familia' },
        { icon: Users, title: 'Conexión Familiar', desc: 'Más tiempo juntos, menos tiempo en pantallas' },
        { icon: Zap, title: 'Energía Sostenible', desc: 'Optimiza el consumo digital de tu hogar' }
      ]
    },
    en: {
      hero: {
        title: 'Digital Wellness & Sustainability',
        subtitle: 'Transform screen time into healthy habits and reduce your digital carbon footprint',
        cta: 'Start Free'
      },
      features: [
        { icon: ShieldCheck, title: 'Smart Parental Control', desc: 'Ecological gamification to reduce screen time' },
        { icon: Leaf, title: 'Carbon Footprint', desc: 'Measure and reduce your family\'s CO2 emissions' },
        { icon: Users, title: 'Family Connection', desc: 'More time together, less screen time' },
        { icon: Zap, title: 'Sustainable Energy', desc: 'Optimize your home\'s digital consumption' }
      ]
    },
    pt: {
      hero: {
        title: 'Bem-Estar Digital & Sustentabilidade',
        subtitle: 'Transforme o tempo de tela em hábitos saudáveis e reduza sua pegada de carbono digital',
        cta: 'Começar Grátis'
      },
      features: [
        { icon: ShieldCheck, title: 'Controle Parental Inteligente', desc: 'Gamificação ecológica para reduzir o tempo de tela' },
        { icon: Leaf, title: 'Pegada de Carbono', desc: 'Meça e reduza as emissões de CO2 da sua família' },
        { icon: Users, title: 'Conexão Familiar', desc: 'Mais tempo juntos, menos tempo em telas' },
        { icon: Zap, title: 'Energia Sustentável', desc: 'Otimize o consumo digital da sua casa' }
      ]
    }
  };

  const t = content[currentLang];

  const handleCtaClick = () => {
    window.location.href = '/auth';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/30 to-slate-50">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-16">
          <div className="text-center">
            <h1 className="text-4xl md:text-6xl font-black text-slate-900 mb-6 tracking-tight">
              {t.hero.title}
            </h1>
            <p className="text-xl md:text-2xl text-slate-600 mb-8 max-w-3xl mx-auto">
              {t.hero.subtitle}
            </p>
            <button
              onClick={handleCtaClick}
              className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-xl shadow-xl shadow-emerald-500/20 hover:shadow-emerald-500/30 transition-all text-lg"
            >
              {t.hero.cta}
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {t.features.map((feature, index) => (
            <div
              key={index}
              className="bg-white rounded-2xl p-6 shadow-lg shadow-emerald-500/10 border border-emerald-100 hover:shadow-emerald-500/20 transition-all"
            >
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-400 rounded-xl flex items-center justify-center mb-4">
                <feature.icon className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">{feature.title}</h3>
              <p className="text-slate-600 text-sm">{feature.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
