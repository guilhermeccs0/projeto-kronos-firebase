# Kronos (React + Vite + Firebase + Tailwind + Axios + Zustand)

Versão **100% front-end / serverless** do Kronos — sem servidor Node.js/Express.

## 1. Configurar o Firebase

1. Acesse [console.firebase.google.com](https://console.firebase.google.com) e crie um projeto (ex.: `kronos-infarma`).
2. Ative **Authentication → Sign-in method → E-mail/senha**.
3. Ative **Firestore Database** (modo produção) e cole as regras do arquivo `firestore.rules`.
4. Em **Configurações do Projeto → Seus aplicativos → Web (`</>`)**, copie o `firebaseConfig`.
5. Duplique `.env.example` para `.env` na raiz de `kronos-firebase/` e preencha as variáveis `VITE_FIREBASE_*`.

## 2. Rodar localmente

```bash
npm install
npm run dev
```

Acesse `http://localhost:5174`.

## 3. Primeiro acesso (Administrador)

Na tela de login, clique em **"Primeiro acesso? Criar conta de Administrador"** para registrar o primeiro usuário `ADMIN` no Firebase Auth + Firestore (a equipe inicial Infarma também é cadastrada automaticamente).
Depois disso, o administrador pode cadastrar **Gestores** e **Visualizadores** direto na aba **Usuários** (usando instância secundária do Firebase Auth para não encerrar a sessão do Admin).
