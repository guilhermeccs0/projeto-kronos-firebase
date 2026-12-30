import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  setDoc,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '../config/firebase';
import { UserRole } from '../enums';
import { IUserProfile } from '../interfaces';
import { technicianService } from './technician.service';

const USERS_COL = 'users';

export function normalizeLoginToEmail(login: string): string {
  const clean = login.trim().toLowerCase();
  if (clean.includes('@')) return clean;
  return `${clean}@kronos.local`;
}

export function extractUsername(login: string): string {
  const clean = login.trim().toLowerCase();
  return clean.includes('@') ? clean.split('@')[0] : clean;
}

export function canUserChangePassword(profile?: IUserProfile | null): boolean {
  if (!profile) return false;
  if (typeof profile.canChangePassword === 'boolean') return profile.canChangePassword;
  return profile.role !== UserRole.VISUALIZADOR;
}

export const authService = {
  isConfigured(): boolean {
    return isFirebaseConfigured;
  },

  async hasAnyUsers(): Promise<boolean> {
    if (!isFirebaseConfigured) return false;
    const db = getFirebaseDb();
    const snap = await getCountFromServer(collection(db, USERS_COL));
    return snap.data().count > 0;
  },

  subscribeAuth(cb: (user: IUserProfile | null) => void): () => void {
    if (!isFirebaseConfigured) {
      cb(null);
      return () => {};
    }
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        cb(null);
        return;
      }
      try {
        const profile = await this.getUserProfile(fbUser.uid);
        if (!profile || !profile.active) {
          await signOut(auth);
          cb(null);
          return;
        }
        cb(profile);
      } catch {
        cb(null);
      }
    });
  },

  async getUserProfile(uid: string): Promise<IUserProfile | null> {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, USERS_COL, uid));
    if (!snap.exists()) return null;
    return snap.data() as IUserProfile;
  },

  async login(loginInput: string, password: string): Promise<IUserProfile> {
    const auth = getFirebaseAuth();
    const email = normalizeLoginToEmail(loginInput);

    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const profile = await this.getUserProfile(cred.user.uid);
      if (!profile) {
        await signOut(auth);
        throw new Error('Perfil de usuário não encontrado no Firestore.');
      }
      if (!profile.active) {
        await signOut(auth);
        throw new Error('Usuário desativado. Contate o administrador.');
      }
      return profile;
    } catch (err: any) {
      if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password' || err?.code === 'auth/user-not-found') {
        throw new Error('Usuário ou senha incorretos.');
      }
      throw new Error(err?.message || 'Erro ao autenticar.');
    }
  },

  /**
   * Cria o primeiro administrador do sistema (apenas quando não há usuários ainda).
   * Também garante o seed inicial da equipe Matriz.
   */
  async bootstrapFirstAdmin(name: string, username: string, password: string): Promise<IUserProfile> {
    if (password.length < 6) {
      throw new Error('A senha deve ter pelo menos 6 caracteres.');
    }
    const auth = getFirebaseAuth();
    const db = getFirebaseDb();
    const email = normalizeLoginToEmail(username);
    const cleanUser = extractUsername(username);

    let uid: string;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      uid = cred.user.uid;
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        try {
          const cred = await signInWithEmailAndPassword(auth, email, password);
          uid = cred.user.uid;
        } catch {
          throw new Error(
            'Este usuário já existe no Firebase Auth com outra senha. Use o login normal ou escolha outro usuário.'
          );
        }
      } else {
        throw new Error(err?.message || 'Erro ao criar administrador.');
      }
    }

    const profile: IUserProfile = {
      uid,
      email,
      username: cleanUser,
      name: name.trim() || 'Administrador',
      role: UserRole.ADMIN,
      active: true,
      createdAt: new Date().toISOString(),
    };

    await setDoc(doc(db, USERS_COL, uid), profile);
    await technicianService.seedInitialTeamIfEmpty();
    return profile;
  },

  async logout(): Promise<void> {
    if (!isFirebaseConfigured) return;
    await signOut(getFirebaseAuth());
  },

  async changeOwnPassword(currentPassword: string, newPassword: string): Promise<void> {
    if (newPassword.length < 6) {
      throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
    }
    const auth = getFirebaseAuth();
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new Error('Sessão inválida. Faça login novamente.');
    }

    const profile = await this.getUserProfile(fbUser.uid);
    if (!canUserChangePassword(profile)) {
      throw new Error('Este usuário não tem permissão para alterar a própria senha.');
    }

    try {
      const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, cred);
      await updatePassword(fbUser, newPassword);
    } catch (err: any) {
      if (err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential') {
        throw new Error('Senha atual incorreta.');
      }
      throw new Error(err?.message || 'Não foi possível alterar a senha.');
    }
  },
};
