import apiClient from './client';

interface SignupPayload {
  email: string;
  password: string;
  name: string;
}

interface LoginPayload {
  email: string;
  password: string;
}

interface AuthResponse {
  user_id: string;
  email: string;
  jwt_token: string;
  expires_in: number;
}

export const authApi = {
  signup: async (payload: SignupPayload): Promise<AuthResponse> => {
    const response = await apiClient.post('/api/v1/auth/signup', payload);
    return response.data;
  },

  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const response = await apiClient.post('/api/v1/auth/login', payload);
    return response.data;
  },

  logout: () => {
    localStorage.removeItem('user_jwt');
    localStorage.removeItem('user_id');
    localStorage.removeItem('user_email');
  },

  refreshToken: async (refreshToken: string): Promise<AuthResponse> => {
    const response = await apiClient.post('/api/v1/auth/refresh', {
      refresh_token: refreshToken,
    });
    return response.data;
  },
};
