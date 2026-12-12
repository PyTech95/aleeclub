import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import { api, getToken, setToken } from '../api';
import { signOutFromGoogle } from '../utils/googleAuth';
import { registerForPush, unregisterPush } from '../utils/push';

export type User = {
  id: string;
  name: string;
  email: string;
  role: 'participant' | 'admin' | 'judge';
  [key: string]: any;
} | null;

type AuthContextType = {
  user: User;
  loading: boolean;

  login: (
    email: string,
    password: string
  ) => Promise<void>;

  register: (
    name: string,
    email: string,
    password: string,
    phone?: string
  ) => Promise<void>;

  logout: () => Promise<void>;

  refresh: () => Promise<void>;

  setUser: React.Dispatch<React.SetStateAction<User>>;
};

const AuthContext = createContext<AuthContextType>(
  {} as AuthContextType
);

export const AuthProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [loading, setLoading] = useState(true);

  const [user, setUser] = useState<User>(null);

  useEffect(() => {
    restoreSession();
  }, []);

  const restoreSession = async () => {
    try {
      const token = await getToken();

      if (!token) {
        setLoading(false);
        return;
      }

      const { data } = await api.get('/auth/me');

      setUser(data);
    } catch {
      await setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (
    email: string,
    password: string
  ) => {
    const { data } = await api.post('/auth/login', {
      email,
      password,
    });

    await setToken(data.token);

    setUser(data.user);
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    phone?: string
  ) => {
    const { data } = await api.post('/auth/register', {
      name,
      email,
      password,
      phone,
    });

    await setToken(data.token);

    setUser(data.user);
  };

  const logout = async () => {
    await unregisterPush();
    try {
      await signOutFromGoogle();
    } catch {}

    await setToken(null);

    setUser(null);
  };

  const refresh = async () => {
    try {
      const { data } = await api.get('/auth/me');

      setUser(data);
    } catch {
      await setToken(null);

      setUser(null);
    }
  };

  // Register this phone for push notifications once someone is signed in.
  useEffect(() => {
    if (user?.id) registerForPush();
  }, [user?.id]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refresh,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);