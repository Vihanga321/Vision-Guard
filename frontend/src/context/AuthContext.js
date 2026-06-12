import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import {
  clearSession,
  getStoredUser,
  getToken,
  migrateLegacySession,
  storeSession
} from '../services/session';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      migrateLegacySession();
      const token = getToken();

      if (!token) {
        setLoading(false);
        return;
      }

      setUser(getStoredUser());
      try {
        const { data } = await api.get('/auth/me');
        storeSession(token, data.user);
        setUser(data.user);
      } catch {
        clearSession();
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    storeSession(data.token, data.user);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Local session removal still completes if the server is unavailable.
    }
    clearSession();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
