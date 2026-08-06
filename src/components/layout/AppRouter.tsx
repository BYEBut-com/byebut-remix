import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { paymentsApi } from '../../lib/api';
import { RequireAuth } from '../RequireAuth';
import { isFeatureEnabled } from '../../lib/featureFlags';

// Lazy loaded components
const DualSegmentLanding = lazy(() => import('../DualSegmentLanding'));
const CorporateLanding = lazy(() => import('../CorporateLanding'));
const FamilyDashboard = lazy(() => import('../FamilyDashboard'));
const CorporateDashboard = lazy(() => import('../CorporateDashboard'));
const CorporateThankYou = lazy(() => import('../CorporateThankYou'));
const EnterpriseSegmentDashboard = lazy(() => import('../EnterpriseSegmentDashboard'));
const AuthenticationSystem = lazy(() => import('../AuthenticationSystem'));
const SwarmControlPanel = lazy(() => import('../SwarmControlPanel'));
const ChildAgent = lazy(() => import('../../pages/ChildAgent'));
const LegalDocumentViewer = lazy(() => import('../LegalDocumentViewer'));
const PrivacyCenter = lazy(() => import('../PrivacyCenter'));
const SchoolLanding = lazy(() => import('../SchoolLanding'));
const SchoolSetupWizard = lazy(() => import('../school/SchoolSetupWizard'));
const SchoolAdminDashboard = lazy(() => import('../school/SchoolAdminDashboard'));
const SchoolClassroomPanel = lazy(() => import('../school/SchoolClassroomPanel'));
const SchoolStudentAgent = lazy(() => import('../../pages/SchoolStudentAgent'));
const AuthCallback = lazy(() => import('../AuthCallback'));

// Lazy loaded page components
const About = lazy(() => import('../pages/About'));
const Blog = lazy(() => import('../pages/Blog'));
const Careers = lazy(() => import('../pages/Careers'));
const Contact = lazy(() => import('../pages/Contact'));
const Docs = lazy(() => import('../pages/Docs'));
const Help = lazy(() => import('../pages/Help'));
const Community = lazy(() => import('../pages/Community'));
const Status = lazy(() => import('../pages/Status'));
const Features = lazy(() => import('../pages/Features'));
const Pricing = lazy(() => import('../pages/Pricing'));
const Download = lazy(() => import('../pages/Download'));

interface AppRouterProps {
  currentView: string;
  onboardingData: any;
  corporateFormData: any;
  customChallenge: any;
  userType: 'family' | 'corporate' | null;
  setCurrentView: (view: string) => void;
  currentLang: string;
  setCorporateFormData?: (data: any) => void;
}

// Loading fallback component
function LoadingFallback() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto mb-4" />
        <p className="text-gray-600">Loading...</p>
      </div>
    </div>
  );
}

