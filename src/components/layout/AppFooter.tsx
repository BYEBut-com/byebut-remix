import { Github, Twitter, Linkedin, Mail, Heart, Globe, Shield, FileText, Users, Building2, MessageSquare, ExternalLink, Sparkles, ArrowRight } from 'lucide-react';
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
    <footer className="bg-gradient-to-b from-slate-950 to-slate-950/95 text-slate-300 border-t border-slate-800/60">
      {/* Main Footer Content */}
      <div className="max-w-screen-2xl mx-auto px-6 sm:px-8 lg:px-12 py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-16 lg:gap-12">
          
          {/* Brand Column - Más espacio y limpio */}
          <div className="lg:col-span-2">
            <div className="flex items-center space-x-3 mb-6">
              <Logo className="h-10 w-auto" />
              <span className="text-2xl font-black text-white tracking-tight">ByeBut</span>
            </div>
            <p className="text-slate-400 mb-8 max-w-sm leading-relaxed text-base">
              {t.footer?.description || 'Bienestar digital y conexión familiar. Ayudamos a las familias a crear hábitos digitales saludables.'}
            </p>
            
            {/* Social Links - Mejorados */}
            <div className="flex space-x-3">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group w-11 h-11 rounded-xl bg-slate-800/50 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white hover:bg-teal-600 hover:border-teal-500 hover:scale-110 transition-all duration-300 hover:shadow-lg hover:shadow-teal-500/20"
                  aria-label={social.label}
                >
                  <social.icon className="h-5 w-5 group-hover:scale-110 transition-transform" />
                </a>
              ))}
            </div>
          </div>

          {/* Product Links */}
          <div>
            <h3 className="text-white font-bold text-lg mb-6 flex items-center">
              <Sparkles className="h-5 w-5 mr-2 text-teal-400" />
              {t.footer?.product || 'Producto'}
            </h3>
            <ul className="space-y-4">
              {footerLinks.product.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    onClick={() => window.scrollTo(0, 0)}
                    className="text-slate-400 hover:text-teal-300 hover:translate-x-2 transition-all duration-300 inline-flex items-center group text-base"
                  >
                    <span className="group-hover:underline">{link.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-2 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company Links */}
          <div>
            <h3 className="text-white font-bold text-lg mb-6 flex items-center">
              <Building2 className="h-5 w-5 mr-2 text-blue-400" />
              {t.footer?.company || 'Empresa'}
            </h3>
            <ul className="space-y-4">
              {footerLinks.company.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    onClick={() => window.scrollTo(0, 0)}
                    className="text-slate-400 hover:text-blue-300 hover:translate-x-2 transition-all duration-300 inline-flex items-center group text-base"
                  >
                    <span className="group-hover:underline">{link.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-2 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources Links */}
          <div>
            <h3 className="text-white font-bold text-lg mb-6 flex items-center">
              <FileText className="h-5 w-5 mr-2 text-purple-400" />
              {t.footer?.resources || 'Recursos'}
            </h3>
            <ul className="space-y-4">
              {footerLinks.resources.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    onClick={() => window.scrollTo(0, 0)}
                    className="text-slate-400 hover:text-purple-300 hover:translate-x-2 transition-all duration-300 inline-flex items-center group text-base"
                  >
                    <span className="group-hover:underline">{link.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-2 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal Links */}
          <div>
            <h3 className="text-white font-bold text-lg mb-6 flex items-center">
              <Shield className="h-5 w-5 mr-2 text-amber-400" />
              {t.footer?.legal || 'Legal'}
            </h3>
            <ul className="space-y-4">
              {footerLinks.legal.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.href}
                    className="text-slate-400 hover:text-amber-300 hover:translate-x-2 transition-all duration-300 inline-flex items-center group text-base"
                  >
                    <span className="group-hover:underline">{link.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-2 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar - Más espaciado y limpio */}
      <div className="border-t border-slate-800/60 bg-slate-950">
        <div className="max-w-screen-2xl mx-auto px-6 sm:px-8 lg:px-12 py-8">
          <div className="flex flex-col md:flex-row justify-between items-center space-y-6 md:space-y-0 gap-6">
            <div className="text-slate-500 text-sm">
              © {currentYear} <span className="text-white font-semibold">ByeBut</span>. {t.footer?.allRights || 'Todos los derechos reservados.'}
            </div>
            
            <div className="flex items-center space-x-2 text-slate-500 text-sm">
              <span>{t.footer?.madeWith || 'Hecho con'}</span>
              <Heart className="h-4 w-4 text-red-500 fill-red-500 animate-pulse" />
              <span>{t.footer?.forFamilies || 'para familias'}</span>
            </div>

            <div className="flex items-center space-x-6 text-slate-500 text-sm">
              <Link to="/privacy" className="hover:text-teal-300 transition-colors duration-300 hover:underline">
                {t.footer?.privacy || 'Privacidad'}
              </Link>
              <Link to="/terms" className="hover:text-teal-300 transition-colors duration-300 hover:underline">
                {t.footer?.terms || 'Términos'}
              </Link>
              <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-800/50 border border-slate-700">
                <Globe className="h-4 w-4 text-teal-400" />
                <span className="text-white font-medium">{currentLang.toUpperCase()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

