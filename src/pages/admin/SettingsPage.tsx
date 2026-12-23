import { useCallback, useEffect, useState } from 'react';
import { UserPlus, Trash2, Mail } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { authFetch } from '../../lib/supabase.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type { AdminProfile, AdminRole } from '../../lib/types.ts';
import { confirmAction, getRoleLabel, toastError, toastSuccess } from '../../lib/format.ts';

export function SettingsPage() {
  const { profile: currentProfile } = useAuth();
  const isSuperAdmin = currentProfile?.role === 'super_admin';

  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('staff');
  const [submitting, setSubmitting] = useState(false);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/profiles');
      const data = await res.json().catch(() => ({}));
      if (res.ok) setProfiles(data.profiles || []);
      else toastError('Erreur', data.error);
    } catch {
      toastError('Erreur réseau');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await authFetch('/api/admin/profiles', {
        method: 'POST',
        body: JSON.stringify({
          email: newEmail,
          fullName: newName,
          role: newRole,
          isActive: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Ajout impossible', data.error);
        return;
      }
      setNewEmail('');
      setNewName('');
      setNewRole('staff');
      if (data.emailSent) toastSuccess('Compte créé, accès envoyés par e-mail');
      else toastError('Compte ajouté, mais e-mail non envoyé', data.warning);
      void loadProfiles();
    } catch {
      toastError('Erreur réseau');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (p: AdminProfile, role: AdminRole) => {
    try {
      const res = await authFetch(`/api/admin/profiles/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Erreur', data.error);
        return;
      }
      toastSuccess('Rôle mis à jour');
      void loadProfiles();
    } catch {
      toastError('Erreur réseau');
    }
  };

  const handleToggleActive = async (p: AdminProfile) => {
    try {
      const res = await authFetch(`/api/admin/profiles/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Erreur', data.error);
        return;
      }
      toastSuccess(p.isActive ? 'Compte désactivé' : 'Compte réactivé');
      void loadProfiles();
    } catch {
      toastError('Erreur réseau');
    }
  };

  const [sendingId, setSendingId] = useState<string | null>(null);

  const handleSendAccess = async (p: AdminProfile) => {
    const ok = await confirmAction({
      title: `Renvoyer les accès à ${p.fullName} ?`,
      text: `Un nouveau mot de passe sera envoyé à ${p.email}. L’ancien ne fonctionnera plus.`,
      confirmText: 'Envoyer',
    });
    if (!ok) return;
    setSendingId(p.id);
    try {
      const res = await authFetch(`/api/admin/profiles/${p.id}/send-access`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Envoi impossible', data.error);
        return;
      }
      toastSuccess('Nouveaux accès envoyés');
    } catch {
      toastError('Erreur réseau');
    } finally {
      setSendingId(null);
    }
  };

  const handleDelete = async (p: AdminProfile) => {
    const ok = await confirmAction({
      title: `Retirer l’accès de ${p.fullName} ?`,
      text: `${p.email} ne pourra plus se connecter à l’administration.`,
      confirmText: 'Retirer',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await authFetch(`/api/admin/profiles/${p.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Erreur', data.error);
        return;
      }
      toastSuccess('Accès retiré');
      void loadProfiles();
    } catch {
      toastError('Erreur réseau');
    }
  };

  return (
    <AdminLayout title="Paramètres & Accès">
      <div className="max-w-4xl space-y-8">
        <div className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-6 space-y-2">
          <p className="text-xs text-[#D8B66E] font-medium">Votre profil connecté</p>
          <p className="text-lg font-semibold text-[#F4EEDF]">{currentProfile?.fullName}</p>
          <p className="text-sm text-[#BCB09A]">
            {currentProfile?.email} · {getRoleLabel(currentProfile?.role || '')}
          </p>
        </div>

        {isSuperAdmin && (
          <form
            onSubmit={handleAdd}
            className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-6 space-y-4"
          >
            <h2 className="text-sm font-semibold text-[#F0D9A3]">
              Autoriser un administrateur ou agent de contrôle
            </h2>
            <p className="text-xs text-[#BCB09A]">
              La personne recevra par e-mail son mot de passe et le lien de connexion.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Nom complet"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2 text-sm text-[#F4EEDF]"
              />
              <input
                type="email"
                required
                placeholder="adresse@gmail.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2 text-sm text-[#F4EEDF]"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as AdminRole)}
                className="rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2 text-sm text-[#F4EEDF]"
              >
                <option value="staff">Agent de contrôle (scan & invités)</option>
                <option value="admin">Administrateur (gestion complète)</option>
                <option value="super_admin">Super administrateur (accès & rôles)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D8B66E] text-[#17130C] text-xs font-semibold hover:bg-[#F0D9A3]"
            >
              <UserPlus className="w-4 h-4" />
              <span>{submitting ? 'Ajout...' : 'Autoriser ce compte'}</span>
            </button>
          </form>
        )}

        <div className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D8B66E]/15">
            <h2 className="text-sm font-semibold text-[#F4EEDF]">Comptes autorisés</h2>
          </div>

          {loading ? (
            <p className="p-8 text-center text-sm text-[#BCB09A]">Chargement...</p>
          ) : (
            <div className="divide-y divide-[#D8B66E]/10">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#F4EEDF]">
                      {p.fullName}
                      {!p.isActive && (
                        <span className="ml-2 text-xs text-rose-400 font-normal">(Désactivé)</span>
                      )}
                    </p>
                    <p className="text-xs text-[#BCB09A]">{p.email}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isSuperAdmin && p.id !== currentProfile?.id ? (
                      <>
                        <select
                          value={p.role}
                          onChange={(e) => void handleRoleChange(p, e.target.value as AdminRole)}
                          className="rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-2.5 py-1.5 text-xs text-[#F4EEDF]"
                        >
                          <option value="staff">Agent de contrôle</option>
                          <option value="admin">Administrateur</option>
                          <option value="super_admin">Super administrateur</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleSendAccess(p)}
                          disabled={!p.isActive || sendingId === p.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8B66E]/25 text-xs text-[#F4EEDF] hover:bg-[#17130C] disabled:opacity-50"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          {sendingId === p.id ? 'Envoi...' : 'Renvoyer les accès'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(p)}
                          className="px-3 py-1.5 rounded-lg border border-[#D8B66E]/25 text-xs text-[#F4EEDF] hover:bg-[#17130C]"
                        >
                          {p.isActive ? 'Désactiver' : 'Réactiver'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(p)}
                          className="p-1.5 rounded-lg text-rose-300 hover:bg-rose-500/10"
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-[#D8B66E]">{getRoleLabel(p.role)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
