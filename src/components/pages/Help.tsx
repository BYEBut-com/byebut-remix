import { HelpCircle, Search, BookOpen, MessageCircle, ExternalLink } from 'lucide-react';

interface HelpProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Help({ currentLang }: HelpProps) {
  const content = {
    es: {
      title: 'Ayuda',
      subtitle: 'Encuentra respuestas a tus preguntas sobre ByeBut',
      search: 'Buscar ayuda...',
      popularTopics: 'Temas populares',
      faq: 'Preguntas frecuentes',
      contact: '¿No encuentras lo que buscas?',
      contactUs: 'Contáctanos',
    },
    en: {
      title: 'Help',
      subtitle: 'Find answers to your questions about ByeBut',
      search: 'Search help...',
      popularTopics: 'Popular Topics',
      faq: 'Frequently Asked Questions',
      contact: 'Can\'t find what you\'re looking for?',
      contactUs: 'Contact us',
    },
    pt: {
      title: 'Ajuda',
      subtitle: 'Encontre respostas para suas perguntas sobre ByeBut',
      search: 'Pesquisar ajuda...',
      popularTopics: 'Tópicos populares',
      faq: 'Perguntas frequentes',
      contact: 'Não encontrou o que procura?',
      contactUs: 'Entre em contato',
    },
  };

  const t = content[currentLang];

  const popularTopics = [
    {
      icon: BookOpen,
      title: currentLang === 'es' ? 'Instalación y configuración' : currentLang === 'en' ? 'Installation and setup' : 'Instalação e configuração',
      color: 'teal',
    },
    {
      icon: MessageCircle,
      title: currentLang === 'es' ? 'Cuentas y perfiles' : currentLang === 'en' ? 'Accounts and profiles' : 'Contas e perfis',
      color: 'blue',
    },
    {
      icon: HelpCircle,
      title: currentLang === 'es' ? 'Control parental' : currentLang === 'en' ? 'Parental controls' : 'Controle parental',
      color: 'purple',
    },
    {
      icon: BookOpen,
      title: currentLang === 'es' ? 'Facturación y suscripciones' : currentLang === 'en' ? 'Billing and subscriptions' : 'Faturamento e assinaturas',
      color: 'emerald',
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

        {/* Search Bar */}
        <div className="max-w-2xl mx-auto mb-12">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder={t.search}
              className="w-full pl-12 pr-4 py-4 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent shadow-lg"
            />
          </div>
        </div>

        {/* Popular Topics */}
        <div className="mb-12">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">{t.popularTopics}</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {popularTopics.map((topic, index) => (
              <div key={index} className="bg-white rounded-xl shadow-lg p-6 hover:shadow-xl transition-shadow cursor-pointer">
                <div className={`bg-${topic.color}-100 w-12 h-12 rounded-lg flex items-center justify-center mb-4`}>
                  <topic.icon className={`h-6 w-6 text-${topic.color}-600`} />
                </div>
                <h3 className="font-semibold text-gray-900">{topic.title}</h3>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-12">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">{t.faq}</h2>
          <div className="space-y-4">
            {[
              currentLang === 'es' ? '¿Cómo instalo ByeBut?' : currentLang === 'en' ? 'How do I install ByeBut?' : 'Como instalo ByeBut?',
              currentLang === 'es' ? '¿Puedo usar ByeBut en múltiples dispositivos?' : currentLang === 'en' ? 'Can I use ByeBut on multiple devices?' : 'Posso usar ByeBut em múltiplos dispositivos?',
              currentLang === 'es' ? '¿Cómo configuro el control parental?' : currentLang === 'en' ? 'How do I set up parental controls?' : 'Como configuro o controle parental?',
              currentLang === 'es' ? '¿Qué planes de pago ofrecen?' : currentLang === 'en' ? 'What payment plans do you offer?' : 'Quais planos de pagamento vocês oferecem?',
            ].map((question, index) => (
              <div key={index} className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 cursor-pointer">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-900">{question}</span>
                  <ExternalLink className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Contact Section */}
        <div className="bg-gradient-to-r from-teal-50 to-emerald-50 rounded-2xl shadow-lg p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">{t.contact}</h2>
          <p className="text-gray-700 mb-6">
            {currentLang === 'es' 
              ? 'Nuestro equipo de soporte está disponible para ayudarte.' 
              : currentLang === 'en' 
              ? 'Our support team is available to help you.' 
              : 'Nossa equipe de suporte está disponível para ajudá-lo.'}
          </p>
          <button className="inline-flex items-center px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-lg transition-colors">
            {t.contactUs}
            <MessageCircle className="h-5 w-5 ml-2" />
          </button>
        </div>
      </div>
    </div>
  );
}