import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { useAuthStore } from '../stores';

export const LoginScreen: React.FC = () => {
  const { login, bootstrapAdmin, hasUsers, firebaseReady } = useAuthStore();

  const [mode, setMode] = useState<'login' | 'bootstrap'>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const showBootstrapOption = firebaseReady;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!firebaseReady) {
      setError('Firebase não configurado. Preencha o arquivo .env (veja FIREBASE_SETUP.md).');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'bootstrap') {
        await bootstrapAdmin(name || 'Administrador', username.trim(), password);
      } else {
        await login(username.trim(), password);
      }
    } catch (err: any) {
      setError(err?.message || 'Falha ao realizar login.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden bg-gradient-to-br from-[#061328] via-[#0D254D] to-[#153E82]">
      {/* Elementos decorativos em azul */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-sky-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 w-[28rem] h-[28rem] rounded-full bg-blue-500/20 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(147,197,253,0.12)_1px,transparent_1px)] [background-size:28px_28px]" />

      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl border border-white/15 bg-white/5 backdrop-blur-xl">
        {/* Painel esquerdo - Branding */}
        <div className="md:col-span-5 p-8 md:p-10 flex flex-col justify-center bg-gradient-to-b from-blue-600/30 to-[#081A36]/70 text-white border-b md:border-b-0 md:border-r border-white/10">
          <div>
            <div className="inline-flex items-center gap-2.5 bg-white/10 border border-white/15 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide text-sky-200 mb-6">
              <ShieldCheck className="w-4 h-4 text-sky-300" />
              SUPORTE INFARMA
            </div>
            <div className="mb-8">
              <img
                src={logoImg}
                alt="Kronos — Gestão de Escalas"
                className="w-full max-w-[300px] h-auto object-contain select-none drop-shadow-[0_6px_18px_rgba(0,0,0,0.35)]"
              />
            </div>

            <div className="space-y-3 text-xs text-blue-100/85">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Controle completo de turnos</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CalendarDays className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Plantões de fim de semana</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Feriados</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Cobertura contínua</span>
              </div>
            </div>
          </div>
        </div>

        {/* Painel direito - Formulário */}
        <div className="md:col-span-7 bg-white p-8 md:p-10 flex flex-col justify-center">
          {!firebaseReady && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Firebase não configurado. Preencha o arquivo <strong>.env</strong> seguindo{' '}
                <strong>FIREBASE_SETUP.md</strong>.
              </span>
            </div>
          )}

          <div className="mb-7">
            <h2 className="text-2xl font-bold text-[#0B1F3A] tracking-tight">
              {mode === 'bootstrap' ? 'Primeiro Administrador' : 'Acessar plataforma'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'bootstrap'
                ? 'Cadastre a conta inicial de administrador para começar.'
                : 'Entre com suas credenciais cadastradas pelo administrador.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'bootstrap' && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Nome Completo
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Digite seu nome"
                  required
                  className="w-full px-4 py-2.5 rounded-xl border border-blue-200/80 bg-[#F7FAFF] text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Usuário
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Digite seu login"
                  autoComplete="username"
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-blue-200/80 bg-[#F7FAFF] text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'bootstrap' ? 'new-password' : 'current-password'}
                  required
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-blue-200/80 bg-[#F7FAFF] text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 transition"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 hover:from-blue-800 hover:via-blue-700 hover:to-sky-600 text-white font-semibold py-3 rounded-xl shadow-lg shadow-blue-600/25 transition disabled:opacity-60"
            >
              {loading ? (
                'Entrando...'
              ) : mode === 'bootstrap' ? (
                <>
                  Criar Administrador e Entrar
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  Entrar no Kronos
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <div>
              {showBootstrapOption && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode((m) => (m === 'login' ? 'bootstrap' : 'login'));
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {mode === 'login' ? 'Primeiro acesso? Criar Admin' : 'Voltar ao login'}
                </button>
              )}
            </div>
            <span className="font-mono text-[11px] text-blue-600/80 bg-blue-50 px-2 py-0.5 rounded-md">
              v2.0 • Auth RBAC
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
