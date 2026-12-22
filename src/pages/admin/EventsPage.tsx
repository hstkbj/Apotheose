import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Eye,
  EyeOff,
  Upload,
} from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { authFetch } from '../../lib/supabase.ts';
import type { ProgrammeItem, PublicEvent } from '../../lib/types.ts';
import {
  confirmAction,
  formatEventDate,
  formatStartTime,
  toastError,
  toastSuccess,
} from '../../lib/format.ts';

interface EventFormState {
  id?: string;
  title: string;
  theme: string;
  slug: string;
  subtitle: string;
  description: string;
  themeDescription: string;
  coverImage: string;
  eventDate: string;
  startTime: string;
  timezone: string;
  venue: string;
  address: string;
  directionsText: string;
  programme: ProgrammeItem[];
  phonePrimary: string;
  phoneSecondary: string;
  status: 'draft' | 'published' | 'archived';
}

const EMPTY_FORM: EventFormState = {
  title: '',
  theme: '',
  slug: '',
  subtitle: 'SpiritGrowth présente',
  description: '',
  themeDescription: '',
  coverImage: '/src/assets/images/hero_worship_sanctuary_1797930830042.jpg',
  eventDate: '2026-12-27',
  startTime: '15:00',
  timezone: 'Africa/Porto-Novo',
  venue: "Centre Mont Sion de l'église MIERS",
  address: '',
  directionsText: '',
  programme: [{ time: '15:00', title: 'Ouverture', description: '' }],
  phonePrimary: '0159031452',
  phoneSecondary: '0159326270',
  status: 'draft',
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

const STATUS_LABEL: Record<string, string> = {
  published: 'Publié',
  draft: 'Brouillon',
  archived: 'Archivé',
};

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(searchParams.get('action') === 'new');
  const [form, setForm] = useState<EventFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/events');
      const data = await res.json().catch(() => ({}));
      if (res.ok) setEvents(data.events || []);
      else toastError('Erreur', data.error);
    } catch {
      toastError('Erreur réseau');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (ev: PublicEvent) => {
    setForm({
      id: ev.id,
      title: ev.title,
      theme: ev.theme,
      slug: ev.slug,
      subtitle: ev.subtitle || '',
      description: ev.description,
      themeDescription: ev.themeDescription || '',
      coverImage: ev.coverImage || '',
      eventDate: ev.eventDate,
      startTime: ev.startTime,
      timezone: ev.timezone || 'Africa/Porto-Novo',
      venue: ev.venue,
      address: ev.address,
      directionsText: (ev.directions || []).join('\n'),
      programme: ev.programme && ev.programme.length > 0 ? ev.programme : [],
      phonePrimary: ev.phonePrimary || '',
      phoneSecondary: ev.phoneSecondary || '',
      status: ev.status,
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    if (searchParams.get('action')) {
      searchParams.delete('action');
      setSearchParams(searchParams);
    }
  };

  const handleCoverUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toastError('Format invalide', 'Veuillez sélectionner une image (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toastError('Fichier trop lourd', 'Taille maximale autorisée : 2 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, coverImage: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        theme: form.theme,
        slug: form.slug || slugify(form.title),
        subtitle: form.subtitle,
        description: form.description,
        themeDescription: form.themeDescription,
        coverImage: form.coverImage,
        eventDate: form.eventDate,
        startTime: form.startTime,
        timezone: form.timezone,
        venue: form.venue,
        address: form.address,
        directions: form.directionsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        programme: form.programme.filter((p) => p.time.trim() && p.title.trim()),
        phonePrimary: form.phonePrimary,
        phoneSecondary: form.phoneSecondary,
        status: form.status,
      };

      const res = await authFetch(form.id ? `/api/admin/events/${form.id}` : '/api/admin/events', {
        method: form.id ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Enregistrement impossible', data.error);
        return;
      }
      toastSuccess(form.id ? 'Événement mis à jour' : 'Événement créé');
      closeModal();
      void loadEvents();
    } catch {
      toastError('Erreur réseau');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (ev: PublicEvent) => {
    const nextStatus = ev.status === 'published' ? 'draft' : 'published';
    try {
      const res = await authFetch(`/api/admin/events/${ev.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Erreur', data.error);
        return;
      }
      toastSuccess(nextStatus === 'published' ? 'Événement publié' : 'Événement dépublié');
      void loadEvents();
    } catch {
      toastError('Erreur réseau');
    }
  };

  const handleDelete = async (ev: PublicEvent) => {
    const ok = await confirmAction({
      title: `Supprimer « ${ev.title} » ?`,
      text: 'Toutes les inscriptions et historiques associés à cet événement seront supprimés.',
      confirmText: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await authFetch(`/api/admin/events/${ev.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Suppression impossible', data.error);
        return;
      }
      toastSuccess('Événement supprimé');
      void loadEvents();
    } catch {
      toastError('Erreur réseau');
    }
  };

  return (
    <AdminLayout
      title="Gestion des événements"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold hover:bg-[#F0D9A3] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvel événement</span>
        </button>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <div className="py-16 text-center text-sm text-[#A5B0C0]">
            Chargement des événements...
          </div>
        ) : events.length === 0 ? (
          <div className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-12 text-center space-y-4">
            <p className="text-sm text-[#A5B0C0]">Aucun événement créé pour le moment.</p>
            <button
              type="button"
              onClick={openCreate}
              className="px-5 py-2.5 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold"
            >
              Créer le premier événement
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="h-44 bg-[#101827] relative overflow-hidden">
                  {ev.coverImage ? (
                    <img
                      src={ev.coverImage}
                      alt={ev.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#182438] via-transparent to-transparent" />
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#A5B0C0]">
                      <span>
                        {STATUS_LABEL[ev.status] || ev.status} · {formatEventDate(ev.eventDate)} ·{' '}
                        <span className="tabular-nums">{formatStartTime(ev.startTime)}</span>
                      </span>
                    </div>
                    <h2 className="mt-2 font-display text-3xl font-semibold text-[#F4EEDF]">
                      {ev.title}
                    </h2>
                    <p className="text-sm text-[#D8B66E] italic">{ev.theme}</p>
                    <p className="mt-2 text-xs text-[#A5B0C0]">{ev.venue}</p>

                    <div className="mt-4 pt-4 border-t border-[#D8B66E]/15 grid grid-cols-4 gap-2 text-center">
                      <div>
                        <p className="font-mono tabular-nums text-lg font-semibold text-[#F4EEDF]">
                          {ev.guestTotal ?? 0}
                        </p>
                        <p className="text-[11px] text-[#A5B0C0]">Inscrits</p>
                      </div>
                      <div>
                        <p className="font-mono tabular-nums text-lg font-semibold text-emerald-400">
                          {ev.presentTotal ?? 0}
                        </p>
                        <p className="text-[11px] text-[#A5B0C0]">Présents</p>
                      </div>
                      <div>
                        <p className="font-mono tabular-nums text-lg font-semibold text-[#D8B66E]">
                          {ev.registeredTotal ?? 0}
                        </p>
                        <p className="text-[11px] text-[#A5B0C0]">Attente</p>
                      </div>
                      <div>
                        <p className="font-mono tabular-nums text-lg font-semibold text-rose-400">
                          {ev.absentTotal ?? 0}
                        </p>
                        <p className="text-[11px] text-[#A5B0C0]">Absents</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D8B66E]/15">
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold hover:bg-[#F0D9A3]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePublish(ev)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8B66E]/30 text-xs font-medium text-[#F4EEDF] hover:bg-[#101827]"
                    >
                      {ev.status === 'published' ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Dépublier</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Publier</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(ev)}
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-rose-300 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto">
          <div className="w-full max-w-3xl bg-[#101827] border border-[#D8B66E]/30 rounded-xl p-6 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-3xl font-semibold text-[#F4EEDF]">
                {form.id ? 'Modifier l’événement' : 'Créer un événement'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 text-[#A5B0C0] hover:text-[#F4EEDF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Titre *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => {
                      const title = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        title,
                        slug: prev.id ? prev.slug : slugify(title),
                      }));
                    }}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Thème *</label>
                  <input
                    required
                    value={form.theme}
                    onChange={(e) => setForm((p) => ({ ...p, theme: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Slug URL *</label>
                  <input
                    required
                    value={form.slug}
                    onChange={(e) => setForm((p) => ({ ...p, slug: slugify(e.target.value) }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={form.eventDate}
                    onChange={(e) => setForm((p) => ({ ...p, eventDate: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Heure *</label>
                  <input
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                    Sur-titre (ex. SpiritGrowth présente)
                  </label>
                  <input
                    value={form.subtitle}
                    onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Statut</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        status: e.target.value as EventFormState['status'],
                      }))
                    }
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  >
                    <option value="draft">Brouillon</option>
                    <option value="published">Publié</option>
                    <option value="archived">Archivé</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                  Description de l’événement *
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                  Présentation du thème
                </label>
                <textarea
                  rows={3}
                  value={form.themeDescription}
                  onChange={(e) => setForm((p) => ({ ...p, themeDescription: e.target.value }))}
                  className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Lieu *</label>
                  <input
                    required
                    value={form.venue}
                    onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">Adresse *</label>
                  <input
                    required
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                  Indications d’accès (une étape par ligne)
                </label>
                <textarea
                  rows={3}
                  value={form.directionsText}
                  onChange={(e) => setForm((p) => ({ ...p, directionsText: e.target.value }))}
                  className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#F0D9A3]">Programme</label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        programme: [...p.programme, { time: '', title: '', description: '' }],
                      }))
                    }
                    className="text-xs text-[#D8B66E] hover:underline"
                  >
                    + Ajouter une étape
                  </button>
                </div>
                {form.programme.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-start">
                    <input
                      placeholder="15:00"
                      value={item.time}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          programme: p.programme.map((it, i) =>
                            i === idx ? { ...it, time: e.target.value } : it,
                          ),
                        }))
                      }
                      className="col-span-3 sm:col-span-2 rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-2.5 py-2 text-xs text-[#F4EEDF] font-mono"
                    />
                    <input
                      placeholder="Titre"
                      value={item.title}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          programme: p.programme.map((it, i) =>
                            i === idx ? { ...it, title: e.target.value } : it,
                          ),
                        }))
                      }
                      className="col-span-8 sm:col-span-4 rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-2.5 py-2 text-xs text-[#F4EEDF]"
                    />
                    <input
                      placeholder="Description"
                      value={item.description}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          programme: p.programme.map((it, i) =>
                            i === idx ? { ...it, description: e.target.value } : it,
                          ),
                        }))
                      }
                      className="col-span-11 sm:col-span-5 rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-2.5 py-2 text-xs text-[#F4EEDF]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          programme: p.programme.filter((_, i) => i !== idx),
                        }))
                      }
                      className="col-span-1 p-2 text-[#A5B0C0] hover:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#F0D9A3]">
                  Image de couverture (URL ou téléversement &lt; 2 Mo)
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    value={form.coverImage.startsWith('data:') ? '' : form.coverImage}
                    onChange={(e) => setForm((p) => ({ ...p, coverImage: e.target.value }))}
                    placeholder="/src/assets/images/... ou https://..."
                    className="flex-1 rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                  />
                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#D8B66E]/35 text-xs font-medium text-[#F0D9A3] cursor-pointer hover:bg-[#182438] whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choisir un fichier</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                    Téléphone principal
                  </label>
                  <input
                    value={form.phonePrimary}
                    onChange={(e) => setForm((p) => ({ ...p, phonePrimary: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1">
                    Téléphone secondaire
                  </label>
                  <input
                    value={form.phoneSecondary}
                    onChange={(e) => setForm((p) => ({ ...p, phoneSecondary: e.target.value }))}
                    className="w-full rounded-lg bg-[#182438] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#D8B66E]/15">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 rounded-lg border border-[#A5B0C0]/30 text-sm text-[#F4EEDF]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] disabled:opacity-60"
                >
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
