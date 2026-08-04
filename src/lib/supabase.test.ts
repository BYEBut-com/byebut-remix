/**
 * Supabase Library Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  supabase,
  getCurrentSession,
  getCurrentUser,
  signUpWithEmail,
  signInWithEmail,
  signOut,
  signInWithGoogle,
  resetPassword,
  updateProfile,
  initialAuthState,
} from './supabase';

// Mock Supabase client
const mockSupabaseClient = {
  auth: {
    getSession: vi.fn(),
    getUser: vi.fn(),
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    signInWithOAuth: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
  from: vi.fn(),
};

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => mockSupabaseClient),
}));

describe('Supabase Library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock environment variables
    process.env.VITE_SUPABASE_URL = 'https://test.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-anon-key';
  });

  describe('client initialization', () => {
    it('should create Supabase client with correct config', () => {
      expect(supabase).toBeDefined();
      expect(supabase.auth).toBeDefined();
    });

    it('should have initial auth state', () => {
      expect(initialAuthState).toEqual({
        session: null,
        user: null,
        loading: true,
      });
    });
  });

  describe('getCurrentSession', () => {
    it('should get current session successfully', async () => {
      const mockSession = {
        user: { id: '123', email: 'test@example.com' },
        access_token: 'token',
      };
      
      mockSupabaseClient.auth.getSession.mockResolvedValue({
        data: { session: mockSession },
        error: null,
      });

      const session = await getCurrentSession();

      expect(session).toEqual(mockSession);
      expect(mockSupabaseClient.auth.getSession).toHaveBeenCalled();
    });

    it('should return null when no session', async () => {
      mockSupabaseClient.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: null,
      });

      const session = await getCurrentSession();

      expect(session).toBe(null);
    });

    it('should handle errors', async () => {
      mockSupabaseClient.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: { message: 'Error getting session' },
      });

      const session = await getCurrentSession();

      expect(session).toBe(null);
    });
  });

  describe('getCurrentUser', () => {
    it('should get current user successfully', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
        user_metadata: { full_name: 'Test User' },
      };
      
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });

      const user = await getCurrentUser();

      expect(user).toEqual(mockUser);
      expect(mockSupabaseClient.auth.getUser).toHaveBeenCalled();
    });

    it('should return null when no user', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: null,
      });

      const user = await getCurrentUser();

      expect(user).toBe(null);
    });
  });

  describe('signUpWithEmail', () => {
    it('should sign up successfully', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
        user_metadata: { full_name: 'Test User' },
      };
      const mockSession = {
        user: mockUser,
        access_token: 'token',
      };
      
      mockSupabaseClient.auth.signUp.mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await signUpWithEmail('test@example.com', 'password123', 'Test User');

      expect(result.data).toEqual({ user: mockUser, session: mockSession });
      expect(result.error).toBe(null);
      expect(mockSupabaseClient.auth.signUp).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        options: {
          data: {
            full_name: 'Test User',
            user_type: 'family',
          },
          emailRedirectTo: undefined,
        },
      });
    });

    it('should handle 500 error with auto-login attempt', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
      };
      const mockSession = {
        user: mockUser,
        access_token: 'token',
      };
      
      mockSupabaseClient.auth.signUp.mockResolvedValue({
        data: null,
        error: { message: 'Internal error', status: 500 },
      });
      
      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await signUpWithEmail('test@example.com', 'password123');

      expect(result.data).toEqual({ user: mockUser, session: mockSession });
      expect(result.error).toBe(null);
    });

    it('should handle user already registered error', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
      };
      const mockSession = {
        user: mockUser,
        access_token: 'token',
      };
      
      mockSupabaseClient.auth.signUp.mockResolvedValue({
        data: null,
        error: { message: 'User already registered' },
      });
      
      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await signUpWithEmail('test@example.com', 'password123');

      expect(result.data).toEqual({ user: mockUser, session: mockSession });
      expect(result.error).toBe(null);
    });

    it('should handle generic errors', async () => {
      mockSupabaseClient.auth.signUp.mockResolvedValue({
        data: null,
        error: { message: 'Invalid email' },
      });

      const result = await signUpWithEmail('invalid-email', 'password123');

      expect(result.data).toBe(null);
      expect(result.error).toEqual({ message: 'Invalid email' });
    });

    it('should create user in profiles when no session', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
      };
      
      mockSupabaseClient.auth.signUp.mockResolvedValue({
        data: { user: mockUser, session: null },
        error: null,
      });
      
      mockSupabaseClient.from.mockReturnValue({
        insert: vi.fn().mockResolvedValue({ error: null }),
      });

      const result = await signUpWithEmail('test@example.com', 'password123', 'Test User');

      expect(result.data).toEqual({ user: mockUser, session: null });
      expect(mockSupabaseClient.from).toHaveBeenCalledWith('profiles');
    });
  });

  describe('signInWithEmail', () => {
    it('should sign in successfully', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
      };
      const mockSession = {
        user: mockUser,
        access_token: 'token',
      };
      
      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await signInWithEmail('test@example.com', 'password123');

      expect(result.data).toEqual({ user: mockUser, session: mockSession });
      expect(result.error).toBe(null);
      expect(mockSupabaseClient.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });
    });

    it('should handle sign in errors', async () => {
      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: null,
        error: { message: 'Invalid credentials' },
      });

      const result = await signInWithEmail('test@example.com', 'wrongpassword');

      expect(result.data).toBe(null);
      expect(result.error).toEqual({ message: 'Invalid credentials' });
    });
  });

  describe('signOut', () => {
    it('should sign out successfully', async () => {
      mockSupabaseClient.auth.signOut.mockResolvedValue({
        error: null,
      });

      const result = await signOut();

      expect(result.error).toBe(null);
      expect(mockSupabaseClient.auth.signOut).toHaveBeenCalled();
    });

    it('should handle sign out errors', async () => {
      mockSupabaseClient.auth.signOut.mockResolvedValue({
        error: { message: 'Sign out failed' },
      });

      const result = await signOut();

      expect(result.error).toEqual({ message: 'Sign out failed' });
    });
  });

  describe('signInWithGoogle', () => {
    it('should initiate Google sign in', async () => {
      const mockData = { url: 'https://accounts.google.com/...' };
      
      mockSupabaseClient.auth.signInWithOAuth.mockResolvedValue({
        data: mockData,
        error: null,
      });

      const result = await signInWithGoogle();

      expect(result.data).toEqual(mockData);
      expect(result.error).toBe(null);
      expect(mockSupabaseClient.auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: {
          redirectTo: 'http://localhost:3000/auth/callback',
        },
      });
    });
  });

  describe('resetPassword', () => {
    it('should send reset password email', async () => {
      mockSupabaseClient.auth.resetPasswordForEmail.mockResolvedValue({
        data: {},
        error: null,
      });

      const result = await resetPassword('test@example.com');

      expect(result.data).toEqual({});
      expect(result.error).toBe(null);
      expect(mockSupabaseClient.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        'test@example.com',
        {
          redirectTo: 'http://localhost:3000/auth/callback',
        }
      );
    });

    it('should handle reset password errors', async () => {
      mockSupabaseClient.auth.resetPasswordForEmail.mockResolvedValue({
        data: null,
        error: { message: 'Email not found' },
      });

      const result = await resetPassword('test@example.com');

      expect(result.data).toBe(null);
      expect(result.error).toEqual({ message: 'Email not found' });
    });
  });

  describe('updateProfile', () => {
    it('should update user profile', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
        user_metadata: { full_name: 'Updated Name' },
      };
      
      mockSupabaseClient.auth.updateUser.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });

      const result = await updateProfile({ display_name: 'Updated Name' });

      expect(result.data).toEqual({ user: mockUser });
      expect(result.error).toBe(null);
      expect(mockSupabaseClient.auth.updateUser).toHaveBeenCalledWith({
        data: { display_name: 'Updated Name' },
      });
    });

    it('should handle update profile errors', async () => {
      mockSupabaseClient.auth.updateUser.mockResolvedValue({
        data: null,
        error: { message: 'Update failed' },
      });

      const result = await updateProfile({ display_name: 'Updated Name' });

      expect(result.data).toBe(null);
      expect(result.error).toEqual({ message: 'Update failed' });
    });
  });
});