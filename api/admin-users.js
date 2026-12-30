import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const USERS_COL = 'users';

function initFirebaseAdmin() {
  const existing = getApps().find((a) => a.name === 'kronos-admin-api');
  if (existing) return existing;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    throw Object.assign(
      new Error(
        'API administrativa não configurada. Adicione a variável FIREBASE_SERVICE_ACCOUNT_KEY na Vercel com o JSON da conta de serviço do Firebase.'
      ),
      { statusCode: 503 }
    );
  }

  let serviceAccount;
  try {
    const trimmed = raw.trim();
    const jsonStr = trimmed.startsWith('{')
      ? trimmed
      : Buffer.from(trimmed, 'base64').toString('utf8');
    serviceAccount = JSON.parse(jsonStr);
    if (serviceAccount.private_key && typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
  } catch {
    throw Object.assign(
      new Error('FIREBASE_SERVICE_ACCOUNT_KEY inválida. Verifique se o JSON está completo.'),
      { statusCode: 500 }
    );
  }

  return initializeApp({ credential: cert(serviceAccount) }, 'kronos-admin-api');
}

function normalizeEmail(login) {
  const clean = String(login || '').trim().toLowerCase();
  return clean.includes('@') ? clean : `${clean}@kronos.local`;
}

function extractUsername(login) {
  const clean = String(login || '').trim().toLowerCase();
  return clean.includes('@') ? clean.split('@')[0] : clean;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  try {
    const app = initFirebaseAdmin();
    const adminAuth = getAuth(app);
    const adminDb = getFirestore(app);

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação ausente.' });
    }

    const decoded = await adminAuth.verifyIdToken(token);
    const callerUid = decoded.uid;

    const callerSnap = await adminDb.collection(USERS_COL).doc(callerUid).get();
    if (!callerSnap.exists) {
      return res.status(403).json({ error: 'Perfil do solicitante não encontrado.' });
    }
    const caller = callerSnap.data();
    if (!caller?.active || caller.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Apenas administradores ativos podem executar esta ação.' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const { action } = body;

    if (action === 'resetPassword') {
      const { uid, newPassword } = body;
      if (!uid || typeof newPassword !== 'string' || newPassword.length < 6) {
        return res.status(400).json({ error: 'Informe o usuário e uma nova senha com no mínimo 6 caracteres.' });
      }
      await adminAuth.updateUser(uid, { password: newPassword });
      return res.status(200).json({ ok: true });
    }

    if (action === 'delete') {
      const { uid } = body;
      if (!uid) {
        return res.status(400).json({ error: 'UID do usuário não informado.' });
      }
      if (uid === callerUid) {
        return res.status(400).json({ error: 'Você não pode excluir seu próprio usuário.' });
      }

      const allSnap = await adminDb.collection(USERS_COL).get();
      const allUsers = allSnap.docs.map((d) => d.data());
      const target = allUsers.find((u) => u.uid === uid);

      if (target?.role === 'ADMIN') {
        const otherAdmins = allUsers.filter(
          (u) => u.uid !== uid && u.role === 'ADMIN' && u.active
        );
        if (otherAdmins.length === 0) {
          return res.status(400).json({ error: 'Não é possível excluir o único administrador ativo.' });
        }
      }

      try {
        await adminAuth.deleteUser(uid);
      } catch (err) {
        if (err?.code !== 'auth/user-not-found') {
          throw err;
        }
      }
      await adminDb.collection(USERS_COL).doc(uid).delete();
      return res.status(200).json({ ok: true });
    }

    if (action === 'create') {
      const username = extractUsername(body.username);
      const email = normalizeEmail(body.username);
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      const role = body.role || 'VISUALIZADOR';

      if (username.length < 3) {
        return res.status(400).json({ error: 'O login deve ter pelo menos 3 caracteres.' });
      }
      if (!name) {
        return res.status(400).json({ error: 'Informe o nome completo.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      }

      const allSnap = await adminDb.collection(USERS_COL).get();
      const existsInDb = allSnap.docs.some((d) => {
        const u = d.data();
        return u.email?.toLowerCase() === email || u.username === username;
      });
      if (existsInDb) {
        return res.status(409).json({ error: 'Já existe um usuário cadastrado com este login.' });
      }

      let uid;
      try {
        const existingAuth = await adminAuth.getUserByEmail(email);
        // Usuário órfão no Firebase Auth (excluído antes do Firestore): atualiza senha e reutiliza UID
        await adminAuth.updateUser(existingAuth.uid, {
          password,
          displayName: name,
          disabled: false,
        });
        uid = existingAuth.uid;
      } catch (err) {
        if (err?.code === 'auth/user-not-found') {
          const created = await adminAuth.createUser({
            email,
            password,
            displayName: name,
          });
          uid = created.uid;
        } else {
          throw err;
        }
      }

      const profile = {
        uid,
        email,
        username,
        name,
        role,
        active: true,
        createdAt: new Date().toISOString(),
      };
      await adminDb.collection(USERS_COL).doc(uid).set(profile);
      return res.status(200).json({ profile });
    }

    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (err) {
    const status = err?.statusCode || 500;
    return res.status(status).json({
      error: err?.message || 'Erro interno ao gerenciar usuário.',
    });
  }
}
