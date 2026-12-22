import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, MapPin, Phone, Send, CheckCircle2, Calendar, Clock } from 'lucide-react';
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

const FALLBACK_HERO = '/src/assets/images/hero_worship_sanctuary_1797930830042.jpg';
const THEME_IMG = '/src/assets/images/theme_adoration_light_1797930831554.jpg';
const PROGRAMME_IMG = '/src/assets/images/programme_acoustic_worship_1797930832337.jpg';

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
        <p className="mt-4 text-[#A5B0C0] max-w-xl mx-auto">
          {content.presentationText}
        </p>
      </section>
    );
  }

  return (
    <div>
      {/* 1. HERO SECTION */}
      <section
        id="accueil"
        className="relative min-h-[78vh] flex items-center overflow-hidden bg-[#101827]"
      >
        <img
          src={featured.coverImage || FALLBACK_HERO}
          alt={`${featured.title} — ${featured.theme}`}
          className="absolute inset-0 w-full h-full object-cover object-center"
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = FALLBACK_HERO;
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#101827]/85 via-[#101827]/68 to-[#101827]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#101827]/80 via-[#101827]/35 to-transparent"
        />

        <div className="relative z-10 mx-auto max-w-6xl w-full px-5 sm:px-8 py-24 sm:py-28">
          <div className="max-w-2xl">
            <p className="text-sm font-medium tracking-[0.22em] text-[#F0D9A3] mb-4">
              {featured.subtitle || `${content.organizationName} présente`}
            </p>
            <h1
              className="font-display font-bold text-[#F4EEDF] leading-[1.06] tracking-tight"
              style={{
                fontSize: 'clamp(2.5rem, 5.4vw, 4.5rem)',
                textWrap: 'balance',
              }}
            >
              {featured.title}
            </h1>
            <p className="mt-4 font-display italic text-2xl sm:text-3xl text-[#D8B66E]">
              Thème : {featured.theme}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm sm:text-base text-[#F4EEDF]/90">
              <span>{formatEventDate(featured.eventDate)}</span>
              <span aria-hidden="true" className="text-[#D8B66E]">·</span>
              <span className="tabular-nums">{formatStartTime(featured.startTime)}</span>
              <span aria-hidden="true" className="text-[#D8B66E]">·</span>
              <span>{featured.venue}</span>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                to={`/inscription?event=${encodeURIComponent(featured.slug)}`}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-[#D8B66E] text-[#101827] text-sm sm:text-base font-semibold hover:bg-[#F0D9A3] transition-colors whitespace-nowrap"
              >
                <span>S’inscrire maintenant</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              <a
                href="#evenement"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById('evenement')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg border border-[#F4EEDF]/30 text-[#F4EEDF] text-sm sm:text-base font-medium hover:border-[#D8B66E] hover:text-[#F0D9A3] transition-colors whitespace-nowrap"
              >
                Découvrir l’événement
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2. DYNAMIC COUNTDOWN STRIP */}
      <section
        aria-label="Compte à rebours avant l'événement"
        className="border-y border-[#D8B66E]/20 bg-[#141E30]"
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium tracking-[0.16em] text-[#D8B66E]">
              {countdown.started ? 'Rendez-vous en cours' : 'Compte à rebours'}
            </p>
            <p className="mt-1 text-sm text-[#A5B0C0]">
              Fuseau horaire : {featured.timezone} · {formatEventDate(featured.eventDate)}
            </p>
          </div>

          {countdown.started ? (
            <p className="font-display text-2xl text-[#F0D9A3]">
              L’événement a commencé — soyez les bienvenus
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-5 sm:gap-9 w-full md:w-auto">
              {[
                { label: 'Jours', value: countdown.days },
                { label: 'Heures', value: countdown.hours },
                { label: 'Minutes', value: countdown.minutes },
                { label: 'Secondes', value: countdown.seconds },
              ].map((unit) => (
                <div key={unit.label} className="text-left md:text-right">
                  <div className="font-mono tabular-nums text-3xl sm:text-4xl font-medium text-[#F4EEDF] leading-none">
                    {String(unit.value).padStart(2, '0')}
                  </div>
                  <div className="mt-1.5 text-xs text-[#A5B0C0]">{unit.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. PRÉSENTATION & THÈME */}
      <section id="evenement" className="mx-auto max-w-6xl px-5 sm:px-8 py-20 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-8">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E] mb-3">
                Présentation de la rencontre
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#F4EEDF] leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                {featured.title} : un temps consacré à l’essentiel
              </h2>
              <p className="mt-5 text-base text-[#A5B0C0] leading-relaxed max-w-prose">
                {featured.description}
              </p>
            </div>

            <div className="pt-6 border-t border-[#D8B66E]/20">
              <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E] mb-2">
                Le thème · {featured.theme}
              </p>
              <p className="text-base text-[#F4EEDF]/90 leading-relaxed max-w-prose">
                {featured.themeDescription}
              </p>
            </div>

            <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-[#D8B66E]/20">
              <div>
                <p className="text-xs text-[#A5B0C0] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#D8B66E]" />
                  <span>Date & heure</span>
                </p>
                <p className="mt-1.5 text-sm font-medium text-[#F4EEDF] tabular-nums">
                  {formatEventDate(featured.eventDate)}
                </p>
                <p className="text-sm text-[#D8B66E] tabular-nums">
                  Début à {formatStartTime(featured.startTime)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#A5B0C0] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#D8B66E]" />
                  <span>Lieu</span>
                </p>
                <p className="mt-1.5 text-sm font-medium text-[#F4EEDF]">{featured.venue}</p>
                <p className="text-sm text-[#A5B0C0]">{content.invitationBanner}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[340px] rounded-xl overflow-hidden border border-[#D8B66E]/20 bg-[#182438]">
              <img
                src={THEME_IMG}
                alt="Moment de recueillement et de méditation biblique"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. PROGRAMME */}
      <section id="programme" className="border-t border-[#D8B66E]/15 bg-[#141E30]/60">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-20 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between gap-8">
              <div>
                <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E] mb-3">
                  Déroulé de la journée
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F4EEDF] leading-tight">
                  Programme indicatif
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#A5B0C0] leading-relaxed">
                  L’accueil ouvre dès 14h15 pour permettre un contrôle fluide des QR Codes
                  individuels et une entrée paisible dans la salle avant le début à{' '}
                  {formatStartTime(featured.startTime)}.
                </p>
              </div>
              <div className="rounded-xl overflow-hidden border border-[#D8B66E]/20 bg-[#182438] aspect-[4/3]">
                <img
                  src={PROGRAMME_IMG}
                  alt="Préparation de la louange et de la musique"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="divide-y divide-[#D8B66E]/15 border-y border-[#D8B66E]/15">
                {featured.programme.map((item, idx) => (
                  <div
                    key={`${item.time}-${idx}`}
                    className="py-5 grid grid-cols-12 gap-4 items-baseline"
                  >
                    <div className="col-span-3 sm:col-span-2 font-mono tabular-nums text-sm font-medium text-[#D8B66E]">
                      {item.time}
                    </div>
                    <div className="col-span-9 sm:col-span-10">
                      <h3 className="text-base font-semibold text-[#F4EEDF]">
                        {String(idx + 1).padStart(2, '0')}. {item.title}
                      </h3>
                      {item.description && (
                        <p className="mt-1 text-sm text-[#A5B0C0] leading-relaxed">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. LOCALISATION & INFORMATIONS PRATIQUES */}
      <section id="localisation" className="mx-auto max-w-6xl px-5 sm:px-8 py-20 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6">
            <EventLocationMap
              venue={featured.venue}
              address={featured.address}
              heightClass="h-[360px] lg:h-full min-h-[360px]"
            />
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-7">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E] mb-3">
                Itinéraire & accès
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F4EEDF]">
                {featured.venue}
              </h2>
              <p className="mt-2 text-sm text-[#A5B0C0]">{featured.address}</p>
            </div>

            {featured.directions && featured.directions.length > 0 && (
              <ol className="space-y-3 border-t border-[#D8B66E]/15 pt-5">
                {featured.directions.map((step, idx) => (
                  <li key={idx} className="flex gap-3 text-sm text-[#F4EEDF]/90 leading-relaxed">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#D8B66E] mt-1 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            )}

            <div className="pt-5 border-t border-[#D8B66E]/15 space-y-3">
              <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E]">
                Informations pratiques
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                {content.practicalInfo.map((info, i) => (
                  <div key={i}>
                    <dt className="text-xs text-[#A5B0C0] flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-[#D8B66E] shrink-0" />
                      <span>{info.label}</span>
                    </dt>
                    <dd className="mt-1 text-[#F4EEDF]">{info.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                to={`/inscription?event=${encodeURIComponent(featured.slug)}`}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] transition-colors whitespace-nowrap"
              >
                <span>Réserver ma place</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              {featured.phonePrimary && (
                <a
                  href={`tel:${featured.phonePrimary}`}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#D8B66E]/35 text-[#F4EEDF] text-sm font-medium hover:bg-[#182438] transition-colors tabular-nums whitespace-nowrap"
                >
                  <Phone className="w-4 h-4 text-[#D8B66E]" />
                  <span>{featured.phonePrimary}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6. AUTRES ÉVÉNEMENTS PUBLIÉS */}
      {events.length > 1 && (
        <section className="border-t border-[#D8B66E]/15 bg-[#141E30]/40">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 py-16">
            <h2 className="font-display text-3xl font-semibold text-[#F4EEDF] mb-8">
              Autres rendez-vous publiés
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {events.slice(1).map((ev) => (
                <div
                  key={ev.id}
                  className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-[#D8B66E] tabular-nums">
                      {formatEventDate(ev.eventDate)} · {formatStartTime(ev.startTime)}
                    </p>
                    <h3 className="mt-2 font-display text-2xl font-semibold text-[#F4EEDF]">
                      {ev.title}
                    </h3>
                    <p className="mt-1 text-sm text-[#F0D9A3]">{ev.theme}</p>
                    <p className="mt-3 text-sm text-[#A5B0C0] line-clamp-3">{ev.description}</p>
                  </div>
                  <Link
                    to={`/inscription?event=${encodeURIComponent(ev.slug)}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D8B66E] hover:text-[#F0D9A3]"
                  >
                    <span>S’inscrire</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. CONTACT */}
      <section id="contact" className="border-t border-[#D8B66E]/15 bg-[#141E30]/70">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-20 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E]">
                Contact & assistance
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F4EEDF]">
                Une question sur l’événement ?
              </h2>
              <p className="text-sm sm:text-base text-[#A5B0C0] leading-relaxed">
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
                <div className="flex items-start gap-3 text-[#A5B0C0]">
                  <MapPin className="w-4 h-4 text-[#D8B66E] mt-0.5 shrink-0" />
                  <span>{featured.venue}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              {contactSent ? (
                <div className="border border-[#D8B66E]/30 bg-[#182438] rounded-xl p-8 space-y-4">
                  <CheckCircle2 className="w-9 h-9 text-emerald-400" />
                  <h3 className="font-display text-2xl font-semibold text-[#F4EEDF]">
                    Merci pour votre message
                  </h3>
                  <p className="text-sm text-[#A5B0C0] leading-relaxed">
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
                  className="border border-[#D8B66E]/20 bg-[#182438] rounded-xl p-6 sm:p-8 space-y-5"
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
                        className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#A5B0C0]/50 focus:border-[#D8B66E] focus:outline-none"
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
                        className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#A5B0C0]/50 focus:border-[#D8B66E] focus:outline-none tabular-nums"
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
                      className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#A5B0C0]/50 focus:border-[#D8B66E] focus:outline-none"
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
                      className="w-full rounded-lg bg-[#101827] border border-[#A5B0C0]/25 px-3.5 py-2.5 text-sm text-[#F4EEDF] placeholder-[#A5B0C0]/50 focus:border-[#D8B66E] focus:outline-none resize-none"
                    />
                    {errors.message && (
                      <p className="mt-1 text-xs text-rose-400">{errors.message.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] disabled:opacity-60 transition-colors whitespace-nowrap"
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
