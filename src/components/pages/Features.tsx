import { Shield, Clock, Users, Zap, Heart, Smartphone, Lock, Globe, AlertTriangle, CheckCircle, XCircle, Home, GraduationCap, Building2 } from 'lucide-react';

interface FeaturesProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Features({ currentLang }: FeaturesProps) {
  const content = {
    es: {
      title: 'Características',
      subtitle: 'Todo lo que necesitas para el bienestar digital de tu familia',
      parentalControls: 'Control Parental',
      screenTime: 'Gestión de Tiempo de Pantalla',
      contentFiltering: 'Filtrado de Contenido',
      appBlocking: 'Bloqueo de Aplicaciones',
      activityReports: 'Reportes de Actividad',
      realTime: 'Monitoreo en Tiempo Real',
      crossPlatform: 'Multiplataforma',
      privacy: 'Privacidad y Seguridad',
      rewards: 'Sistema de Recompensas',
      problemTitle: 'El problema real',
      problemSubtitle: 'El ciberbullying afecta a 1 de cada 3 estudiantes. Las escuelas no tienen herramientas efectivas para detectarlo a tiempo.',
      comparisonTitle: 'ByeBut vs Otras Soluciones',
      byebut: 'ByeBut',
      others: 'Otras Soluciones',
      aiDetection: 'Detección con IA en tiempo real',
      anonymous: 'Reportes anónimos seguros',
      integration: 'Integración con escuelas',
      intervention: 'Intervención temprana',
      support: 'Soporte psicológico integrado',
      yes: 'Sí',
      no: 'No',
      limited: 'Limitado',
      scenariosTitle: 'Escenarios Reales que Solucionamos',
      family: 'Familia',
      school: 'Escuela',
      enterprise: 'Empresa',
      familyProblem: 'Tu hijo pasa horas en redes sociales, aislándose de la familia. Notas cambios de humor, pero no sabes qué está pasando en su mundo digital.',
      familySolution: 'ByeBut te da visibilidad sin invadir privacidad. Detecta patrones de riesgo, facilita conversaciones saludables y protege sin controlar.',
      schoolProblem: 'Los docentes no pueden detectar el ciberbullying que ocurre fuera del aula. Los casos llegan tarde, cuando el daño ya está hecho.',
      schoolSolution: 'ByeBut conecta escuelas y familias con alertas tempranas, reportes anónimos y protocolos de intervención antes de que sea demasiado tarde.',
      enterpriseProblem: 'El acoso digital entre empleados afecta el clima laboral. HR no tiene herramientas para prevenirlo o detectarlo oportunamente.',
      enterpriseSolution: 'ByeBut crea ambientes digitales seguros con monitoreo responsable, canales de reporte confidenciales y métricas de bienestar organizacional.',
    },
    en: {
      title: 'Features',
      subtitle: 'Everything you need for your family\'s digital wellness',
      parentalControls: 'Parental Controls',
      screenTime: 'Screen Time Management',
      contentFiltering: 'Content Filtering',
      appBlocking: 'App Blocking',
      activityReports: 'Activity Reports',
      realTime: 'Real-time Monitoring',
      crossPlatform: 'Cross-platform',
      privacy: 'Privacy & Security',
      rewards: 'Rewards System',
      problemTitle: 'The real problem',
      problemSubtitle: 'Cyberbullying affects 1 in 3 students. Schools don\'t have effective tools to detect it in time.',
      comparisonTitle: 'ByeBut vs Other Solutions',
      byebut: 'ByeBut',
      others: 'Other Solutions',
      aiDetection: 'AI-powered real-time detection',
      anonymous: 'Secure anonymous reporting',
      integration: 'School integration',
      intervention: 'Early intervention',
      support: 'Integrated psychological support',
      yes: 'Yes',
      no: 'No',
      limited: 'Limited',
      scenariosTitle: 'Real Scenarios We Solve',
      family: 'Family',
      school: 'School',
      enterprise: 'Enterprise',
      familyProblem: 'Your child spends hours on social media, isolating from the family. You notice mood changes but don\'t know what\'s happening in their digital world.',
      familySolution: 'ByeBut gives you visibility without invading privacy. Detects risk patterns, facilitates healthy conversations, and protects without controlling.',
      schoolProblem: 'Teachers cannot detect cyberbullying that happens outside the classroom. Cases arrive late, when the damage is already done.',
      schoolSolution: 'ByeBut connects schools and families with early alerts, anonymous reports, and intervention protocols before it\'s too late.',
      enterpriseProblem: 'Digital harassment among employees affects workplace climate. HR has no tools to prevent or detect it in time.',
      enterpriseSolution: 'ByeBut creates safe digital environments with responsible monitoring, confidential reporting channels, and organizational wellness metrics.',
    },
    pt: {
      title: 'Características',
      subtitle: 'Tudo que você precisa para o bem-estar digital da sua família',
      parentalControls: 'Controle Parental',
      screenTime: 'Gerenciamento de Tempo de Tela',
      contentFiltering: 'Filtragem de Conteúdo',
      appBlocking: 'Bloqueio de Aplicativos',
      activityReports: 'Relatórios de Atividade',
      realTime: 'Monitoramento em Tempo Real',
      crossPlatform: 'Multiplataforma',
      privacy: 'Privacidade e Segurança',
      rewards: 'Sistema de Recompensas',
      problemTitle: 'O problema real',
      problemSubtitle: 'O cyberbullying afeta 1 em cada 3 estudantes. As escolas não têm ferramentas eficazes para detectá-lo a tempo.',
      comparisonTitle: 'ByeBut vs Outras Soluções',
      byebut: 'ByeBut',
      others: 'Outras Soluções',
      aiDetection: 'Detecção em tempo real com IA',
      anonymous: 'Relatórios anônimos seguros',
      integration: 'Integração com escolas',
      intervention: 'Intervenção precoce',
      support: 'Suporte psicológico integrado',
      yes: 'Sim',
      no: 'Não',
      limited: 'Limitado',
      scenariosTitle: 'Cenários Reais que Resolvemos',
      family: 'Família',
      school: 'Escola',
      enterprise: 'Empresa',
      familyProblem: 'Seu filho passa horas em redes sociais, isolando-se da família. Você nota mudanças de humor, mas não sabe o que acontece no mundo digital dele.',
      familySolution: 'ByeBut dá visibilidade sem invadir privacidade. Detecta padrões de risco, facilita conversas saudáveis e protege sem controlar.',
      schoolProblem: 'Os professores não conseguem detectar o cyberbullying que ocorre fora da sala de aula. Os casos chegam tarde, quando o dano já está feito.',
      schoolSolution: 'ByeBut conecta escolas e famílias com alertas precoces, relatórios anônimos e protocolos de intervenção antes que seja tarde demais.',
      enterpriseProblem: 'O assédio digital entre funcionários afeta o clima do local de trabalho. O RH não tem ferramentas para prevenir ou detectá-lo a tempo.',
      enterpriseSolution: 'ByeBut cria ambientes digitais seguros com monitoramento responsável, canais de relatório confidenciais e métricas de bem-estar organizacional.',
    },
  };

