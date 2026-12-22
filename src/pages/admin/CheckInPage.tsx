import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import {
  Camera,
  CameraOff,
  Search,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  ScanLine,
} from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { QrPassCard } from '../../components/QrPassCard.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { parseScannedQr } from '../../shared/vcard.ts';
import type { AdminGuestRow, PublicEvent } from '../../lib/types.ts';
import {
  formatDateTime,
  formatTimeOnly,
  getStatusLabel,
  toastError,
  toastSuccess,
} from '../../lib/format.ts';

type CheckInTab = 'camera' | 'manual' | 'quick';

interface LookupGuest {
  id: string;
  eventId: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  passCode: string;
  attendanceStatus: 'registered' | 'present' | 'absent';
  checkedInAt: string | null;
  checkedInByName?: string | null;
  eventTitle: string;
  eventDate: string;
  startTime: string;
  venue: string;
}

type ScanState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'valid'; guest: LookupGuest }
  | { kind: 'already_present'; guest: LookupGuest }
  | { kind: 'wrong_event'; guest: LookupGuest }
  | { kind: 'not_found'; raw: string }
  | { kind: 'whatsapp'; url: string }
  | { kind: 'validated'; guestName: string; time: string };

export function CheckInPage() {
  const [tab, setTab] = useState<CheckInTab>('camera');
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');

  // Scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastDecodedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanState, setScanState] = useState<ScanState>({ kind: 'idle' });
  const [validating, setValidating] = useState(false);

  // Manual search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AdminGuestRow[]>([]);
  const [searching, setSearching] = useState(false);

  // Quick register (also prefilled by vCard)
  const [qFirstName, setQFirstName] = useState('');
  const [qLastName, setQLastName] = useState('');
  const [qPhone, setQPhone] = useState('');
  const [qEmail, setQEmail] = useState('');
  const [qMarkPresent, setQMarkPresent] = useState(true);
  const [qSubmitting, setQSubmitting] = useState(false);
  const [qNotice, setQNotice] = useState<string | null>(null);
  const [createdPass, setCreatedPass] = useState<AdminGuestRow | null>(null);

  useEffect(() => {
    authFetch('/api/admin/events')
      .then((res) => res.json())
      .then((json) => {
        const list = (json.events || []) as PublicEvent[];
        setEvents(list);
        const pub = list.find((e) => e.status === 'published') || list[0];
        if (pub) setSelectedEventId(pub.id);
      })
      .catch(() => {});
  }, []);

  const stopCamera = useCallback(() => {
    if (controlsRef.current) {
      controlsRef.current.stop();
      controlsRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const processQrText = useCallback(
    async (rawText: string) => {
      const now = Date.now();
      if (lastDecodedRef.current.text === rawText && now - lastDecodedRef.current.at < 2500) {
        return;
      }
      lastDecodedRef.current = { text: rawText, at: now };

      const parsed = parseScannedQr(rawText);

      if (parsed.kind === 'vcard') {
        stopCamera();
        setQFirstName(parsed.firstName);
        setQLastName(parsed.lastName);
        setQPhone(parsed.phone);
        setQEmail(parsed.email);
        setCreatedPass(null);
        setQNotice(
          'Fiche de contact vCard détectée. Vérifiez et corrigez les informations avant d’enregistrer.',
        );
        setTab('quick');
        toastSuccess('Contact vCard prérempli');
        return;
      }

      if (parsed.kind === 'whatsapp_link') {
        setScanState({ kind: 'whatsapp', url: parsed.url });
        return;
      }

      if (parsed.kind === 'unknown') {
        setScanState({ kind: 'not_found', raw: rawText });
        return;
      }

      setScanState({ kind: 'checking' });
      try {
        const res = await authFetch('/api/admin/check-in/lookup', {
          method: 'POST',
          body: JSON.stringify({
            token: parsed.token,
            eventId: selectedEventId || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toastError('Erreur', data.error || 'Vérification impossible.');
          setScanState({ kind: 'idle' });
          return;
        }

        if (data.result === 'valid') {
          setScanState({ kind: 'valid', guest: data.guest });
        } else if (data.result === 'already_present') {
          setScanState({ kind: 'already_present', guest: data.guest });
        } else if (data.result === 'wrong_event') {
          setScanState({ kind: 'wrong_event', guest: data.guest });
        } else {
          setScanState({ kind: 'not_found', raw: rawText });
        }
      } catch {
        toastError('Erreur réseau', 'Impossible de joindre le serveur.');
        setScanState({ kind: 'idle' });
      }
    },
    [selectedEventId, stopCamera],
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setScanState({ kind: 'idle' });
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        "La caméra n'est pas disponible sur cet appareil ou navigateur. Utilisez la recherche manuelle.",
      );
      return;
    }

    try {
      const reader = new BrowserQRCodeReader();
      setCameraActive(true);

      // Give React one frame to mount video element
      await new Promise((r) => setTimeout(r, 80));
      if (!videoRef.current) return;

      const controls = await reader.decodeFromConstraints(
        {
          video: {
            facingMode: { ideal: 'environment' },
          },
        },
        videoRef.current,
        (result) => {
          if (result) {
            void processQrText(result.getText());
          }
        },
      );
      controlsRef.current = controls;
    } catch (err) {
      console.error('Camera start failed:', err);
      setCameraActive(false);
      setCameraError(
        "Accès à la caméra refusé ou indisponible. Autorisez la caméra dans votre navigateur ou utilisez la recherche manuelle.",
      );
    }
  }, [processQrText, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const handleValidatePresence = async (guestId: string, guestName: string) => {
    setValidating(true);
    try {
      const res = await authFetch('/api/admin/check-in/validate', {
        method: 'POST',
        body: JSON.stringify({ guestId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) {
          toastError('Déjà validé', data.error);
        } else {
          toastError('Validation impossible', data.error);
        }
        return;
      }
      const timeStr = formatTimeOnly(data.guest?.checkedInAt || new Date().toISOString());
      setScanState({ kind: 'validated', guestName, time: timeStr });
      toastSuccess(`Présence validée : ${guestName}`);

      // Refresh manual search list if visible
      if (searchResults.length > 0) {
        setSearchResults((prev) =>
          prev.map((row) =>
            row.id === guestId
              ? { ...row, attendanceStatus: 'present', checkedInAt: data.guest?.checkedInAt }
              : row,
          ),
        );
      }
    } catch {
      toastError('Erreur réseau', 'Impossible de valider la présence.');
    } finally {
      setValidating(false);
    }
  };

  const handleManualSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSearching(true);
    try {
      const params = new URLSearchParams();
      if (selectedEventId) params.set('eventId', selectedEventId);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      params.set('limit', '20');
      const res = await authFetch(`/api/admin/guests?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSearchResults(data.guests || []);
      } else {
        toastError('Recherche échouée', data.error);
      }
    } catch {
      toastError('Erreur réseau');
    } finally {
      setSearching(false);
    }
  };

  const handleQuickRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      toastError('Sélectionnez un événement');
      return;
    }
    setQSubmitting(true);
    setQNotice(null);
    try {
      const res = await authFetch('/api/admin/guests', {
        method: 'POST',
        body: JSON.stringify({
          eventId: selectedEventId,
          firstName: qFirstName,
          lastName: qLastName,
          phone: qPhone,
          email: qEmail,
          source: 'scan',
          markPresent: qMarkPresent,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Enregistrement impossible', data.error);
        return;
      }
      setCreatedPass(data.guest);
      setQFirstName('');
      setQLastName('');
      setQPhone('');
      setQEmail('');
      toastSuccess(
        qMarkPresent
          ? 'Invité enregistré et marqué présent'
          : 'Invité enregistré avec QR Code',
      );
    } catch {
      toastError('Erreur réseau');
    } finally {
      setQSubmitting(false);
    }
  };

  return (
    <AdminLayout title="Contrôle des présences (QR)">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Event selector & Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="checkin-event" className="text-xs text-[#A5B0C0] whitespace-nowrap">
              Événement actif :
            </label>
            <select
              id="checkin-event"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="rounded-lg bg-[#182438] border border-[#D8B66E]/25 px-3 py-2 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
            >
              <option value="">Tous les événements</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex p-1 rounded-lg bg-[#182438] border border-[#D8B66E]/20">
            {[
              { id: 'camera' as const, label: 'Caméra QR', icon: Camera },
              { id: 'manual' as const, label: 'Recherche', icon: Search },
              { id: 'quick' as const, label: 'Ajout rapide', icon: UserPlus },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== 'camera') stopCamera();
                    setTab(item.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#D8B66E] text-[#101827] font-semibold'
                      : 'text-[#A5B0C0] hover:text-[#F4EEDF]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* CAMERA TAB */}
        {tab === 'camera' && (
          <div className="space-y-5">
            <div className="border border-[#D8B66E]/25 bg-[#182438] rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F4EEDF]">Scanner un QR Code</h2>
                  <p className="text-xs text-[#A5B0C0]">
                    Accepte les billets SpiritGrowth et les QR Codes de contact vCard.
                  </p>
                </div>

                {cameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-500/40 text-rose-300 text-xs font-semibold hover:bg-rose-500/10"
                  >
                    <CameraOff className="w-4 h-4" />
                    <span>Arrêter la caméra</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold hover:bg-[#F0D9A3]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Activer la caméra</span>
                  </button>
                )}
              </div>

              {cameraError && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span>{cameraError}</span>
                  <button
                    type="button"
                    onClick={() => setTab('manual')}
                    className="px-3.5 py-2 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Recherche manuelle
                  </button>
                </div>
              )}

              <div className="relative aspect-[4/3] sm:aspect-[16/9] max-h-[420px] w-full rounded-xl overflow-hidden bg-[#0D1422] border border-[#D8B66E]/20 flex items-center justify-center">
                <video
                  ref={videoRef}
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  muted
                  playsInline
                />
                {!cameraActive && (
                  <div className="text-center px-6 space-y-3">
                    <ScanLine className="w-10 h-10 mx-auto text-[#D8B66E]/70" />
                    <p className="text-sm text-[#A5B0C0]">
                      Appuyez sur « Activer la caméra » pour commencer le contrôle des billets.
                    </p>
                  </div>
                )}
                {cameraActive && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <div className="w-52 h-52 sm:w-64 sm:h-64 border-2 border-[#D8B66E]/80 rounded-xl shadow-[0_0_0_9999px_rgba(16,24,39,0.45)]" />
                  </div>
                )}
              </div>
            </div>

            {/* Scan Result Panel */}
            {scanState.kind === 'checking' && (
              <div className="border border-[#D8B66E]/25 bg-[#182438] rounded-xl p-6 text-center text-sm text-[#A5B0C0]">
                Vérification sécurisée du jeton en cours...
              </div>
            )}

            {scanState.kind === 'valid' && (
              <div className="border border-emerald-500/40 bg-[#182438] rounded-xl p-6 space-y-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-emerald-400">
                      QR Code valide — invité inscrit
                    </p>
                    <h3 className="font-display text-3xl font-semibold text-[#F4EEDF] mt-1">
                      {scanState.guest.firstName} {scanState.guest.lastName}
                    </h3>
                    <p className="text-sm text-[#A5B0C0] mt-1 tabular-nums">
                      {scanState.guest.phone} · {scanState.guest.eventTitle} · Réf{' '}
                      {scanState.guest.passCode}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={validating}
                    onClick={() =>
                      void handleValidatePresence(
                        scanState.guest.id,
                        `${scanState.guest.firstName} ${scanState.guest.lastName}`,
                      )
                    }
                    className="py-3.5 px-5 rounded-lg bg-emerald-500 text-[#0B121E] text-sm font-bold hover:bg-emerald-400 disabled:opacity-60 transition-colors"
                  >
                    {validating ? 'Validation...' : 'VALIDER LA PRÉSENCE'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScanState({ kind: 'idle' })}
                    className="py-3.5 px-5 rounded-lg border border-[#A5B0C0]/30 text-[#F4EEDF] text-sm font-semibold hover:bg-[#101827] transition-colors"
                  >
                    ANNULER
                  </button>
                </div>
              </div>
            )}

            {scanState.kind === 'validated' && (
              <div className="border border-emerald-500/40 bg-emerald-500/10 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-base font-semibold text-[#F4EEDF]">
                      Présence enregistrée : {scanState.guestName}
                    </p>
                    <p className="text-xs text-emerald-200 tabular-nums">
                      Heure d’arrivée : {scanState.time}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScanState({ kind: 'idle' })}
                  className="px-4 py-2 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold whitespace-nowrap"
                >
                  Scanner le suivant
                </button>
              </div>
            )}

            {scanState.kind === 'already_present' && (
              <div className="border border-amber-500/45 bg-amber-500/10 rounded-xl p-6 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-7 h-7 text-amber-400 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-amber-200">QR Code déjà utilisé</p>
                    <h3 className="text-xl font-semibold text-[#F4EEDF] mt-0.5">
                      {scanState.guest.firstName} {scanState.guest.lastName}
                    </h3>
                    <p className="text-sm text-amber-100/90 mt-1 tabular-nums">
                      Déjà enregistré comme présent le {formatDateTime(scanState.guest.checkedInAt)}
                      {scanState.guest.checkedInByName
                        ? ` par ${scanState.guest.checkedInByName}`
                        : ''}
                      .
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScanState({ kind: 'idle' })}
                  className="px-4 py-2 rounded-lg border border-amber-400/40 text-xs font-semibold text-amber-100"
                >
                  Fermer et continuer
                </button>
              </div>
            )}

            {scanState.kind === 'wrong_event' && (
              <div className="border border-amber-500/45 bg-amber-500/10 rounded-xl p-6 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-7 h-7 text-amber-400 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-amber-200">
                      Ce billet correspond à un autre événement
                    </p>
                    <p className="text-sm text-[#F4EEDF] mt-1">
                      {scanState.guest.firstName} {scanState.guest.lastName} est inscrit à «{' '}
                      {scanState.guest.eventTitle} ».
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScanState({ kind: 'idle' })}
                  className="px-4 py-2 rounded-lg border border-amber-400/40 text-xs font-semibold text-amber-100"
                >
                  Fermer
                </button>
              </div>
            )}

            {scanState.kind === 'whatsapp' && (
              <div className="border border-[#D8B66E]/40 bg-[#182438] rounded-xl p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 text-[#D8B66E] shrink-0" />
                  <div>
                    <h3 className="text-base font-semibold text-[#F4EEDF]">
                      Lien WhatsApp détecté
                    </h3>
                    <p className="text-sm text-[#A5B0C0] mt-1 leading-relaxed">
                      Un QR Code de profil ou de discussion WhatsApp ne transmet pas automatiquement
                      le nom, le prénom ou le numéro de téléphone privé de l’invité. Vous pouvez
                      ouvrir WhatsApp ou enregistrer la personne manuellement.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <a
                    href={scanState.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ouvrir WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setTab('quick');
                    }}
                    className="px-4 py-2 rounded-lg border border-[#D8B66E]/35 text-xs font-medium text-[#F4EEDF]"
                  >
                    Enregistrer manuellement
                  </button>
                </div>
              </div>
            )}

            {scanState.kind === 'not_found' && (
              <div className="border border-rose-500/45 bg-rose-500/10 rounded-xl p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <XCircle className="w-7 h-7 text-rose-400 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-rose-200">
                      QR Code inconnu ou invalide
                    </p>
                    <p className="text-xs text-rose-100/80 mt-1">
                      Aucune inscription active ne correspond à ce code.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('manual')}
                    className="px-4 py-2 rounded-lg border border-[#F4EEDF]/30 text-xs font-semibold text-[#F4EEDF]"
                  >
                    Rechercher manuellement
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setTab('quick');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold"
                  >
                    Inscrire cet invité
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MANUAL SEARCH TAB */}
        {tab === 'manual' && (
          <div className="border border-[#D8B66E]/25 bg-[#182438] rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#F4EEDF]">
                Recherche manuelle d’un invité
              </h2>
              <p className="text-xs text-[#A5B0C0]">
                Recherchez par nom, prénom, numéro de téléphone ou code billet.
              </p>
            </div>

            <form onSubmit={handleManualSearch} className="flex flex-col sm:flex-row gap-3">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ex. Mensah, Rachel, 0159031452..."
                className="flex-1 rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#A5B0C0]/50 focus:border-[#D8B66E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                <span>{searching ? 'Recherche...' : 'Rechercher'}</span>
              </button>
            </form>

            {searchResults.length > 0 ? (
              <div className="divide-y divide-[#D8B66E]/15 border-t border-[#D8B66E]/15">
                {searchResults.map((g) => (
                  <div
                    key={g.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-[#F4EEDF]">
                        {g.firstName} {g.lastName}
                      </p>
                      <p className="text-xs text-[#A5B0C0] tabular-nums">
                        {g.phone} · {g.passCode} · {g.eventTitle}
                      </p>
                      {g.attendanceStatus === 'present' && g.checkedInAt && (
                        <p className="text-xs text-emerald-400 mt-0.5 tabular-nums">
                          Présent depuis {formatDateTime(g.checkedInAt)}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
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
                      {g.attendanceStatus !== 'present' && (
                        <button
                          type="button"
                          disabled={validating}
                          onClick={() =>
                            void handleValidatePresence(g.id, `${g.firstName} ${g.lastName}`)
                          }
                          className="px-4 py-2 rounded-lg bg-emerald-500 text-[#0B121E] text-xs font-bold hover:bg-emerald-400 whitespace-nowrap"
                        >
                          Valider présence
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#A5B0C0] text-center py-6">
                Saisissez un nom ou numéro pour afficher les invités correspondants.
              </p>
            )}
          </div>
        )}

        {/* QUICK REGISTER TAB (vCard + Walk-in) */}
        {tab === 'quick' && (
          <div className="space-y-6">
            <form
              onSubmit={handleQuickRegister}
              className="border border-[#D8B66E]/25 bg-[#182438] rounded-xl p-5 sm:p-6 space-y-5"
            >
              <div>
                <h2 className="text-base font-semibold text-[#F4EEDF]">
                  Enregistrement rapide à l’entrée
                </h2>
                <p className="text-xs text-[#A5B0C0]">
                  Pour les invités non inscrits en ligne ou préremplis depuis un QR Code vCard.
                </p>
              </div>

              {qNotice && (
                <div className="rounded-lg border border-[#D8B66E]/35 bg-[#D8B66E]/10 p-3 text-xs text-[#F0D9A3]">
                  {qNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1.5">Nom *</label>
                  <input
                    type="text"
                    required
                    value={qLastName}
                    onChange={(e) => setQLastName(e.target.value)}
                    className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1.5">
                    Prénom *
                  </label>
                  <input
                    type="text"
                    required
                    value={qFirstName}
                    onChange={(e) => setQFirstName(e.target.value)}
                    className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1.5">
                    Téléphone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={qPhone}
                    onChange={(e) => setQPhone(e.target.value)}
                    className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] tabular-nums focus:border-[#D8B66E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F0D9A3] mb-1.5">
                    E-mail (facultatif)
                  </label>
                  <input
                    type="email"
                    value={qEmail}
                    onChange={(e) => setQEmail(e.target.value)}
                    className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#F4EEDF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={qMarkPresent}
                  onChange={(e) => setQMarkPresent(e.target.checked)}
                  className="w-4 h-4 accent-[#D8B66E]"
                />
                <span>Valider immédiatement comme présent</span>
              </label>

              <button
                type="submit"
                disabled={qSubmitting}
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] disabled:opacity-60"
              >
                {qSubmitting ? 'Enregistrement...' : 'Enregistrer et générer le QR Code'}
              </button>
            </form>

            {createdPass && (
              <QrPassCard
                token={createdPass.qrToken}
                passCode={createdPass.passCode}
                firstName={createdPass.firstName}
                lastName={createdPass.lastName}
                eventTitle={createdPass.eventTitle}
                eventTheme=""
                eventDate={createdPass.eventDate}
                startTime={createdPass.startTime}
                venue={createdPass.venue}
                recipientPhone={createdPass.phone}
                compact
              />
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
