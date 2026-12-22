import { useEffect, useState } from 'react';
import { Save, Upload, Plus, X } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { authFetch } from '../../lib/firebase.ts';
import type { SiteContentSettings } from '../../lib/types.ts';
import { toastError, toastSuccess } from '../../lib/format.ts';

interface ContentPageProps {
  onContentSaved: (content: SiteContentSettings) => void;
}

export function ContentPage({ onContentSaved }: ContentPageProps) {
  const [form, setForm] = useState<SiteContentSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    authFetch('/api/admin/settings')
      .then((res) => res.json())
      .then((data) => {
        if (data.content) setForm(data.content);
      })
      .catch(() => toastError('Impossible de charger le contenu.'));
  }, []);

  const handleLogoUpload = (file: File | undefined) => {
    if (!file || !form) return;
    if (!file.type.startsWith('image/') || file.size > 1024 * 1024) {
      toastError('Image invalide', 'Choisissez une image PNG/JPG/WebP de moins de 1 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm({ ...form, logoUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Sauvegarde impossible', data.error);
        return;
      }
      onContentSaved(data.content);
      toastSuccess('Contenu du site mis à jour');
    } catch {
      toastError('Erreur réseau');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout title="Contenu du site">
      {!form ? (
        <p className="py-12 text-center text-sm text-[#A5B0C0]">Chargement...</p>
      ) : (
        <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
          <div className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-6 space-y-5">
            <h2 className="text-sm font-semibold text-[#F0D9A3]">Identité de l’organisation</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Nom de l’organisation</label>
                <input
                  required
                  value={form.organizationName}
                  onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Slogan</label>
                <input
                  value={form.slogan}
                  onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Devise secondaire</label>
                <input
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Message d’invitation</label>
                <input
                  value={form.invitationBanner}
                  onChange={(e) => setForm({ ...form, invitationBanner: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#A5B0C0] mb-1">Texte de présentation</label>
              <textarea
                rows={4}
                value={form.presentationText}
                onChange={(e) => setForm({ ...form, presentationText: e.target.value })}
                className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-[#A5B0C0]">Logo personnalisé (facultatif)</label>
              <div className="flex flex-wrap items-center gap-3">
                {form.logoUrl && (
                  <img
                    src={form.logoUrl}
                    alt="Aperçu du logo"
                    className="w-12 h-12 rounded-full object-contain bg-white p-1 border border-[#D8B66E]/45"
                    referrerPolicy="no-referrer"
                  />
                )}
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D8B66E]/30 text-xs font-medium text-[#F0D9A3] cursor-pointer hover:bg-[#101827]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer un logo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                  />
                </label>
                {form.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logoUrl: '' })}
                    className="text-xs text-[#A5B0C0] hover:text-rose-300"
                  >
                    Revenir au monogramme par défaut
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F0D9A3]">Informations pratiques</h2>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    practicalInfo: [...form.practicalInfo, { label: '', value: '' }],
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-[#D8B66E] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </button>
            </div>

            {form.practicalInfo.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  placeholder="Libellé"
                  value={item.label}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      practicalInfo: form.practicalInfo.map((p, i) =>
                        i === idx ? { ...p, label: e.target.value } : p,
                      ),
                    })
                  }
                  className="col-span-4 rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-xs text-[#F4EEDF]"
                />
                <input
                  placeholder="Détail"
                  value={item.value}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      practicalInfo: form.practicalInfo.map((p, i) =>
                        i === idx ? { ...p, value: e.target.value } : p,
                      ),
                    })
                  }
                  className="col-span-7 rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-xs text-[#F4EEDF]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      practicalInfo: form.practicalInfo.filter((_, i) => i !== idx),
                    })
                  }
                  className="col-span-1 p-1.5 text-[#A5B0C0] hover:text-rose-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#F0D9A3]">Contacts & réseaux sociaux</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Téléphone principal</label>
                <input
                  value={form.phonePrimary}
                  onChange={(e) => setForm({ ...form, phonePrimary: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Téléphone secondaire</label>
                <input
                  value={form.phoneSecondary}
                  onChange={(e) => setForm({ ...form, phoneSecondary: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">E-mail de contact</label>
                <input
                  type="email"
                  value={form.emailContact}
                  onChange={(e) => setForm({ ...form, emailContact: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Numéro WhatsApp</label>
                <input
                  value={form.whatsappNumber}
                  onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Lien Facebook</label>
                <input
                  value={form.facebookUrl}
                  onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A5B0C0] mb-1">Lien Instagram</label>
                <input
                  value={form.instagramUrl}
                  onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-[#A5B0C0] mb-1">Lien YouTube</label>
                <input
                  value={form.youtubeUrl}
                  onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3 py-2 text-sm text-[#F4EEDF]"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Enregistrement...' : 'Enregistrer les modifications'}</span>
          </button>
        </form>
      )}
    </AdminLayout>
  );
}
