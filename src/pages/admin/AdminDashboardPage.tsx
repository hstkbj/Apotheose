import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { QrCode, UserPlus, CalendarPlus, Users, RefreshCw } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { authFetch } from '../../lib/supabase.ts';
import { formatDateTime, getStatusLabel } from '../../lib/format.ts';
import { useAuth } from '../../context/AuthContext.tsx';

interface DashboardData {
  stats: {
    totalEvents: number;
    publishedEvents: number;
    totalGuests: number;
    presentCount: number;
    absentCount: number;
    registeredCount: number;
    attendanceRate: number;
    unreadMessages: number;
  };
  statusDistribution: Array<{ name: string; value: number; color: string }>;
  eventBreakdown: Array<{
    eventId: string;
    title: string;
    total: number;
    present: number;
    absent: number;
    registered: number;
  }>;
  recentRegistrations: Array<{
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
    passCode: string;
    attendanceStatus: string;
    registeredAt: string;
    eventTitle: string;
  }>;
  recentLogs: Array<{
    id: string;
    action: string;
    newStatus: string;
    performedByName: string;
    performedAt: string;
    firstName: string;
    lastName: string;
    eventTitle: string;
  }>;
  events: Array<{ id: string; title: string; status: string; eventDate: string }>;
}

export function AdminDashboardPage() {
  const { profile } = useAuth();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (eventId: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
      const res = await authFetch(`/api/admin/dashboard${qs}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Impossible de charger les statistiques.');
        return;
      }
      setData(json);
    } catch {
      setError('Erreur réseau lors du chargement du tableau de bord.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!profile) return;
    void loadDashboard(selectedEventId);
  }, [profile, selectedEventId, loadDashboard]);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  return (
    <AdminLayout
      title="Tableau de bord"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard(selectedEventId)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8B66E]/25 text-xs font-medium text-[#F4EEDF] hover:bg-[#241D12] whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
          <Link
            to="/admin/check-in"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D8B66E] text-[#17130C] text-xs font-semibold hover:bg-[#F0D9A3] whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Scanner un QR</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-8">
        {/* Filter + Quick actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="dash-event-filter" className="text-xs text-[#BCB09A]">
              Événement :
            </label>
            <select
              id="dash-event-filter"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="rounded-lg bg-[#241D12] border border-[#D8B66E]/25 px-3 py-2 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
            >
              <option value="">Tous les événements</option>
              {data?.events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/guests?action=new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8B66E]/30 bg-[#241D12] text-xs font-medium text-[#F4EEDF] hover:border-[#D8B66E] whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#D8B66E]" />
              <span>Ajouter un invité</span>
            </Link>
            {isAdmin && (
              <Link
                to="/admin/events?action=new"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8B66E]/30 bg-[#241D12] text-xs font-medium text-[#F4EEDF] hover:border-[#D8B66E] whitespace-nowrap"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#D8B66E]" />
                <span>Nouvel événement</span>
              </Link>
            )}
            <Link
              to="/admin/guests"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8B66E]/30 bg-[#241D12] text-xs font-medium text-[#F4EEDF] hover:border-[#D8B66E] whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-[#D8B66E]" />
              <span>Participants</span>
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total inscrits', value: data?.stats.totalGuests ?? 0, accent: 'text-[#F4EEDF]' },
            { label: 'Présents validés', value: data?.stats.presentCount ?? 0, accent: 'text-emerald-400' },
            { label: 'Restant à contrôler', value: data?.stats.registeredCount ?? 0, accent: 'text-[#D8B66E]' },
            { label: 'Absents', value: data?.stats.absentCount ?? 0, accent: 'text-rose-400' },
            {
              label: 'Taux de présence',
              value: `${data?.stats.attendanceRate ?? 0}%`,
              accent: 'text-[#F0D9A3]',
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-5"
            >
              <p className="text-xs text-[#BCB09A]">{kpi.label}</p>
              <p className={`mt-2 text-3xl font-semibold font-mono tabular-nums ${kpi.accent}`}>
                {loading ? '—' : kpi.value}
              </p>
            </div>
          ))}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-6">
            <h2 className="text-sm font-semibold text-[#F4EEDF] mb-1">
              Répartition des présences
            </h2>
            <p className="text-xs text-[#BCB09A] mb-5">Données réelles enregistrées</p>

            {data && data.stats.totalGuests > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.statusDistribution.filter((d) => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {data.statusDistribution
                        .filter((d) => d.value > 0)
                        .map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#17130C',
                        border: '1px solid rgba(216,182,110,0.35)',
                        borderRadius: '8px',
                        color: '#F4EEDF',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-[#BCB09A]">
                  {data.statusDistribution.map((s) => (
                    <span key={s.name} className="inline-flex items-center gap-1.5 tabular-nums">
                      <span
                        className="w-2.5 h-2.5 rounded-sm inline-block"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>
                        {s.name} : <strong className="text-[#F4EEDF]">{s.value}</strong>
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-[#BCB09A] gap-3">
                <p>Aucune inscription enregistrée pour l’instant.</p>
                <Link
                  to="/admin/guests?action=new"
                  className="text-xs font-medium text-[#D8B66E] hover:underline"
                >
                  Enregistrer un premier invité
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-6">
            <h2 className="text-sm font-semibold text-[#F4EEDF] mb-1">
              Inscriptions par événement
            </h2>
            <p className="text-xs text-[#BCB09A] mb-5">
              {data?.stats.totalEvents ?? 0} événement(s) · {data?.stats.publishedEvents ?? 0}{' '}
              publié(s) · {data?.stats.unreadMessages ?? 0} message(s) non traité(s)
            </p>

            {data && data.eventBreakdown.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.eventBreakdown} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(165,176,192,0.12)" />
                    <XAxis
                      dataKey="title"
                      stroke="#BCB09A"
                      tick={{ fontSize: 12, fill: '#BCB09A' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      stroke="#BCB09A"
                      tick={{ fontSize: 12, fill: '#BCB09A' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#17130C',
                        border: '1px solid rgba(216,182,110,0.35)',
                        borderRadius: '8px',
                        color: '#F4EEDF',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="registered" name="Inscrits" fill="#D8B66E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="present" name="Présents" fill="#22C55E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="absent" name="Absents" fill="#EF4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-sm text-[#BCB09A]">
                Aucun événement disponible.
              </div>
            )}
          </div>
        </div>

        {/* Recent Lists */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#D8B66E]/15 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4EEDF]">Dernières inscriptions</h2>
              <Link to="/admin/guests" className="text-xs text-[#D8B66E] hover:underline">
                Voir tout
              </Link>
            </div>
            {data && data.recentRegistrations.length > 0 ? (
              <div className="divide-y divide-[#D8B66E]/10">
                {data.recentRegistrations.map((g) => (
                  <div
                    key={g.id}
                    className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#F4EEDF] truncate">
                        {g.firstName} {g.lastName}
                      </p>
                      <p className="text-xs text-[#BCB09A] truncate">
                        {g.phone} · {g.eventTitle} · {g.passCode}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-medium ${
                          g.attendanceStatus === 'present'
                            ? 'text-emerald-400'
                            : g.attendanceStatus === 'absent'
                            ? 'text-rose-400'
                            : 'text-[#D8B66E]'
                        }`}
                      >
                        {getStatusLabel(g.attendanceStatus)}
                      </p>
                      <p className="text-[11px] text-[#BCB09A] tabular-nums">
                        {formatDateTime(g.registeredAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-6 py-10 text-center text-sm text-[#BCB09A]">
                Aucune inscription récente.
              </div>
            )}
          </div>

          <div className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#D8B66E]/15 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4EEDF]">Derniers contrôles</h2>
              <Link to="/admin/check-in" className="text-xs text-[#D8B66E] hover:underline">
                Ouvrir le scanner
              </Link>
            </div>
            {data && data.recentLogs.length > 0 ? (
              <div className="divide-y divide-[#D8B66E]/10">
                {data.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#F4EEDF] truncate">
                        {log.firstName} {log.lastName}
                      </p>
                      <p className="text-xs text-[#BCB09A] truncate">
                        Par {log.performedByName} · {log.eventTitle}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-medium ${
                          log.newStatus === 'present'
                            ? 'text-emerald-400'
                            : log.newStatus === 'absent'
                            ? 'text-rose-400'
                            : 'text-[#D8B66E]'
                        }`}
                      >
                        {getStatusLabel(log.newStatus)}
                      </p>
                      <p className="text-[11px] text-[#BCB09A] tabular-nums">
                        {formatDateTime(log.performedAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-6 py-10 text-center text-sm text-[#BCB09A]">
                Aucun contrôle de présence enregistré.
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
