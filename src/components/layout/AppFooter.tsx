import { Github, Twitter, Linkedin, Mail, Heart, Globe, Shield, FileText, Users, Building2, MessageSquare, ExternalLink, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import Logo from '../brand/Logo';
import { Language, translations } from '../../data/i18n';

interface AppFooterProps {
  currentLang: Language;
}

export default function AppFooter({ currentLang }: AppFooterProps) {
  const t = translations[currentLang];
  const currentYear = new Date().getFullYear();

  const footerLinks = {
    product: [
      { label: t.footer?.features || 'Características', href: '/features' },
      { label: t.footer?.pricing || 'Precios', href: '/pricing' },
      { label: t.footer?.download || 'Descargar', href: '/download' },
    ],
    company: [
      { label: t.footer?.about || 'Sobre Nosotros', href: '/about' },
      { label: t.footer?.blog || 'Blog', href: '/blog' },
      { label: t.footer?.careers || 'Carreras', href: '/careers' },
      { label: t.footer?.contact || 'Contacto', href: '/contact' },
    ],
    resources: [
      { label: t.footer?.documentation || 'Documentación', href: '/docs' },
      { label: t.footer?.help || 'Ayuda', href: '/help' },
      { label: t.footer?.community || 'Comunidad', href: '/community' },
      { label: t.footer?.status || 'Estado', href: '/status' },
    ],
    legal: [
      { label: t.footer?.privacy || 'Privacidad', href: '/privacy' },
      { label: t.footer?.terms || 'Términos', href: '/terms' },
      { label: t.footer?.cookies || 'Cookies', href: '/cookies' },
      { label: t.footer?.gdpr || 'GDPR', href: '/gdpr' },
    ],
  };

  const socialLinks = [
    { icon: Twitter, href: 'https://twitter.com/byebut', label: 'Twitter' },
    { icon: Github, href: 'https://github.com/byebut', label: 'GitHub' },
    { icon: Linkedin, href: 'https://linkedin.com/company/byebut', label: 'LinkedIn' },
    { icon: Mail, href: 'mailto:hello@byebut.com', label: 'Email' },
  ];

  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
      {/* Main Footer Content */}
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-12 lg:gap-8">
          
          {/* Brand Column */}
          <div className="lg:col-span-2">
            <div className="flex items-center space-x-2 mb-4">
              <Logo className="h-8 w-auto" />
              <span className="text-xl font-bold text-white">ByeBut</span>
            </div>
            <p className="text-slate-400 mb-6 max-w-sm">
              {t.footer?.description || 'Bienestar digital y conexión familiar. Ayudamos a las familias a crear hábitos digitales saludables.'}
            </p>
            
            {/* Social Links */}
            <div className="flex space-x-4">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-lg bg-slate-800/50 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 hover:border-slate-600 transition-all duration-200"
                  aria-label={social.label}
                >
                  <social.icon className="h-5 w-5" />
                </a>
              ))}
            </div>
          </div>

          {/* Product Links */}
          <div>
            <h3 className="text-white font-semibold mb-4 flex items-center">
              <Sparkles className="h-4 w-4 mr-2 text-teal-400" />
              {t.footer?.product || 'Producto'}
            </h3>
            <ul className="space-y-3">
              {footerLinks.product.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    onClick={() => window.scrollTo(0, 0)}
                    className="text-slate-400 hover:text-white hover:translate-x-1 transition-all duration-200 inline-flex items-center group"
                  >
                    {link.label}
                    <ExternalLink className="h-3 w-3 ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company Links */}
          <div>
            <h3 className="text-white font-semibold mb-4 flex items-center">
              <Building2 className="h-4 w-4 mr-2 text-blue-400" />
              {t.footer?.company || 'Empresa'}
            </h3>
            <ul className="space-y-3">
              {footerLinks.company.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    onClick={() => window.scrollTo(0, 0)}
                    className="text-slate-400 hover:text-white hover:translate-x-1 transition-all duration-200 inline-flex items-center group"
                  >
                    {link.label}
                    <ExternalLink className="h-3 w-3 ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources & Legal Combined */}
          <div>
            <h3 className="text-white font-semibold mb-4 flex items-center">
              <FileText className="h-4 w-4 mr-2 text-purple-400" />
              {t.footer?.resources || 'Recursos'}
            </h3>
            <ul className="space-y-3 mb-6">
              {footerLinks.resources.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    onClick={() => window.scrollTo(0, 0)}
                    className="text-slate-400 hover:text-white hover:translate-x-1 transition-all duration-200 inline-flex items-center group"
                  >
                    {link.label}
                    <ExternalLink className="h-3 w-3 ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                </li>
              ))}
            </ul>

            <h3 className="text-white font-semibold mb-4 flex items-center">
              <Shield className="h-4 w-4 mr-2 text-amber-400" />
              {t.footer?.legal || 'Legal'}
            </h3>
            <ul className="space-y-3">
              {footerLinks.legal.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    className="text-slate-400 hover:text-white hover:translate-x-1 transition-all duration-200 inline-flex items-center group"
                  >
                    {link.label}
                    <ExternalLink className="h-3 w-3 ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-slate-800">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
            <div className="text-slate-500 text-sm">
              © {currentYear} ByeBut. {t.footer?.allRights || 'Todos los derechos reservados.'}
            </div>
            
            <div className="flex items-center space-x-2 text-slate-500 text-sm">
              <span>{t.footer?.madeWith || 'Hecho con'}</span>
              <Heart className="h-4 w-4 text-red-500 fill-red-500" />
              <span>{t.footer?.forFamilies || 'para familias'}</span>
            </div>

            <div className="flex items-center space-x-4 text-slate-500 text-sm">
              <Link to="/privacy" className="hover:text-slate-300 transition-colors">
                {t.footer?.privacy || 'Privacidad'}
              </Link>
              <Link to="/terms" className="hover:text-slate-300 transition-colors">
                {t.footer?.terms || 'Términos'}
              </Link>
              <div className="flex items-center space-x-1">
                <Globe className="h-4 w-4" />
                <span>{currentLang.toUpperCase()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

