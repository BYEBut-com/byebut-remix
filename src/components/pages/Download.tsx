import { Download, Smartphone, Monitor, Apple, Check, Shield } from 'lucide-react';

interface DownloadProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Download({ currentLang }: DownloadProps) {
  const content = {
    es: {
      title: 'Descargar',
      subtitle: 'Obtén ByeBut en todos tus dispositivos',
      downloadNow: 'Descargar ahora',
      version: 'Versión',
      size: 'Tamaño',
      requirements: 'Requisitos',
      secure: 'Descarga segura',
      features: 'Características',
    },
    en: {
      title: 'Download',
      subtitle: 'Get ByeBut on all your devices',
      downloadNow: 'Download now',
      version: 'Version',
      size: 'Size',
      requirements: 'Requirements',
      secure: 'Secure download',
      features: 'Features',
    },
    pt: {
      title: 'Baixar',
      subtitle: 'Obtenha ByeBut em todos os seus dispositivos',
      downloadNow: 'Baixar agora',
      version: 'Versão',
      size: 'Tamanho',
      requirements: 'Requisitos',
      secure: 'Download seguro',
      features: 'Recursos',
    },
  };

  const t = content[currentLang];

  const platforms = [
    {
      name: 'iOS',
      icon: Apple,
      version: '2.1.0',
      size: '45 MB',
      requirements: 'iOS 14+',
      color: 'gray',
      features: [
        currentLang === 'es' ? 'Control parental completo' : currentLang === 'en' ? 'Full parental controls' : 'Controle parental completo',
        currentLang === 'es' ? 'Monitoreo en tiempo real' : currentLang === 'en' ? 'Real-time monitoring' : 'Monitoramento em tempo real',
        currentLang === 'es' ? 'Integración con Screen Time' : currentLang === 'en' ? 'Screen Time integration' : 'Integração com Screen Time',
      ],
    },
    {
      name: 'Android',
      icon: Smartphone,
      version: '2.1.0',
      size: '38 MB',
      requirements: 'Android 8+',
      color: 'green',
      features: [
        currentLang === 'es' ? 'Control parental avanzado' : currentLang === 'en' ? 'Advanced parental controls' : 'Controle parental avançado',
        currentLang === 'es' ? 'Bloqueo de aplicaciones' : currentLang === 'en' ? 'App blocking' : 'Bloqueio de aplicativos',
        currentLang === 'es' ? 'Filtrado de contenido web' : currentLang === 'en' ? 'Web content filtering' : 'Filtragem de conteúdo web',
      ],
    },
    {
      name: 'Windows',
      icon: Monitor,
      version: '1.5.0',
      size: '65 MB',
      requirements: 'Windows 10+',
      color: 'blue',
      features: [
        currentLang === 'es' ? 'Panel de control parental' : currentLang === 'en' ? 'Parental control panel' : 'Painel de controle parental',
        currentLang === 'es' ? 'Reportes detallados' : currentLang === 'en' ? 'Detailed reports' : 'Relatórios detalhados',
        currentLang === 'es' ? 'Monitoreo de actividad' : currentLang === 'en' ? 'Activity monitoring' : 'Monitoramento de atividade',
      ],
    },
    {
      name: 'macOS',
      icon: Apple,
      version: '1.5.0',
      size: '58 MB',
      requirements: 'macOS 11+',
      color: 'gray',
      features: [
        currentLang === 'es' ? 'Integración nativa' : currentLang === 'en' ? 'Native integration' : 'Integração nativa',
        currentLang === 'es' ? 'Control de tiempo de pantalla' : currentLang === 'en' ? 'Screen time control' : 'Controle de tempo de tela',
        currentLang === 'es' ? 'Reportes de actividad' : currentLang === 'en' ? 'Activity reports' : 'Relatórios de atividade',
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        {/* Header */}
        <div className="text-center mb-16">
          <Download className="h-16 w-16 text-teal-600 mx-auto mb-4" />
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">{t.title}</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">{t.subtitle}</p>
        </div>

        {/* Security Badge */}
        <div className="flex items-center justify-center mb-12">
          <div className="bg-green-50 border border-green-200 rounded-full px-6 py-3 flex items-center">
            <Shield className="h-5 w-5 text-green-600 mr-2" />
            <span className="text-green-800 font-medium">{t.secure}</span>
          </div>
        </div>

        {/* Platform Cards */}
        <div className="grid md:grid-cols-2 gap-8 mb-16">
          {platforms.map((platform, index) => (
            <div key={index} className="bg-white rounded-2xl shadow-lg p-8 hover:shadow-xl transition-shadow">
              <div className="flex items-center mb-6">
                <div className={`bg-${platform.color}-100 w-16 h-16 rounded-xl flex items-center justify-center mr-4`}>
                  <platform.icon className={`h-8 w-8 text-${platform.color}-600`} />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-gray-900">{platform.name}</h3>
                  <div className="flex items-center space-x-4 text-sm text-gray-600 mt-1">
                    <span>{t.version}: {platform.version}</span>
                    <span>•</span>
                    <span>{t.size}: {platform.size}</span>
                  </div>
                </div>
              </div>

              <div className="mb-6">
                <p className="text-sm text-gray-600 mb-2">{t.requirements}</p>
                <p className="font-medium text-gray-900">{platform.requirements}</p>
              </div>

              <div className="mb-6">
                <p className="text-sm text-gray-600 mb-3">{t.features}</p>
                <ul className="space-y-2">
                  {platform.features.map((feature, idx) => (
                    <li key={idx} className="flex items-center text-sm text-gray-700">
                      <Check className="h-4 w-4 text-green-500 mr-2" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>

              <button className="w-full flex items-center justify-center px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-lg transition-colors">
                <Download className="h-5 w-5 mr-2" />
                {t.downloadNow}
              </button>
            </div>
          ))}
        </div>

        {/* System Requirements */}
        <div className="bg-gray-50 rounded-2xl p-8">
          <h3 className="text-2xl font-bold text-gray-900 mb-6">
            {currentLang === 'es' ? 'Requisitos del sistema' : currentLang === 'en' ? 'System Requirements' : 'Requisitos do sistema'}
          </h3>
          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">
                {currentLang === 'es' ? 'Móvil' : currentLang === 'en' ? 'Mobile' : 'Móvel'}
              </h4>
              <ul className="space-y-2 text-gray-700">
                <li>• iOS 14 o superior</li>
                <li>• Android 8.0 o superior</li>
                <li>• 100 MB de espacio disponible</li>
                <li>• Conexión a internet</li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">
                {currentLang === 'es' ? 'Escritorio' : currentLang === 'en' ? 'Desktop' : 'Desktop'}
              </h4>
              <ul className="space-y-2 text-gray-700">
                <li>• Windows 10 o superior</li>
                <li>• macOS 11 (Big Sur) o superior</li>
                <li>• 200 MB de espacio disponible</li>
                <li>• Conexión a internet</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}