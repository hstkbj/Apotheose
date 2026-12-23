import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  UserPlus,
  Download,
  UserX,
  Eye,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Mail,
} from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { QrPassCard } from '../../components/QrPassCard.tsx';
import { authFetch } from '../../lib/supabase.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type { AdminGuestRow, AttendanceLogRow, PublicEvent } from '../../lib/types.ts';
import {
  confirmAction,
  formatDateTime,
  getSourceLabel,
  getStatusLabel,
  toastError,
  toastSuccess,
} from '../../lib/format.ts';

export function GuestsPage() {
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [guests, setGuests] = useState<AdminGuestRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [eventId, setEventId] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Modals
  const [showCreate, setShowCreate] = useState(searchParams.get('action') === 'new');
  const [createdGuest, setCreatedGuest] = useState<AdminGuestRow | null>(null);
  const [detailGuest, setDetailGuest] = useState<AdminGuestRow | null>(null);
  const [detailLogs, setDetailLogs] = useState<AttendanceLogRow[]>([]);

  // Create form state
  const [cEventId, setCEventId] = useState('');
  const [cLastName, setCLastName] = useState('');
  const [cFirstName, setCFirstName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cSubmitting, setCSubmitting] = useState(false);

  useEffect(() => {
    authFetch('/api/admin/events')
      .then((res) => res.json())
      .then((json) => {
        const list = (json.events || []) as PublicEvent[];
        setEvents(list);
        const pub = list.find((e) => e.status === 'published') || list[0];
        if (pub) {
          setCEventId((prev) => prev || pub.id);
        }
      })
      .catch(() => {});
  }, []);

  const loadGuests = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (eventId) params.set('eventId', eventId);
      if (status) params.set('status', status);
      if (q.trim()) params.set('q', q.trim());
      params.set('page', String(page));
      params.set('limit', '15');

      const res = await authFetch(`/api/admin/guests?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setGuests(data.guests || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setTotalCount(data.pagination?.total || 0);
      } else {
        toastError('Chargement impossible', data.error);
      }
    } catch {
      toastError('Erreur réseau');
    } finally {
      setLoading(false);
    }
  }, [eventId, status, q, page]);

  useEffect(() => {
    void loadGuests();
  }, [loadGuests]);

  const handleOpenDetail = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/guests/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Erreur', data.error);
        return;
      }
      setDetailGuest(data.guest);
      setDetailLogs(data.logs || []);
    } catch {
      toastError('Erreur réseau');
    }
  };

  const handleCreateGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cEventId) {
      toastError('Veuillez choisir un événement');
      return;
    }
    setCSubmitting(true);
    try {
      const res = await authFetch('/api/admin/guests', {
        method: 'POST',
        body: JSON.stringify({
          eventId: cEventId,
          lastName: cLastName,
          firstName: cFirstName,
          phone: cPhone,
          email: cEmail,
          source: 'admin',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Création impossible', data.error);
        return;
      }
      setCreatedGuest(data.guest);
      setCLastName('');
      setCFirstName('');
      setCPhone('');
      setCEmail('');
      toastSuccess('Invité enregistré avec succès');
      void loadGuests();
    } catch {
      toastError('Erreur réseau');
    } finally {
      setCSubmitting(false);
    }
  };

  const handleStatusChange = async (guest: AdminGuestRow, nextStatus: 'registered' | 'present' | 'absent') => {
    const ok = await confirmAction({
      title: 'Modifier le statut ?',
      text: `Passer ${guest.firstName} ${guest.lastName} au statut « ${getStatusLabel(nextStatus)} » ?`,
      confirmText: 'Confirmer',
    });
    if (!ok) return;

    try {
      const res = await authFetch(`/api/admin/guests/${guest.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Modification impossible', data.error);
        return;
      }
      toastSuccess('Statut mis à jour');
      void loadGuests();
      if (detailGuest?.id === guest.id) {
        void handleOpenDetail(guest.id);
      }
    } catch {
      toastError('Erreur réseau');
    }
  };

  const [sendingId, setSendingId] = useState<string | null>(null);

  const handleSendTicket = async (guest: AdminGuestRow) => {
    const ok = await confirmAction({
      title: 'Envoyer le billet par e-mail ?',
      text: `${guest.firstName} ${guest.lastName} recevra son QR Code à l’adresse ${guest.email}.`,
      confirmText: 'Envoyer',
    });
    if (!ok) return;

    setSendingId(guest.id);
    try {
      const res = await authFetch(`/api/admin/guests/${guest.id}/send-ticket`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Envoi impossible', data.error);
        return;
      }
      toastSuccess('Billet envoyé');
    } catch {
      toastError('Erreur réseau');
    } finally {
      setSendingId(null);
    }
  };

  const handleDelete = async (guest: AdminGuestRow) => {
    const ok = await confirmAction({
      title: 'Supprimer cet invité ?',
      text: `La fiche de ${guest.firstName} ${guest.lastName} et son QR Code seront définitivement supprimés.`,
      confirmText: 'Supprimer',
      danger: true,
    });
    if (!ok) return;

    try {
      const res = await authFetch(`/api/admin/guests/${guest.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Suppression impossible', data.error);
        return;
      }
      toastSuccess('Invité supprimé');
      if (detailGuest?.id === guest.id) setDetailGuest(null);
      void loadGuests();
    } catch {
      toastError('Erreur réseau');
    }
  };

  const handleMarkAbsents = async () => {
    const targetEventId = eventId || events[0]?.id;
    if (!targetEventId) {
      toastError('Sélectionnez un événement');
      return;
    }
    const targetEvent = events.find((e) => e.id === targetEventId);
    try {
      const previewRes = await authFetch('/api/admin/guests/mark-absents', {
        method: 'POST',
        body: JSON.stringify({ eventId: targetEventId, dryRun: true }),
      });
      const previewData = await previewRes.json().catch(() => ({}));
      if (!previewRes.ok) {
        toastError('Erreur', previewData.error);
        return;
      }
      const pending = Number(previewData.count || 0);
      if (pending === 0) {
        toastSuccess('Aucun invité inscrit en attente pour cet événement');
        return;
      }

      const ok = await confirmAction({
        title: 'Marquer les non-présents comme absents ?',
        text: `${pending} invité(s) inscrit(s) à « ${targetEvent?.title || 'cet événement'} » n’ont pas été validés présents. Voulez-vous enregistrer leur statut comme Absent ?`,
        confirmText: `Marquer ${pending} absent(s)`,
        danger: true,
      });
      if (!ok) return;

      const res = await authFetch('/api/admin/guests/mark-absents', {
        method: 'POST',
        body: JSON.stringify({ eventId: targetEventId, dryRun: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Erreur', data.error);
        return;
      }
      toastSuccess(`${data.updated} invité(s) marqué(s) absent(s)`);
      void loadGuests();
    } catch {
      toastError('Erreur réseau');
    }
  };

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (eventId) params.set('eventId', eventId);
      if (status) params.set('status', status);
      const res = await authFetch(`/api/admin/guests/export?${params.toString()}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toastError('Export impossible', data.error);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'spiritgrowth-invites.csv';
      a.click();
      URL.revokeObjectURL(url);
      toastSuccess('Export CSV téléchargé');
    } catch {
      toastError('Erreur réseau');
    }
  };

  return (
    <AdminLayout
      title="Gestion des invités"
      actions={
        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8B66E]/25 text-xs font-medium text-[#F4EEDF] hover:bg-[#241D12] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCreatedGuest(null);
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D8B66E] text-[#17130C] text-xs font-semibold hover:bg-[#F0D9A3] whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Ajouter un invité</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[210px] max-w-sm">
              <Search className="w-4 h-4 text-[#BCB09A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Nom, prénom, téléphone, code..."
                className="w-full rounded-lg bg-[#241D12] border border-[#D8B66E]/20 pl-9 pr-3 py-2 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/60 focus:border-[#D8B66E] focus:outline-none"
              />
            </div>

            <select
              value={eventId}
              onChange={(e) => {
                setEventId(e.target.value);
                setPage(1);
              }}
              className="rounded-lg bg-[#241D12] border border-[#D8B66E]/20 px-3 py-2 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
            >
              <option value="">Tous les événements</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-lg bg-[#241D12] border border-[#D8B66E]/20 px-3 py-2 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
            >
              <option value="">Tous les statuts</option>
              <option value="registered">Inscrit</option>
              <option value="present">Présent</option>
              <option value="absent">Absent</option>
            </select>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleMarkAbsents()}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-rose-500/35 text-xs font-medium text-rose-200 hover:bg-rose-500/10 whitespace-nowrap"
            >
              <UserX className="w-3.5 h-3.5" />
              <span>Marquer les non-présents comme absents</span>
            </button>
          )}
        </div>

        {/* Table */}
        <div className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#D8B66E]/15 text-xs text-[#BCB09A] bg-[#1D170F]">
                <tr>
                  <th className="px-4 py-3 font-medium">Invité</th>
                  <th className="px-4 py-3 font-medium">Téléphone</th>
                  <th className="px-4 py-3 font-medium">Événement</th>
                  <th className="px-4 py-3 font-medium">Billet</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                  <th className="px-4 py-3 font-medium">Inscription</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8B66E]/10">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-[#BCB09A]">
                      Chargement des invités...
                    </td>
                  </tr>
                ) : guests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-[#BCB09A]">
                      Aucun invité ne correspond à vos critères.
                    </td>
                  </tr>
                ) : (
                  guests.map((g) => (
                    <tr key={g.id} className="hover:bg-[#17130C]/40 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#F4EEDF]">
                          {g.lastName} {g.firstName}
                        </p>
                        {g.email && <p className="text-xs text-[#BCB09A]">{g.email}</p>}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-[#F4EEDF]">{g.phone}</td>
                      <td className="px-4 py-3 text-[#BCB09A]">{g.eventTitle}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#F0D9A3]">{g.passCode}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-medium ${
                            g.attendanceStatus === 'present'
                              ? 'text-emerald-400'
                              : g.attendanceStatus === 'absent'
                              ? 'text-rose-400'
                              : 'text-[#D8B66E]'
                          }`}
                        >
                          {getStatusLabel(g.attendanceStatus)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#BCB09A] tabular-nums">
                        {formatDateTime(g.registeredAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenDetail(g.id)}
                            title="Voir la fiche et le QR Code"
                            className="p-2 rounded-lg text-[#BCB09A] hover:text-[#F0D9A3] hover:bg-[#17130C]"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSendTicket(g)}
                            disabled={!g.email || sendingId !== null}
                            title={g.email ? 'Envoyer le billet par e-mail' : 'Aucune adresse e-mail'}
                            aria-label="Envoyer le billet par e-mail"
                            className="p-2 rounded-lg text-[#BCB09A] hover:text-[#F0D9A3] hover:bg-[#17130C] disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Mail className={`w-4 h-4 ${sendingId === g.id ? 'animate-pulse' : ''}`} />
                          </button>
                          {g.attendanceStatus !== 'present' && (
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(g, 'present')}
                              title="Marquer présent"
                              className="p-2 rounded-lg text-emerald-400 hover:bg-emerald-500/10"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(g)}
                              title="Supprimer"
                              className="p-2 rounded-lg text-[#BCB09A] hover:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[#D8B66E]/15 flex items-center justify-between text-xs text-[#BCB09A]">
            <span className="tabular-nums">{totalCount} invité(s) au total</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded border border-[#D8B66E]/20 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="tabular-nums">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded border border-[#D8B66E]/20 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MANUAL CREATE MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 overflow-y-auto">
          <div className="w-full max-w-lg bg-[#241D12] border border-[#D8B66E]/30 rounded-xl p-6 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#F4EEDF]">
                {createdGuest ? 'QR Code généré' : 'Enregistrer un invité'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setCreatedGuest(null);
                  if (searchParams.get('action')) {
                    searchParams.delete('action');
                    setSearchParams(searchParams);
                  }
                }}
                className="p-1.5 text-[#BCB09A] hover:text-[#F4EEDF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdGuest ? (
              <QrPassCard
                token={createdGuest.qrToken}
                passCode={createdGuest.passCode}
                firstName={createdGuest.firstName}
                lastName={createdGuest.lastName}
                eventTitle={createdGuest.eventTitle}
                eventTheme=""
                eventDate={createdGuest.eventDate}
                startTime={createdGuest.startTime}
                venue={createdGuest.venue}
                recipientPhone={createdGuest.phone}
                compact
              />
            ) : (
              <form onSubmit={handleCreateGuest} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                    Événement *
                  </label>
                  <select
                    required
                    value={cEventId}
                    onChange={(e) => setCEventId(e.target.value)}
                    className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2.5 text-sm text-[#F4EEDF]"
                  >
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Nom *</label>
                    <input
                      type="text"
                      required
                      value={cLastName}
                      onChange={(e) => setCLastName(e.target.value)}
                      className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2.5 text-sm text-[#F4EEDF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                      Prénom *
                    </label>
                    <input
                      type="text"
                      required
                      value={cFirstName}
                      onChange={(e) => setCFirstName(e.target.value)}
                      className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2.5 text-sm text-[#F4EEDF]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                    Téléphone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2.5 text-sm text-[#F4EEDF] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                    E-mail (facultatif)
                  </label>
                  <input
                    type="email"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3 py-2.5 text-sm text-[#F4EEDF]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={cSubmitting}
                  className="w-full py-3 rounded-lg bg-[#D8B66E] text-[#17130C] text-sm font-semibold hover:bg-[#F0D9A3] disabled:opacity-60"
                >
                  {cSubmitting ? 'Enregistrement...' : 'Enregistrer et créer le QR Code'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* GUEST DETAIL MODAL */}
      {detailGuest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 overflow-y-auto">
          <div className="w-full max-w-3xl bg-[#17130C] border border-[#D8B66E]/30 rounded-xl p-6 space-y-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-semibold text-[#F4EEDF]">
                  {detailGuest.firstName} {detailGuest.lastName}
                </h2>
                <p className="text-xs text-[#BCB09A] mt-1 tabular-nums">
                  {detailGuest.phone}
                  {detailGuest.email ? ` · ${detailGuest.email}` : ''} · Origine :{' '}
                  {getSourceLabel(detailGuest.registrationSource)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailGuest(null)}
                className="p-1.5 text-[#BCB09A] hover:text-[#F4EEDF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-6">
                <QrPassCard
                  token={detailGuest.qrToken}
                  passCode={detailGuest.passCode}
                  firstName={detailGuest.firstName}
                  lastName={detailGuest.lastName}
                  eventTitle={detailGuest.eventTitle}
                  eventTheme=""
                  eventDate={detailGuest.eventDate}
                  startTime={detailGuest.startTime}
                  venue={detailGuest.venue}
                  recipientPhone={detailGuest.phone}
                  compact
                />
              </div>

              <div className="md:col-span-6 space-y-5">
                <div className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-5 space-y-3">
                  <p className="text-xs text-[#BCB09A]">Statut actuel</p>
                  <p
                    className={`text-xl font-semibold ${
                      detailGuest.attendanceStatus === 'present'
                        ? 'text-emerald-400'
                        : detailGuest.attendanceStatus === 'absent'
                        ? 'text-rose-400'
                        : 'text-[#D8B66E]'
                    }`}
                  >
                    {getStatusLabel(detailGuest.attendanceStatus)}
                  </p>
                  {detailGuest.checkedInAt && (
                    <p className="text-xs text-[#BCB09A] tabular-nums">
                      Arrivée enregistrée le {formatDateTime(detailGuest.checkedInAt)}
                      {detailGuest.checkedInByName ? ` par ${detailGuest.checkedInByName}` : ''}
                    </p>
                  )}

                  <div className="pt-3 flex flex-wrap gap-2">
                    {(['registered', 'present', 'absent'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={detailGuest.attendanceStatus === s}
                        onClick={() => void handleStatusChange(detailGuest, s)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          detailGuest.attendanceStatus === s
                            ? 'border-[#D8B66E]/50 text-[#F0D9A3] bg-[#D8B66E]/10 cursor-default'
                            : 'border-[#BCB09A]/25 text-[#BCB09A] hover:text-[#F4EEDF]'
                        }`}
                      >
                        {getStatusLabel(s)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-5 space-y-3">
                  <h3 className="text-xs font-semibold text-[#F0D9A3]">Historique des contrôles</h3>
                  {detailLogs.length > 0 ? (
                    <div className="divide-y divide-[#D8B66E]/10 text-xs">
                      {detailLogs.map((log) => (
                        <div key={log.id} className="py-2.5 space-y-0.5">
                          <p className="text-[#F4EEDF] font-medium">
                            {getStatusLabel(log.newStatus)} — par {log.performedByName}
                          </p>
                          <p className="text-[#BCB09A] tabular-nums">
                            {formatDateTime(log.performedAt)}
                          </p>
                          {log.notes && <p className="text-[#BCB09A] italic">{log.notes}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#BCB09A]">Aucun changement de statut enregistré.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
