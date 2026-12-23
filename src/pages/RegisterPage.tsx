import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Calendar, MapPin, ShieldCheck, AlertCircle } from 'lucide-react';
import { guestRegistrationSchema } from '../shared/validation.ts';
import type { PublicEvent } from '../lib/types.ts';
import { formatEventDate, formatStartTime } from '../lib/format.ts';
import type { z } from 'zod';

type RegistrationFormValues = z.infer<typeof guestRegistrationSchema>;

interface RegisterPageProps {
  events: PublicEvent[];
}

export function RegisterPage({ events }: RegisterPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const slugParam = searchParams.get('event');
  const defaultEvent =
    events.find((e) => e.slug === slugParam) || events[0] || null;

  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(guestRegistrationSchema),
    defaultValues: {
      eventId: defaultEvent?.id || '',
      firstName: '',
      lastName: '',
      phone: '',
      email: '',
      consentAccepted: false as unknown as true,
    },
  });

  useEffect(() => {
    if (defaultEvent?.id) {
      setValue('eventId', defaultEvent.id);
    }
  }, [defaultEvent?.id, setValue]);

  const selectedEventId = watch('eventId');
  const selectedEvent = events.find((e) => e.id === selectedEventId) || defaultEvent;

  const onSubmit = async (values: RegistrationFormValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/public/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerError(data.error || "Impossible d'enregistrer votre inscription.");
        return;
      }
      navigate(`/confirmation/${data.confirmation.token}`, {
        state: { confirmation: data.confirmation, emailSent: data.emailSent },
      });
    } catch {
      setServerError('Erreur de connexion au serveur. Veuillez réessayer.');
    }
  };

  if (!defaultEvent) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl font-semibold text-[#F4EEDF]">
          Inscriptions momentanément fermées
        </h1>
        <p className="text-sm text-[#BCB09A]">
          Aucun événement n’est actuellement ouvert aux inscriptions.
        </p>
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-[#D8B66E]">
          <ArrowLeft className="w-4 h-4" />
          <span>Retour à l’accueil</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8 py-12 sm:py-16">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-[#BCB09A] hover:text-[#F4EEDF] transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Retour à l’accueil</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Summary Column */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E] mb-2">
              Inscription gratuite
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4EEDF] leading-tight">
              Réservez votre accès
            </h1>
            <p className="mt-4 text-sm text-[#BCB09A] leading-relaxed">
              Remplissez le formulaire ci-contre pour obtenir immédiatement votre QR Code personnel
              d’entrée. Aucun compte n’est nécessaire.
            </p>
          </div>

          {selectedEvent && (
            <div className="border border-[#D8B66E]/25 bg-[#241D12] rounded-xl p-6 space-y-4">
              <div>
                <p className="font-display text-2xl font-semibold text-[#F4EEDF]">
                  {selectedEvent.title}
                </p>
                <p className="text-sm text-[#F0D9A3] italic">{selectedEvent.theme}</p>
              </div>
              <div className="space-y-2.5 pt-3 border-t border-[#D8B66E]/15 text-sm text-[#BCB09A]">
                <p className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-[#D8B66E] shrink-0" />
                  <span>
                    {formatEventDate(selectedEvent.eventDate)} ·{' '}
                    <span className="tabular-nums">{formatStartTime(selectedEvent.startTime)}</span>
                  </span>
                </p>
                <p className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#D8B66E] mt-0.5 shrink-0" />
                  <span>{selectedEvent.venue}</span>
                </p>
              </div>
              <div className="pt-3 border-t border-[#D8B66E]/15 flex items-start gap-2.5 text-xs text-[#BCB09A]">
                <ShieldCheck className="w-4 h-4 text-[#D8B66E] mt-0.5 shrink-0" />
                <span>
                  Votre QR Code est unique et ne contient aucune donnée personnelle lisible en
                  clair.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Form Column */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="border border-[#D8B66E]/25 bg-[#241D12] rounded-xl p-6 sm:p-8 space-y-5"
            noValidate
          >
            {events.length > 1 && (
              <div>
                <label
                  htmlFor="reg-event"
                  className="block text-xs font-medium text-[#F0D9A3] mb-1.5"
                >
                  Événement *
                </label>
                <select
                  id="reg-event"
                  {...register('eventId')}
                  className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] focus:border-[#D8B66E] focus:outline-none"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} — {formatEventDate(ev.eventDate)}
                    </option>
                  ))}
                </select>
                {errors.eventId && (
                  <p className="mt-1 text-xs text-rose-400">{errors.eventId.message}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="reg-lastname"
                  className="block text-xs font-medium text-[#F0D9A3] mb-1.5"
                >
                  Nom *
                </label>
                <input
                  id="reg-lastname"
                  type="text"
                  autoComplete="family-name"
                  {...register('lastName')}
                  placeholder="Ex. Mensah"
                  className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-3 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none"
                />
                {errors.lastName && (
                  <p className="mt-1 text-xs text-rose-400">{errors.lastName.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-firstname"
                  className="block text-xs font-medium text-[#F0D9A3] mb-1.5"
                >
                  Prénom *
                </label>
                <input
                  id="reg-firstname"
                  type="text"
                  autoComplete="given-name"
                  {...register('firstName')}
                  placeholder="Ex. Rachel"
                  className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-3 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none"
                />
                {errors.firstName && (
                  <p className="mt-1 text-xs text-rose-400">{errors.firstName.message}</p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-xs font-medium text-[#F0D9A3] mb-1.5"
              >
                Numéro de téléphone *
              </label>
              <input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                {...register('phone')}
                placeholder="Ex. 0159031452"
                className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-3 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none tabular-nums"
              />
              {errors.phone && (
                <p className="mt-1 text-xs text-rose-400">{errors.phone.message}</p>
              )}
              <p className="mt-1.5 text-xs text-[#BCB09A]">
                Utilisé pour éviter les doublons et faciliter votre accueil.
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-xs font-medium text-[#F0D9A3] mb-1.5"
              >
                Adresse e-mail *
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                {...register('email')}
                placeholder="nom@exemple.com"
                className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-3 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
              )}
              <p className="mt-1.5 text-xs text-[#BCB09A]">Votre QR Code vous sera envoyé à cette adresse.</p>
            </div>

            <div className="pt-1">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('consentAccepted')}
                  className="mt-1 w-4 h-4 rounded border-[#BCB09A]/40 bg-[#17130C] accent-[#D8B66E]"
                />
                <span className="text-xs sm:text-sm text-[#BCB09A] leading-relaxed">
                  J’accepte que mes informations soient utilisées par l’équipe SpiritGrowth
                  exclusivement dans le cadre de la gestion et de l’accueil de cet événement. *
                </span>
              </label>
              {errors.consentAccepted && (
                <p className="mt-1.5 text-xs text-rose-400">{errors.consentAccepted.message}</p>
              )}
            </div>

            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200"
              >
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <span>{serverError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center px-6 py-3.5 rounded-lg bg-[#D8B66E] text-[#17130C] text-sm sm:text-base font-semibold hover:bg-[#F0D9A3] disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Validation et génération du QR Code...' : 'Confirmer mon inscription'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
