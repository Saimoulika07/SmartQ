import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService.js';
import { clearAccessToken, registerRefreshHandler } from '../services/apiClient.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const restoreSession = useCallback(async () => {
    try {
      const data = await authService.refresh();
      setUser(data?.user || null);
      return data?.accessToken || null;
    } catch {
      clearAccessToken();
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    registerRefreshHandler(restoreSession);
    return () => registerRefreshHandler(null);
  }, [restoreSession]);

  useEffect(() => {
    let active = true;
    restoreSession().finally(() => {
      if (active) setIsInitializing(false);
    });
    return () => {
      active = false;
    };
  }, [restoreSession]);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    setUser(data?.user || null);
    return data?.user || null;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    setUser(data?.user || null);
    return data?.user || null;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const updatedUser = await authService.updateProfile(payload);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const changePassword = useCallback(async (payload) => {
    const data = await authService.changePassword(payload);
    if (data?.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const freshUser = await authService.getMe();
      setUser(freshUser || null);
      return freshUser || null;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      login,
      register,
      logout,
      updateProfile,
      changePassword,
      restoreSession,
      refreshUser,
    }),
    [user, isInitializing, login, register, logout, updateProfile, changePassword, restoreSession, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
