import { create } from 'zustand';

interface AuthState {
  user_id: string | null;
  email: string | null;
  jwt_token: string | null;
  isLoading: boolean;
  error: string | null;

  setAuth: (user: { user_id: string; email: string; jwt_token: string }) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  logout: () => void;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user_id: null,
  email: null,
  jwt_token: null,
  isLoading: false,
  error: null,

  setAuth: (user) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('user_jwt', user.jwt_token);
      localStorage.setItem('user_id', user.user_id);
      localStorage.setItem('user_email', user.email);
    }
    set({
      user_id: user.user_id,
      email: user.email,
      jwt_token: user.jwt_token,
      error: null,
    });
  },

  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('user_jwt');
      localStorage.removeItem('user_id');
      localStorage.removeItem('user_email');
    }
    set({
      user_id: null,
      email: null,
      jwt_token: null,
      error: null,
    });
  },

  isAuthenticated: () => {
    const state = get();
    return !!state.jwt_token;
  },
}));
