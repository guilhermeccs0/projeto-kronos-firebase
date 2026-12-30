import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, Plus, Shield, Trash2, Unlock, UserCheck, UserX, X } from 'lucide-react';
import { UserRole } from '../enums';
import { IUserProfile } from '../interfaces';
import { canUserChangePassword } from '../services';
import { useAuthStore, useKronosStore } from '../stores';

const ROLE_META: Record<UserRole, { label: string; desc: string; pill: string }> = {
  [UserRole.ADMIN]: {
    label: 'Administrador',
    desc: 'Acesso total + gestão de usuários e permissões.',
    pill: 'bg-indigo-100 text-indigo-800',
  },
  [UserRole.GESTOR]: {
    label: 'Gestor',
    desc: 'Gera e edita escalas, técnicos, férias, feriados e RH.',
    pill: 'bg-blue-100 text-blue-800',
  },
  [UserRole.VISUALIZADOR]: {
    label: 'Visualizador',
    desc: 'Apenas consulta a escala e exporta Imagem/WhatsApp/Excel.',
    pill: 'bg-slate-100 text-slate-700',
  },
};

export const UsersTab: React.FC = () => {
  const { user: currentUser } = useAuthStore();
  const { users, loadUsers, createUser, updateUser, resetUserPassword, deleteUser } =
    useKronosStore();

  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.VISUALIZADOR);
  const [canChangeOwnPwd, setCanChangeOwnPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [passwordTarget, setPasswordTarget] = useState<IUserProfile | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await createUser({
        name,
        username,
        password,
        role,
        canChangePassword: canChangeOwnPwd,
      });
      setShowModal(false);
      setName('');
      setUsername('');
      setPassword('');
      setRole(UserRole.VISUALIZADOR);
      setCanChangeOwnPwd(false);
    } catch (err: any) {
      setError(err?.message || 'Erro ao criar usuário.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    setPasswordError('');
    if (newPassword.length < 6) {
      setPasswordError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas não conferem.');
      return;
    }
    setSavingPassword(true);
    try {
      await resetUserPassword(passwordTarget.uid, newPassword);
      setPasswordTarget(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordError(err?.message || 'Erro ao alterar senha do usuário.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDelete = async (u: IUserProfile) => {
    if (
      !window.confirm(
        `Excluir definitivamente o usuário "${u.username}" (também será removido do Firebase Auth)?`
      )
    ) {
      return;
    }
    setDeletingUid(u.uid);
    try {
      await deleteUser(u.uid, currentUser?.uid || '');
    } catch {
      // Toast de erro já exibido pela store
    } finally {
      setDeletingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Usuários e Permissões</h2>
          <p className="text-sm text-slate-500">
            Gerencie quem pode administrar, editar ou apenas visualizar as escalas no Kronos.
          </p>
        </div>

        <button
          onClick={() => {
            setError('');
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Novo Usuário
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto shadow-xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
              <th className="py-3.5 px-5">Nome</th>
              <th className="py-3.5 px-4">Login</th>
              <th className="py-3.5 px-4">Perfil</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-5 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {users.map((u) => {
              const isSelf = u.uid === currentUser?.uid;
              return (
                <tr key={u.uid} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5 font-bold text-slate-900">
                    {u.name} {isSelf && <span className="text-xs text-blue-600">(Você)</span>}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{u.username}</td>
                  <td className="py-3.5 px-4">
                    <select
                      value={u.role}
                      disabled={isSelf}
                      onChange={(e) => updateUser(u.uid, { role: e.target.value as UserRole })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white disabled:opacity-60"
                    >
                      <option value={UserRole.ADMIN}>Administrador</option>
                      <option value={UserRole.GESTOR}>Gestor</option>
                      <option value={UserRole.VISUALIZADOR}>Visualizador</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        u.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {u.active ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                      {u.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {!isSelf && (
                        <>
                          {(() => {
                            const allowed = canUserChangePassword(u);
                            return (
                              <button
                                onClick={() => updateUser(u.uid, { canChangePassword: !allowed })}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                                  allowed
                                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100'
                                    : 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
                                }`}
                                title={
                                  allowed
                                    ? 'Usuário pode alterar a própria senha — clique para bloquear'
                                    : 'Usuário bloqueado de alterar a própria senha — clique para permitir'
                                }
                              >
                                {allowed ? (
                                  <>
                                    <Unlock className="w-3 h-3" />
                                    Troca senha
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3 h-3" />
                                    Senha fixa
                                  </>
                                )}
                              </button>
                            );
                          })()}
                          <button
                            onClick={() => {
                              setPasswordTarget(u);
                              setNewPassword('');
                              setConfirmPassword('');
                              setPasswordError('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50/70 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            title="Alterar senha"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Senha
                          </button>
                          <button
                            onClick={() => updateUser(u.uid, { active: !u.active })}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            {u.active ? 'Desativar' : 'Ativar'}
                          </button>
                          <button
                            onClick={() => handleDelete(u)}
                            disabled={deletingUid === u.uid}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                            title="Excluir definitivamente"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto my-auto border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900">Novo Usuário</h3>
              </div>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Usuário (ou E-mail)
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ex: joao.silva"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Senha Inicial (mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Perfil</label>
                <select
                  value={role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setRole(nextRole);
                    setCanChangeOwnPwd(nextRole !== UserRole.VISUALIZADOR);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                >
                  <option value={UserRole.VISUALIZADOR}>Visualizador (somente leitura)</option>
                  <option value={UserRole.GESTOR}>Gestor (edição de escalas e RH)</option>
                  <option value={UserRole.ADMIN}>Administrador (acesso total)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">{ROLE_META[role].desc}</p>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={canChangeOwnPwd}
                  onChange={(e) => setCanChangeOwnPwd(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Permitir que este usuário altere a própria senha
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Criando...' : 'Criar Usuário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {passwordTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto my-auto border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <div>
                  <h3 className="font-bold text-slate-900">Alterar Senha</h3>
                  <p className="text-xs text-slate-500">
                    {passwordTarget.name} ({passwordTarget.username})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setPasswordTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nova Senha (mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirmar Nova Senha
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>

              {passwordError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {passwordError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingPassword ? 'Salvando...' : 'Salvar Nova Senha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
