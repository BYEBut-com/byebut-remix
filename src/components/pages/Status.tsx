import { CheckCircle, XCircle, Clock, Activity, Server, Cpu } from 'lucide-react';

interface StatusProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Status({ currentLang }: StatusProps) {
  const content = {
    es: {
      title: 'Estado del Sistema',
      subtitle: 'Estado actual de todos los servicios de ByeBut',
      allSystems: 'Todos los sistemas operativos',
      uptime: 'Tiempo de actividad',
      responseTime: 'Tiempo de respuesta',
      lastUpdated: 'Última actualización',
    },
    en: {
      title: 'System Status',
      subtitle: 'Current status of all ByeBut services',
      allSystems: 'All systems operational',
      uptime: 'Uptime',
      responseTime: 'Response time',
      lastUpdated: 'Last updated',
    },
    pt: {
      title: 'Status do Sistema',
      subtitle: 'Status atual de todos os serviços ByeBut',
      allSystems: 'Todos os sistemas operacionais',
      uptime: 'Tempo de atividade',
      responseTime: 'Tempo de resposta',
      lastUpdated: 'Última atualização',
    },
  };

  const t = content[currentLang];

  const services = [
    {
      name: 'API',
      status: 'operational',
      uptime: '99.9%',
      responseTime: '45ms',
      icon: Server,
    },
    {
      name: 'Web App',
      status: 'operational',
      uptime: '99.8%',
      responseTime: '120ms',
      icon: Activity,
    },
    {
      name: 'Database',
      status: 'operational',
      uptime: '99.9%',
      responseTime: '15ms',
      icon: Cpu,
    },
    {
      name: 'WebSocket',
      status: 'operational',
      uptime: '99.7%',
      responseTime: '30ms',
      icon: Activity,
    },
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'operational':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case 'degraded':
        return <Clock className="h-5 w-5 text-yellow-500" />;
      case 'down':
        return <XCircle className="h-5 w-5 text-red-500" />;
      default:
        return <CheckCircle className="h-5 w-5 text-green-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'operational':
        return 'bg-green-100 text-green-800';
      case 'degraded':
        return 'bg-yellow-100 text-yellow-800';
      case 'down':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-green-100 text-green-800';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-4">
            <CheckCircle className="h-12 w-12 text-green-500 mr-3" />
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900">{t.title}</h1>
          </div>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">{t.subtitle}</p>
        </div>

        {/* Overall Status */}
        <div className="bg-green-50 border border-green-200 rounded-2xl p-8 mb-12">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <CheckCircle className="h-8 w-8 text-green-500 mr-3" />
              <div>
                <h2 className="text-2xl font-bold text-gray-900">{t.allSystems}</h2>
                <p className="text-gray-600">{currentLang === 'es' ? 'No hay incidentes reportados' : currentLang === 'en' ? 'No incidents reported' : 'Nenhum incidente relatado'}</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm text-gray-600">{t.lastUpdated}</div>
              <div className="text-lg font-semibold text-gray-900">{new Date().toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* Services Status */}
        <div className="bg-white rounded-2xl shadow-lg overflow-hidden mb-12">
          <div className="p-6 border-b border-gray-200">
            <h3 className="text-xl font-bold text-gray-900">
              {currentLang === 'es' ? 'Estado de Servicios' : currentLang === 'en' ? 'Service Status' : 'Status dos Serviços'}
            </h3>
          </div>
          <div className="divide-y divide-gray-200">
            {services.map((service, index) => (
              <div key={index} className="p-6 hover:bg-gray-50 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <service.icon className="h-6 w-6 text-gray-600 mr-4" />
                    <div>
                      <h4 className="font-semibold text-gray-900">{service.name}</h4>
                      <div className="flex items-center space-x-4 text-sm text-gray-600 mt-1">
                        <span>{t.uptime}: {service.uptime}</span>
                        <span>{t.responseTime}: {service.responseTime}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center">
                    {getStatusIcon(service.status)}
                    <span className={`ml-2 px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(service.status)}`}>
                      {service.status === 'operational' 
                        ? (currentLang === 'es' ? 'Operativo' : currentLang === 'en' ? 'Operational' : 'Operacional')
                        : service.status}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Historical Uptime */}
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <h3 className="text-xl font-bold text-gray-900 mb-6">
            {currentLang === 'es' ? 'Historial de disponibilidad (90 días)' : currentLang === 'en' ? 'Uptime History (90 days)' : 'Histórico de disponibilidade (90 dias)'}
          </h3>
          <div className="space-y-4">
            {[
              { period: currentLang === 'es' ? 'Últimas 24 horas' : currentLang === 'en' ? 'Last 24 hours' : 'Últimas 24 horas', uptime: '100%' },
              { period: currentLang === 'es' ? 'Últimos 7 días' : currentLang === 'en' ? 'Last 7 days' : 'Últimos 7 dias', uptime: '99.9%' },
              { period: currentLang === 'es' ? 'Últimos 30 días' : currentLang === 'en' ? 'Last 30 days' : 'Últimos 30 dias', uptime: '99.8%' },
              { period: currentLang === 'es' ? 'Últimos 90 días' : currentLang === 'en' ? 'Last 90 days' : 'Últimos 90 dias', uptime: '99.7%' },
            ].map((item, index) => (
              <div key={index} className="flex items-center justify-between">
                <span className="text-gray-700">{item.period}</span>
                <div className="flex items-center">
                  <div className="w-48 bg-gray-200 rounded-full h-2 mr-4">
                    <div 
                      className="bg-green-500 h-2 rounded-full" 
                      style={{ width: item.uptime }}
                    />
                  </div>
                  <span className="font-semibold text-gray-900">{item.uptime}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}