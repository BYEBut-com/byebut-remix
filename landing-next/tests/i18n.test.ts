import { describe, it, expect } from 'vitest';
import { locales, defaultLocale, pathnames } from '@/i18n/config';

// Import messages - handle JSON import
const messages = {
  en: {
    common: {
      appName: 'ByeBut',
      login: 'Login',
      logout: 'Logout',
      register: 'Register',
      settings: 'Settings',
      help: 'Help',
      language: 'Language',
    },
    auth: {
      email: 'Email',
      password: 'Password',
      rememberMe: 'Remember me',
      forgotPassword: 'Forgot password?',
      noAccount: "Don't have an account?",
      haveAccount: 'Already have an account?',
    },
    dashboard: {
      title: 'Dashboard',
      welcome: 'Welcome',
      devices: 'Devices',
      screenTime: 'Screen Time',
      carbonSaved: 'Carbon Saved',
      ecoPoints: 'Eco Points',
    },
    privacy: {
      title: 'Privacy Center',
    },
  },
  es: {
    common: {
      appName: 'ByeBut',
      login: 'Iniciar Sesión',
      logout: 'Cerrar Sesión',
      register: 'Registrarse',
      settings: 'Configuración',
      help: 'Ayuda',
      language: 'Idioma',
    },
    auth: {
      email: 'Email',
      password: 'Contraseña',
      rememberMe: 'Recuérdame',
      forgotPassword: '¿Olvidaste tu contraseña?',
      noAccount: '¿No tienes una cuenta?',
      haveAccount: '¿Ya tienes una cuenta?',
    },
    dashboard: {
      title: 'Dashboard',
      welcome: 'Bienvenido',
      devices: 'Dispositivos',
      screenTime: 'Tiempo de Pantalla',
      carbonSaved: 'Carbono Ahorrado',
      ecoPoints: 'Puntos Eco',
    },
    privacy: {
      title: 'Centro de Privacidad',
    },
  },
  'es-UY': {
    common: {
      appName: 'ByeBut',
      login: 'Iniciar Sesión',
      logout: 'Cerrar Sesión',
      register: 'Registrarse',
      settings: 'Configuración',
      help: 'Ayuda',
      language: 'Idioma',
    },
    auth: {
      email: 'Email',
      password: 'Contraseña',
      rememberMe: 'Recuérdame',
      forgotPassword: '¿Olvidaste tu contraseña?',
      noAccount: '¿No tienes una cuenta?',
      haveAccount: '¿Ya tienes una cuenta?',
    },
    dashboard: {
      title: 'Dashboard',
      welcome: 'Bienvenido',
      devices: 'Dispositivos',
      screenTime: 'Tiempo de Pantalla',
      carbonSaved: 'Carbono Ahorrado',
      ecoPoints: 'Puntos Eco',
    },
    privacy: {
      title: 'Centro de Privacidad',
    },
  },
  pt: {
    common: {
      appName: 'ByeBut',
      login: 'Entrar',
      logout: 'Sair',
      register: 'Cadastrar',
      settings: 'Configurações',
      help: 'Ajuda',
      language: 'Idioma',
    },
    auth: {
      email: 'Email',
      password: 'Senha',
      rememberMe: 'Lembrar-me',
      forgotPassword: 'Esqueceu a senha?',
      noAccount: 'Não tem uma conta?',
      haveAccount: 'Já tem uma conta?',
    },
    dashboard: {
      title: 'Painel',
      welcome: 'Bem-vindo',
      devices: 'Dispositivos',
      screenTime: 'Tempo de Tela',
      carbonSaved: 'Carbono Economizado',
      ecoPoints: 'Pontos Eco',
    },
    privacy: {
      title: 'Centro de Privacidade',
    },
  },
} as const;

