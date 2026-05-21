import { create } from 'zustand';
import { AuthUser } from '../lib/auth';

interface AuthStore {
  session: AuthUser | null;
  initialized: boolean;
  setSession: (session: AuthUser | null) => void;
  setInitialized: (value: boolean) => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  session: null,
  initialized: false,
  setSession: (session) => set({ session }),
  setInitialized: (initialized) => set({ initialized }),
}));
