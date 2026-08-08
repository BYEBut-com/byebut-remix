import React from 'react';
import { ArrowRight, ShieldCheck, Leaf, Users, Zap, Heart, Smartphone, Globe, CheckCircle } from 'lucide-react';

interface LandingProps {
  currentLang?: 'es' | 'en' | 'pt';
}

export default function Landing({ currentLang = 'es' }: LandingProps) {
  const content = {
    es: {
      hero: {
        title: 'Bienestar Digital & Sustentabilidad',
        subtitle: 'Convierte el tiempo de pantalla en hábitos saludables y reduce tu huella de carbono digital',
        cta: 'Empezar Gratis',
        stats: ['94% reducen peleas', 'Menos CO2 digital', 'Prueba 14 días gratis']
      },
      features: [
        { icon: ShieldCheck, title: 'Control Parental Inteligente', desc: 'Gamificación ecológica para reducir el tiempo de pantalla sin conflictos' },
        { icon: Leaf, title: 'Huella de Carbono', desc: 'Mide y reduce las emisiones de CO2 de tu familia en tiempo real' },
        { icon: Users, title: 'Conexión Familiar', desc: 'Más tiempo juntos, menos tiempo en pantallas, más calidad de vida' },
        { icon: Zap, title: 'Energía Sostenible', desc: 'Optimiza el consumo digital de tu hogar y ahorra en electricidad' }
      ],
      benefits: [
        { icon: CheckCircle, text: '94% de las familias reducen peleas en la primera semana' },
        { icon: CheckCircle, text: 'Disminución significativa de huella de carbono digital' },
        { icon: CheckCircle, text: '14 días de prueba gratis, sin compromiso' },
        { icon: CheckCircle, text: 'Cancela cuando quieras, sin penalidades' }
      ]
    },
    en: {
      hero: {
        title: 'Digital Wellness & Sustainability',
        subtitle: 'Transform screen time into healthy habits and reduce your digital carbon footprint',
        cta: 'Start Free',
        stats: ['94% reduce conflicts', 'Less digital CO2', '14-day free trial']
      },
      features: [
        { icon: ShieldCheck, title: 'Smart Parental Control', desc: 'Ecological gamification to reduce screen time without conflicts' },
        { icon: Leaf, title: 'Carbon Footprint', desc: 'Measure and reduce your family\'s CO2 emissions in real time' },
        { icon: Users, title: 'Family Connection', desc: 'More time together, less screen time, better quality of life' },
        { icon: Zap, title: 'Sustainable Energy', desc: 'Optimize your home\'s digital consumption and save on electricity' }
      ],
      benefits: [
        { icon: CheckCircle, text: '94% of families reduce conflicts in the first week' },
        { icon: CheckCircle, text: 'Significant reduction in digital carbon footprint' },
        { icon: CheckCircle, text: '14-day free trial, no commitment' },
        { icon: CheckCircle, text: 'Cancel anytime, no penalties' }
      ]
    },
    pt: {
      hero: {
        title: 'Bem-Estar Digital & Sustentabilidade',
        subtitle: 'Transforme o tempo de tela em hábitos saudáveis e reduza sua pegada de carbono digital',
        cta: 'Começar Grátis',
        stats: ['94% reduzem conflitos', 'Menos CO2 digital', 'Teste grátis 14 dias']
      },
      features: [
        { icon: ShieldCheck, title: 'Controle Parental Inteligente', desc: 'Gamificação ecológica para reduzir o tempo de tela sem conflitos' },
        { icon: Leaf, title: 'Pegada de Carbono', desc: 'Meça e reduza as emissões de CO2 da sua família em tempo real' },
        { icon: Users, title: 'Conexão Familiar', desc: 'Mais tempo juntos, menos tempo em telas, melhor qualidade de vida' },
        { icon: Zap, title: 'Energia Sustentável', desc: 'Otimize o consumo digital da sua casa e economize eletricidade' }
      ],
      benefits: [
        { icon: CheckCircle, text: '94% das famílias reduzem conflitos na primeira semana' },
        { icon: CheckCircle, text: 'Redução significativa da pegada de carbono digital' },
        { icon: CheckCircle, text: 'Teste grátis de 14 dias, sem compromisso' },
        { icon: CheckCircle, text: 'Cancele quando quiser, sem penalidades' }
      ]
    }
  };

  const t = content[currentLang];

  const handleCtaClick = () => {
    window.location.href = '/auth';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        {/* Background gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-500/10 via-transparent to-slate-900/50" />
        
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-24">
          <div className="text-center">
            <h1 className="text-5xl md:text-7xl font-black text-white mb-6 tracking-tight">
              {t.hero.title}
            </h1>
            <p className="text-xl md:text-2xl text-slate-300 mb-8 max-w-3xl mx-auto leading-relaxed">
              {t.hero.subtitle}
            </p>
            
            {/* Stats */}
            <div className="flex flex-wrap justify-center gap-6 mb-12">
              {t.hero.stats.map((stat, index) => (
                <div key={index} className="bg-emerald-500/10 border border-emerald-500/30 rounded-full px-6 py-3">
                  <span className="text-emerald-400 font-semibold">{stat}</span>
                </div>
              ))}
            </div>

            <button
              onClick={handleCtaClick}
              className="inline-flex items-center gap-2 px-10 py-5 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-2xl shadow-xl shadow-emerald-500/30 hover:shadow-emerald-500/50 transition-all text-xl transform hover:scale-105"
            >
              {t.hero.cta}
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {t.features.map((feature, index) => (
            <div
              key={index}
              className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-8 border border-emerald-500/20 hover:border-emerald-500/40 transition-all group hover:bg-slate-800/70"
            >
              <div className="w-14 h-14 bg-gradient-to-br from-emerald-500 to-teal-400 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <feature.icon className="w-7 h-7 text-white" />
              </div>
              <h3 className="text-xl font-bold text-white mb-3">{feature.title}</h3>
              <p className="text-slate-400 leading-relaxed">{feature.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Benefits Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 rounded-3xl p-12 border border-emerald-500/20">
          <h2 className="text-3xl font-bold text-white mb-8 text-center">¿Por qué elegir ByeBut?</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {t.benefits.map((benefit, index) => (
              <div key={index} className="flex items-start gap-4">
                <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center flex-shrink-0 mt-1">
                  <benefit.icon className="w-5 h-5 text-emerald-400" />
                </div>
                <p className="text-slate-300 text-lg">{benefit.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 pb-32">
        <div className="text-center">
          <button
            onClick={handleCtaClick}
            className="inline-flex items-center gap-2 px-12 py-6 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-2xl shadow-xl shadow-emerald-500/30 hover:shadow-emerald-500/50 transition-all text-2xl transform hover:scale-105"
          >
            {t.hero.cta}
            <ArrowRight className="w-7 h-7" />
          </button>
          <p className="text-slate-400 mt-6 text-lg">14 días gratis • Cancela cuando quieras</p>
        </div>
      </div>
    </div>
  );
}
