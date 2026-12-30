import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, getSecondaryAuth } from '../config/firebase';
import { UserRole } from '../enums';
import { ICreateUserInput, IUpdateUserInput, IUserProfile } from '../interfaces';
import { extractUsername, normalizeLoginToEmail } from './auth.service';

const USERS_COL = 'users';

async function callAdminUsersApi<T = { ok: boolean }>(payload: Record<string, unknown>): Promise<T> {
  const auth = getFirebaseAuth();
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Sessão expirada. Faça login novamente.');
  }
  const token = await fbUser.getIdToken();
  const res = await fetch('/api/admin-users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      `Endpoint administrativo (/api/admin-users) indisponível (HTTP ${res.status}). Verifique o deploy na Vercel e a variável FIREBASE_SERVICE_ACCOUNT_KEY.`
    );
  }

  if (!res.ok) {
    throw new Error(data?.error || 'Erro ao executar operação administrativa de usuário.');
  }
  return data as T;
}

export const userService = {
  async list(): Promise<IUserProfile[]> {
    const db = getFirebaseDb();
    const snap = await getDocs(collection(db, USERS_COL));
    return snap.docs
      .map((d) => d.data() as IUserProfile)
      .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
  },

  async create(input: ICreateUserInput): Promise<IUserProfile> {
    const username = extractUsername(input.username);
    const email = normalizeLoginToEmail(input.username);
    const name = input.name.trim();

    if (username.length < 3) {
      throw new Error('O login deve ter pelo menos 3 caracteres.');
    }
    if (!name) {
      throw new Error('Informe o nome completo.');
    }
    if (input.password.length < 6) {
      throw new Error('A senha deve ter pelo menos 6 caracteres.');
    }

    // Tenta criar via API administrativa (também resolve automaticamente usuários órfãos no Firebase Auth)
    try {
      const res = await callAdminUsersApi<{ profile: IUserProfile }>({
        action: 'create',
        name,
        username,
        password: input.password,
        role: input.role,
        canChangePassword: input.canChangePassword,
      });
      return res.profile;
    } catch (apiErr: any) {
      // Se a API administrativa não estiver configurada/disponível (ex.: rodando local com `vite`), faz fallback no SDK cliente
      const msg = String(apiErr?.message || '');
      const isApiUnavailable =
        msg.includes('indisponível') ||
        msg.includes('não configurada') ||
        msg.includes('Failed to fetch');
      if (!isApiUnavailable) {
        throw apiErr;
      }
    }

    const secondaryAuth = getSecondaryAuth();
    const db = getFirebaseDb();

    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email, input.password);
      const profile: IUserProfile = {
        uid: cred.user.uid,
        email,
        username,
        name,
        role: input.role,
        active: true,
        canChangePassword:
          typeof input.canChangePassword === 'boolean'
            ? input.canChangePassword
            : input.role !== UserRole.VISUALIZADOR,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, USERS_COL, cred.user.uid), profile);
      await signOut(secondaryAuth);
      return profile;
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        // Verifica se o perfil já existe no Firestore ou se é um usuário órfão no Firebase Auth
        const existingProfiles = await this.list();
        const existsInDb = existingProfiles.some(
          (u) => u.email.toLowerCase() === email.toLowerCase() || u.username === username
        );
        if (existsInDb) {
          throw new Error('Já existe um usuário cadastrado com este login.');
        }

        // Tenta recuperar automaticamente caso a senha informada seja a mesma cadastrada antes
        try {
          const cred = await signInWithEmailAndPassword(secondaryAuth, email, input.password);
          const recovered: IUserProfile = {
            uid: cred.user.uid,
            email,
            username,
            name,
            role: input.role,
            active: true,
            createdAt: new Date().toISOString(),
          };
          await setDoc(doc(db, USERS_COL, cred.user.uid), recovered);
          await signOut(secondaryAuth);
          return recovered;
        } catch {
          throw new Error(
            `O login "${username}" já existe no Firebase Authentication sem perfil ativo. Informe a mesma senha usada anteriormente para reativá-lo ou exclua "${email}" em Firebase Console → Authentication → Users.`
          );
        }
      }
      throw new Error(err?.message || 'Erro ao criar usuário.');
    }
  },

  async update(uid: string, input: IUpdateUserInput): Promise<void> {
    const db = getFirebaseDb();
    const all = await this.list();
    const target = all.find((u) => u.uid === uid);
    if (!target) throw new Error('Usuário não encontrado.');

    const nextRole = input.role ?? target.role;
    const nextActive = input.active ?? target.active;

    if (target.role === UserRole.ADMIN && (nextRole !== UserRole.ADMIN || !nextActive)) {
      const otherAdmins = all.filter(
        (u) => u.uid !== uid && u.role === UserRole.ADMIN && u.active
      );
      if (otherAdmins.length === 0) {
        throw new Error('Não é possível remover ou desativar o único administrador ativo.');
      }
    }

    await updateDoc(doc(db, USERS_COL, uid), {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(input.canChangePassword !== undefined
        ? { canChangePassword: input.canChangePassword }
        : {}),
    });
  },

  async resetPassword(uid: string, newPassword: string): Promise<void> {
    if (newPassword.length < 6) {
      throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
    }
    await callAdminUsersApi({
      action: 'resetPassword',
      uid,
      newPassword,
    });
  },

  async remove(uid: string, currentUserUid: string): Promise<void> {
    if (uid === currentUserUid) {
      throw new Error('Você não pode excluir seu próprio usuário.');
    }
    const all = await this.list();
    const target = all.find((u) => u.uid === uid);
    if (target?.role === UserRole.ADMIN) {
      const otherAdmins = all.filter(
        (u) => u.uid !== uid && u.role === UserRole.ADMIN && u.active
      );
      if (otherAdmins.length === 0) {
        throw new Error('Não é possível excluir o único administrador ativo.');
      }
    }

    // Exclui no Firebase Auth + Firestore via API administrativa
    await callAdminUsersApi({
      action: 'delete',
      uid,
    });
  },
};
