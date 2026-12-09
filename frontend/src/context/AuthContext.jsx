import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest, tokenStorage } from '../api/client';
import { clearPersistedAppState } from '../hooks/usePersistedState';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const loadMe = useCallback(async () => {
    if (!tokenStorage.getAccess()) {
      setUser(null);
      setInitializing(false);
      return;
    }
    try {
      const me = await apiRequest('/auth/me');
      setUser(me);
    } catch {
      tokenStorage.clear();
      setUser(null);
    } finally {
      setInitializing(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const login = useCallback(async (email, password) => {
    const tokens = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    tokenStorage.setTokens(tokens.access_token, tokens.refresh_token);
    const me = await apiRequest('/auth/me');
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefresh();
    try {
      if (refresh) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: { refresh_token: refresh },
          auth: false,
        });
      }
    } catch {
      // Ignore network errors during logout
    } finally {
      tokenStorage.clear();
      clearPersistedAppState();
      setUser(null);
    }
  }, []);

  const permissionsSet = useMemo(
    () => new Set(user?.permissions || []),
    [user?.permissions]
  );

  const hasPermission = useCallback(
    (code) => permissionsSet.has(code) || permissionsSet.has('*'),
    [permissionsSet]
  );

  const value = useMemo(
    () => ({
      user,
      initializing,
      isAuthenticated: Boolean(user),
      login,
      logout,
      refreshMe: loadMe,
      hasPermission,
    }),
    [user, initializing, login, logout, loadMe, hasPermission]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