  const t = content[currentLang];

  const features = [
    {
      icon: Shield,
      title: t.parentalControls,
      description: currentLang === 'es' 
        ? 'Control completo sobre el acceso y uso de dispositivos de tus hijos.' 
        : currentLang === 'en' 
        ? 'Complete control over your children\'s device access and usage.' 
        : 'Controle completo sobre o acesso e uso dos dispositivos de seus filhos.',
      color: 'teal',
    },
    {
      icon: Clock,
      title: t.screenTime,
      description: currentLang === 'es' 
        ? 'Establece límites de tiempo y crea horarios saludables.' 
        : currentLang === 'en' 
        ? 'Set time limits and create healthy schedules.' 
        : 'Defina limites de tempo e crie horários saudáveis.',
      color: 'blue',
    },
    {
      icon: Lock,
      title: t.contentFiltering,
      description: currentLang === 'es' 
        ? 'Filtra contenido inapropiado y protege a tu familia online.' 
        : currentLang === 'en' 
        ? 'Filter inappropriate content and protect your family online.' 
        : 'Filtre conteúdo inadequado e proteja sua família online.',
      color: 'purple',
    },
    {
      icon: Smartphone,
      title: t.appBlocking,
      description: currentLang === 'es' 
        ? 'Bloquea aplicaciones específicas durante ciertos horarios.' 
        : currentLang === 'en' 
        ? 'Block specific apps during certain times.' 
        : 'Bloqueie aplicativos específicos durante certos horários.',
      color: 'emerald',
    },
    {
      icon: Users,
      title: t.activityReports,
      description: currentLang === 'es' 
        ? 'Reportes detallados de la actividad digital de tus hijos.' 
        : currentLang === 'en' 
        ? 'Detailed reports of your children\'s digital activity.' 
        : 'Relatórios detalhados da atividade digital de seus filhos.',
      color: 'orange',
    },
    {
      icon: Zap,
      title: t.realTime,
      description: currentLang === 'es' 
        ? 'Monitorea la actividad en tiempo real desde tu dispositivo.' 
        : currentLang === 'en' 
        ? 'Monitor activity in real-time from your device.' 
        : 'Monitore a atividade em tempo real do seu dispositivo.',
      color: 'red',
    },
    {
      icon: Globe,
      title: t.crossPlatform,
      description: currentLang === 'es' 
        ? 'Funciona en iOS, Android, Windows y Mac.' 
        : currentLang === 'en' 
        ? 'Works on iOS, Android, Windows, and Mac.' 
        : 'Funciona em iOS, Android, Windows e Mac.',
      color: 'indigo',
    },
    {
      icon: Shield,
      title: t.privacy,
      description: currentLang === 'es' 
        ? 'Tus datos están protegidos con encriptación de grado militar.' 
        : currentLang === 'en' 
        ? 'Your data is protected with military-grade encryption.' 
        : 'Seus dados são protegidos com criptografia de nível militar.',
      color: 'pink',
    },
    {
      icon: Heart,
      title: t.rewards,
      description: currentLang === 'es' 
        ? 'Gamificación positiva para fomentar hábitos saludables.' 
        : currentLang === 'en' 
        ? 'Positive gamification to encourage healthy habits.' 
        : 'Gamificação positiva para incentivar hábitos saudáveis.',
      color: 'rose',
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

        {/* Problem Section (Fricción) */}
        <div className="bg-red-50 border-l-4 border-red-500 rounded-r-2xl p-8 mb-12">
          <div className="flex items-start">
            <AlertTriangle className="h-8 w-8 text-red-600 mr-4 flex-shrink-0 mt-1" />
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">{t.problemTitle}</h2>
              <p className="text-gray-700 text-lg leading-relaxed">{t.problemSubtitle}</p>
            </div>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-12">
          <h2 className="text-2xl font-bold text-gray-900 mb-6 text-center">{t.comparisonTitle}</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b-2 border-gray-200">
                  <th className="text-left py-4 px-4 font-semibold text-gray-900">
                    {currentLang === 'es' ? 'Característica' : currentLang === 'en' ? 'Feature' : 'Característica'}
                  </th>
                  <th className="text-center py-4 px-4 font-semibold text-teal-600">{t.byebut}</th>
                  <th className="text-center py-4 px-4 font-semibold text-gray-600">{t.others}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-gray-100">
                  <td className="py-4 px-4 text-gray-700">{t.aiDetection}</td>
                  <td className="py-4 px-4 text-center">
                    <CheckCircle className="h-6 w-6 text-green-500 mx-auto" />
                    <span className="text-sm text-green-600 font-medium">{t.yes}</span>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <XCircle className="h-6 w-6 text-red-400 mx-auto" />
                    <span className="text-sm text-red-400">{t.no}</span>
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-4 px-4 text-gray-700">{t.anonymous}</td>
                  <td className="py-4 px-4 text-center">
                    <CheckCircle className="h-6 w-6 text-green-500 mx-auto" />
                    <span className="text-sm text-green-600 font-medium">{t.yes}</span>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <XCircle className="h-6 w-6 text-red-400 mx-auto" />
                    <span className="text-sm text-red-400">{t.no}</span>
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-4 px-4 text-gray-700">{t.integration}</td>
                  <td className="py-4 px-4 text-center">
                    <CheckCircle className="h-6 w-6 text-green-500 mx-auto" />
                    <span className="text-sm text-green-600 font-medium">{t.yes}</span>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <span className="text-sm text-yellow-600 font-medium">{t.limited}</span>
                  </td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-4 px-4 text-gray-700">{t.intervention}</td>
                  <td className="py-4 px-4 text-center">
                    <CheckCircle className="h-6 w-6 text-green-500 mx-auto" />
                    <span className="text-sm text-green-600 font-medium">{t.yes}</span>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <span className="text-sm text-yellow-600 font-medium">{t.limited}</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-4 px-4 text-gray-700">{t.support}</td>
                  <td className="py-4 px-4 text-center">
                    <CheckCircle className="h-6 w-6 text-green-500 mx-auto" />
                    <span className="text-sm text-green-600 font-medium">{t.yes}</span>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <XCircle className="h-6 w-6 text-red-400 mx-auto" />
                    <span className="text-sm text-red-400">{t.no}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Real Scenarios Section */}
        <div className="mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-8 text-center">{t.scenariosTitle}</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {/* Family Scenario */}
            <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
              <div className="bg-gradient-to-r from-blue-500 to-cyan-500 p-6">
                <Home className="h-10 w-10 text-white mb-3" />
                <h3 className="text-2xl font-bold text-white">{t.family}</h3>
              </div>
              <div className="p-6">
                <div className="mb-4">
                  <h4 className="font-semibold text-red-600 mb-2 flex items-center">
                    <AlertTriangle className="h-4 w-4 mr-2" />
                    {currentLang === 'es' ? 'Problema' : currentLang === 'en' ? 'Problem' : 'Problema'}
                  </h4>
                  <p className="text-gray-700 text-sm leading-relaxed">{t.familyProblem}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-green-600 mb-2 flex items-center">
                    <CheckCircle className="h-4 w-4 mr-2" />
                    {currentLang === 'es' ? 'Solución ByeBut' : currentLang === 'en' ? 'ByeBut Solution' : 'Solução ByeBut'}
                  </h4>
                  <p className="text-gray-700 text-sm leading-relaxed">{t.familySolution}</p>
                </div>
              </div>
            </div>

            {/* School Scenario */}
            <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
              <div className="bg-gradient-to-r from-purple-500 to-pink-500 p-6">
                <GraduationCap className="h-10 w-10 text-white mb-3" />
                <h3 className="text-2xl font-bold text-white">{t.school}</h3>
              </div>
              <div className="p-6">
                <div className="mb-4">
                  <h4 className="font-semibold text-red-600 mb-2 flex items-center">
                    <AlertTriangle className="h-4 w-4 mr-2" />
                    {currentLang === 'es' ? 'Problema' : currentLang === 'en' ? 'Problem' : 'Problema'}
                  </h4>
                  <p className="text-gray-700 text-sm leading-relaxed">{t.schoolProblem}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-green-600 mb-2 flex items-center">
                    <CheckCircle className="h-4 w-4 mr-2" />
                    {currentLang === 'es' ? 'Solución ByeBut' : currentLang === 'en' ? 'ByeBut Solution' : 'Solução ByeBut'}
                  </h4>
                  <p className="text-gray-700 text-sm leading-relaxed">{t.schoolSolution}</p>
                </div>
              </div>
            </div>

            {/* Enterprise Scenario */}
            <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
              <div className="bg-gradient-to-r from-emerald-500 to-teal-500 p-6">
                <Building2 className="h-10 w-10 text-white mb-3" />
                <h3 className="text-2xl font-bold text-white">{t.enterprise}</h3>
              </div>
              <div className="p-6">
                <div className="mb-4">
                  <h4 className="font-semibold text-red-600 mb-2 flex items-center">
                    <AlertTriangle className="h-4 w-4 mr-2" />
                    {currentLang === 'es' ? 'Problema' : currentLang === 'en' ? 'Problem' : 'Problema'}
                  </h4>
                  <p className="text-gray-700 text-sm leading-relaxed">{t.enterpriseProblem}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-green-600 mb-2 flex items-center">
                    <CheckCircle className="h-4 w-4 mr-2" />
                    {currentLang === 'es' ? 'Solución ByeBut' : currentLang === 'en' ? 'ByeBut Solution' : 'Solução ByeBut'}
                  </h4>
                  <p className="text-gray-700 text-sm leading-relaxed">{t.enterpriseSolution}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature, index) => (
            <div key={index} className="bg-white rounded-2xl shadow-lg p-8 hover:shadow-xl transition-shadow">
              <div className={`bg-${feature.color}-100 w-14 h-14 rounded-xl flex items-center justify-center mb-6`}>
                <feature.icon className={`h-7 w-7 text-${feature.color}-600`} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">{feature.title}</h3>
              <p className="text-gray-600 leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>

        {/* CTA Section */}
        <div className="mt-16 bg-gradient-to-r from-teal-500 to-emerald-500 rounded-2xl shadow-lg p-8 md:p-12 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">
            {currentLang === 'es' ? '¿Listo para empezar?' : currentLang === 'en' ? 'Ready to get started?' : 'Pronto para começar?'}
          </h2>
          <p className="text-white/90 text-lg mb-6 max-w-2xl mx-auto">
            {currentLang === 'es' 
              ? 'Comienza tu prueba gratuita hoy y transforma el bienestar digital de tu familia.' 
              : currentLang === 'en' 
              ? 'Start your free trial today and transform your family\'s digital wellness.' 
              : 'Comece seu teste gratuito hoje e transforme o bem-estar digital de sua família.'}
          </p>
          <button className="px-8 py-3 bg-white text-teal-600 font-semibold rounded-lg hover:bg-gray-100 transition-colors">
            {currentLang === 'es' ? 'Prueba gratuita' : currentLang === 'en' ? 'Free trial' : 'Teste gratuito'}
          </button>
        </div>
      </div>
    </div>
  );
}