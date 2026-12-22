import { useCallback, useEffect, useState } from 'react';
import { Search, CheckCircle2, Trash2, RotateCcw } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { authFetch } from '../../lib/firebase.ts';
import type { ContactMessageRow } from '../../lib/types.ts';
import { confirmAction, formatDateTime, toastError, toastSuccess } from '../../lib/format.ts';

export function MessagesPage() {
  const [messages, setMessages] = useState<ContactMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await authFetch(`/api/admin/messages?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok) setMessages(data.messages || []);
      else toastError('Erreur', data.error);
    } catch {
      toastError('Erreur réseau');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const toggleStatus = async (msg: ContactMessageRow) => {
    const next = msg.status === 'handled' ? 'new' : 'handled';
    try {
      const res = await authFetch(`/api/admin/messages/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        toastError('Mise à jour impossible');
        return;
      }
      toastSuccess(next === 'handled' ? 'Message marqué comme traité' : 'Message rouvert');
      void loadMessages();
    } catch {
      toastError('Erreur réseau');
    }
  };

  const handleDelete = async (msg: ContactMessageRow) => {
    const ok = await confirmAction({
      title: 'Supprimer ce message ?',
      text: `Le message de ${msg.name} sera définitivement supprimé.`,
      confirmText: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await authFetch(`/api/admin/messages/${msg.id}`, { method: 'DELETE' });
      if (!res.ok) {
        toastError('Suppression impossible');
        return;
      }
      toastSuccess('Message supprimé');
      void loadMessages();
    } catch {
      toastError('Erreur réseau');
    }
  };

  return (
    <AdminLayout title="Messages de contact">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#A5B0C0] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Rechercher un message..."
              className="w-full rounded-lg bg-[#182438] border border-[#D8B66E]/20 pl-9 pr-3 py-2 text-sm text-[#F4EEDF]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg bg-[#182438] border border-[#D8B66E]/20 px-3 py-2 text-sm text-[#F4EEDF]"
          >
            <option value="">Tous les statuts</option>
            <option value="new">Nouveaux</option>
            <option value="handled">Traités</option>
          </select>
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm text-[#A5B0C0]">Chargement des messages...</p>
        ) : messages.length === 0 ? (
          <div className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-12 text-center text-sm text-[#A5B0C0]">
            Aucun message reçu.
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-5 sm:p-6 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#F4EEDF]">{m.name}</h2>
                    <p className="text-xs text-[#A5B0C0] tabular-nums">
                      {[m.phone, m.email, formatDateTime(m.createdAt)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      m.status === 'handled' ? 'text-emerald-400' : 'text-[#D8B66E]'
                    }`}
                  >
                    {m.status === 'handled' ? 'Traité' : 'Nouveau'}
                  </span>
                </div>

                <p className="text-sm text-[#F4EEDF]/90 whitespace-pre-wrap leading-relaxed">
                  {m.message}
                </p>

                <div className="pt-3 border-t border-[#D8B66E]/10 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleStatus(m)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8B66E]/30 text-xs font-medium text-[#F4EEDF] hover:bg-[#101827]"
                  >
                    {m.status === 'handled' ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Rouvrir</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Marquer comme traité</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m)}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-rose-300 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
