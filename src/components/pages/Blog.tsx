import { Calendar, Clock, ArrowRight } from 'lucide-react';

interface BlogProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Blog({ currentLang }: BlogProps) {
  const content = {
    es: {
      title: 'Blog',
      subtitle: 'Consejos, guías y recursos para padres en la era digital',
      comingSoon: 'Próximamente',
      description: 'Estamos preparando contenido valioso para ayudarte en tu viaje de bienestar digital familiar.',
      topics: ['Hábitos digitales saludables', 'Control parental efectivo', 'Equilibrio pantalla-vida', 'Seguridad online'],
    },
    en: {
      title: 'Blog',
      subtitle: 'Tips, guides, and resources for parents in the digital age',
      comingSoon: 'Coming Soon',
      description: 'We are preparing valuable content to help you in your family digital wellness journey.',
      topics: ['Healthy digital habits', 'Effective parental control', 'Screen-life balance', 'Online safety'],
    },
    pt: {
      title: 'Blog',
      subtitle: 'Dicas, guias e recursos para pais na era digital',
      comingSoon: 'Em Breve',
      description: 'Estamos preparando conteúdo valioso para ajudá-lo em sua jornada de bem-estar digital familiar.',
      topics: ['Hábitos digitais saudáveis', 'Controle parental eficaz', 'Equilíbrio tela-vida', 'Segurança online'],
    },
  };

  const t = content[currentLang];

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        {/* Header */}
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">{t.title}</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">{t.subtitle}</p>
        </div>

        {/* Coming Soon Banner */}
        <div className="bg-gradient-to-r from-teal-500 to-emerald-500 rounded-2xl shadow-lg p-8 md:p-12 text-center mb-12">
          <div className="bg-white/20 backdrop-blur-sm rounded-xl p-8">
            <h2 className="text-3xl font-bold text-white mb-4">{t.comingSoon}</h2>
            <p className="text-white/90 text-lg max-w-2xl mx-auto">{t.description}</p>
          </div>
        </div>

        {/* Topics Preview */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {t.topics.map((topic, index) => (
            <div key={index} className="bg-white rounded-xl shadow-md p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center mb-3">
                <div className="bg-teal-100 w-10 h-10 rounded-full flex items-center justify-center mr-3">
                  <Calendar className="h-5 w-5 text-teal-600" />
                </div>
                <h3 className="font-semibold text-gray-900">{topic}</h3>
              </div>
              <div className="flex items-center text-sm text-gray-500">
                <Clock className="h-4 w-4 mr-1" />
                <span>Próximamente</span>
              </div>
            </div>
          ))}
        </div>

        {/* Newsletter Signup */}
        <div className="bg-gray-900 rounded-2xl shadow-lg p-8 md:p-12">
          <div className="max-w-2xl mx-auto text-center">
            <h3 className="text-2xl font-bold text-white mb-4">
              {currentLang === 'es' ? 'Mantente informado' : currentLang === 'en' ? 'Stay informed' : 'Fique informado'}
            </h3>
            <p className="text-gray-400 mb-6">
              {currentLang === 'es' 
                ? 'Suscríbete para recibir notificaciones cuando publiquemos nuevo contenido.' 
                : currentLang === 'en' 
                ? 'Subscribe to receive notifications when we publish new content.' 
                : 'Inscreva-se para receber notificações quando publicarmos novo conteúdo.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <input
                type="email"
                placeholder={currentLang === 'es' ? 'Tu correo electrónico' : currentLang === 'en' ? 'Your email' : 'Seu email'}
                className="px-6 py-3 rounded-lg border border-gray-700 bg-gray-800 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button className="px-8 py-3 bg-teal-500 hover:bg-teal-600 text-white font-semibold rounded-lg transition-colors flex items-center justify-center">
                {currentLang === 'es' ? 'Suscribirse' : currentLang === 'en' ? 'Subscribe' : 'Inscrever-se'}
                <ArrowRight className="h-5 w-5 ml-2" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}