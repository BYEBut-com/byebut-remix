import { Check, Star, Crown, Zap } from 'lucide-react';

interface PricingProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Pricing({ currentLang }: PricingProps) {
  const content = {
    es: {
      title: 'Precios',
      subtitle: 'Elige el plan perfecto para tu familia',
      monthly: 'Mensual',
      yearly: 'Anual',
      save: 'Ahorra 20%',
      basic: 'Básico',
      premium: 'Premium',
      enterprise: 'Empresarial',
      mostPopular: 'Más popular',
      choosePlan: 'Elegir plan',
      contactSales: 'Contactar ventas',
    },
    en: {
      title: 'Pricing',
      subtitle: 'Choose the perfect plan for your family',
      monthly: 'Monthly',
      yearly: 'Yearly',
      save: 'Save 20%',
      basic: 'Basic',
      premium: 'Premium',
      enterprise: 'Enterprise',
      mostPopular: 'Most popular',
      choosePlan: 'Choose plan',
      contactSales: 'Contact sales',
    },
    pt: {
      title: 'Preços',
      subtitle: 'Escolha o plano perfeito para sua família',
      monthly: 'Mensal',
      yearly: 'Anual',
      save: 'Economize 20%',
      basic: 'Básico',
      premium: 'Premium',
      enterprise: 'Empresarial',
      mostPopular: 'Mais popular',
      choosePlan: 'Escolher plano',
      contactSales: 'Contatar vendas',
    },
  };

  const t = content[currentLang];

