import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Compass, Building2, GraduationCap, LogIn, LogOut, Menu, X } from 'lucide-react';
import Logo from '../brand/Logo';
import { Currency, Language, translations } from '../../data/i18n';

interface AppNavigationProps {
  currentLang: Language;
  setCurrentLang: (lang: Language) => void;
  isAuthenticated: boolean;
  userType: 'family' | 'corporate' | null;
  onLogout: () => void;
  currentView: string;
  setCurrentView: (view: string) => void;
  onLoginClick?: () => void;
}

export default function AppNavigation({
  currentLang,
  setCurrentLang,
  isAuthenticated,
  userType,
  onLogout,
  currentView,
  setCurrentView,
  onLoginClick,
}: AppNavigationProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const navT = translations[currentLang].nav;

  const handleViewChange = (view: string) => {
    setCurrentView(view);
    setMobileMenuOpen(false);
  };

  const handleLogout = async () => {
    await onLogout();
    setMobileMenuOpen(false);
  };

  return (
    <nav className="bg-white/70 backdrop-blur-xl shadow-sm border-b border-gray-100/50 sticky top-0 z-50">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          {/* Logo and main navigation */}
          <div className="flex items-center">
            <Logo className="h-9 w-auto cursor-pointer" onClick={() => handleViewChange('dual-landing')} />
            
            <div className="hidden md:flex ml-12 space-x-1">
              <button
                onClick={() => handleViewChange('dual-landing')}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  currentView === 'dual-landing' 
                    ? 'text-teal-600 bg-teal-50/80 shadow-sm' 
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                }`}
              >
                <Compass className="h-4 w-4" />
                <span>{navT.explore}</span>
              </button>

              <button
                onClick={() => handleViewChange('simulator')}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  currentView === 'simulator' 
                    ? 'text-blue-600 bg-blue-50/80 shadow-sm' 
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>{navT.simulator}</span>
              </button>

              <button
                onClick={() => handleViewChange('enterprise')}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  currentView === 'enterprise' 
                    ? 'text-purple-600 bg-purple-50/80 shadow-sm' 
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                }`}
              >
                <Building2 className="h-4 w-4" />
                <span>{navT.enterprise}</span>
              </button>

              <button
                onClick={() => handleViewChange('schools')}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  currentView === 'schools'
                    ? 'text-emerald-600 bg-emerald-50/80 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                }`}
              >
                <GraduationCap className="h-4 w-4" />
                <span>{navT.schools}</span>
              </button>

              {isAuthenticated && userType === 'family' && (
                <button
                  onClick={() => handleViewChange('dashboard')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    currentView === 'dashboard' 
                      ? 'text-teal-600 bg-teal-50/80 shadow-sm' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                  }`}
                >
                  <span>{navT.dashboard}</span>
                </button>
              )}

              {isAuthenticated && userType === 'corporate' && (
                <button
                  onClick={() => handleViewChange('corporate-dashboard')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    currentView === 'corporate-dashboard' 
                      ? 'text-purple-600 bg-purple-50/80 shadow-sm' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                  }`}
                >
                  <Building2 className="h-4 w-4" />
                  <span>{navT.corporateDashboard}</span>
                </button>
              )}
            </div>
          </div>

          {/* Right side actions */}
          <div className="hidden md:flex items-center space-x-3">
            {/* Language selector - Premium dropdown style */}
            <div className="relative">
              <select
                value={currentLang}
                onChange={(e) => setCurrentLang(e.target.value as Language)}
                className="appearance-none bg-gray-50/80 border border-gray-200 text-gray-700 text-sm rounded-lg px-4 py-2 pr-8 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all cursor-pointer hover:bg-gray-100/80"
              >
                <option value="es">ES</option>
                <option value="en">EN</option>
                <option value="pt">PT</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>

            {/* Auth buttons - Premium gradient style */}
            {isAuthenticated ? (
              <button
                onClick={handleLogout}
                className="flex items-center space-x-2 px-5 py-2.5 rounded-lg text-sm font-medium text-gray-700 bg-gray-50/80 border border-gray-200 hover:bg-gray-100/80 hover:shadow-sm transition-all duration-200"
              >
                <LogOut className="h-4 w-4" />
                <span>{navT.logout || 'Cerrar sesión'}</span>
              </button>
            ) : (
              <button
                onClick={onLoginClick}
                className="flex items-center space-x-2 px-5 py-2.5 rounded-lg text-sm font-medium text-white bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 shadow-sm hover:shadow-md transition-all duration-200"
              >
                <LogIn className="h-4 w-4" />
                <span>{navT.login || 'Iniciar sesión'}</span>
              </button>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100/80 transition-all duration-200"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-gray-100/50 bg-white/95 backdrop-blur-xl">
          <div className="px-4 pt-4 pb-6 space-y-2">
            <button
              onClick={() => handleViewChange('dual-landing')}
              className={`flex items-center space-x-3 w-full px-4 py-3 rounded-xl text-base font-medium transition-all duration-200 ${
                currentView === 'dual-landing' 
                  ? 'text-teal-600 bg-teal-50/80 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
              }`}
            >
              <Compass className="h-5 w-5" />
              <span>{navT.explore}</span>
            </button>

            <button
              onClick={() => handleViewChange('simulator')}
              className={`flex items-center space-x-3 w-full px-4 py-3 rounded-xl text-base font-medium transition-all duration-200 ${
                currentView === 'simulator' 
                  ? 'text-blue-600 bg-blue-50/80 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
              }`}
            >
              <Sparkles className="h-5 w-5" />
              <span>{navT.simulator}</span>
            </button>

            <button
              onClick={() => handleViewChange('enterprise')}
              className={`flex items-center space-x-3 w-full px-4 py-3 rounded-xl text-base font-medium transition-all duration-200 ${
                currentView === 'enterprise' 
                  ? 'text-purple-600 bg-purple-50/80 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
              }`}
            >
              <Building2 className="h-5 w-5" />
              <span>{navT.enterprise}</span>
            </button>

            <button
              onClick={() => handleViewChange('schools')}
              className={`flex items-center space-x-3 w-full px-4 py-3 rounded-xl text-base font-medium transition-all duration-200 ${
                currentView === 'schools'
                  ? 'text-emerald-600 bg-emerald-50/80 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
              }`}
            >
              <GraduationCap className="h-5 w-5" />
              <span>{navT.schools}</span>
            </button>

            {isAuthenticated && userType === 'family' && (
              <button
                onClick={() => handleViewChange('dashboard')}
                className={`flex items-center space-x-3 w-full px-4 py-3 rounded-xl text-base font-medium transition-all duration-200 ${
                  currentView === 'dashboard' 
                    ? 'text-teal-600 bg-teal-50/80 shadow-sm' 
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                }`}
              >
                <span>{navT.dashboard}</span>
              </button>
            )}

            {isAuthenticated && userType === 'corporate' && (
              <button
                onClick={() => handleViewChange('corporate-dashboard')}
                className={`flex items-center space-x-3 w-full px-4 py-3 rounded-xl text-base font-medium transition-all duration-200 ${
                  currentView === 'corporate-dashboard' 
                    ? 'text-purple-600 bg-purple-50/80 shadow-sm' 
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50/80'
                }`}
              >
                <Building2 className="h-5 w-5" />
                <span>{navT.corporateDashboard}</span>
              </button>
            )}

            <div className="border-t border-gray-100/50 pt-4 mt-4">
              <div className="px-4 mb-4">
                <select
                  value={currentLang}
                  onChange={(e) => setCurrentLang(e.target.value as Language)}
                  className="w-full appearance-none bg-gray-50/80 border border-gray-200 text-gray-700 text-sm rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all cursor-pointer"
                >
                  <option value="es">ES</option>
                  <option value="en">EN</option>
                  <option value="pt">PT</option>
                </select>
              </div>

              {isAuthenticated ? (
                <button
                  onClick={handleLogout}
                  className="flex items-center justify-center space-x-2 w-full px-4 py-3 rounded-xl text-base font-medium text-gray-700 bg-gray-50/80 border border-gray-200 hover:bg-gray-100/80 hover:shadow-sm transition-all duration-200"
                >
                  <LogOut className="h-5 w-5" />
                  <span>{navT.logout || 'Cerrar sesión'}</span>
                </button>
              ) : (
                <button
                  onClick={onLoginClick}
                  className="flex items-center justify-center space-x-2 w-full px-4 py-3 rounded-xl text-base font-medium text-white bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 shadow-sm hover:shadow-md transition-all duration-200"
                >
                  <LogIn className="h-5 w-5" />
                  <span>{navT.login || 'Iniciar sesión'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}