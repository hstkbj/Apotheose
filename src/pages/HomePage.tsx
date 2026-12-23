import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, MapPin, Phone, Send, CheckCircle2 } from 'lucide-react';
import { contactMessageSchema } from '../shared/validation.ts';
import type { PublicEvent, SiteContentSettings } from '../lib/types.ts';
import {
  formatEventDate,
  formatStartTime,
  getEventTargetTimestamp,
  toastError,
  toastSuccess,
} from '../lib/format.ts';
import { EventLocationMap } from '../components/EventLocationMap.tsx';
import type { z } from 'zod';

type ContactValues = z.infer<typeof contactMessageSchema>;

const POSTER = '/affiche.jpg';
const CTA =
  'inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#D8B66E] text-[#17130C] text-base font-semibold hover:bg-[#F0D9A3] transition-colors';

function useCountdown(eventDate: string, startTime: string) {
  const compute = () => {
    const diff = getEventTargetTimestamp(eventDate, startTime) - Date.now();
    if (diff <= 0) {
      return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
    }
    const totalSeconds = Math.floor(diff / 1000);
    return {
      days: Math.floor(totalSeconds / 86400),
      hours: Math.floor((totalSeconds % 86400) / 3600),
      minutes: Math.floor((totalSeconds % 3600) / 60),
      seconds: totalSeconds % 60,
      started: false,
    };
  };

  const [state, setState] = useState(compute);
  useEffect(() => {
    setState(compute());
    const id = window.setInterval(() => setState(compute()), 1000);
    return () => window.clearInterval(id);
  }, [eventDate, startTime]);
  return state;
}

interface HomePageProps {
  events: PublicEvent[];
  content: SiteContentSettings;
}