export default function AppRouter({
  currentView,
  onboardingData,
  corporateFormData,
  customChallenge,
  userType,
  setCurrentView,
  currentLang,
  setCorporateFormData,
}: AppRouterProps) {
  
  const handleSubscribeFamily = async (plan: string) => {
    try {
      const response = await paymentsApi.createSubscriptionPlan({
        reason: 'family_subscription',
        payerEmail: 'family@example.com',
        seats: 1,
        amountPerSeat: 9.99,
        totalAmount: 9.99,
        currency: 'ARS',
        billingCycle: 'monthly',
        clientName: 'Family User',
        segment: 'family',
      });
      
      if (response?.data?.success && response?.data?.plan?.initPointUrl) {
        window.location.href = response.data.plan.initPointUrl;
      } else {
        setCurrentView('corporate-thank-you');
      }
    } catch (error) {
      console.error('Failed to create family subscription:', error);
      setCurrentView('corporate-thank-you');
    }
  };

  const handleSubscribeCorporate = async (plan: string) => {
    try {
      const response = await paymentsApi.createSubscriptionPlan({
        reason: 'corporate_subscription',
        payerEmail: corporateFormData?.email || 'corporate@example.com',
        seats: 10,
        amountPerSeat: 15.99,
        totalAmount: 159.90,
        currency: 'ARS',
        billingCycle: 'monthly',
        clientName: corporateFormData?.name || 'Corporate User',
        segment: 'enterprise',
      });
      
      if (response?.data?.success && response?.data?.plan?.initPointUrl) {
        window.location.href = response.data.plan.initPointUrl;
      } else {
        setCurrentView('corporate-thank-you');
      }
    } catch (error) {
      console.error('Failed to create corporate subscription:', error);
      setCurrentView('corporate-thank-you');
    }
  };

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        {/* Default / dual landing */}
        <Route 
          path="/" 
          element={
            <DualSegmentLanding
              onTryFamily={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
              onTryCorporate={() => setCurrentView('corporate-dashboard')}
              onSubscribeFamily={handleSubscribeFamily}
              onSubscribeCorporate={handleSubscribeCorporate}
              currentLang={currentLang as 'es' | 'en' | 'pt'}
              onTryDemo={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
            />
          } 
        />
        <Route 
          path="/dashboard" 
          element={
            <RequireAuth 
              fallback={
                <DualSegmentLanding
                  onTryFamily={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
                  onTryCorporate={() => setCurrentView('corporate-dashboard')}
                  onSubscribeFamily={handleSubscribeFamily}
                  onSubscribeCorporate={handleSubscribeCorporate}
                  currentLang={currentLang as 'es' | 'en' | 'pt'}
                />
              }
            >
              <FamilyDashboard />
            </RequireAuth>
          } 
        />
        
        {/* Corporate routes */}
        <Route path="/corporate" element={<CorporateLanding currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/enterprise" element={<CorporateLanding currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route 
          path="/corporate-dashboard" 
          element={
            <RequireAuth fallback={<CorporateLanding />}>
              <CorporateDashboard />
            </RequireAuth>
          } 
        />
        <Route path="/corporate-thank-you" element={<CorporateThankYou formData={corporateFormData} currentLang={currentLang as 'es' | 'en' | 'pt'} onBackToHome={() => setCurrentView('dual-landing')} />} />
        
        {/* Authentication */}
        <Route 
          path="/auth" 
          element={<AuthenticationSystem onAuthSuccess={() => setCurrentView('dual-landing')} currentLang={currentLang as 'es' | 'en' | 'pt'} />} 
        />
        
        {/* Auth Callback - OAuth redirect handler */}
        <Route 
          path="/auth/callback" 
          element={<AuthCallback onSuccess={() => setCurrentView('dashboard')} />} 
        />
        
        {/* Admin/Developer tools - PROTECTED */}
        <Route 
          path="/swarm" 
          element={
            <RequireAuth 
              fallback={
                <DualSegmentLanding
                  onTryFamily={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
                  onTryCorporate={() => setCurrentView('corporate-dashboard')}
                  onSubscribeFamily={handleSubscribeFamily}
                  onSubscribeCorporate={handleSubscribeCorporate}
                  currentLang={currentLang as 'es' | 'en' | 'pt'}
                  onTryDemo={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
                />
              }
            >
              <SwarmControlPanel />
            </RequireAuth>
          } 
        />
        <Route 
          path="/child-agent" 
          element={
            <RequireAuth 
              fallback={
                <DualSegmentLanding
                  onTryFamily={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
                  onTryCorporate={() => setCurrentView('corporate-dashboard')}
                  onSubscribeFamily={handleSubscribeFamily}
                  onSubscribeCorporate={handleSubscribeCorporate}
                  currentLang={currentLang as 'es' | 'en' | 'pt'}
                  onTryDemo={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
                />
              }
            >
              <ChildAgent deviceId="default" />
            </RequireAuth>
          } 
        />
        
        {/* Legal and compliance */}
        <Route 
          path="/privacy" 
          element={<LegalDocumentViewer documentPath="/legal/POLITICA_DE_PRIVACIDAD.md" title="Política de Privacidad" />} 
        />
        <Route 
          path="/terms" 
          element={<LegalDocumentViewer documentPath="/legal/TERMINOS_Y_CONDICIONES_MENORES.md" title="Términos y Condiciones" />} 
        />
        <Route 
          path="/cookies" 
          element={<LegalDocumentViewer documentPath="/legal/COOKIES_POLICY.md" title="Política de Cookies" />} 
        />
        <Route 
          path="/gdpr" 
          element={<LegalDocumentViewer documentPath="/legal/GDPR_INFO.md" title="Información GDPR" />} 
        />
        <Route 
          path="/ropa" 
          element={<LegalDocumentViewer documentPath="/docs/RoPA.md" title="Registro de Actividades de Procesamiento" />} 
        />
        <Route 
          path="/dpia" 
          element={<LegalDocumentViewer documentPath="/docs/DPIA.md" title="Evaluación de Impacto de Protección de Datos" />} 
        />
        <Route 
          path="/dpa" 
          element={<LegalDocumentViewer documentPath="/docs/DPA_SUBPROCESSORS.md" title="Acuerdos de Procesamiento de Datos" />} 
        />
        <Route 
          path="/breach" 
          element={<LegalDocumentViewer documentPath="/docs/BREACH_NOTIFICATION_PROCEDURE.md" title="Procedimiento de Notificación de Violaciones" />} 
        />
        <Route 
          path="/transfers" 
          element={<LegalDocumentViewer documentPath="/docs/INTERNATIONAL_TRANSFERS_MAP.md" title="Mapa de Transferencias Internacionales" />} 
        />
        <Route 
          path="/retention" 
          element={<LegalDocumentViewer documentPath="/docs/DATA_RETENTION_POLICY.md" title="Política de Retención de Datos" />} 
        />
        <Route 
          path="/faq" 
          element={<LegalDocumentViewer documentPath="/docs/FAQ_PRIVACIDAD_FAMILIAS.md" title="FAQ Privacidad para Familias" />} 
        />
        <Route 
          path="/consent-guide" 
          element={<LegalDocumentViewer documentPath="/docs/GUIA_CONSENTIMIENTO_PARENTAL.md" title="Guía de Consentimiento Parental" />} 
        />
        
        {/* Privacy and data center */}
        <Route path="/privacy-center" element={<PrivacyCenter />} />
        
        {/* Schools */}
        <Route 
          path="/schools" 
          element={
            <SchoolLanding
              currentLang={(currentLang as 'es' | 'en' | 'pt') || 'es'}
              onRequestDemo={(formData) => {
                if (setCorporateFormData) {
                  setCorporateFormData({
                    name: formData.name,
                    email: formData.email,
                    company: formData.institutionName,
                    role: formData.role,
                  });
                }
                setCurrentView('corporate-thank-you');
              }}
            />
          } 
        />
        
        {/* School setup and dashboards - PROTECTED */}
        <Route 
          path="/school-setup" 
          element={
            <RequireAuth fallback={<SchoolLanding currentLang={(currentLang as 'es' | 'en' | 'pt') || 'es'} onRequestDemo={() => {}} />}>
              <SchoolSetupWizard />
            </RequireAuth>
          } 
        />
        <Route 
          path="/school-dashboard" 
          element={
            <RequireAuth fallback={<SchoolLanding currentLang={(currentLang as 'es' | 'en' | 'pt') || 'es'} onRequestDemo={() => {}} />}>
              <SchoolAdminDashboard />
            </RequireAuth>
          } 
        />
        <Route 
          path="/classroom/:classroomId" 
          element={
            <RequireAuth fallback={<SchoolLanding currentLang={(currentLang as 'es' | 'en' | 'pt') || 'es'} onRequestDemo={() => {}} />}>
              <SchoolClassroomPanel />
            </RequireAuth>
          } 
        />
        <Route 
          path="/school-agent/:deviceId" 
          element={
            <RequireAuth fallback={<SchoolLanding currentLang={(currentLang as 'es' | 'en' | 'pt') || 'es'} onRequestDemo={() => {}} />}>
              <SchoolStudentAgent />
            </RequireAuth>
          } 
        />

        {/* General Pages */}
        <Route path="/about" element={<About currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/blog" element={<Blog currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/careers" element={<Careers currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/contact" element={<Contact currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/docs" element={<Docs currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/help" element={<Help currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/community" element={<Community currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/status" element={<Status currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/features" element={<Features currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/pricing" element={<Pricing currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/download" element={<Download currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        
        {/* Fallback for all other routes */}
        <Route 
          path="*" 
          element={
            <DualSegmentLanding
              onTryFamily={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
              onTryCorporate={() => setCurrentView('corporate-dashboard')}
              onSubscribeFamily={handleSubscribeFamily}
              onSubscribeCorporate={handleSubscribeCorporate}
              currentLang={currentLang as 'es' | 'en' | 'pt'}
              onTryDemo={() => { window.scrollTo(0, 0); setCurrentView('auth'); }}
            />
          } 
        />
      </Routes>
    </Suspense>
  );
}
