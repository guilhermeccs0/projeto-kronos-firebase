import crypto from 'node:crypto';

const USERS_COL = 'users';

function parseServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    throw Object.assign(
      new Error(
        'API administrativa não configurada. Adicione a variável FIREBASE_SERVICE_ACCOUNT_KEY na Vercel com o JSON da conta de serviço do Firebase.'
      ),
      { statusCode: 503 }
    );
  }

  try {
    const trimmed = raw.trim();
    const jsonStr = trimmed.startsWith('{')
      ? trimmed
      : Buffer.from(trimmed, 'base64').toString('utf8');
    const sa = JSON.parse(jsonStr);
    if (sa.private_key && typeof sa.private_key === 'string') {
      sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    }
    if (!sa.client_email || !sa.private_key || !sa.project_id) {
      throw new Error('Campos obrigatórios ausentes no JSON.');
    }
    return sa;
  } catch {
    throw Object.assign(
      new Error('FIREBASE_SERVICE_ACCOUNT_KEY inválida. Verifique se o JSON está completo.'),
      { statusCode: 500 }
    );
  }
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGoogleAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: [
        'https://www.googleapis.com/auth/identitytoolkit',
        'https://www.googleapis.com/auth/datastore',
      ].join(' '),
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const unsigned = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = signer
    .sign(sa.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw Object.assign(
      new Error(data?.error_description || data?.error || 'Falha ao autenticar conta de serviço Google.'),
      { statusCode: 500 }
    );
  }
  return data.access_token;
}

async function idpRequest(projectId, accessToken, path, body) {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.message || 'Erro no Firebase Authentication.';
    throw Object.assign(new Error(code), { statusCode: res.status, firebaseError: code });
  }
  return data;
}

function fromFirestoreFields(fields = {}) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    if ('stringValue' in v) out[k] = v.stringValue;
    else if ('booleanValue' in v) out[k] = v.booleanValue;
    else if ('integerValue' in v) out[k] = Number(v.integerValue);
    else if ('doubleValue' in v) out[k] = Number(v.doubleValue);
    else if ('nullValue' in v) out[k] = null;
  }
  return out;
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (v === null) fields[k] = { nullValue: null };
    else if (typeof v === 'boolean') fields[k] = { booleanValue: v };
    else if (typeof v === 'number') fields[k] = { doubleValue: v };
    else fields[k] = { stringValue: String(v) };
  }
  return fields;
}

async function getFirestoreDoc(projectId, accessToken, col, docId) {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${col}/${docId}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error?.message || 'Erro ao ler Firestore.'), {
      statusCode: res.status,
    });
  }
  return fromFirestoreFields(data.fields);
}

async function listFirestoreDocs(projectId, accessToken, col) {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${col}?pageSize=500`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error?.message || 'Erro ao listar Firestore.'), {
      statusCode: res.status,
    });
  }
  return (data.documents || []).map((doc) => fromFirestoreFields(doc.fields));
}

async function setFirestoreDoc(projectId, accessToken, col, docId, payload) {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${col}/${docId}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(payload) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error?.message || 'Erro ao salvar no Firestore.'), {
      statusCode: res.status,
    });
  }
}

async function deleteFirestoreDoc(projectId, accessToken, col, docId) {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${col}/${docId}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return;
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data?.error?.message || 'Erro ao excluir no Firestore.'), {
      statusCode: res.status,
    });
  }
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
    const sa = parseServiceAccount();
    const accessToken = await getGoogleAccessToken(sa);
    const projectId = sa.project_id;

    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      return res.status(401).json({ error: 'Token de autenticação ausente.' });
    }

    // Verifica o token do solicitante no Firebase Identity Toolkit
    const lookupCaller = await idpRequest(projectId, accessToken, 'accounts:lookup', { idToken });
    const callerUid = lookupCaller?.users?.[0]?.localId;
    if (!callerUid) {
      return res.status(401).json({ error: 'Token inválido ou expirado. Faça login novamente.' });
    }

    const caller = await getFirestoreDoc(projectId, accessToken, USERS_COL, callerUid);
    if (!caller || !caller.active || caller.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Apenas administradores ativos podem executar esta ação.' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const { action } = body;

    if (action === 'resetPassword') {
      const { uid, newPassword } = body;
      if (!uid || typeof newPassword !== 'string' || newPassword.length < 6) {
        return res.status(400).json({ error: 'Informe o usuário e uma nova senha com no mínimo 6 caracteres.' });
      }
      await idpRequest(projectId, accessToken, 'accounts:update', {
        localId: uid,
        password: newPassword,
      });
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

      const allUsers = await listFirestoreDocs(projectId, accessToken, USERS_COL);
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
        await idpRequest(projectId, accessToken, 'accounts:delete', { localId: uid });
      } catch (err) {
        if (!String(err?.firebaseError || '').includes('USER_NOT_FOUND')) {
          throw err;
        }
      }
      await deleteFirestoreDoc(projectId, accessToken, USERS_COL, uid);
      return res.status(200).json({ ok: true });
    }

    if (action === 'create') {
      const username = extractUsername(body.username);
      const email = normalizeEmail(body.username);
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      const role = body.role || 'VISUALIZADOR';
      const canChangePassword =
        typeof body.canChangePassword === 'boolean'
          ? body.canChangePassword
          : role !== 'VISUALIZADOR';

      if (username.length < 3) {
        return res.status(400).json({ error: 'O login deve ter pelo menos 3 caracteres.' });
      }
      if (!name) {
        return res.status(400).json({ error: 'Informe o nome completo.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      }

      const allUsers = await listFirestoreDocs(projectId, accessToken, USERS_COL);
      const existsInDb = allUsers.some(
        (u) => u.email?.toLowerCase() === email || u.username === username
      );
      if (existsInDb) {
        return res.status(409).json({ error: 'Já existe um usuário cadastrado com este login.' });
      }

      const existingAuth = await idpRequest(projectId, accessToken, 'accounts:lookup', {
        email: [email],
      });
      const orphanUid = existingAuth?.users?.[0]?.localId;

      let uid;
      if (orphanUid) {
        await idpRequest(projectId, accessToken, 'accounts:update', {
          localId: orphanUid,
          password,
          displayName: name,
          disableUser: false,
        });
        uid = orphanUid;
      } else {
        const created = await idpRequest(projectId, accessToken, 'accounts', {
          email,
          password,
          displayName: name,
        });
        uid = created.localId;
      }

      const profile = {
        uid,
        email,
        username,
        name,
        role,
        active: true,
        canChangePassword,
        createdAt: new Date().toISOString(),
      };
      await setFirestoreDoc(projectId, accessToken, USERS_COL, uid, profile);
      return res.status(200).json({ profile });
    }

    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (err) {
    const status = err?.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    return res.status(status).json({
      error: err?.message || 'Erro interno ao gerenciar usuário.',
    });
  }
}