export function HomePage({ events, content }: HomePageProps) {
  const featured = events[0];
  const countdown = useCountdown(
    featured?.eventDate || '2026-12-27',
    featured?.startTime || '15:00',
  );
  const [contactSent, setContactSent] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactMessageSchema),
    defaultValues: { name: '', email: '', phone: '', message: '' },
  });

  const onContactSubmit = async (values: ContactValues) => {
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toastError('Envoi impossible', data.error || 'Veuillez vérifier vos informations.');
        return;
      }
      setContactSent(true);
      reset();
      toastSuccess('Message envoyé avec succès');
    } catch {
      toastError('Erreur réseau', 'Impossible de contacter le serveur pour le moment.');
    }
  };

  if (!featured) {
    return (
      <section className="mx-auto max-w-4xl px-6 py-28 text-center">
        <p className="text-sm text-[#D8B66E] mb-3">{content.organizationName}</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F4EEDF]">
          Aucun événement publié pour le moment
        </h1>
        <p className="mt-4 text-[#BCB09A] max-w-xl mx-auto">
          {content.presentationText}
        </p>
      </section>
    );
  }

  const registerUrl = `/inscription?event=${encodeURIComponent(featured.slug)}`;
  // Image de couverture choisie dans l'administration, sinon l'affiche officielle
  const cover = featured.coverImage;
  const poster = cover && !cover.startsWith('/src/assets/') ? cover : POSTER;

  return (
    <div>
      {/* 1. ACCROCHE + COMPTE À REBOURS */}
      <section id="accueil" className="relative overflow-hidden">
        <img src={POSTER} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-35" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-[#17130C]/55 via-[#17130C]/75 to-[#17130C]" />

        <div className="relative mx-auto max-w-6xl px-5 sm:px-8 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-7 text-center lg:text-left">
            <p className="text-xs font-medium tracking-[0.3em] uppercase text-[#F0D9A3]">
              {content.organizationName} présente
            </p>
            <h1 className="mt-3 font-poster uppercase font-bold leading-none text-[#F4EEDF] text-[clamp(2.75rem,11vw,3.75rem)] sm:text-7xl lg:text-6xl xl:text-7xl break-words drop-shadow-[0_4px_24px_rgba(216,182,110,0.45)]">
              {featured.title}
            </h1>
            <p className="mt-3 font-theme italic text-3xl sm:text-4xl text-[#F0D9A3]">{featured.theme}</p>
            <p className="mt-5 text-base sm:text-lg text-[#F4EEDF]/90">
              <span className="inline-block first-letter:uppercase">{formatEventDate(featured.eventDate)}</span> à{' '}
              {formatStartTime(featured.startTime)}
              <br />
              {featured.venue}
            </p>

            {countdown.started ? (
              <p className="mt-8 font-theme text-3xl text-[#F0D9A3]">C’est maintenant. Soyez les bienvenus !</p>
            ) : (
              <div aria-label="Compte à rebours" className="mt-8 grid grid-cols-4 gap-2 sm:gap-3 max-w-md mx-auto lg:mx-0">
                {[
                  { label: 'Jours', value: countdown.days },
                  { label: 'Heures', value: countdown.hours },
                  { label: 'Minutes', value: countdown.minutes },
                  { label: 'Secondes', value: countdown.seconds },
                ].map((unit) => (
                  <div key={unit.label} className="rounded-xl border border-[#D8B66E]/35 bg-[#17130C]/70 py-3 text-center">
                    <div className="font-poster tabular-nums text-3xl sm:text-5xl text-[#F4EEDF]">
                      {String(unit.value).padStart(2, '0')}
                    </div>
                    <div className="mt-1 text-[11px] sm:text-xs text-[#BCB09A]">{unit.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <Link to={registerUrl} className={CTA}>
                Je réserve ma place
                <ArrowRight className="w-4 h-4" />
              </Link>
              <p className="text-sm text-[#BCB09A]">Gratuit · QR Code envoyé par e-mail</p>
            </div>
          </div>

          <div className="lg:col-span-5">
            <img
              src={poster}
              alt={`Affiche ${featured.title} — ${featured.theme}`}
              width={864}
              height={1080}
              className="w-full max-w-md mx-auto h-auto rounded-2xl border border-[#D8B66E]/40 shadow-2xl shadow-black/60"
            />
          </div>
        </div>
      </section>

      {/* 2. LE THÈME */}
      <section id="evenement" className="mx-auto max-w-3xl px-5 sm:px-8 py-20 text-center">
        <p className="text-xs font-medium tracking-[0.3em] uppercase text-[#D8B66E]">Le thème</p>
        <h2 className="mt-3 font-theme text-4xl sm:text-5xl text-[#F4EEDF]">{featured.theme}</h2>
        <blockquote className="mt-8 font-theme italic text-2xl sm:text-3xl leading-snug text-[#F0D9A3]">
          « Dieu est Esprit, et il faut que ceux qui l’adorent l’adorent en esprit et en vérité. »
          <footer className="mt-3 text-sm not-italic text-[#BCB09A]">Jean 4:24 (Louis Segond 1910)</footer>
        </blockquote>
        <p className="mt-8 text-base sm:text-lg leading-relaxed text-[#F4EEDF]/90">{featured.description}</p>
        <p className="mt-3 text-base leading-relaxed text-[#BCB09A]">{featured.themeDescription}</p>
        <p className="mt-8 font-theme italic text-3xl text-[#D8B66E]">{content.invitationBanner} !</p>
      </section>

      {/* 3. LIEU */}
      <section id="localisation" className="border-t border-[#D8B66E]/15 bg-[#1D170F]/70">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-20 grid grid-cols-1 lg:grid-cols-2 gap-12">
          <EventLocationMap venue={featured.venue} address={featured.address} heightClass="h-[340px] lg:h-full min-h-[340px]" />
          <div className="space-y-6">
            <div>
              <p className="text-xs font-medium tracking-[0.3em] uppercase text-[#D8B66E]">Où nous retrouver</p>
              <h2 className="mt-3 font-theme text-4xl text-[#F4EEDF]">{featured.venue}</h2>
              <p className="mt-2 text-sm text-[#BCB09A]">{featured.address}</p>
            </div>
            {featured.directions?.length > 0 && (
              <ol className="space-y-3 border-t border-[#D8B66E]/15 pt-5">
                {featured.directions.map((step, idx) => (
                  <li key={idx} className="flex gap-3 text-sm leading-relaxed text-[#F4EEDF]/90">
                    <span className="font-mono text-xs text-[#D8B66E] mt-1">{idx + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            )}
            {content.practicalInfo.length > 0 && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#D8B66E]/15 pt-5 text-sm">
                {content.practicalInfo.map((info, i) => (
                  <div key={i}>
                    <dt className="text-xs text-[#BCB09A]">{info.label}</dt>
                    <dd className="mt-1 text-[#F4EEDF]">{info.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
      </section>

      {/* 4. APPEL À L'ACTION */}
      <section className="border-t border-[#D8B66E]/15 px-5 py-20 text-center">
        <h2 className="font-poster uppercase text-4xl sm:text-5xl text-[#F4EEDF]">Ne manquez pas L’Apothéose</h2>
        <p className="mt-4 text-[#BCB09A]">Inscrivez-vous en une minute et recevez votre QR Code d’entrée.</p>
        <Link to={registerUrl} className={`${CTA} mt-8`}>
          Je m’inscris
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      {/* 7. CONTACT */}
      <section id="contact" className="border-t border-[#D8B66E]/15 bg-[#1D170F]/70">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-20 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E]">
                Contact & assistance
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F4EEDF]">
                Une question sur l’événement ?
              </h2>
              <p className="text-sm sm:text-base text-[#BCB09A] leading-relaxed">
                Notre équipe est disponible pour vous orienter, vous aider à retrouver votre QR Code
                ou répondre à vos besoins d’organisation.
              </p>

              <div className="pt-4 space-y-3 border-t border-[#D8B66E]/15 text-sm">
                {content.phonePrimary && (
                  <a
                    href={`tel:${content.phonePrimary}`}
                    className="flex items-center gap-3 text-[#F4EEDF] hover:text-[#F0D9A3] tabular-nums"
                  >
                    <Phone className="w-4 h-4 text-[#D8B66E]" />
                    <span>{content.phonePrimary}</span>
                  </a>
                )}
                {content.phoneSecondary && (
                  <a
                    href={`tel:${content.phoneSecondary}`}
                    className="flex items-center gap-3 text-[#F4EEDF] hover:text-[#F0D9A3] tabular-nums"
                  >
                    <Phone className="w-4 h-4 text-[#D8B66E]" />
                    <span>{content.phoneSecondary}</span>
                  </a>
                )}
                <div className="flex items-start gap-3 text-[#BCB09A]">
                  <MapPin className="w-4 h-4 text-[#D8B66E] mt-0.5 shrink-0" />
                  <span>{featured.venue}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              {contactSent ? (
                <div className="border border-[#D8B66E]/30 bg-[#241D12] rounded-xl p-8 space-y-4">
                  <CheckCircle2 className="w-9 h-9 text-emerald-400" />
                  <h3 className="font-display text-2xl font-semibold text-[#F4EEDF]">
                    Merci pour votre message
                  </h3>
                  <p className="text-sm text-[#BCB09A] leading-relaxed">
                    L’équipe SpiritGrowth a bien reçu votre demande et reviendra vers vous
                    rapidement.
                  </p>
                  <button
                    type="button"
                    onClick={() => setContactSent(false)}
                    className="px-5 py-2.5 rounded-lg border border-[#D8B66E]/40 text-sm font-medium text-[#F0D9A3] hover:bg-[#D8B66E]/10"
                  >
                    Envoyer un autre message
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit(onContactSubmit)}
                  className="border border-[#D8B66E]/20 bg-[#241D12] rounded-xl p-6 sm:p-8 space-y-5"
                  noValidate
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-medium text-[#F0D9A3] mb-1.5">
                        Nom complet *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        {...register('name')}
                        placeholder="Ex. Jean Kouassi"
                        className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none"
                      />
                      {errors.name && (
                        <p className="mt-1 text-xs text-rose-400">{errors.name.message}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-medium text-[#F0D9A3] mb-1.5">
                        Téléphone
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        {...register('phone')}
                        placeholder="Ex. 0159031452"
                        className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-medium text-[#F0D9A3] mb-1.5">
                      Adresse e-mail (facultatif)
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      {...register('email')}
                      placeholder="nom@exemple.com"
                      className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none"
                    />
                    {errors.email && (
                      <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-medium text-[#F0D9A3] mb-1.5">
                      Message *
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      {...register('message')}
                      placeholder="Écrivez votre message ou question..."
                      className="w-full rounded-lg bg-[#17130C] border border-[#BCB09A]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#BCB09A]/50 focus:border-[#D8B66E] focus:outline-none resize-none"
                    />
                    {errors.message && (
                      <p className="mt-1 text-xs text-rose-400">{errors.message.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#D8B66E] text-[#17130C] text-sm font-semibold hover:bg-[#F0D9A3] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isSubmitting ? 'Envoi en cours...' : 'Envoyer le message'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