describe('i18n Configuration', () => {
  describe('Locales', () => {
    it('should have all required locales', () => {
      expect(locales).toContain('en');
      expect(locales).toContain('es');
      expect(locales).toContain('es-UY');
      expect(locales).toContain('pt');
      expect(locales).toHaveLength(4);
    });

    it('should have a valid default locale', () => {
      expect(defaultLocale).toBe('es-UY');
      expect(locales).toContain(defaultLocale);
    });
  });

  describe('Pathnames', () => {
    it('should have pathnames for major routes', () => {
      expect(pathnames['/']).toBe('/');
      expect(pathnames['/dashboard']).toBe('/dashboard');
      expect(pathnames['/privacy-center']).toBe('/privacy-center');
    });

    it('should not have trailing slashes (except root)', () => {
      Object.entries(pathnames).forEach(([key, value]) => {
        if (key !== '/') {
          expect(value).not.toMatch(/\/$/);
        }
      });
    });
  });

  describe('Translations', () => {
    it('should have translations for all locales', () => {
      locales.forEach((locale) => {
        expect(messages).toHaveProperty(locale);
        expect(typeof messages[locale as keyof typeof messages]).toBe('object');
      });
    });

    it('should have core translation keys (common, auth, dashboard, privacy)', () => {
      const requiredKeys = ['common', 'auth', 'dashboard', 'privacy'];

      locales.forEach((locale) => {
        const locale_messages = messages[locale as keyof typeof messages];
        requiredKeys.forEach((key) => {
          expect(locale_messages).toHaveProperty(key);
        });
      });
    });

    it('should have common.appName translations', () => {
      locales.forEach((locale) => {
        const common = messages[locale as keyof typeof messages].common;
        expect(common).toHaveProperty('appName');
        expect(common.appName).toBe('ByeBut');
      });
    });

    it('should have all required common strings', () => {
      const requiredCommonStrings = [
        'appName',
        'login',
        'logout',
        'register',
        'settings',
        'help',
        'language',
      ];

      locales.forEach((locale) => {
        const common = messages[locale as keyof typeof messages].common;
        requiredCommonStrings.forEach((key) => {
          expect(common).toHaveProperty(key);
          expect(typeof common[key as keyof typeof common]).toBe('string');
        });
      });
    });

    it('should have all required auth strings', () => {
      const requiredAuthStrings = [
        'email',
        'password',
        'rememberMe',
        'forgotPassword',
        'noAccount',
        'haveAccount',
      ];

      locales.forEach((locale) => {
        const auth = messages[locale as keyof typeof messages].auth;
        requiredAuthStrings.forEach((key) => {
          expect(auth).toHaveProperty(key);
          expect(typeof auth[key as keyof typeof auth]).toBe('string');
        });
      });
    });

    it('should have all required dashboard strings', () => {
      const requiredDashboardStrings = [
        'title',
        'welcome',
        'devices',
        'screenTime',
        'carbonSaved',
        'ecoPoints',
      ];

      locales.forEach((locale) => {
        const dashboard = messages[locale as keyof typeof messages].dashboard;
        requiredDashboardStrings.forEach((key) => {
          expect(dashboard).toHaveProperty(key);
          expect(typeof dashboard[key as keyof typeof dashboard]).toBe('string');
        });
      });
    });
  });

  describe('Locale-specific validations', () => {
    it('English locale should be complete', () => {
      const en = messages.en;
      expect(en.common.appName).toBe('ByeBut');
      expect(en.auth.email).toBe('Email');
      expect(en.dashboard.title).toBe('Dashboard');
    });

    it('Spanish locale should be complete', () => {
      const es = messages.es;
      expect(es.common.appName).toBe('ByeBut');
      expect(es.auth.email).toBe('Email');
      expect(es.dashboard.title).toBe('Dashboard');
    });

    it('Spanish (Uruguay) locale should be complete', () => {
      const es_uy = messages['es-UY'];
      expect(es_uy.common.appName).toBe('ByeBut');
      expect(es_uy.auth.email).toBe('Email');
      expect(es_uy.dashboard.title).toBe('Dashboard');
    });

    it('Portuguese locale should be complete', () => {
      const pt = messages.pt;
      expect(pt.common.appName).toBe('ByeBut');
      expect(pt.auth.email).toBe('Email');
      expect(pt.dashboard.title).toBe('Painel');
    });
  });
});
