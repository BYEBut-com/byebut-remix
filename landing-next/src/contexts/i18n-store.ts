/**
 * i18n Store - Zustand
 *
 * Reemplaza I18nContext con Zustand para mejor performance y simplicidad.
 * Gestiona idioma, moneda y traducciones con localStorage persistence.
 *
 * Usage:
 * ```tsx
 * const { currentLang, setCurrentLang, currentCurrency, setCurrentCurrency, t } = useI18nStore();
 * ```
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Language = 'es' | 'en' | 'pt';
export type Currency = 'ARS' | 'USD' | 'BRL' | 'MXN' | 'CLP';

export const currencyRates: Record<Currency, { symbol: string; rateToUSD: number; label: string }> =
  {
    USD: { symbol: '$', rateToUSD: 1, label: 'USD - Dólares US' },
    ARS: { symbol: '$', rateToUSD: 1250, label: 'ARS - Pesos Argentinos' },
    BRL: { symbol: 'R$', rateToUSD: 5.6, label: 'BRL - Reales Brasileños' },
    MXN: { symbol: '$', rateToUSD: 18.5, label: 'MXN - Pesos Mexicanos' },
    CLP: { symbol: '$', rateToUSD: 940, label: 'CLP - Pesos Chilenos' },
  };

// Mover las traducciones del archivo original aquí
const translations = {
  es: {
    nav: {
      landing: 'Portal Corporativo & MKT',
      enterpriseDashboard: 'Dashboard Empresas & Gobiernos',
      billing: 'Mercado Pago & Facturación',
      architecture: 'Backend & Blueprint API',
      explore: 'Explorar',
      enterprise: 'Empresas',
      schools: 'Escuelas',
      dashboard: 'Dashboard',
      corporateDashboard: 'Dashboard Corporativo',
      logout: 'Cerrar sesión',
      login: 'Iniciar sesión',
    },
    hero: {
      badge: 'Solución Omnicanal B2B, B2G, B2H y B2C',
      title: 'Bienestar Digital Integrado para Empresas, Gobiernos y Familias',
      subtitle:
        'Reduzca el burnout, aumente el enfoque profundo y promueva hábitos digitales saludables en equipos corporativos, personal médico y hogares.',
      ctaEnterprise: 'Cotizar con Mercado Pago',
      ctaDemo: 'Descargar Gratis',
    },
    landing: {
      launchBadge: '✨ Edición Lanzamiento: 7 Días Gratis Sin Tarjeta de Crédito',
      forFamilies: 'Para Familias',
      forCompanies: 'Para Empresas',
      familyHeroTitle: 'Transforma el tiempo de pantalla en conexión real',
      downloadNow: 'Descargar ByeBut ahora — es gratis',
      noCreditCard: 'Sin tarjeta de crédito',
      noRegistration: 'Sin registro previo',
      activeInMinutes: 'Activo en 2 minutos',
    },
    segments: {
      enterprise: 'Empresas y Corporaciones',
      hospitals: 'Hospitales y Salud',
      government: 'Gobiernos y Sector Público',
      offices: 'Oficinas y Pymes',
      family: 'Hogares y Crianza',
    },
    checkout: {
      title: 'Motor de Pagos & Checkouts LATAM',
      subtitle:
        'Integración nativa con Mercado Pago, Tarjetas y Transferencias Corporativas con factura fiscal.',
      calculateSeats: 'Calculadora de Licencias (Seats)',
      perSeatPrice: 'Precio por colaborador / mes',
      generatePreference: 'Generar Preferencia Mercado Pago',
      simulatedWebhook: 'Simular Webhook de Confirmación',
    },
    footer: {
      description:
        'Bienestar digital y conexión familiar. Ayudamos a las familias a crear hábitos digitales saludables.',
      features: 'Características',
      pricing: 'Precios',
      download: 'Descargar',
      about: 'Sobre Nosotros',
      blog: 'Blog',
      careers: 'Carreras',
      contact: 'Contacto',
      documentation: 'Documentación',
      help: 'Ayuda',
      community: 'Comunidad',
      status: 'Estado',
      privacy: 'Privacidad',
      terms: 'Términos',
      cookies: 'Cookies',
      gdpr: 'GDPR',
      product: 'Producto',
      company: 'Empresa',
      resources: 'Recursos',
      legal: 'Legal',
      allRights: 'Todos los derechos reservados.',
      madeWith: 'Hecho con',
      forFamilies: 'para familias',
    },
  },
  en: {
    nav: {
      landing: 'Corporate & MKT Portal',
      enterpriseDashboard: 'Enterprise & Government Dashboard',
      billing: 'Mercado Pago & Billing',
      architecture: 'Backend & Blueprint API',
      explore: 'Explore',
      enterprise: 'Enterprise',
      schools: 'Schools',
      dashboard: 'Dashboard',
      corporateDashboard: 'Corporate Dashboard',
      logout: 'Logout',
      login: 'Sign in',
    },
    hero: {
      badge: 'Omnichannel B2B, B2G, B2H and B2C Solution',
      title: 'Integrated Digital Wellbeing for Companies, Governments, and Families',
      subtitle:
        'Reduce burnout, increase deep focus, and promote healthy digital habits in corporate teams, medical staff, and households.',
      ctaEnterprise: 'Get Quote with Mercado Pago',
      ctaDemo: 'Download Free',
    },
    landing: {
      launchBadge: '✨ Launch Edition: 7 Days Free Without Credit Card',
      forFamilies: 'For Families',
      forCompanies: 'For Companies',
      familyHeroTitle: 'Transform screen time into real connection',
      downloadNow: "Download ByeBut now — it's free",
      noCreditCard: 'No credit card',
      noRegistration: 'No previous registration',
      activeInMinutes: 'Active in 2 minutes',
    },
    segments: {
      enterprise: 'Companies and Corporations',
      hospitals: 'Hospitals and Healthcare',
      government: 'Governments and Public Sector',
      offices: 'Offices and SMEs',
      family: 'Households and Parenting',
    },
    checkout: {
      title: 'LATAM Payments & Checkout Engine',
      subtitle:
        'Native integration with Mercado Pago, Cards, and Corporate Transfers with fiscal invoice.',
      calculateSeats: 'License Calculator (Seats)',
      perSeatPrice: 'Price per collaborator / month',
      generatePreference: 'Generate Mercado Pago Preference',
      simulatedWebhook: 'Simulate Confirmation Webhook',
    },
    footer: {
      description:
        'Digital wellbeing and family connection. We help families create healthy digital habits.',
      features: 'Features',
      pricing: 'Pricing',
      download: 'Download',
      about: 'About Us',
      blog: 'Blog',
      careers: 'Careers',
      contact: 'Contact',
      documentation: 'Documentation',
      help: 'Help',
      community: 'Community',
      status: 'Status',
      privacy: 'Privacy',
      terms: 'Terms',
      cookies: 'Cookies',
      gdpr: 'GDPR',
      product: 'Product',
      company: 'Company',
      resources: 'Resources',
      legal: 'Legal',
      allRights: 'All rights reserved.',
      madeWith: 'Made with',
      forFamilies: 'for families',
    },
  },
  pt: {
    nav: {
      landing: 'Portal Corporativo & MKT',
      enterpriseDashboard: 'Dashboard Empresas & Governos',
      billing: 'Mercado Pago & Faturação',
      architecture: 'Backend & Blueprint API',
      explore: 'Explorar',
      enterprise: 'Empresas',
      schools: 'Escolas',
      dashboard: 'Dashboard',
      corporateDashboard: 'Dashboard Corporativo',
      logout: 'Sair',
      login: 'Entrar',
    },
    hero: {
      badge: 'Solução Omnicanal B2B, B2G, B2H e B2C',
      title: 'Bem-Estar Digital Integrado para Empresas, Governos e Famílias',
      subtitle:
        'Reduza o burnout, aumente o foco profundo e promova hábitos digitais saudáveis em equipes corporativas, pessoal médico e lares.',
      ctaEnterprise: 'Cotizar com Mercado Pago',
      ctaDemo: 'Baixar Grátis',
    },
    landing: {
      launchBadge: '✨ Edição Lançamento: 14 Dias Grátis Sem Cartão de Crédito',
      forFamilies: 'Para Famílias',
      forCompanies: 'Para Empresas',
      familyHeroTitle: 'Transforme o tempo de tela em conexão real',
      downloadNow: 'Baixar ByeBut agora — é grátis',
      noCreditCard: 'Sem cartão de crédito',
      noRegistration: 'Sem registro prévio',
      activeInMinutes: 'Ativo em 2 minutos',
    },
    segments: {
      enterprise: 'Empresas e Corporações',
      hospitals: 'Hospitais e Saúde',
      government: 'Governos e Setor Público',
      offices: 'Escritórios e PMEs',
      family: 'Lares e Criação',
    },
    checkout: {
      title: 'Motor de Pagamentos & Checkouts LATAM',
      subtitle:
        'Integração nativa com Mercado Pago, Cartões e Transferências Corporativas com nota fiscal.',
      calculateSeats: 'Calculadora de Licenças (Seats)',
      perSeatPrice: 'Preço por colaborador / mês',
      generatePreference: 'Gerar Preferência Mercado Pago',
      simulatedWebhook: 'Simular Webhook de Confirmação',
    },
    footer: {
      description:
        'Bem-estar digital e conexão familiar. Ajudamos as famílias a criar hábitos digitais saudáveis.',
      features: 'Características',
      pricing: 'Preços',
      download: 'Baixar',
      about: 'Sobre Nós',
      blog: 'Blog',
      careers: 'Carreiras',
      contact: 'Contato',
      documentation: 'Documentação',
      help: 'Ajuda',
      community: 'Comunidade',
      status: 'Status',
      privacy: 'Privacidade',
      terms: 'Termos',
      cookies: 'Cookies',
      gdpr: 'GDPR',
      product: 'Produto',
      company: 'Empresa',
      resources: 'Recursos',
      legal: 'Legal',
      allRights: 'Todos os direitos reservados.',
      madeWith: 'Feito com',
      forFamilies: 'para famílias',
    },
  },
};

interface I18nState {
  currentLang: Language;
  setCurrentLang: (lang: Language) => void;
  currentCurrency: Currency;
  setCurrentCurrency: (currency: Currency) => void;
  t: (typeof translations)[Language];
  allTranslations: typeof translations;
}

export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      currentLang: 'es',
      setCurrentLang: (lang) => set({ currentLang: lang }),
      currentCurrency: 'ARS',
      setCurrentCurrency: (currency) => set({ currentCurrency: currency }),
      t: translations['es'],
      allTranslations: translations,
    }),
    {
      name: 'byebut-i18n',
      partialize: (state) => ({
        currentLang: state.currentLang,
        currentCurrency: state.currentCurrency,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Update t based on currentLang after rehydration
          state.t = translations[state.currentLang];
        }
      },
    }
  )
);

// Helper to get translations for a specific language
export function getTranslations(lang: Language) {
  return translations[lang];
}