  const plans = [
    {
      name: t.basic,
      price: '9.99',
      period: currentLang === 'es' ? '/mes' : currentLang === 'en' ? '/month' : '/mês',
      description: currentLang === 'es' 
        ? 'Para familias que empiezan' 
        : currentLang === 'en' 
        ? 'For families getting started' 
        : 'Para famílias começando',
      features: [
        currentLang === 'es' ? 'Hasta 3 dispositivos' : currentLang === 'en' ? 'Up to 3 devices' : 'Até 3 dispositivos',
        currentLang === 'es' ? 'Control parental básico' : currentLang === 'en' ? 'Basic parental controls' : 'Controle parental básico',
        currentLang === 'es' ? 'Reportes semanales' : currentLang === 'en' ? 'Weekly reports' : 'Relatórios semanais',
        currentLang === 'es' ? 'Soporte por email' : currentLang === 'en' ? 'Email support' : 'Suporte por email',
      ],
      icon: Star,
      color: 'teal',
      popular: false,
    },
    {
      name: t.premium,
      price: '19.99',
      period: currentLang === 'es' ? '/mes' : currentLang === 'en' ? '/month' : '/mês',
      description: currentLang === 'es' 
        ? 'Para familias activas' 
        : currentLang === 'en' 
        ? 'For active families' 
        : 'Para famílias ativas',
      features: [
        currentLang === 'es' ? 'Hasta 10 dispositivos' : currentLang === 'en' ? 'Up to 10 devices' : 'Até 10 dispositivos',
        currentLang === 'es' ? 'Control parental avanzado' : currentLang === 'en' ? 'Advanced parental controls' : 'Controle parental avançado',
        currentLang === 'es' ? 'Reportes en tiempo real' : currentLang === 'en' ? 'Real-time reports' : 'Relatórios em tempo real',
        currentLang === 'es' ? 'Filtrado de contenido' : currentLang === 'en' ? 'Content filtering' : 'Filtragem de conteúdo',
        currentLang === 'es' ? 'Soporte prioritario' : currentLang === 'en' ? 'Priority support' : 'Suporte prioritário',
        currentLang === 'es' ? 'Sistema de recompensas' : currentLang === 'en' ? 'Rewards system' : 'Sistema de recompensas',
      ],
      icon: Crown,
      color: 'purple',
      popular: true,
    },
    {
      name: t.enterprise,
      price: 'Custom',
      period: '',
      description: currentLang === 'es' 
        ? 'Para escuelas y empresas' 
        : currentLang === 'en' 
        ? 'For schools and businesses' 
        : 'Para escolas e empresas',
      features: [
        currentLang === 'es' ? 'Dispositivos ilimitados' : currentLang === 'en' ? 'Unlimited devices' : 'Dispositivos ilimitados',
        currentLang === 'es' ? 'Panel de administración' : currentLang === 'en' ? 'Admin dashboard' : 'Painel de administração',
        currentLang === 'es' ? 'API de integración' : currentLang === 'en' ? 'Integration API' : 'API de integração',
        currentLang === 'es' ? 'SSO y seguridad avanzada' : currentLang === 'en' ? 'SSO & advanced security' : 'SSO e segurança avançada',
        currentLang === 'es' ? 'Soporte dedicado 24/7' : currentLang === 'en' ? 'Dedicated 24/7 support' : 'Suporte dedicado 24/7',
        currentLang === 'es' ? 'Entrenamiento personalizado' : currentLang === 'en' ? 'Custom training' : 'Treinamento personalizado',
      ],
      icon: Zap,
      color: 'emerald',
      popular: false,
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        {/* Header */}
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">{t.title}</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">{t.subtitle}</p>
        </div>

        {/* Billing Toggle */}
        <div className="flex items-center justify-center mb-12">
          <div className="bg-white rounded-full p-1 shadow-lg">
            <button className="px-6 py-2 rounded-full text-gray-600 hover:bg-gray-100 transition-colors">
              {t.monthly}
            </button>
            <button className="px-6 py-2 rounded-full bg-teal-500 text-white font-medium">
              {t.yearly}
              <span className="ml-2 text-xs bg-teal-600 px-2 py-1 rounded-full">{t.save}</span>
            </button>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-3 gap-8 mb-16">
          {plans.map((plan, index) => (
            <div 
              key={index} 
              className={`bg-white rounded-2xl shadow-lg p-8 relative ${
                plan.popular ? 'ring-2 ring-purple-500 scale-105' : ''
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                  <span className="bg-purple-500 text-white px-4 py-1 rounded-full text-sm font-medium">
                    {t.mostPopular}
                  </span>
                </div>
              )}
              
              <div className={`bg-${plan.color}-100 w-14 h-14 rounded-xl flex items-center justify-center mb-6`}>
                <plan.icon className={`h-7 w-7 text-${plan.color}-600`} />
              </div>
              
              <h3 className="text-2xl font-bold text-gray-900 mb-2">{plan.name}</h3>
              <p className="text-gray-600 mb-6">{plan.description}</p>
              
              <div className="mb-6">
                <span className="text-4xl font-bold text-gray-900">{plan.price}</span>
                <span className="text-gray-600">{plan.period}</span>
              </div>
              
              <ul className="space-y-4 mb-8">
                {plan.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start">
                    <Check className="h-5 w-5 text-green-500 mr-3 flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">{feature}</span>
                  </li>
                ))}
              </ul>
              
              <button 
                className={`w-full py-3 rounded-lg font-semibold transition-colors ${
                  plan.popular 
                    ? 'bg-purple-600 hover:bg-purple-700 text-white' 
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-900'
                }`}
              >
                {plan.name === t.enterprise ? t.contactSales : t.choosePlan}
              </button>
            </div>
          ))}
        </div>

        {/* FAQ Section */}
        <div className="bg-gray-50 rounded-2xl p-8">
          <h3 className="text-2xl font-bold text-gray-900 mb-6 text-center">
            {currentLang === 'es' ? 'Preguntas frecuentes' : currentLang === 'en' ? 'Frequently Asked Questions' : 'Perguntas frequentes'}
          </h3>
          <div className="grid md:grid-cols-2 gap-6">
            {[
              currentLang === 'es' ? '¿Puedo cambiar de plan?' : currentLang === 'en' ? 'Can I change plans?' : 'Posso mudar de plano?',
              currentLang === 'es' ? '¿Hay prueba gratuita?' : currentLang === 'en' ? 'Is there a free trial?' : 'Há teste gratuito?',
              currentLang === 'es' ? '¿Qué métodos de pago aceptan?' : currentLang === 'en' ? 'What payment methods do you accept?' : 'Quais métodos de pagamento vocês aceitam?',
              currentLang === 'es' ? '¿Puedo cancelar en cualquier momento?' : currentLang === 'en' ? 'Can I cancel anytime?' : 'Posso cancelar a qualquer momento?',
            ].map((question, index) => (
              <div key={index} className="bg-white rounded-lg p-4">
                <p className="font-medium text-gray-900">{question}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}