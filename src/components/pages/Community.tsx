import { Users, MessageSquare, Share2, Heart, Award, Calendar } from 'lucide-react';

interface CommunityProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Community({ currentLang }: CommunityProps) {
  const content = {
    es: {
      title: 'Comunidad',
      subtitle: 'Únete a miles de familias que están construyendo hábitos digitales saludables',
      join: 'Únete a nuestra comunidad',
      forums: 'Foros',
      discord: 'Discord',
      events: 'Eventos',
      stories: 'Historias de éxito',
    },
    en: {
      title: 'Community',
      subtitle: 'Join thousands of families building healthy digital habits',
      join: 'Join our community',
      forums: 'Forums',
      discord: 'Discord',
      events: 'Events',
      stories: 'Success stories',
    },
    pt: {
      title: 'Comunidade',
      subtitle: 'Junte-se a milhares de famílias construindo hábitos digitais saudáveis',
      join: 'Junte-se à nossa comunidade',
      forums: 'Fóruns',
      discord: 'Discord',
      events: 'Eventos',
      stories: 'Histórias de sucesso',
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

        {/* Community Stats */}
        <div className="grid md:grid-cols-3 gap-6 mb-12">
          <div className="bg-white rounded-xl shadow-lg p-6 text-center">
            <Users className="h-8 w-8 text-teal-600 mx-auto mb-3" />
            <div className="text-3xl font-bold text-gray-900 mb-1">10,000+</div>
            <div className="text-gray-600">{currentLang === 'es' ? 'Familias activas' : currentLang === 'en' ? 'Active families' : 'Famílias ativas'}</div>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-6 text-center">
            <MessageSquare className="h-8 w-8 text-blue-600 mx-auto mb-3" />
            <div className="text-3xl font-bold text-gray-900 mb-1">5,000+</div>
            <div className="text-gray-600">{currentLang === 'es' ? 'Discusiones' : currentLang === 'en' ? 'Discussions' : 'Discussões'}</div>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-6 text-center">
            <Heart className="h-8 w-8 text-purple-600 mx-auto mb-3" />
            <div className="text-3xl font-bold text-gray-900 mb-1">98%</div>
            <div className="text-gray-600">{currentLang === 'es' ? 'Satisfacción' : currentLang === 'en' ? 'Satisfaction' : 'Satisfação'}</div>
          </div>
        </div>

        {/* Community Platforms */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          <div className="bg-gradient-to-br from-teal-500 to-emerald-500 rounded-xl shadow-lg p-6 text-white">
            <MessageSquare className="h-8 w-8 mb-4" />
            <h3 className="text-xl font-bold mb-2">{t.forums}</h3>
            <p className="text-white/90 text-sm mb-4">
              {currentLang === 'es' 
                ? 'Participa en discusiones sobre bienestar digital.' 
                : currentLang === 'en' 
                ? 'Join discussions about digital wellness.' 
                : 'Participe de discussões sobre bem-estar digital.'}
            </p>
            <button className="w-full bg-white/20 hover:bg-white/30 py-2 rounded-lg transition-colors">
              {currentLang === 'es' ? 'Unirse' : currentLang === 'en' ? 'Join' : 'Entrar'}
            </button>
          </div>

          <div className="bg-gradient-to-br from-indigo-500 to-purple-500 rounded-xl shadow-lg p-6 text-white">
            <Share2 className="h-8 w-8 mb-4" />
            <h3 className="text-xl font-bold mb-2">{t.discord}</h3>
            <p className="text-white/90 text-sm mb-4">
              {currentLang === 'es' 
                ? 'Chat en tiempo real con otros padres.' 
                : currentLang === 'en' 
                ? 'Real-time chat with other parents.' 
                : 'Chat em tempo real com outros pais.'}
            </p>
            <button className="w-full bg-white/20 hover:bg-white/30 py-2 rounded-lg transition-colors">
              {currentLang === 'es' ? 'Unirse' : currentLang === 'en' ? 'Join' : 'Entrar'}
            </button>
          </div>

          <div className="bg-gradient-to-br from-orange-500 to-red-500 rounded-xl shadow-lg p-6 text-white">
            <Calendar className="h-8 w-8 mb-4" />
            <h3 className="text-xl font-bold mb-2">{t.events}</h3>
            <p className="text-white/90 text-sm mb-4">
              {currentLang === 'es' 
                ? 'Webinars y eventos sobre crianza digital.' 
                : currentLang === 'en' 
                ? 'Webinars and events about digital parenting.' 
                : 'Webinars e eventos sobre parentalidade digital.'}
            </p>
            <button className="w-full bg-white/20 hover:bg-white/30 py-2 rounded-lg transition-colors">
              {currentLang === 'es' ? 'Ver eventos' : currentLang === 'en' ? 'View events' : 'Ver eventos'}
            </button>
          </div>

          <div className="bg-gradient-to-br from-pink-500 to-rose-500 rounded-xl shadow-lg p-6 text-white">
            <Award className="h-8 w-8 mb-4" />
            <h3 className="text-xl font-bold mb-2">{t.stories}</h3>
            <p className="text-white/90 text-sm mb-4">
              {currentLang === 'es' 
                ? 'Inspírate con historias de otras familias.' 
                : currentLang === 'en' 
                ? 'Get inspired by stories from other families.' 
                : 'Inspire-se com histórias de outras famílias.'}
            </p>
            <button className="w-full bg-white/20 hover:bg-white/30 py-2 rounded-lg transition-colors">
              {currentLang === 'es' ? 'Leer historias' : currentLang === 'en' ? 'Read stories' : 'Ler histórias'}
            </button>
          </div>
        </div>

        {/* Call to Action */}
        <div className="bg-gray-900 rounded-2xl shadow-lg p-8 md:p-12 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">{t.join}</h2>
          <p className="text-gray-400 mb-6 max-w-2xl mx-auto">
            {currentLang === 'es' 
              ? 'Conecta con otras familias, comparte experiencias y aprende juntos sobre bienestar digital.' 
              : currentLang === 'en' 
              ? 'Connect with other families, share experiences, and learn together about digital wellness.' 
              : 'Conecte-se com outras famílias, compartilhe experiências e aprenda juntos sobre bem-estar digital.'}
          </p>
          <button className="px-8 py-3 bg-teal-500 hover:bg-teal-600 text-white font-semibold rounded-lg transition-colors">
            {currentLang === 'es' ? 'Empezar ahora' : currentLang === 'en' ? 'Get started' : 'Começar agora'}
          </button>
        </div>
      </div>
    </div>
  );
}