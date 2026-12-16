import { create } from "zustand";
import { api, getToken, setToken } from "../services/api";
import type { LoginResponse, User } from "../types";

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
  logout: () => void;
  hydrate: () => Promise<void>;
}

const USER_KEY = "compass.user";

function storedUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export const useAuth = create<AuthState>((set) => ({
  user: storedUser(),
  token: getToken(),
  loading: false,

  login: async (email, password) => {
    const result = await api.post<LoginResponse>("/auth/login", { email, password });
    setToken(result.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    set({ user: result.user, token: result.access_token });
    return result.user;
  },

  register: async (payload) => {
    const result = await api.post<LoginResponse>("/auth/register", payload);
    setToken(result.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    set({ user: result.user, token: result.access_token });
    return result.user;
  },

  logout: () => {
    setToken(null);
    localStorage.removeItem(USER_KEY);
    set({ user: null, token: null });
  },

  hydrate: async () => {
    if (!getToken()) {
      set({ user: null, token: null });
      return;
    }
    set({ loading: true });
    try {
      const user = await api.get<User>("/auth/me");
      localStorage.setItem(USER_KEY, JSON.stringify(user));
      set({ user, token: getToken() });
    } catch {
      set({ user: null, token: null });
    } finally {
      set({ loading: false });
    }
  },
}));
