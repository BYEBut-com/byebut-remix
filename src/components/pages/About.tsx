import { Heart, Users, Target, Award } from 'lucide-react';

interface AboutProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function About({ currentLang }: AboutProps) {
  const content = {
    es: {
      title: 'Sobre Nosotros',
      subtitle: 'Nuestra misión es ayudar a las familias a crear hábitos digitales saludables',
      story: 'Nuestra Historia',
      storyText: 'ByeBut nació de la necesidad real de padres que querían equilibrar el uso de tecnología en sus hogares. Vimos cómo el tiempo excesivo en pantallas afectaba las relaciones familiares y el bienestar de los niños.',
      mission: 'Nuestra Misión',
      missionText: 'Empoderar a las familias con herramientas digitales que fomenten el equilibrio, la conexión real y el bienestar en la era digital.',
      values: 'Nuestros Valores',
      team: 'Nuestro Equipo',
    },
    en: {
      title: 'About Us',
      subtitle: 'Our mission is to help families create healthy digital habits',
      story: 'Our Story',
      storyText: 'ByeBut was born from the real need of parents who wanted to balance technology use in their homes. We saw how excessive screen time was affecting family relationships and children\'s well-being.',
      mission: 'Our Mission',
      missionText: 'Empower families with digital tools that promote balance, real connection, and well-being in the digital age.',
      values: 'Our Values',
      team: 'Our Team',
    },
    pt: {
      title: 'Sobre Nós',
      subtitle: 'Nossa missão é ajudar as famílias a criar hábitos digitais saudáveis',
      story: 'Nossa História',
      storyText: 'ByeBut nasceu da necessidade real de pais que queriam equilibrar o uso de tecnologia em seus lares. Vimos como o tempo excessivo em telas afetava os relacionamentos familiares e o bem-estar das crianças.',
      mission: 'Nossa Missão',
      missionText: 'Capacitar famílias com ferramentas digitais que promovam equilíbrio, conexão real e bem-estar na era digital.',
      values: 'Nossos Valores',
      team: 'Nossa Equipe',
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

        {/* Story Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8 md:p-12 mb-8">
          <div className="flex items-center mb-6">
            <Heart className="h-8 w-8 text-teal-600 mr-3" />
            <h2 className="text-2xl font-bold text-gray-900">{t.story}</h2>
          </div>
          <p className="text-gray-700 text-lg leading-relaxed">{t.storyText}</p>
        </div>

        {/* Mission Section */}
        <div className="bg-gradient-to-r from-teal-50 to-emerald-50 rounded-2xl shadow-lg p-8 md:p-12 mb-8">
          <div className="flex items-center mb-6">
            <Target className="h-8 w-8 text-teal-600 mr-3" />
            <h2 className="text-2xl font-bold text-gray-900">{t.mission}</h2>
          </div>
          <p className="text-gray-700 text-lg leading-relaxed">{t.missionText}</p>
        </div>

        {/* Values Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8 md:p-12 mb-8">
          <div className="flex items-center mb-6">
            <Award className="h-8 w-8 text-purple-600 mr-3" />
            <h2 className="text-2xl font-bold text-gray-900">{t.values}</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="text-center p-6 bg-gray-50 rounded-xl">
              <div className="bg-teal-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Heart className="h-8 w-8 text-teal-600" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Familia</h3>
              <p className="text-gray-600 text-sm">Priorizamos el bienestar familiar por encima de todo</p>
            </div>
            <div className="text-center p-6 bg-gray-50 rounded-xl">
              <div className="bg-purple-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Users className="h-8 w-8 text-purple-600" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Comunidad</h3>
              <p className="text-gray-600 text-sm">Construimos herramientas para la comunidad, no solo para usuarios</p>
            </div>
            <div className="text-center p-6 bg-gray-50 rounded-xl">
              <div className="bg-emerald-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Target className="h-8 w-8 text-emerald-600" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Impacto</h3>
              <p className="text-gray-600 text-sm">Medimos nuestro éxito por el impacto positivo en las familias</p>
            </div>
          </div>
        </div>

        {/* Team Section */}
        <div className="bg-gradient-to-r from-purple-50 to-blue-50 rounded-2xl shadow-lg p-8 md:p-12">
          <div className="flex items-center mb-6">
            <Users className="h-8 w-8 text-purple-600 mr-3" />
            <h2 className="text-2xl font-bold text-gray-900">{t.team}</h2>
          </div>
          <p className="text-gray-700 text-lg leading-relaxed">
            Somos un equipo diverso de padres, educadores, desarrolladores y especialistas en bienestar digital 
            unidos por la misma misión: crear un futuro digital más saludable para las familias.
          </p>
        </div>
      </div>
    </div>
  );
}