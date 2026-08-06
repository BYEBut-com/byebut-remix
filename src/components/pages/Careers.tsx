import { Briefcase, MapPin, DollarSign, Heart, ArrowRight } from 'lucide-react';

interface CareersProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Careers({ currentLang }: CareersProps) {
  const content = {
    es: {
      title: 'Carreras',
      subtitle: 'Únete a nosotros y construye el futuro del bienestar digital familiar',
      whyUs: '¿Por qué ByeBut?',
      benefits: ['Trabajo remoto flexible', 'Impacto real en familias', 'Equipo diverso e inclusivo', 'Crecimiento profesional'],
      openPositions: 'Posiciones Abiertas',
      noPositions: 'No hay posiciones abiertas actualmente',
      joinTalent: 'Únete a nuestro pool de talentos',
    },
    en: {
      title: 'Careers',
      subtitle: 'Join us and build the future of family digital wellness',
      whyUs: 'Why ByeBut?',
      benefits: ['Flexible remote work', 'Real impact on families', 'Diverse and inclusive team', 'Professional growth'],
      openPositions: 'Open Positions',
      noPositions: 'No open positions currently',
      joinTalent: 'Join our talent pool',
    },
    pt: {
      title: 'Carreiras',
      subtitle: 'Junte-se a nós e construa o futuro do bem-estar digital familiar',
      whyUs: 'Por que ByeBut?',
      benefits: ['Trabalho remoto flexível', 'Impacto real em famílias', 'Equipe diversificada e inclusiva', 'Crescimento profissional'],
      openPositions: 'Posições Abertas',
      noPositions: 'Nenhuma posição aberta atualmente',
      joinTalent: 'Junte-se ao nosso pool de talentos',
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

        {/* Why Us Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8 md:p-12 mb-12">
          <div className="flex items-center mb-8">
            <Heart className="h-8 w-8 text-teal-600 mr-3" />
            <h2 className="text-2xl font-bold text-gray-900">{t.whyUs}</h2>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {t.benefits.map((benefit, index) => (
              <div key={index} className="flex items-start">
                <div className="bg-teal-100 w-10 h-10 rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                  <Briefcase className="h-5 w-5 text-teal-600" />
                </div>
                <p className="text-gray-700">{benefit}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Open Positions */}
        <div className="bg-gradient-to-r from-purple-50 to-blue-50 rounded-2xl shadow-lg p-8 md:p-12 mb-12">
          <div className="flex items-center mb-8">
            <Briefcase className="h-8 w-8 text-purple-600 mr-3" />
            <h2 className="text-2xl font-bold text-gray-900">{t.openPositions}</h2>
          </div>
          
          <div className="bg-white rounded-xl p-8 text-center">
            <p className="text-gray-600 text-lg mb-6">{t.noPositions}</p>
            <div className="bg-gray-50 rounded-lg p-6">
              <p className="text-gray-700 mb-4">
                {currentLang === 'es' 
                  ? 'Sin embargo, siempre estamos buscando talento excepcional.' 
                  : currentLang === 'en' 
                  ? 'However, we are always looking for exceptional talent.' 
                  : 'No entanto, estamos sempre procurando talento excepcional.'}
              </p>
              <button className="inline-flex items-center px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg transition-colors">
                {t.joinTalent}
                <ArrowRight className="h-5 w-5 ml-2" />
              </button>
            </div>
          </div>
        </div>

        {/* Culture Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8 md:p-12">
          <h3 className="text-xl font-bold text-gray-900 mb-6">
            {currentLang === 'es' ? 'Nuestra Cultura' : currentLang === 'en' ? 'Our Culture' : 'Nossa Cultura'}
          </h3>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="text-center p-6 bg-gray-50 rounded-xl">
              <div className="bg-emerald-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Heart className="h-8 w-8 text-emerald-600" />
              </div>
              <h4 className="font-semibold text-gray-900 mb-2">
                {currentLang === 'es' ? 'Familia Primero' : currentLang === 'en' ? 'Family First' : 'Família Primeiro'}
              </h4>
              <p className="text-gray-600 text-sm">
                {currentLang === 'es' 
                  ? 'Respetamos el tiempo familiar y promovemos el equilibrio.' 
                  : currentLang === 'en' 
                  ? 'We respect family time and promote balance.' 
                  : 'Respeitamos o tempo familiar e promovemos o equilíbrio.'}
              </p>
            </div>
            <div className="text-center p-6 bg-gray-50 rounded-xl">
              <div className="bg-blue-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <MapPin className="h-8 w-8 text-blue-600" />
              </div>
              <h4 className="font-semibold text-gray-900 mb-2">
                {currentLang === 'es' ? 'Remoto Global' : currentLang === 'en' ? 'Global Remote' : 'Remoto Global'}
              </h4>
              <p className="text-gray-600 text-sm">
                {currentLang === 'es' 
                  ? 'Trabaja desde cualquier lugar del mundo.' 
                  : currentLang === 'en' 
                  ? 'Work from anywhere in the world.' 
                  : 'Trabalhe de qualquer lugar do mundo.'}
              </p>
            </div>
            <div className="text-center p-6 bg-gray-50 rounded-xl">
              <div className="bg-purple-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <DollarSign className="h-8 w-8 text-purple-600" />
              </div>
              <h4 className="font-semibold text-gray-900 mb-2">
                {currentLang === 'es' ? 'Compensación Justa' : currentLang === 'en' ? 'Fair Compensation' : 'Compensação Justa'}
              </h4>
              <p className="text-gray-600 text-sm">
                {currentLang === 'es' 
                  ? 'Salarios competitivos y equity para empleados.' 
                  : currentLang === 'en' 
                  ? 'Competitive salaries and equity for employees.' 
                  : 'Salários competitivos e equity para funcionários.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}