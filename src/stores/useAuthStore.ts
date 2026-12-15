import { create } from 'zustand';
import { UserRole } from '../enums';
import { IUserProfile } from '../interfaces';
import { authService } from '../services';

interface IAuthState {
  user: IUserProfile | null;
  authChecking: boolean;
  hasUsers: boolean | null;
  firebaseReady: boolean;
  initAuth: () => () => void;
  login: (username: string, password: string) => Promise<void>;
  bootstrapAdmin: (name: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  canEdit: () => boolean;
  isAdmin: () => boolean;
}

export const useAuthStore = create<IAuthState>((set, get) => ({
  user: null,
  authChecking: true,
  hasUsers: null,
  firebaseReady: authService.isConfigured(),

  initAuth: () => {
    const ready = authService.isConfigured();
    set({ firebaseReady: ready });

    if (!ready) {
      set({ user: null, authChecking: false, hasUsers: false });
      return () => {};
    }

    authService
      .hasAnyUsers()
      .then((exists) => set({ hasUsers: exists }))
      .catch(() => set({ hasUsers: true }));

    const unsubscribe = authService.subscribeAuth((profile) => {
      set({ user: profile, authChecking: false });
    });

    return unsubscribe;
  },

  login: async (username, password) => {
    const profile = await authService.login(username, password);
    set({ user: profile, hasUsers: true });
  },

  bootstrapAdmin: async (name, username, password) => {
    const profile = await authService.bootstrapFirstAdmin(name, username, password);
    set({ user: profile, hasUsers: true });
  },

  logout: async () => {
    await authService.logout();
    set({ user: null });
  },

  changePassword: async (currentPassword, newPassword) => {
    await authService.changeOwnPassword(currentPassword, newPassword);
  },

  canEdit: () => {
    const role = get().user?.role;
    return role === UserRole.ADMIN || role === UserRole.GESTOR;
  },

  isAdmin: () => get().user?.role === UserRole.ADMIN,
}));
