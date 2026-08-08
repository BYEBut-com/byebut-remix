import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { Routes, Route } from 'react-router-dom';
import { RequireAuth } from '../RequireAuth';

// ============================================================================
// Core Components (Verified to exist)
// ============================================================================
const FamilyDashboard = lazy(() => import('../FamilyDashboard'));
const AuthenticationSystem = lazy(() => import('../AuthenticationSystem'));
const PrivacyCenter = lazy(() => import('../PrivacyCenter'));
const AuthCallback = lazy(() => import('../AuthCallback'));

// ============================================================================
// Page Components (src/components/pages/)
// ============================================================================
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

// ============================================================================
// TODO: Missing Components (need to be created or imported correctly)
// ============================================================================
// - ChildAgent (referenced but not found)
// - CorporateLanding (referenced but not found)
// - CorporateDashboard (referenced but not found)
// - CorporateThankYou (referenced but not found)
// - DualSegmentLanding (referenced but not found)
// - SwarmControlPanel (referenced but not found)
// - LegalDocumentViewer (referenced but not found)
// - SchoolLanding, SchoolSetupWizard, SchoolAdminDashboard, etc. (referenced but not found)

interface AppRouterProps {
  currentView: string;
  onboardingData?: any;
  corporateFormData?: any;
  customChallenge?: any;
  userType?: 'family' | 'corporate' | null;
  setCurrentView?: (view: string) => void;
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

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        {/* ====================================================================
            HOME & LANDING - Redirect to Next.js landing
            ==================================================================== */}
        <Route 
          path="/" 
          element={
            <div className="min-h-screen flex items-center justify-center bg-slate-950">
              <div className="text-center">
                <p className="text-white mb-4">Redirigiendo a la landing principal...</p>
                <a 
                  href="http://localhost:3000" 
                  className="text-emerald-400 hover:text-emerald-300 underline"
                >
                  Ir a ByeBut Landing
                </a>
              </div>
            </div>
          } 
        />
        
        {/* ====================================================================
            AUTHENTICATION
            ==================================================================== */}
        <Route 
          path="/auth" 
          element={<AuthenticationSystem onAuthSuccess={() => setCurrentView?.('dashboard')} currentLang={currentLang as 'es' | 'en' | 'pt'} />} 
        />
        <Route 
          path="/auth/callback" 
          element={<AuthCallback onSuccess={() => setCurrentView?.('dashboard')} />} 
        />
        
        {/* ====================================================================
            FAMILY DASHBOARD & PRIVACY
            ==================================================================== */}
        <Route 
          path="/dashboard" 
          element={
            <RequireAuth 
              fallback={
                <div className="min-h-screen flex items-center justify-center bg-slate-950">
                  <div className="text-center">
                    <p className="text-white mb-4">Redirigiendo a la landing principal...</p>
                    <a 
                      href="http://localhost:3000" 
                      className="text-emerald-400 hover:text-emerald-300 underline"
                    >
                      Ir a ByeBut Landing
                    </a>
                  </div>
                </div>
              }
            >
              <FamilyDashboard />
            </RequireAuth>
          } 
        />
        <Route 
          path="/privacy-center" 
          element={
            <RequireAuth 
              fallback={
                <div className="min-h-screen flex items-center justify-center bg-slate-950">
                  <div className="text-center">
                    <p className="text-white mb-4">Redirigiendo a la landing principal...</p>
                    <a 
                      href="http://localhost:3000" 
                      className="text-emerald-400 hover:text-emerald-300 underline"
                    >
                      Ir a ByeBut Landing
                    </a>
                  </div>
                </div>
              }
            >
              <PrivacyCenter />
            </RequireAuth>
          } 
        />
        
        {/* ====================================================================
            LEGAL & COMPLIANCE DOCUMENTS
            ==================================================================== */}
        {/* TODO: Replace with a proper LegalDocumentViewer component when available */}
        <Route 
          path="/privacy" 
          element={<About currentLang={currentLang as 'es' | 'en' | 'pt'} />} 
        />
        <Route 
          path="/terms" 
          element={<About currentLang={currentLang as 'es' | 'en' | 'pt'} />} 
        />
        <Route 
          path="/cookies" 
          element={<About currentLang={currentLang as 'es' | 'en' | 'pt'} />} 
        />
        <Route 
          path="/gdpr" 
          element={<About currentLang={currentLang as 'es' | 'en' | 'pt'} />} 
        />
        
        {/* ====================================================================
            PUBLIC PAGES
            ==================================================================== */}
        <Route path="/about" element={<About currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/features" element={<Features currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/pricing" element={<Pricing currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/download" element={<Download currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/docs" element={<Docs currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/blog" element={<Blog currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/help" element={<Help currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/contact" element={<Contact currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/careers" element={<Careers currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/community" element={<Community currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        <Route path="/status" element={<Status currentLang={currentLang as 'es' | 'en' | 'pt'} />} />
        
        {/* ====================================================================
            FALLBACK FOR UNDEFINED ROUTES
            ==================================================================== */}
        <Route 
          path="*" 
          element={
            <div className="min-h-screen flex items-center justify-center bg-slate-950">
              <div className="text-center">
                <p className="text-white mb-4">Redirigiendo a la landing principal...</p>
                <a 
                  href="http://localhost:3000" 
                  className="text-emerald-400 hover:text-emerald-300 underline"
                >
                  Ir a ByeBut Landing
                </a>
              </div>
            </div>
          } 
        />
      </Routes>
    </Suspense>
  );
}
