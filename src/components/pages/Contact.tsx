import { Mail, MessageSquare, Send, MapPin, Phone } from 'lucide-react';
import { useState } from 'react';

interface ContactProps {
  currentLang: 'es' | 'en' | 'pt';
}

export default function Contact({ currentLang }: ContactProps) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });

  const content = {
    es: {
      title: 'Contacto',
      subtitle: 'Estamos aquí para ayudarte. Contáctanos con cualquier pregunta.',
      formTitle: 'Envíanos un mensaje',
      name: 'Nombre',
      email: 'Correo electrónico',
      subject: 'Asunto',
      message: 'Mensaje',
      send: 'Enviar mensaje',
      contactInfo: 'Información de contacto',
      support: 'Soporte',
      sales: 'Ventas',
      general: 'General',
    },
    en: {
      title: 'Contact',
      subtitle: 'We are here to help. Contact us with any questions.',
      formTitle: 'Send us a message',
      name: 'Name',
      email: 'Email',
      subject: 'Subject',
      message: 'Message',
      send: 'Send message',
      contactInfo: 'Contact Information',
      support: 'Support',
      sales: 'Sales',
      general: 'General',
    },
    pt: {
      title: 'Contato',
      subtitle: 'Estamos aqui para ajudar. Entre em contato com qualquer dúvida.',
      formTitle: 'Envie-nos uma mensagem',
      name: 'Nome',
      email: 'E-mail',
      subject: 'Assunto',
      message: 'Mensagem',
      send: 'Enviar mensagem',
      contactInfo: 'Informações de contato',
      support: 'Suporte',
      sales: 'Vendas',
      general: 'Geral',
    },
  };

  const t = content[currentLang];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Handle form submission
    console.log('Form submitted:', formData);
    alert(currentLang === 'es' ? '¡Mensaje enviado!' : currentLang === 'en' ? 'Message sent!' : 'Mensagem enviada!');
    setFormData({ name: '', email: '', subject: '', message: '' });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        {/* Header */}
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">{t.title}</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">{t.subtitle}</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12">
          {/* Contact Form */}
          <div className="bg-white rounded-2xl shadow-lg p-8 md:p-12">
            <div className="flex items-center mb-8">
              <MessageSquare className="h-8 w-8 text-teal-600 mr-3" />
              <h2 className="text-2xl font-bold text-gray-900">{t.formTitle}</h2>
            </div>
            
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.name}</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.email}</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.subject}</label>
                <input
                  type="text"
                  required
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.message}</label>
                <textarea
                  required
                  rows={5}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                />
              </div>
              
              <button
                type="submit"
                className="w-full flex items-center justify-center px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-lg transition-colors"
              >
                {t.send}
                <Send className="h-5 w-5 ml-2" />
              </button>
            </form>
          </div>

          {/* Contact Information */}
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-teal-50 to-emerald-50 rounded-2xl shadow-lg p-8">
              <div className="flex items-center mb-6">
                <Mail className="h-8 w-8 text-teal-600 mr-3" />
                <h2 className="text-2xl font-bold text-gray-900">{t.contactInfo}</h2>
              </div>
              
              <div className="space-y-4">
                <div className="flex items-start">
                  <Mail className="h-5 w-5 text-teal-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t.support}</h3>
                    <p className="text-gray-600">support@byebut.com</p>
                  </div>
                </div>
                
                <div className="flex items-start">
                  <Mail className="h-5 w-5 text-teal-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t.sales}</h3>
                    <p className="text-gray-600">sales@byebut.com</p>
                  </div>
                </div>
                
                <div className="flex items-start">
                  <Mail className="h-5 w-5 text-teal-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t.general}</h3>
                    <p className="text-gray-600">hello@byebut.com</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-lg p-8">
              <h3 className="text-xl font-bold text-gray-900 mb-6">
                {currentLang === 'es' ? 'Horario de respuesta' : currentLang === 'en' ? 'Response Time' : 'Tempo de resposta'}
              </h3>
              <div className="space-y-4">
                <div className="flex items-center">
                  <div className="bg-green-100 w-3 h-3 rounded-full mr-3"></div>
                  <span className="text-gray-700">
                    {currentLang === 'es' ? 'Soporte: 24-48 horas' : currentLang === 'en' ? 'Support: 24-48 hours' : 'Suporte: 24-48 horas'}
                  </span>
                </div>
                <div className="flex items-center">
                  <div className="bg-blue-100 w-3 h-3 rounded-full mr-3"></div>
                  <span className="text-gray-700">
                    {currentLang === 'es' ? 'Ventas: 24 horas' : currentLang === 'en' ? 'Sales: 24 hours' : 'Vendas: 24 horas'}
                  </span>
                </div>
                <div className="flex items-center">
                  <div className="bg-purple-100 w-3 h-3 rounded-full mr-3"></div>
                  <span className="text-gray-700">
                    {currentLang === 'es' ? 'General: 48-72 horas' : currentLang === 'en' ? 'General: 48-72 hours' : 'Geral: 48-72 horas'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-r from-purple-50 to-blue-50 rounded-2xl shadow-lg p-8">
              <h3 className="text-xl font-bold text-gray-900 mb-4">
                {currentLang === 'es' ? '¿Prefieres hablar?' : currentLang === 'en' ? 'Prefer to talk?' : 'Prefere falar?'}
              </h3>
              <p className="text-gray-700 mb-4">
                {currentLang === 'es' 
                  ? 'Agenda una llamada con nuestro equipo para discutir tus necesidades.' 
                  : currentLang === 'en' 
                  ? 'Schedule a call with our team to discuss your needs.' 
                  : 'Agende uma chamada com nossa equipe para discutir suas necessidades.'}
              </p>
              <button className="w-full flex items-center justify-center px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg transition-colors">
                {currentLang === 'es' ? 'Agendar llamada' : currentLang === 'en' ? 'Schedule call' : 'Agendar chamada'}
                <Phone className="h-5 w-5 ml-2" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}