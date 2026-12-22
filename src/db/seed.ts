import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { events, siteSettings } from './schema.ts';
import type { SiteContentSettings } from '../shared/validation.ts';

export const DEFAULT_SITE_CONTENT: SiteContentSettings = {
  organizationName: 'SpiritGrowth',
  slogan: 'Le chemin, la vérité, la vie.',
  tagline: 'Méditons chaque jour',
  invitationBanner: 'Ne viens pas seul(e)',
  presentationText:
    "SpiritGrowth est un espace de foi, de méditation quotidienne et de louange dédié à la croissance spirituelle. À travers des rencontres authentiques et des temps d'adoration profonde, nous rassemblons les cœurs autour de l'essentiel.",
  practicalInfo: [
    { label: 'Ouverture des portes', value: '14h15 (accueil et contrôle des QR Codes)' },
    { label: 'Début de la célébration', value: '15h00 précises (heure de Porto-Novo)' },
    { label: 'Accès', value: 'Entrée libre sur présentation du QR Code personnel' },
    { label: 'Tenue', value: 'Tenue correcte et sobre recommandée' },
  ],
  phonePrimary: '0159031452',
  phoneSecondary: '0159326270',
  emailContact: '',
  facebookUrl: '',
  instagramUrl: '',
  youtubeUrl: '',
  whatsappNumber: '2290159031452',
  logoUrl: '/assets/aistudio/image_44020808.png',
};

export const DEFAULT_EVENT_SEED = {
  title: "L'Apothéose",
  theme: "L'Adoration véritable",
  slug: 'l-apotheose-2026',
  subtitle: 'SpiritGrowth présente',
  description:
    "Un rassemblement solennel de louange, de prière et d'écoute pour conclure l'année dans la présence de Dieu. Venez vivre un temps d'adoration sincère, ouvert à tous ceux qui aspirent à une communion renouvelée.",
  themeDescription:
    "Au-delà des chants et des rassemblements, l'adoration véritable naît d'un cœur aligné en esprit et en vérité. Cette rencontre invite chacun à déposer les distractions, à honorer Dieu avec intégrité et à repartir fortifié pour la nouvelle saison.",
  coverImage: '/src/assets/images/hero_worship_sanctuary_1797930830042.jpg',
  eventDate: '2026-12-27',
  startTime: '15:00',
  timezone: 'Africa/Porto-Novo',
  venue: "Centre Mont Sion de l'église MIERS",
  address: 'Carrefour Tchanhounpkamè, voie des carnivaux de Kpakpakanmè',
  directions: [
    'Une fois au carrefour Tchanhounpkamè, prenez la grande voie de terre qui mène vers les carnivaux de Kpakpakanmè.',
    'Ensuite, entrez dans la troisième rue à votre droite, puis la première à votre gauche.',
    'Une fois dans cette rue, entrez dans la deuxième rue à votre droite.',
    "Là se trouve le Centre Mont Sion de l'église MIERS.",
  ],
  programme: [
    {
      time: '14:15',
      title: 'Accueil & enregistrement',
      description: 'Ouverture des portes, scan des QR Codes et installation des invités.',
    },
    {
      time: '15:00',
      title: 'Ouverture et prière de consécration',
      description: "Mot de bienvenue de l'équipe SpiritGrowth et remise du moment entre les mains de Dieu.",
    },
    {
      time: '15:25',
      title: 'Temps de louange et de chants',
      description: "Entrée progressive dans l'assemblée par des chants de reconnaissance et d'élévation.",
    },
    {
      time: '16:15',
      title: "Enseignement : L'Adoration véritable",
      description: "Exhortation biblique centrée sur le thème et temps de méditation personnelle.",
    },
    {
      time: '17:00',
      title: "Moment d'adoration profonde et intercession",
      description: "Temps prolongé de prière, d'adoration en esprit et en vérité, et de recueillement.",
    },
    {
      time: '18:00',
      title: 'Clôture et fraternité',
      description: 'Bénédiction finale, remerciements et échanges fraternels entre participants.',
    },
  ],
  phonePrimary: '0159031452',
  phoneSecondary: '0159326270',
  status: 'published' as const,
};

export async function ensureInitialData() {
  // Idempotent seed for site_settings
  const existingSetting = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.settingKey, 'content'))
    .limit(1);

  if (existingSetting.length === 0) {
    await db
      .insert(siteSettings)
      .values({
        settingKey: 'content',
        settingValue: DEFAULT_SITE_CONTENT as unknown as Record<string, unknown>,
      })
      .onConflictDoNothing();
  }

  // Idempotent seed for the flagship event
  const existingEvents = await db.select().from(events).limit(1);
  if (existingEvents.length === 0) {
    await db.insert(events).values(DEFAULT_EVENT_SEED).onConflictDoNothing();
  }
}

// Allow running directly via `tsx src/db/seed.ts`
if (process.argv[1] && process.argv[1].includes('seed.ts')) {
  import('dotenv/config')
    .then(() => ensureInitialData())
    .then(() => {
      console.log('Seed initial SpiritGrowth terminé.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Échec du seed SpiritGrowth:', err);
      process.exit(1);
    });
}
