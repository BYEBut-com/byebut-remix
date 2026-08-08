/**
 * App Main Component
 * @ts-nocheck - TODO: Fix TypeScript errors (100+ errors in archived components)
 * Plan: Remove archived components, then re-enable type checking
 */
import { useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Currency, Language, translations } from './data/i18n';
import { AppSegmentType, OnboardingData, CorporateFormData, CustomChallenge } from './types';
import { useAuth } from './hooks/useAuth';
import { useWebSocket } from './lib/websocketClient';
import { isFeatureEnabled } from './lib/featureFlags';
import * as Sentry from '@sentry/react';
import PreviewBanner from './components/PreviewBanner';
import AppNavigation from './components/layout/AppNavigation';
import AppFooter from './components/layout/AppFooter';
import AppRouter from './components/layout/AppRouter';
import CurfewManager from './components/curfew/CurfewManager';

// Lazy-loaded components (only loaded when needed)
const InstallWizard = lazy(() => import('./components/InstallWizard'));
const AuthModal = lazy(() => import('./components/AuthModal'));
const CookieBanner = lazy(() => import('./components/CookieBanner'));
const OnboardingWizard = lazy(() => import('./components/OnboardingWizard'));

export default function App() {
  // Auth state (Supabase)
  const { session, user, loading: authLoading, isAuthenticated, login, logout, actionState } = useAuth();
  
  // UI state
  const [showInstallWizard, setShowInstallWizard] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showGuidedOnboarding, setShowGuidedOnboarding] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [onboardingData, setOnboardingData] = useState<OnboardingData | null>(null);
  const [corporateFormData, setCorporateFormData] = useState<CorporateFormData | null>(null);
  const [userType, setUserType] = useState<'family' | 'corporate' | null>(null);
  const [customChallenge, setCustomChallenge] = useState<CustomChallenge | null>(null);

  // i18n Language & Currency state with localStorage persistence
  const [currentLang, setCurrentLang] = useState<Language>(() => {
    const saved = localStorage.getItem('byebut-lang');
    return (saved as Language) || 'es';
  });
  const [currentCurrency, setCurrentCurrency] = useState<Currency>(() => {
    const saved = localStorage.getItem('byebut-currency');
    return (saved as Currency) || 'ARS';
  });

  // Persist language and currency to localStorage
  useEffect(() => {
    localStorage.setItem('byebut-lang', currentLang);
  }, [currentLang]);

  useEffect(() => {
    localStorage.setItem('byebut-currency', currentCurrency);
  }, [currentCurrency]);

  // Theme state: 'light' | 'dark'
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = localStorage.getItem('byebut_latam_theme');
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  // Apply theme to document
  useEffect(() => {
    localStorage.setItem('byebut_latam_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // WebSocket connection to Rust sidecar
  const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8080/ws';
  const wsAuthToken = session?.access_token;
  const wsEnabled = !!import.meta.env.VITE_WS_URL;
  const {
    connectionStatus: wsStatus,
    clientId: wsClientId,
    requestCurfewStatus,
    completeHabit,
    calculateXp,
    calculateCo2Savings,
    subscribeToCurfewUpdates,
    subscribeToHabitUpdates,
    subscribeToXpUpdates,
    unsubscribeFromUpdates,
  } = useWebSocket(wsUrl, wsAuthToken, wsEnabled);

  // Subscribe to habit and XP updates when authenticated
  useEffect(() => {
    if (isAuthenticated && user?.id && wsStatus === 'connected') {
      subscribeToHabitUpdates(user.id);
      subscribeToXpUpdates(user.id);

      return () => {
        unsubscribeFromUpdates('habits');
        unsubscribeFromUpdates('xp');
      };
    }
  }, [isAuthenticated, user?.id, wsStatus, subscribeToHabitUpdates, subscribeToXpUpdates, unsubscribeFromUpdates]);

  // Set user type based on user metadata after login
  useEffect(() => {
    if (isAuthenticated && user?.user_metadata?.user_type) {
      const detectedUserType = user.user_metadata.user_type as 'family' | 'corporate';
      if (detectedUserType !== userType) {
        setUserType(detectedUserType);
      }
    }
  }, [isAuthenticated, user?.user_metadata?.user_type, userType]);

  // Show guided onboarding for new users
  useEffect(() => {
    if (isAuthenticated && isFeatureEnabled('onboardingGuidedEnabled')) {
      const hasCompletedOnboarding = localStorage.getItem('byebut_onboarding_completed');
      if (!hasCompletedOnboarding && userType === 'family') {
        // Small delay to let the user settle in
        const timer = setTimeout(() => {
          setShowGuidedOnboarding(true);
        }, 1500);
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthenticated, userType]);

  const handleOnboardingComplete = () => {
    localStorage.setItem('byebut_onboarding_completed', 'true');
    setShowGuidedOnboarding(false);
  };

  const handleOnboardingSkip = () => {
    localStorage.setItem('byebut_onboarding_completed', 'true');
    setShowGuidedOnboarding(false);
  };

  // Service Worker backend URL configuration
  // DISABLED: Prevents automatic redirect from port 3000 to 3002
  // useEffect(() => {
  //   if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  //     navigator.serviceWorker.controller.postMessage({
  //       type: 'SET_BACKEND_URL',
  //       backendUrl: import.meta.env.VITE_API_URL || 'http://localhost:3002'
  //     });
  //   }
  // }, []);


  // Navigation
  const navigate = useNavigate();
  const location = useLocation();

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Redirect public landing pages to the new Next.js landing page (unified premium design)
  // DISABLED: No automatic redirect to prevent port 3000 -> 3002 redirection
  // useEffect(() => {
  //   if (!isAuthenticated && !authLoading) {
  //     const cleanPath = location.pathname.replace(/^\//, '') || 'dual-landing';
  //     const landingPaths = ['dual-landing', 'enterprise', 'schools', 'features', 'pricing', 'faq'];
  //     
  //     if (landingPaths.includes(cleanPath) || location.pathname === '/') {
  //       const landingUrl = import.meta.env.VITE_LANDING_URL || 'http://localhost:3002';
  //       
  //       let targetUrl = landingUrl;
  //       if (cleanPath === 'schools' || cleanPath === 'enterprise') {
  //         targetUrl = `${landingUrl}#solucion`;
  //       else if (cleanPath === 'features') {
  //         targetUrl = `${landingUrl}#features`;
  //       } else if (cleanPath === 'pricing') {
  //         targetUrl = `${landingUrl}#pricing`;
  //       } else if (cleanPath === 'faq') {
  //         targetUrl = `${landingUrl}#faq`;
  //       }
  //       
  //       window.location.replace(targetUrl);
  //     }
  //   }
  // }, [location.pathname, isAuthenticated, authLoading]);

  const viewFromPath = (path: string): string => {
    const cleanPath = path.replace(/^\//, '');
    switch (cleanPath) {
      case 'dual-landing': return 'dual-landing';
      case 'simulator': return 'simulator';
      case 'enterprise': return 'enterprise';
      case 'auth': return 'auth';
      case 'corporate': return 'corporate';
      case 'dashboard': return 'dashboard';
      case 'corporate-dashboard': return 'corporate-dashboard';
      case 'corporate-thank-you': return 'corporate-thank-you';
      case 'swarm': return 'swarm';
      case 'child-agent': return 'child-agent';
      case 'privacy': return 'privacy';
      case 'schools': return 'schools';
      case 'terms': return 'terms';
      case 'cookies': return 'cookies';
      case 'gdpr': return 'gdpr';
      case 'ropa': return 'ropa';
      case 'dpia': return 'dpia';
      case 'dpa': return 'dpa';
      case 'breach': return 'breach';
      case 'transfers': return 'transfers';
      case 'retention': return 'retention';
      case 'faq': return 'faq';
      case 'consent-guide': return 'consent-guide';
      case 'privacy-center': return 'privacy-center';
      case 'about': return 'about';
      case 'blog': return 'blog';
      case 'careers': return 'careers';
      case 'contact': return 'contact';
      case 'docs': return 'docs';
      case 'help': return 'help';
      case 'community': return 'community';
      case 'status': return 'status';
      case 'features': return 'features';
      case 'pricing': return 'pricing';
      case 'download': return 'download';
      default: return 'dual-landing';
    }
  };

  const currentView = viewFromPath(location.pathname);

  const setCurrentView = (view: string) => {
    const targetPath = view === 'landing' ? '/' : `/${view}`;
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const navT = translations[currentLang].nav;

  // Error testing component for Sentry
  function ErrorButton() {
    return (
      <button
        onClick={() => {
          // Send a log before throwing the error
          Sentry.logger.info('User triggered test error', {
            action: 'test_error_button_click',
          });
          // Send a test metric before throwing the error
          Sentry.metrics.count('test_counter', 1);
          throw new Error('This is your first error!');
        }}
        className="fixed bottom-4 right-4 bg-red-500 text-white px-4 py-2 rounded shadow-lg z-50 hover:bg-red-600"
      >
        Break the world
      </button>
    );
  }

  return (
    <div className={`min-h-screen ${theme === 'dark' ? 'dark bg-gray-900' : 'bg-gray-50'}`}>
      <Suspense fallback={null}>
        <CurfewManager
          wsStatus={wsStatus}
          subscribeToCurfewUpdates={subscribeToCurfewUpdates}
          unsubscribeFromUpdates={unsubscribeFromUpdates}
          userId={user?.id}
        />

        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          onSuccess={() => setShowAuthModal(false)}
          variant="family"
        />

        <CookieBanner />
        
        {/* <LegalChangeNotifier /> */}
      </Suspense>

      <AppNavigation
        currentLang={currentLang}
        setCurrentLang={setCurrentLang}
        isAuthenticated={isAuthenticated}
        userType={userType}
        onLogout={logout}
        currentView={currentView}
        setCurrentView={setCurrentView}
        onLoginClick={() => setShowAuthModal(true)}
      />

      <main className="w-full">
        <AppRouter
          currentView={currentView}
          onboardingData={onboardingData}
          corporateFormData={corporateFormData}
          customChallenge={customChallenge}
          userType={userType}
          setCurrentView={setCurrentView}
          currentLang={currentLang}
          setCorporateFormData={setCorporateFormData}
        />
      </main>

      <AppFooter currentLang={currentLang} />

      {showInstallWizard && (
        <Suspense fallback={null}>
          <InstallWizard
            onClose={() => setShowInstallWizard(false)}
            isOpen={showInstallWizard}
          />
        </Suspense>
      )}

      {showGuidedOnboarding && isFeatureEnabled('onboardingGuidedEnabled') && (
        <Suspense fallback={null}>
          <OnboardingWizard
            onComplete={handleOnboardingComplete}
            onSkip={handleOnboardingSkip}
            currentLang={currentLang}
          />
        </Suspense>
      )}
    </div>
  );
}
