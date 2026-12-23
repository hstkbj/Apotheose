import { z } from 'zod';

/** Forme canonique : numéro béninois à 10 chiffres, sans indicatif (+229 / 00229). */
export function normalizePhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00229')) digits = digits.slice(5);
  else if (digits.startsWith('229') && digits.length >= 11) digits = digits.slice(3);
  // Anciens numéros à 8 chiffres : préfixe 01 ajouté au Bénin fin 2024
  return digits.length === 8 ? `01${digits}` : digits;
}

/** Toutes les formes sous lesquelles ce numéro a pu être enregistré auparavant. */
export function phoneVariants(raw: string): string[] {
  const local = normalizePhone(raw);
  const bases = local.length === 10 && local.startsWith('01') ? [local, local.slice(2)] : [local];
  return bases.flatMap((n) => [n, `229${n}`]);
}

/** Ne garde que les champs réellement envoyés : évite que les valeurs par défaut de Zod écrasent la base. */
export function pickProvided<T extends object>(parsed: T, body: unknown): Partial<T> {
  const sent = new Set(Object.keys((body ?? {}) as object));
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => sent.has(k))) as Partial<T>;
}

export function isValidSafeUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith('/')) return true;
  if (value.startsWith('data:image/')) {
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value);
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const safeUrlSchema = z
  .string()
  .trim()
  .max(3_000_000)
  .refine(isValidSafeUrl, { message: 'URL ou format d’image invalide.' });

export const guestRegistrationSchema = z.object({
  eventId: z.string().uuid('Événement invalide.'),
  firstName: z
    .string()
    .trim()
    .min(2, 'Le prénom doit contenir au moins 2 caractères.')
    .max(80, 'Le prénom est trop long.'),
  lastName: z
    .string()
    .trim()
    .min(2, 'Le nom doit contenir au moins 2 caractères.')
    .max(80, 'Le nom est trop long.'),
  phone: z
    .string()
    .trim()
    .min(8, 'Veuillez saisir un numéro de téléphone valide.')
    .max(24, 'Numéro de téléphone trop long.')
    .refine((val) => normalizePhone(val).length >= 8, {
      message: 'Le numéro de téléphone doit contenir au moins 8 chiffres.',
    }),
  email: z
    .string()
    .trim()
    .min(1, 'L’adresse e-mail est requise pour recevoir votre QR Code.')
    .email('Adresse e-mail invalide.')
    .max(120),
  consentAccepted: z.literal(true, {
    error: 'Vous devez accepter l’utilisation de vos informations pour l’événement.',
  }),
});

export const adminCreateGuestSchema = z.object({
  eventId: z.string().uuid('Événement invalide.'),
  firstName: z.string().trim().min(2, 'Le prénom est requis.').max(80),
  lastName: z.string().trim().min(2, 'Le nom est requis.').max(80),
  phone: z
    .string()
    .trim()
    .min(8, 'Numéro de téléphone invalide.')
    .max(24)
    .refine((val) => normalizePhone(val).length >= 8, {
      message: 'Le numéro doit contenir au moins 8 chiffres.',
    }),
  email: z
    .string()
    .trim()
    .email('Adresse e-mail invalide.')
    .max(120)
    .optional()
    .or(z.literal('')),
  source: z.enum(['admin', 'scan']).default('admin'),
  markPresent: z.boolean().optional().default(false),
});

export const updateGuestStatusSchema = z.object({
  status: z.enum(['registered', 'present', 'absent']),
  notes: z.string().trim().max(400).optional().default(''),
});

export const programmeItemSchema = z.object({
  time: z.string().trim().min(1, 'Heure requise.').max(30),
  title: z.string().trim().min(2, 'Titre requis.').max(120),
  description: z.string().trim().max(400).default(''),
});

export const eventSchema = z.object({
  title: z.string().trim().min(2, 'Le titre est requis.').max(120),
  theme: z.string().trim().min(2, 'Le thème est requis.').max(160),
  slug: z
    .string()
    .trim()
    .min(2, 'Le slug est requis.')
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Le slug ne doit contenir que des lettres minuscules, chiffres et tirets.'),
  subtitle: z.string().trim().max(180).default(''),
  description: z.string().trim().min(10, 'La description est requise.').max(3000),
  themeDescription: z.string().trim().max(3000).default(''),
  coverImage: safeUrlSchema.default(''),
  eventDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format de date invalide (AAAA-MM-JJ).'),
  startTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, 'Format d’heure invalide (HH:MM).'),
  timezone: z.string().trim().min(2).max(60).default('Africa/Porto-Novo'),
  venue: z.string().trim().min(2, 'Le lieu est requis.').max(200),
  address: z.string().trim().min(2, 'L’adresse est requise.').max(400),
  directions: z.array(z.string().trim().min(1).max(400)).default([]),
  programme: z.array(programmeItemSchema).default([]),
  phonePrimary: z.string().trim().max(30).default(''),
  phoneSecondary: z.string().trim().max(30).default(''),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
});

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2, 'Votre nom est requis.').max(100),
  email: z
    .string()
    .trim()
    .email('Adresse e-mail invalide.')
    .max(120)
    .optional()
    .or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  message: z.string().trim().min(10, 'Votre message doit contenir au moins 10 caractères.').max(2000),
});

export const profileCreateSchema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide.').max(120),
  fullName: z.string().trim().min(2, 'Le nom complet est requis.').max(100),
  role: z.enum(['super_admin', 'admin', 'staff']).default('staff'),
  isActive: z.boolean().default(true),
});

export const siteContentSchema = z.object({
  organizationName: z.string().trim().min(2).max(100),
  slogan: z.string().trim().max(180),
  tagline: z.string().trim().max(180).default('Méditons chaque jour'),
  invitationBanner: z.string().trim().max(160).default('Ne viens pas seul(e)'),
  presentationText: z.string().trim().max(2500),
  practicalInfo: z.array(z.object({ label: z.string().trim(), value: z.string().trim() })).default([]),
  phonePrimary: z.string().trim().max(30).default(''),
  phoneSecondary: z.string().trim().max(30).default(''),
  emailContact: z.string().trim().max(120).default(''),
  facebookUrl: safeUrlSchema.default(''),
  instagramUrl: safeUrlSchema.default(''),
  youtubeUrl: safeUrlSchema.default(''),
  whatsappNumber: z.string().trim().max(30).default(''),
  logoUrl: safeUrlSchema.default(''),
});

export type SiteContentSettings = z.infer<typeof siteContentSchema>;
