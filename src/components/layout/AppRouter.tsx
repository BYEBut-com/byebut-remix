import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { Routes, Route } from 'react-router-dom';
import { paymentsApi } from '../../lib/api';

// Lazy loaded components
const DualSegmentLanding = lazy(() => import('../DualSegmentLanding'));
const CorporateLanding = lazy(() => import('../CorporateLanding'));
const ProductSimulator = lazy(() => import('../demos/ProductSimulator'));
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
              onTryFamily={() => setCurrentView('simulator')}
              onTryCorporate={() => setCurrentView('corporate-dashboard')}
              onSubscribeFamily={handleSubscribeFamily}
              onSubscribeCorporate={handleSubscribeCorporate}
              currentLang={currentLang as 'es' | 'en' | 'pt'}
            />
          } 
        />
        
        {/* Simulator and try features */}
        <Route path="/simulator" element={<ProductSimulator />} />
        <Route path="/dashboard" element={<FamilyDashboard />} />
        
        {/* Corporate routes */}
        <Route path="/corporate" element={<CorporateLanding />} />
        <Route path="/enterprise" element={<CorporateLanding />} />
        <Route path="/corporate-dashboard" element={<CorporateDashboard />} />
        <Route path="/corporate-thank-you" element={<CorporateThankYou formData={corporateFormData} />} />
        
        {/* Authentication */}
        <Route 
          path="/auth" 
          element={<AuthenticationSystem onAuthSuccess={() => setCurrentView('dual-landing')} currentLang={currentLang} />} 
        />
        
        {/* Admin/Developer tools */}
        <Route path="/swarm" element={<SwarmControlPanel />} />
        <Route path="/child-agent" element={<ChildAgent deviceId="default" />} />
        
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
        
        {/* School setup and dashboards */}
        <Route path="/school-setup" element={<SchoolSetupWizard />} />
        <Route path="/school-dashboard" element={<SchoolAdminDashboard />} />
        <Route path="/classroom/:classroomId" element={<SchoolClassroomPanel />} />
        <Route path="/school-agent/:deviceId" element={<SchoolStudentAgent />} />
        
        {/* Fallback for all other routes */}
        <Route 
          path="*" 
          element={
            <DualSegmentLanding
              onTryFamily={() => setCurrentView('simulator')}
              onTryCorporate={() => setCurrentView('corporate-dashboard')}
              onSubscribeFamily={handleSubscribeFamily}
              onSubscribeCorporate={handleSubscribeCorporate}
              currentLang={currentLang as 'es' | 'en' | 'pt'}
            />
          } 
        />
      </Routes>
    </Suspense>
  );
}
