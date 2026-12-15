import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, getFirestore, initializeFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.includes('sua_api_key')
);

let primaryApp: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  primaryApp = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);
  authInstance = getAuth(primaryApp);
  try {
    dbInstance = initializeFirestore(primaryApp, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    dbInstance = getFirestore(primaryApp);
  }
}

export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    throw new Error(
      'Firebase não configurado. Copie .env.example para .env e preencha suas credenciais VITE_FIREBASE_*.'
    );
  }
  return authInstance;
}

export function getFirebaseDb(): Firestore {
  if (!dbInstance) {
    throw new Error(
      'Firebase não configurado. Copie .env.example para .env e preencha suas credenciais VITE_FIREBASE_*.'
    );
  }
  return dbInstance;
}

/**
 * Instância secundária do Firebase Auth para permitir que o ADMIN cadastre novos
 * usuários sem desconectar sua própria sessão atual.
 */
export function getSecondaryAuth(): Auth {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase não configurado.');
  }
  const existing = getApps().find((a) => a.name === 'kronos-admin-helper');
  const secondaryApp = existing ?? initializeApp(firebaseConfig, 'kronos-admin-helper');
  return getAuth(secondaryApp);
}
