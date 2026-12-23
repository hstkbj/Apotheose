import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, ArrowLeft, AlertCircle, MapPin } from 'lucide-react';
import { QrPassCard } from '../components/QrPassCard.tsx';
import { EventLocationMap } from '../components/EventLocationMap.tsx';
import type { GuestConfirmation } from '../lib/types.ts';
import { formatDateTime, formatEventDate, formatStartTime } from '../lib/format.ts';

export function ConfirmationPage() {
  const { token } = useParams<{ token: string }>();
  const location = useLocation();
  const routeState = location.state as
    | { confirmation?: GuestConfirmation; emailSent?: boolean }
    | null;
  const stateConfirmation = routeState?.confirmation;

  const [confirmation, setConfirmation] = useState<GuestConfirmation | null>(
    stateConfirmation && stateConfirmation.token === token ? stateConfirmation : null,
  );
  const [loading, setLoading] = useState(!confirmation);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(!confirmation);
    fetch(`/api/public/confirmation/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(data.error || 'Billet introuvable.');
          setConfirmation(null);
        } else {
          setConfirmation(data.confirmation);
          setError(null);
        }
      })
      .catch(() => {
        if (active) setError('Impossible de charger ce billet. Vérifiez votre connexion.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-5 py-24 text-center space-y-4">
        <div className="w-10 h-10 mx-auto border-2 border-[#D8B66E] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-[#BCB09A]">Chargement de votre billet personnel...</p>
      </div>
    );
  }

  if (error || !confirmation) {
    return (
      <div className="mx-auto max-w-lg px-5 py-24 text-center space-y-5">
        <AlertCircle className="w-10 h-10 mx-auto text-rose-400" />
        <h1 className="font-display text-3xl font-semibold text-[#F4EEDF]">
          Billet introuvable
        </h1>
        <p className="text-sm text-[#BCB09A]">{error || 'Ce lien ne correspond à aucune inscription.'}</p>
        <div className="flex items-center justify-center gap-4 pt-2">
          <Link
            to="/inscription"
            className="px-5 py-2.5 rounded-lg bg-[#D8B66E] text-[#17130C] text-sm font-semibold"
          >
            S’inscrire
          </Link>
          <Link to="/" className="text-sm text-[#BCB09A] hover:text-[#F4EEDF]">
            Accueil
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-5 sm:px-8 py-12 sm:py-16">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-[#BCB09A] hover:text-[#F4EEDF] mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Retour à l’accueil</span>
      </Link>

      <div className="text-center mb-8 space-y-3">
        <CheckCircle2 className="w-11 h-11 mx-auto text-emerald-400" />
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4EEDF]">
          Inscription confirmée
        </h1>
        <p className="text-sm sm:text-base text-[#BCB09A] max-w-xl mx-auto">
          Merci {confirmation.firstName}. Présentez ce QR Code personnel à l’entrée lors de votre
          arrivée le {formatEventDate(confirmation.event.eventDate)} à{' '}
          {formatStartTime(confirmation.event.startTime)}.
        </p>
        {routeState?.emailSent === true && (
          <p className="text-sm text-[#F0D9A3]">
            Votre QR Code vient aussi de vous être envoyé par e-mail (pensez à vérifier les spams).
          </p>
        )}
        {routeState?.emailSent === false && (
          <p className="text-sm text-amber-300">
            L’e-mail n’a pas pu être envoyé : téléchargez votre QR Code ci-dessous et conservez-le.
          </p>
        )}
        {confirmation.attendanceStatus === 'present' && confirmation.checkedInAt && (
          <p className="text-sm text-emerald-300 font-medium">
            Présence validée le {formatDateTime(confirmation.checkedInAt)}
          </p>
        )}
      </div>

      <QrPassCard
        token={confirmation.token}
        passCode={confirmation.passCode}
        firstName={confirmation.firstName}
        lastName={confirmation.lastName}
        eventTitle={confirmation.event.title}
        eventTheme={confirmation.event.theme}
        eventDate={confirmation.event.eventDate}
        startTime={confirmation.event.startTime}
        venue={confirmation.event.venue}
      />

      {confirmation.event.directions && confirmation.event.directions.length > 0 && (
        <div className="mt-8 border border-[#D8B66E]/20 bg-[#1D170F] rounded-xl p-6 space-y-5">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[#F0D9A3] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D8B66E]" />
              <span>Indications d’accès — {confirmation.event.venue}</span>
            </p>
            <ol className="space-y-2 text-sm text-[#BCB09A]">
              {confirmation.event.directions.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="font-mono text-xs text-[#D8B66E] mt-0.5 shrink-0">0{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <EventLocationMap
            venue={confirmation.event.venue}
            address={confirmation.event.address}
            heightClass="h-[260px]"
          />
        </div>
      )}
    </div>
  );
}
