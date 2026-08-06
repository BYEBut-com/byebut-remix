import { Book, Search, FileText, Code, Users, Zap } from 'lucide-react';

interface DocsProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Docs({ currentLang }: DocsProps) {
  const content = {
    es: {
      title: 'Documentación',
      subtitle: 'Guías completas para integrar y usar ByeBut',
      search: 'Buscar documentación...',
      gettingStarted: 'Empezando',
      api: 'API',
      guides: 'Guías',
      community: 'Comunidad',
    },
    en: {
      title: 'Documentation',
      subtitle: 'Comprehensive guides to integrate and use ByeBut',
      search: 'Search documentation...',
      gettingStarted: 'Getting Started',
      api: 'API',
      guides: 'Guides',
      community: 'Community',
    },
    pt: {
      title: 'Documentação',
      subtitle: 'Guias completos para integrar e usar ByeBut',
      search: 'Pesquisar documentação...',
      gettingStarted: 'Começando',
      api: 'API',
      guides: 'Guias',
      community: 'Comunidade',
    },
  };

  const t = content[currentLang];

  const docSections = [
    {
      icon: Book,
      title: currentLang === 'es' ? 'Instalación' : currentLang === 'en' ? 'Installation' : 'Instalação',
      description: currentLang === 'es' 
        ? 'Guía paso a paso para instalar ByeBut en diferentes plataformas.' 
        : currentLang === 'en' 
        ? 'Step-by-step guide to install ByeBut on different platforms.' 
        : 'Guia passo a passo para instalar ByeBut em diferentes plataformas.',
      color: 'teal',
    },
    {
      icon: Code,
      title: currentLang === 'es' ? 'API Reference' : currentLang === 'en' ? 'API Reference' : 'Referência da API',
      description: currentLang === 'es' 
        ? 'Documentación completa de la API de ByeBut para desarrolladores.' 
        : currentLang === 'en' 
        ? 'Complete ByeBut API documentation for developers.' 
        : 'Documentação completa da API ByeBut para desenvolvedores.',
      color: 'blue',
    },
    {
      icon: Users,
      title: currentLang === 'es' ? 'Configuración Familiar' : currentLang === 'en' ? 'Family Setup' : 'Configuração Familiar',
      description: currentLang === 'es' 
        ? 'Cómo configurar ByeBut para toda tu familia.' 
        : currentLang === 'en' 
        ? 'How to set up ByeBut for your entire family.' 
        : 'Como configurar ByeBut para toda sua família.',
      color: 'purple',
    },
    {
      icon: Zap,
      title: currentLang === 'es' ? 'Integraciones' : currentLang === 'en' ? 'Integrations' : 'Integrações',
      description: currentLang === 'es' 
        ? 'Conecta ByeBut con tus herramientas favoritas.' 
        : currentLang === 'en' 
        ? 'Connect ByeBut with your favorite tools.' 
        : 'Conecte ByeBut com suas ferramentas favoritas.',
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

        {/* Documentation Sections */}
        <div className="grid md:grid-cols-2 gap-6 mb-12">
          {docSections.map((section, index) => (
            <div key={index} className="bg-white rounded-xl shadow-lg p-6 hover:shadow-xl transition-shadow cursor-pointer">
              <div className={`bg-${section.color}-100 w-12 h-12 rounded-lg flex items-center justify-center mb-4`}>
                <section.icon className={`h-6 w-6 text-${section.color}-600`} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{section.title}</h3>
              <p className="text-gray-600">{section.description}</p>
            </div>
          ))}
        </div>

        {/* Quick Links */}
        <div className="bg-gradient-to-r from-teal-50 to-emerald-50 rounded-2xl shadow-lg p-8">
          <h3 className="text-xl font-bold text-gray-900 mb-6">
            {currentLang === 'es' ? 'Enlaces rápidos' : currentLang === 'en' ? 'Quick Links' : 'Links rápidos'}
          </h3>
          <div className="grid md:grid-cols-3 gap-4">
            <a href="#" className="flex items-center p-4 bg-white rounded-lg hover:bg-gray-50 transition-colors">
              <FileText className="h-5 w-5 text-teal-600 mr-3" />
              <span className="text-gray-700">{currentLang === 'es' ? 'Guía de inicio rápido' : currentLang === 'en' ? 'Quick Start Guide' : 'Guia de início rápido'}</span>
            </a>
            <a href="#" className="flex items-center p-4 bg-white rounded-lg hover:bg-gray-50 transition-colors">
              <FileText className="h-5 w-5 text-teal-600 mr-3" />
              <span className="text-gray-700">{currentLang === 'es' ? 'Preguntas frecuentes' : currentLang === 'en' ? 'FAQ' : 'Perguntas frequentes'}</span>
            </a>
            <a href="#" className="flex items-center p-4 bg-white rounded-lg hover:bg-gray-50 transition-colors">
              <FileText className="h-5 w-5 text-teal-600 mr-3" />
              <span className="text-gray-700">{currentLang === 'es' ? 'Solución de problemas' : currentLang === 'en' ? 'Troubleshooting' : 'Solução de problemas'}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}