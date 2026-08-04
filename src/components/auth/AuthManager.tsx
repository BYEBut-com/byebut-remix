import { useState } from 'react';
import AuthModal from '../AuthModal';
import type { PendingAuthData } from '../AuthModal';

interface AuthManagerProps {
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<any>;
  logout: () => Promise<any>;
  actionState: { loading: boolean; error: string | null; success: boolean };
}

export default function AuthManager({
  isAuthenticated,
  login,
  logout,
  actionState,
}: AuthManagerProps) {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalVariant, setAuthModalVariant] = useState<'family' | 'corporate'>('family');

  const handleAuthClick = () => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
    }
  };

  const handleAuthModalClose = () => {
    setShowAuthModal(false);
  };

  const handleAuthSuccess = (data: PendingAuthData) => {
    setShowAuthModal(false);
    // Additional handling if needed
  };

  return (
    <>
      <AuthModal
        isOpen={showAuthModal}
        onClose={handleAuthModalClose}
        onSuccess={handleAuthSuccess}
        variant={authModalVariant}
        onVariantChange={setAuthModalVariant}
      />
    </>
  );
}