import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../constants/api';

interface User {
  id: string;
  email: string;
  name?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  hasSeenOnboarding: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(false);

  // Check stored token on app start
  useEffect(() => {
    (async () => {
      try {
        const [storedToken, storedUser, onboarding] = await Promise.all([
          AsyncStorage.getItem('auth_token'),
          AsyncStorage.getItem('auth_user'),
          AsyncStorage.getItem('onboarding_done'),
        ]);

        if (onboarding === 'true') {
          setHasSeenOnboarding(true);
        }

        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(JSON.parse(storedUser));
        }
      } catch (e) {
        console.error('Auth restore error:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const parseJsonOrThrow = async (res: Response, context: string) => {
    const text = await res.text();
    if (text.trimStart().startsWith('<')) {
      if (res.status === 404) {
        throw new Error(
          'Эндпоинт не найден (404). Запустите бэкенд из папки «Gambling Addiction Hack», а не из другой папки.'
        );
      }
      throw new Error(
        'Сервер вернул HTML вместо данных. Запустите бэкенд в корне проекта: npm run dev'
      );
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`${context}: неверный ответ сервера`);
    }
  };

  const login = useCallback(async (email: string, password: string) => {
    const payload = {
      email: (email ?? '').trim(),
      password: password ?? '',
    };
    let loginRes: Response;
    try {
      loginRes = await fetch(`${API_BASE_URL}/api/mobile/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (e) {
      throw new Error(
        'Не удалось подключиться к серверу. Запустите бэкенд (npm run dev в корне проекта) и проверьте, что эмулятор использует адрес 10.0.2.2:3000'
      );
    }

    const data = await parseJsonOrThrow(loginRes, 'Логин');

    if (!loginRes.ok) {
      throw new Error((data && data.error) || 'Ошибка входа');
    }

    setToken(data.token);
    setUser(data.user);

    await AsyncStorage.setItem('auth_token', data.token);
    await AsyncStorage.setItem('auth_user', JSON.stringify(data.user));
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const payload = {
      email: (email ?? '').trim(),
      password: password ?? '',
    };
    let res: Response;
    try {
      res = await fetch(`${API_BASE_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (e) {
      throw new Error(
        'Не удалось подключиться к серверу. Запустите бэкенд (npm run dev в корне проекта).'
      );
    }

    const data = await parseJsonOrThrow(res, 'Регистрация');

    if (!res.ok) {
      throw new Error((data && data.error) || 'Ошибка регистрации');
    }

    // Auto-login after registration
    await login(email, password);
  }, [login]);

  const logout = useCallback(async () => {
    setToken(null);
    setUser(null);
    await AsyncStorage.multiRemove(['auth_token', 'auth_user']);
  }, []);

  const completeOnboarding = useCallback(async () => {
    setHasSeenOnboarding(true);
    await AsyncStorage.setItem('onboarding_done', 'true');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        hasSeenOnboarding,
        login,
        register,
        logout,
        completeOnboarding,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
