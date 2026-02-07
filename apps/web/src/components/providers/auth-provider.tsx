'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { api } from '@/lib/api';
import type { UserResponse } from '@mailer-lite/shared';

interface AuthContextType {
  user: UserResponse | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const response = await api.get<{ user: UserResponse }>('/auth/me');
      if (response.success && response.data) {
        setUser(response.data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const token = api.getAccessToken();
    if (token) {
      refreshUser().finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const response = await api.post<{
      user: UserResponse;
      accessToken: string;
      expiresIn: number;
    }>('/auth/login', { email, password });

    if (response.success && response.data) {
      api.setAccessToken(response.data.accessToken);
      setUser(response.data.user);
      return { success: true };
    }

    return {
      success: false,
      error: response.error?.message || 'Login failed',
    };
  };

  const register = async (email: string, password: string) => {
    const response = await api.post<{
      user: UserResponse;
      accessToken: string;
      expiresIn: number;
    }>('/auth/register', { email, password });

    if (response.success && response.data) {
      api.setAccessToken(response.data.accessToken);
      setUser(response.data.user);
      return { success: true };
    }

    return {
      success: false,
      error: response.error?.message || 'Registration failed',
    };
  };

  const logout = async () => {
    await api.post('/auth/logout');
    api.setAccessToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
