import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { and, count, desc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  attendanceLogs,
  contactMessages,
  events,
  guests,
  profiles,
  siteSettings,
} from './src/db/schema.ts';
import { DEFAULT_SITE_CONTENT, ensureInitialData } from './src/db/seed.ts';
import { requireAuth, requireProfile, type AuthRequest } from './src/middleware/auth.ts';
import {
  adminCreateGuestSchema,
  contactMessageSchema,
  eventSchema,
  guestRegistrationSchema,
  normalizePhone,
  phoneVariants,
  pickProvided,
  profileCreateSchema,
  siteContentSchema,
  updateGuestStatusSchema,
  type SiteContentSettings,
} from './src/shared/validation.ts';
import { isMailConfigured, sendAccessEmail, sendTicketEmail } from './src/lib/mailer.ts';
import { isAccountAdminConfigured, issuePassword } from './src/lib/accounts.ts';
import { rateLimit } from './src/lib/rate-limit.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction =
  process.env['NODE_ENV'] === 'production' || process.env['VERCEL'] === '1';

function hashQrToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateQrToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function generatePassCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `SG-${code}`;
}

function isPgUniqueError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; cause?: { code?: string } };
  return err.code === '23505' || err.cause?.code === '23505';
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Protect spreadsheets against CSV formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function getSiteContent(): Promise<SiteContentSettings> {
  const [row] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.settingKey, 'content'))
    .limit(1);
  if (!row) return DEFAULT_SITE_CONTENT;
  return { ...DEFAULT_SITE_CONTENT, ...(row.settingValue as Partial<SiteContentSettings>) };
}

function sanitizeGuestForAdmin(g: typeof guests.$inferSelect) {
  return {
    id: g.id,
    eventId: g.eventId,
    firstName: g.firstName,
    lastName: g.lastName,
    phone: g.phone,
    email: g.email,
    passCode: g.passCode,
    qrToken: g.qrToken,
    registrationSource: g.registrationSource,
    attendanceStatus: g.attendanceStatus,
    consentAccepted: g.consentAccepted,
    registeredAt: g.registeredAt,
    checkedInAt: g.checkedInAt,
    checkedInBy: g.checkedInBy,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  };
}

/** Génère un nouveau mot de passe et l'envoie par e-mail. Ne le renvoie jamais au navigateur. */
async function deliverAccess(
  profile: typeof profiles.$inferSelect,
): Promise<{ emailSent: boolean; warning?: string }> {
  // Vérifié avant de toucher au mot de passe : on ne l'invalide pas si l'envoi est impossible
  const required = ['VITE_SUPABASE_URL', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'];
  const missing = required.filter((name) => !process.env[name]);
  if (!isAccountAdminConfigured() && !process.env['SUPABASE_SECRET_KEY']) missing.push('SUPABASE_SECRET_KEY');
  if (missing.length || !isAccountAdminConfigured() || !isMailConfigured()) {
    return {
      emailSent: false,
      warning: `Envoi impossible. Variables manquantes sur le serveur : ${missing.join(', ')}.`,
    };
  }
  try {
    const password = await issuePassword(profile.email, profile.fullName);
    const failure = await sendAccessEmail({
      to: profile.email,
      fullName: profile.fullName,
      password,
    });
    return failure
      ? { emailSent: false, warning: `L’e-mail n’est pas parti. ${failure}` }
      : { emailSent: true };
  } catch (error) {
    console.error('Account provisioning failed:', error);
    const detail = error instanceof Error ? error.message : String(error);
    return {
      emailSent: false,
      warning: `Le compte de connexion n’a pas pu être créé dans Supabase. Détail : ${detail}`,
    };
  }
}

export async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // =========================================================
  // PUBLIC API ROUTES
  // =========================================================

  app.get('/api/public/bootstrap', async (_req: Request, res: Response) => {
    try {
      await ensureInitialData();
      const [publishedEvents, content] = await Promise.all([
        db
          .select()
          .from(events)
          .where(eq(events.status, 'published'))
          .orderBy(events.eventDate, events.startTime),
        getSiteContent(),
      ]);
      res.json({ events: publishedEvents, content });
    } catch (error) {
      console.error('Public bootstrap failed:', error);
      res.status(500).json({ error: 'Impossible de charger les informations de l’événement.' });
    }
  });

  app.get('/api/public/events/:slug', async (req: Request, res: Response) => {
    try {
      const slug = String(req.params['slug'] || '').trim();
      const [event] = await db
        .select()
        .from(events)
        .where(and(eq(events.slug, slug), eq(events.status, 'published')))
        .limit(1);
      if (!event) {
        res.status(404).json({ error: 'Événement introuvable.' });
        return;
      }
      res.json({ event });
    } catch (error) {
      console.error('Fetch public event failed:', error);
      res.status(500).json({ error: 'Erreur lors du chargement de l’événement.' });
    }
  });

  // Protège le quota d'envoi d'e-mails contre les abus (large : un même réseau peut inscrire plusieurs personnes)
  const registerLimit = rateLimit({ max: 30, windowMs: 10 * 60_000 });

  app.post('/api/public/register', registerLimit, async (req: Request, res: Response) => {
    const parsed = guestRegistrationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Données du formulaire invalides.',
        issues: parsed.error.issues,
      });
      return;
    }

    const { eventId, firstName, lastName, phone, email, consentAccepted } = parsed.data;
    const phoneNormalized = normalizePhone(phone);

    try {
      const [event] = await db
        .select()
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.status, 'published')))
        .limit(1);

      if (!event) {
        res.status(404).json({ error: "Cet événement n'est plus ouvert aux inscriptions." });
        return;
      }

      const duplicate = await db
        .select({ id: guests.id, passCode: guests.passCode })
        .from(guests)
        .where(and(eq(guests.eventId, eventId), inArray(guests.phoneNormalized, phoneVariants(phone))))
        .limit(1);

      if (duplicate.length > 0) {
        res.status(409).json({
          error:
            "Ce numéro de téléphone est déjà inscrit pour cet événement. Si vous avez perdu votre QR Code, veuillez contacter l'équipe SpiritGrowth.",
          duplicate: true,
        });
        return;
      }

      const qrToken = generateQrToken();
      const qrTokenHash = hashQrToken(qrToken);
      const passCode = generatePassCode();

      const [created] = await db
        .insert(guests)
        .values({
          eventId,
          firstName,
          lastName,
          phone,
          phoneNormalized,
          email: email || '',
          passCode,
          qrToken,
          qrTokenHash,
          registrationSource: 'website',
          attendanceStatus: 'registered',
          consentAccepted,
        })
        .returning();

      // Attendu avant de répondre : sur Vercel, un envoi en arrière-plan serait interrompu
      const emailSent = !(await sendTicketEmail({
        to: created.email,
        firstName: created.firstName,
        lastName: created.lastName,
        passCode: created.passCode,
        token: qrToken,
        event,
      }));

      res.status(201).json({
        emailSent,
        confirmation: {
          token: qrToken,
          passCode: created.passCode,
          firstName: created.firstName,
          lastName: created.lastName,
          registeredAt: created.registeredAt,
          attendanceStatus: created.attendanceStatus,
          event: {
            id: event.id,
            title: event.title,
            theme: event.theme,
            eventDate: event.eventDate,
            startTime: event.startTime,
            venue: event.venue,
            address: event.address,
            directions: event.directions,
            phonePrimary: event.phonePrimary,
            phoneSecondary: event.phoneSecondary,
            timezone: event.timezone,
          },
        },
      });
    } catch (error) {
      if (isPgUniqueError(error)) {
        res.status(409).json({
          error: 'Ce numéro de téléphone est déjà inscrit pour cet événement.',
          duplicate: true,
        });
        return;
      }
      console.error('Public guest registration failed:', error);
      res.status(500).json({ error: "Impossible d'enregistrer votre inscription pour le moment." });
    }
  });

  app.get('/api/public/confirmation/:token', async (req: Request, res: Response) => {
    const token = String(req.params['token'] || '').trim();
    if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
      res.status(404).json({ error: 'Billet de confirmation introuvable.' });
      return;
    }

    try {
      const tokenHash = hashQrToken(token);
      const rows = await db
        .select({
          firstName: guests.firstName,
          lastName: guests.lastName,
          passCode: guests.passCode,
          qrToken: guests.qrToken,
          registeredAt: guests.registeredAt,
          attendanceStatus: guests.attendanceStatus,
          checkedInAt: guests.checkedInAt,
          eventId: events.id,
          eventTitle: events.title,
          eventTheme: events.theme,
          eventDate: events.eventDate,
          startTime: events.startTime,
          timezone: events.timezone,
          venue: events.venue,
          address: events.address,
          directions: events.directions,
          phonePrimary: events.phonePrimary,
          phoneSecondary: events.phoneSecondary,
        })
        .from(guests)
        .innerJoin(events, eq(guests.eventId, events.id))
        .where(eq(guests.qrTokenHash, tokenHash))
        .limit(1);

      if (rows.length === 0) {
        res.status(404).json({ error: 'Aucun billet ne correspond à ce lien.' });
        return;
      }

      const r = rows[0];
      res.json({
        confirmation: {
          token: r.qrToken,
          passCode: r.passCode,
          firstName: r.firstName,
          lastName: r.lastName,
          registeredAt: r.registeredAt,
          attendanceStatus: r.attendanceStatus,
          checkedInAt: r.checkedInAt,
          event: {
            id: r.eventId,
            title: r.eventTitle,
            theme: r.eventTheme,
            eventDate: r.eventDate,
            startTime: r.startTime,
            timezone: r.timezone,
            venue: r.venue,
            address: r.address,
            directions: r.directions,
            phonePrimary: r.phonePrimary,
            phoneSecondary: r.phoneSecondary,
          },
        },
      });
    } catch (error) {
      console.error('Confirmation lookup failed:', error);
      res.status(500).json({ error: 'Erreur lors de la récupération du billet.' });
    }
  });

  app.post('/api/public/contact', async (req: Request, res: Response) => {
    const parsed = contactMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Veuillez vérifier les champs du message.',
      });
      return;
    }

    try {
      const [saved] = await db
        .insert(contactMessages)
        .values({
          name: parsed.data.name,
          email: parsed.data.email || '',
          phone: parsed.data.phone || '',
          message: parsed.data.message,
          status: 'new',
        })
        .returning({ id: contactMessages.id, createdAt: contactMessages.createdAt });

      res.status(201).json({ message: 'Votre message a bien été envoyé.', id: saved.id });
    } catch (error) {
      console.error('Contact message insert failed:', error);
      res.status(500).json({ error: "Impossible d'envoyer le message pour le moment." });
    }
  });

  // =========================================================
  // ADMIN AUTH & PROFILE
  // =========================================================

  app.get('/api/admin/me', requireAuth, requireProfile('staff'), (req: AuthRequest, res: Response) => {
    res.json({ profile: req.profile });
  });

  // =========================================================
  // ADMIN DASHBOARD
  // =========================================================

  app.get(
    '/api/admin/dashboard',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      try {
        await ensureInitialData();
        const eventIdParam = typeof req.query['eventId'] === 'string' ? req.query['eventId'] : '';
        const filterByEvent = eventIdParam && isUuid(eventIdParam) ? eventIdParam : null;

        const allEvents = await db
          .select()
          .from(events)
          .orderBy(desc(events.eventDate), desc(events.createdAt));

        const guestFilter = filterByEvent ? eq(guests.eventId, filterByEvent) : undefined;

        const [countsRow] = await db
          .select({
            total: count(),
            present: sql<number>`count(*) filter (where ${guests.attendanceStatus} = 'present')::int`,
            absent: sql<number>`count(*) filter (where ${guests.attendanceStatus} = 'absent')::int`,
            registered: sql<number>`count(*) filter (where ${guests.attendanceStatus} = 'registered')::int`,
          })
          .from(guests)
          .where(guestFilter);

        const totalGuests = Number(countsRow?.total || 0);
        const presentCount = Number(countsRow?.present || 0);
        const absentCount = Number(countsRow?.absent || 0);
        const registeredCount = Number(countsRow?.registered || 0);
        const attendanceRate = totalGuests > 0 ? Math.round((presentCount / totalGuests) * 100) : 0;

        const recentRegistrations = await db
          .select({
            id: guests.id,
            firstName: guests.firstName,
            lastName: guests.lastName,
            phone: guests.phone,
            passCode: guests.passCode,
            attendanceStatus: guests.attendanceStatus,
            registrationSource: guests.registrationSource,
            registeredAt: guests.registeredAt,
            eventTitle: events.title,
          })
          .from(guests)
          .innerJoin(events, eq(guests.eventId, events.id))
          .where(guestFilter)
          .orderBy(desc(guests.registeredAt))
          .limit(6);

        const logFilter = filterByEvent ? eq(attendanceLogs.eventId, filterByEvent) : undefined;
        const recentLogs = await db
          .select({
            id: attendanceLogs.id,
            action: attendanceLogs.action,
            previousStatus: attendanceLogs.previousStatus,
            newStatus: attendanceLogs.newStatus,
            performedByName: attendanceLogs.performedByName,
            performedAt: attendanceLogs.performedAt,
            notes: attendanceLogs.notes,
            firstName: guests.firstName,
            lastName: guests.lastName,
            passCode: guests.passCode,
            eventTitle: events.title,
          })
          .from(attendanceLogs)
          .innerJoin(guests, eq(attendanceLogs.guestId, guests.id))
          .innerJoin(events, eq(attendanceLogs.eventId, events.id))
          .where(logFilter)
          .orderBy(desc(attendanceLogs.performedAt))
          .limit(8);

        const eventBreakdown = await db
          .select({
            eventId: events.id,
            title: events.title,
            total: sql<number>`count(${guests.id})::int`,
            present: sql<number>`count(${guests.id}) filter (where ${guests.attendanceStatus} = 'present')::int`,
            absent: sql<number>`count(${guests.id}) filter (where ${guests.attendanceStatus} = 'absent')::int`,
            registered: sql<number>`count(${guests.id}) filter (where ${guests.attendanceStatus} = 'registered')::int`,
          })
          .from(events)
          .leftJoin(guests, eq(events.id, guests.eventId))
          .groupBy(events.id, events.title)
          .orderBy(desc(events.eventDate));

        const [{ unreadMessages }] = await db
          .select({ unreadMessages: count() })
          .from(contactMessages)
          .where(eq(contactMessages.status, 'new'));

        res.json({
          stats: {
            totalEvents: allEvents.length,
            publishedEvents: allEvents.filter((e) => e.status === 'published').length,
            totalGuests,
            presentCount,
            absentCount,
            registeredCount,
            attendanceRate,
            unreadMessages: Number(unreadMessages || 0),
          },
          statusDistribution: [
            { name: 'Présents', value: presentCount, color: '#22C55E' },
            { name: 'Inscrits à contrôler', value: registeredCount, color: '#D8B66E' },
            { name: 'Absents', value: absentCount, color: '#EF4444' },
          ],
          eventBreakdown,
          recentRegistrations,
          recentLogs,
          events: allEvents.map((e) => ({ id: e.id, title: e.title, status: e.status, eventDate: e.eventDate })),
        });
      } catch (error) {
        console.error('Admin dashboard query failed:', error);
        res.status(500).json({ error: 'Erreur lors du chargement du tableau de bord.' });
      }
    },
  );

  // =========================================================
  // EVENTS CRUD
  // =========================================================

  app.get(
    '/api/admin/events',
    requireAuth,
    requireProfile('staff'),
    async (_req: AuthRequest, res: Response) => {
      try {
        const rows = await db
          .select({
            id: events.id,
            title: events.title,
            theme: events.theme,
            slug: events.slug,
            subtitle: events.subtitle,
            description: events.description,
            themeDescription: events.themeDescription,
            coverImage: events.coverImage,
            eventDate: events.eventDate,
            startTime: events.startTime,
            timezone: events.timezone,
            venue: events.venue,
            address: events.address,
            directions: events.directions,
            programme: events.programme,
            phonePrimary: events.phonePrimary,
            phoneSecondary: events.phoneSecondary,
            status: events.status,
            createdAt: events.createdAt,
            updatedAt: events.updatedAt,
            guestTotal: sql<number>`count(${guests.id})::int`,
            presentTotal: sql<number>`count(${guests.id}) filter (where ${guests.attendanceStatus} = 'present')::int`,
            absentTotal: sql<number>`count(${guests.id}) filter (where ${guests.attendanceStatus} = 'absent')::int`,
            registeredTotal: sql<number>`count(${guests.id}) filter (where ${guests.attendanceStatus} = 'registered')::int`,
          })
          .from(events)
          .leftJoin(guests, eq(events.id, guests.eventId))
          .groupBy(events.id)
          .orderBy(desc(events.eventDate), desc(events.createdAt));

        res.json({ events: rows });
      } catch (error) {
        console.error('List admin events failed:', error);
        res.status(500).json({ error: 'Impossible de charger les événements.' });
      }
    },
  );

  app.post(
    '/api/admin/events',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const parsed = eventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Événement invalide.' });
        return;
      }
      try {
        const [created] = await db.insert(events).values(parsed.data).returning();
        res.status(201).json({ event: created });
      } catch (error) {
        if (isPgUniqueError(error)) {
          res.status(409).json({ error: 'Un événement avec ce slug existe déjà.' });
          return;
        }
        console.error('Create event failed:', error);
        res.status(500).json({ error: 'Impossible de créer l’événement.' });
      }
    },
  );

  app.patch(
    '/api/admin/events/:id',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const parsed = eventSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
        return;
      }
      try {
        const [updated] = await db
          .update(events)
          .set({ ...pickProvided(parsed.data, req.body), updatedAt: new Date() })
          .where(eq(events.id, id))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Événement introuvable.' });
          return;
        }
        res.json({ event: updated });
      } catch (error) {
        if (isPgUniqueError(error)) {
          res.status(409).json({ error: 'Ce slug est déjà utilisé par un autre événement.' });
          return;
        }
        console.error('Update event failed:', error);
        res.status(500).json({ error: 'Impossible de modifier l’événement.' });
      }
    },
  );

  app.delete(
    '/api/admin/events/:id',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      try {
        const [deleted] = await db.delete(events).where(eq(events.id, id)).returning({ id: events.id });
        if (!deleted) {
          res.status(404).json({ error: 'Événement introuvable.' });
          return;
        }
        res.json({ deleted: true, id: deleted.id });
      } catch (error) {
        console.error('Delete event failed:', error);
        res.status(500).json({ error: 'Impossible de supprimer l’événement.' });
      }
    },
  );

  // =========================================================
  // GUESTS & ATTENDANCE
  // =========================================================

  app.get(
    '/api/admin/guests',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      try {
        const eventId = typeof req.query['eventId'] === 'string' ? req.query['eventId'] : '';
        const status = typeof req.query['status'] === 'string' ? req.query['status'] : '';
        const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
        const page = Math.max(1, Number(req.query['page'] || 1));
        const limit = Math.min(100, Math.max(1, Number(req.query['limit'] || 20)));
        const offset = (page - 1) * limit;

        const conditions = [];
        if (eventId && isUuid(eventId)) conditions.push(eq(guests.eventId, eventId));
        if (status === 'registered' || status === 'present' || status === 'absent') {
          conditions.push(eq(guests.attendanceStatus, status));
        }
        if (q) {
          const pattern = `%${q}%`;
          const norm = normalizePhone(q);
          conditions.push(
            or(
              ilike(guests.firstName, pattern),
              ilike(guests.lastName, pattern),
              ilike(guests.phone, pattern),
              ilike(guests.passCode, pattern),
              ilike(guests.email, pattern),
              ...(norm.length >= 3 ? [ilike(guests.phoneNormalized, `%${norm}%`)] : []),
            ),
          );
        }

        const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

        const [{ total }] = await db
          .select({ total: count() })
          .from(guests)
          .where(whereClause);

        const rows = await db
          .select({
            id: guests.id,
            eventId: guests.eventId,
            eventTitle: events.title,
            eventDate: events.eventDate,
            startTime: events.startTime,
            venue: events.venue,
            firstName: guests.firstName,
            lastName: guests.lastName,
            phone: guests.phone,
            email: guests.email,
            passCode: guests.passCode,
            qrToken: guests.qrToken,
            registrationSource: guests.registrationSource,
            attendanceStatus: guests.attendanceStatus,
            registeredAt: guests.registeredAt,
            checkedInAt: guests.checkedInAt,
            checkedInByName: profiles.fullName,
          })
          .from(guests)
          .innerJoin(events, eq(guests.eventId, events.id))
          .leftJoin(profiles, eq(guests.checkedInBy, profiles.id))
          .where(whereClause)
          .orderBy(desc(guests.registeredAt))
          .limit(limit)
          .offset(offset);

        res.json({
          guests: rows,
          pagination: {
            page,
            limit,
            total: Number(total || 0),
            totalPages: Math.max(1, Math.ceil(Number(total || 0) / limit)),
          },
        });
      } catch (error) {
        console.error('List guests failed:', error);
        res.status(500).json({ error: 'Impossible de charger la liste des invités.' });
      }
    },
  );

  app.get(
    '/api/admin/guests/export',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      try {
        const eventId = typeof req.query['eventId'] === 'string' ? req.query['eventId'] : '';
        const status = typeof req.query['status'] === 'string' ? req.query['status'] : '';

        const conditions = [];
        if (eventId && isUuid(eventId)) conditions.push(eq(guests.eventId, eventId));
        if (status === 'registered' || status === 'present' || status === 'absent') {
          conditions.push(eq(guests.attendanceStatus, status));
        }

        const rows = await db
          .select({
            passCode: guests.passCode,
            lastName: guests.lastName,
            firstName: guests.firstName,
            phone: guests.phone,
            email: guests.email,
            eventTitle: events.title,
            attendanceStatus: guests.attendanceStatus,
            registrationSource: guests.registrationSource,
            registeredAt: guests.registeredAt,
            checkedInAt: guests.checkedInAt,
          })
          .from(guests)
          .innerJoin(events, eq(guests.eventId, events.id))
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(desc(guests.registeredAt));

        const statusFr: Record<string, string> = {
          registered: 'Inscrit',
          present: 'Présent',
          absent: 'Absent',
        };
        const sourceFr: Record<string, string> = {
          website: 'Site web',
          admin: 'Administration',
          scan: 'Page de contrôle',
        };

        const header = [
          'Code billet',
          'Nom',
          'Prénom',
          'Téléphone',
          'E-mail',
          'Événement',
          'Statut',
          'Origine',
          "Date d'inscription",
          "Heure d'arrivée",
        ]
          .map(escapeCsvCell)
          .join(';');

        const lines = rows.map((r) =>
          [
            r.passCode,
            r.lastName,
            r.firstName,
            r.phone,
            r.email,
            r.eventTitle,
            statusFr[r.attendanceStatus] || r.attendanceStatus,
            sourceFr[r.registrationSource] || r.registrationSource,
            new Date(r.registeredAt).toISOString(),
            r.checkedInAt ? new Date(r.checkedInAt).toISOString() : '',
          ]
            .map(escapeCsvCell)
            .join(';'),
        );

        const csv = `\uFEFF${header}\n${lines.join('\n')}`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="spiritgrowth-invites.csv"');
        res.send(csv);
      } catch (error) {
        console.error('Export CSV failed:', error);
        res.status(500).json({ error: "Impossible d'exporter le fichier CSV." });
      }
    },
  );

  app.post(
    '/api/admin/guests/mark-absents',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const eventId = typeof req.body?.eventId === 'string' ? req.body.eventId : '';
      const dryRun = Boolean(req.body?.dryRun);

      if (!isUuid(eventId)) {
        res.status(400).json({ error: 'Veuillez sélectionner un événement valide.' });
        return;
      }

      try {
        const pendingGuests = await db
          .select({ id: guests.id })
          .from(guests)
          .where(and(eq(guests.eventId, eventId), eq(guests.attendanceStatus, 'registered')));

        if (dryRun) {
          res.json({ count: pendingGuests.length });
          return;
        }

        if (pendingGuests.length === 0) {
          res.json({ updated: 0, message: 'Aucun invité inscrit en attente de validation.' });
          return;
        }

        await db.transaction(async (tx) => {
          const updatedRows = await tx
            .update(guests)
            .set({ attendanceStatus: 'absent', updatedAt: new Date() })
            .where(and(eq(guests.eventId, eventId), eq(guests.attendanceStatus, 'registered')))
            .returning({ id: guests.id });

          if (updatedRows.length > 0) {
            await tx.insert(attendanceLogs).values(
              updatedRows.map((row) => ({
                guestId: row.id,
                eventId,
                action: 'status_change',
                previousStatus: 'registered',
                newStatus: 'absent',
                performedBy: req.profile!.id,
                performedByName: req.profile!.fullName,
                notes: 'Marqué absent lors de la clôture des présences',
              })),
            );
          }
        });

        res.json({ updated: pendingGuests.length });
      } catch (error) {
        console.error('Mark absents failed:', error);
        res.status(500).json({ error: 'Impossible de mettre à jour les absents.' });
      }
    },
  );

  app.get(
    '/api/admin/guests/:id',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invité invalide.' });
        return;
      }

      try {
        const rows = await db
          .select({
            id: guests.id,
            eventId: guests.eventId,
            eventTitle: events.title,
            eventTheme: events.theme,
            eventDate: events.eventDate,
            startTime: events.startTime,
            venue: events.venue,
            firstName: guests.firstName,
            lastName: guests.lastName,
            phone: guests.phone,
            email: guests.email,
            passCode: guests.passCode,
            qrToken: guests.qrToken,
            registrationSource: guests.registrationSource,
            attendanceStatus: guests.attendanceStatus,
            consentAccepted: guests.consentAccepted,
            registeredAt: guests.registeredAt,
            checkedInAt: guests.checkedInAt,
            checkedInByName: profiles.fullName,
          })
          .from(guests)
          .innerJoin(events, eq(guests.eventId, events.id))
          .leftJoin(profiles, eq(guests.checkedInBy, profiles.id))
          .where(eq(guests.id, id))
          .limit(1);

        if (rows.length === 0) {
          res.status(404).json({ error: 'Invité introuvable.' });
          return;
        }

        const logs = await db
          .select()
          .from(attendanceLogs)
          .where(eq(attendanceLogs.guestId, id))
          .orderBy(desc(attendanceLogs.performedAt));

        res.json({ guest: rows[0], logs });
      } catch (error) {
        console.error('Get guest detail failed:', error);
        res.status(500).json({ error: 'Impossible de charger la fiche invité.' });
      }
    },
  );

  app.post(
    '/api/admin/guests/:id/send-ticket',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invité invalide.' });
        return;
      }

      try {
        const [row] = await db
          .select({ guest: guests, event: events })
          .from(guests)
          .innerJoin(events, eq(guests.eventId, events.id))
          .where(eq(guests.id, id))
          .limit(1);

        if (!row) {
          res.status(404).json({ error: 'Invité introuvable.' });
          return;
        }
        const { guest, event } = row;
        if (!guest.email) {
          res.status(400).json({ error: 'Cet invité n’a pas d’adresse e-mail.' });
          return;
        }

        // Même QR Code qu'à l'inscription : un billet déjà téléchargé reste valable
        const failure = await sendTicketEmail({
          to: guest.email,
          firstName: guest.firstName,
          lastName: guest.lastName,
          passCode: guest.passCode,
          token: guest.qrToken,
          event,
        });
        if (failure) {
          res.status(502).json({ error: `L’e-mail n’est pas parti. ${failure}` });
          return;
        }
        res.json({ emailSent: true });
      } catch (error) {
        console.error('Send ticket failed:', error);
        res.status(500).json({ error: 'Impossible d’envoyer le billet.' });
      }
    },
  );

  app.post(
    '/api/admin/guests',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      const parsed = adminCreateGuestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Informations invalides.' });
        return;
      }

      const { eventId, firstName, lastName, phone, email, source, markPresent } = parsed.data;
      const phoneNormalized = normalizePhone(phone);

      try {
        const [event] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
        if (!event) {
          res.status(404).json({ error: 'Événement introuvable.' });
          return;
        }

        const duplicate = await db
          .select({ id: guests.id })
          .from(guests)
          .where(and(eq(guests.eventId, eventId), inArray(guests.phoneNormalized, phoneVariants(phone))))
          .limit(1);
        if (duplicate.length > 0) {
          res.status(409).json({
            error: 'Un invité avec ce numéro de téléphone est déjà enregistré pour cet événement.',
          });
          return;
        }

        const qrToken = generateQrToken();
        const qrTokenHash = hashQrToken(qrToken);
        const passCode = generatePassCode();
        const now = new Date();

        const created = await db.transaction(async (tx) => {
          const [guest] = await tx
            .insert(guests)
            .values({
              eventId,
              firstName,
              lastName,
              phone,
              phoneNormalized,
              email: email || '',
              passCode,
              qrToken,
              qrTokenHash,
              registrationSource: source,
              attendanceStatus: markPresent ? 'present' : 'registered',
              consentAccepted: true,
              checkedInAt: markPresent ? now : null,
              checkedInBy: markPresent ? req.profile!.id : null,
            })
            .returning();

          await tx.insert(attendanceLogs).values({
            guestId: guest.id,
            eventId,
            action: markPresent ? 'check_in' : 'manual_register',
            previousStatus: null,
            newStatus: markPresent ? 'present' : 'registered',
            performedBy: req.profile!.id,
            performedByName: req.profile!.fullName,
            notes: markPresent
              ? 'Enregistré et validé présent à l’accueil'
              : 'Enregistrement manuel depuis l’administration',
          });

          return guest;
        });

        const emailSent = created.email
          ? !(await sendTicketEmail({
              to: created.email,
              firstName: created.firstName,
              lastName: created.lastName,
              passCode: created.passCode,
              token: qrToken,
              event,
            }))
          : false;

        res.status(201).json({
          emailSent,
          guest: {
            ...sanitizeGuestForAdmin(created),
            eventTitle: event.title,
            eventDate: event.eventDate,
            startTime: event.startTime,
            venue: event.venue,
          },
        });
      } catch (error) {
        if (isPgUniqueError(error)) {
          res.status(409).json({ error: 'Ce numéro est déjà inscrit pour cet événement.' });
          return;
        }
        console.error('Admin create guest failed:', error);
        res.status(500).json({ error: "Impossible d'enregistrer cet invité." });
      }
    },
  );

  app.patch(
    '/api/admin/guests/:id/status',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invité invalide.' });
        return;
      }

      const parsed = updateGuestStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Statut invalide.' });
        return;
      }

      try {
        const result = await db.transaction(async (tx) => {
          const [existing] = await tx.select().from(guests).where(eq(guests.id, id)).limit(1);
          if (!existing) return null;

          const newStatus = parsed.data.status;
          const [updated] = await tx
            .update(guests)
            .set({
              attendanceStatus: newStatus,
              checkedInAt:
                newStatus === 'present' ? existing.checkedInAt || new Date() : null,
              checkedInBy: newStatus === 'present' ? req.profile!.id : null,
              updatedAt: new Date(),
            })
            .where(eq(guests.id, id))
            .returning();

          await tx.insert(attendanceLogs).values({
            guestId: id,
            eventId: existing.eventId,
            action: existing.attendanceStatus === newStatus ? 'correction' : 'status_change',
            previousStatus: existing.attendanceStatus,
            newStatus,
            performedBy: req.profile!.id,
            performedByName: req.profile!.fullName,
            notes: parsed.data.notes || 'Modification manuelle du statut',
          });

          return updated;
        });

        if (!result) {
          res.status(404).json({ error: 'Invité introuvable.' });
          return;
        }

        res.json({ guest: sanitizeGuestForAdmin(result) });
      } catch (error) {
        console.error('Update guest status failed:', error);
        res.status(500).json({ error: 'Impossible de modifier le statut.' });
      }
    },
  );

  app.delete(
    '/api/admin/guests/:id',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      try {
        const [deleted] = await db.delete(guests).where(eq(guests.id, id)).returning({ id: guests.id });
        if (!deleted) {
          res.status(404).json({ error: 'Invité introuvable.' });
          return;
        }
        res.json({ deleted: true, id: deleted.id });
      } catch (error) {
        console.error('Delete guest failed:', error);
        res.status(500).json({ error: 'Impossible de supprimer cet invité.' });
      }
    },
  );

  // =========================================================
  // CHECK-IN QR SCANNER ROUTES
  // =========================================================

  app.post(
    '/api/admin/check-in/lookup',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      const eventId = typeof req.body?.eventId === 'string' ? req.body.eventId.trim() : '';

      if (!token) {
        res.status(400).json({ error: 'Jeton QR manquant.' });
        return;
      }

      try {
        const tokenHash = hashQrToken(token);
        const rows = await db
          .select({
            id: guests.id,
            eventId: guests.eventId,
            firstName: guests.firstName,
            lastName: guests.lastName,
            phone: guests.phone,
            email: guests.email,
            passCode: guests.passCode,
            attendanceStatus: guests.attendanceStatus,
            checkedInAt: guests.checkedInAt,
            registeredAt: guests.registeredAt,
            eventTitle: events.title,
            eventDate: events.eventDate,
            startTime: events.startTime,
            venue: events.venue,
            checkedInByName: profiles.fullName,
          })
          .from(guests)
          .innerJoin(events, eq(guests.eventId, events.id))
          .leftJoin(profiles, eq(guests.checkedInBy, profiles.id))
          .where(eq(guests.qrTokenHash, tokenHash))
          .limit(1);

        if (rows.length === 0) {
          res.json({ result: 'not_found' });
          return;
        }

        const guest = rows[0];
        if (eventId && isUuid(eventId) && guest.eventId !== eventId) {
          res.json({ result: 'wrong_event', guest });
          return;
        }

        if (guest.attendanceStatus === 'present') {
          res.json({ result: 'already_present', guest });
          return;
        }

        res.json({ result: 'valid', guest });
      } catch (error) {
        console.error('QR lookup failed:', error);
        res.status(500).json({ error: 'Erreur serveur lors de la vérification du QR Code.' });
      }
    },
  );

  app.post(
    '/api/admin/check-in/validate',
    requireAuth,
    requireProfile('staff'),
    async (req: AuthRequest, res: Response) => {
      const guestId = typeof req.body?.guestId === 'string' ? req.body.guestId.trim() : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : '';

      if (!isUuid(guestId)) {
        res.status(400).json({ error: 'Identifiant invité invalide.' });
        return;
      }

      try {
        const outcome = await db.transaction(async (tx) => {
          const [existing] = await tx.select().from(guests).where(eq(guests.id, guestId)).limit(1);
          if (!existing) return { status: 'not_found' as const };
          if (existing.attendanceStatus === 'present') {
            return { status: 'already_present' as const, guest: existing };
          }

          const now = new Date();
          const [updated] = await tx
            .update(guests)
            .set({
              attendanceStatus: 'present',
              checkedInAt: now,
              checkedInBy: req.profile!.id,
              updatedAt: now,
            })
            .where(and(eq(guests.id, guestId), ne(guests.attendanceStatus, 'present')))
            .returning();

          if (!updated) {
            return { status: 'already_present' as const, guest: existing };
          }

          await tx.insert(attendanceLogs).values({
            guestId: existing.id,
            eventId: existing.eventId,
            action: 'check_in',
            previousStatus: existing.attendanceStatus,
            newStatus: 'present',
            performedBy: req.profile!.id,
            performedByName: req.profile!.fullName,
            notes: notes || 'Présence validée au contrôle d’entrée',
          });

          return { status: 'ok' as const, guest: updated };
        });

        if (outcome.status === 'not_found') {
          res.status(404).json({ error: 'Invité introuvable.' });
          return;
        }
        if (outcome.status === 'already_present') {
          res.status(409).json({
            error: 'Cet invité a déjà été enregistré comme présent.',
            checkedInAt: outcome.guest.checkedInAt,
          });
          return;
        }

        res.json({
          validated: true,
          guest: sanitizeGuestForAdmin(outcome.guest),
        });
      } catch (error) {
        console.error('Check-in validation failed:', error);
        res.status(500).json({ error: 'Impossible de valider la présence.' });
      }
    },
  );

  // =========================================================
  // CONTACT MESSAGES
  // =========================================================

  app.get(
    '/api/admin/messages',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      try {
        const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
        const status = typeof req.query['status'] === 'string' ? req.query['status'] : '';

        const conditions = [];
        if (status === 'new' || status === 'handled') {
          conditions.push(eq(contactMessages.status, status));
        }
        if (q) {
          const pattern = `%${q}%`;
          conditions.push(
            or(
              ilike(contactMessages.name, pattern),
              ilike(contactMessages.email, pattern),
              ilike(contactMessages.phone, pattern),
              ilike(contactMessages.message, pattern),
            ),
          );
        }

        const rows = await db
          .select()
          .from(contactMessages)
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(desc(contactMessages.createdAt));

        res.json({ messages: rows });
      } catch (error) {
        console.error('Fetch messages failed:', error);
        res.status(500).json({ error: 'Impossible de charger les messages.' });
      }
    },
  );

  app.patch(
    '/api/admin/messages/:id',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      const status = req.body?.status === 'handled' ? 'handled' : 'new';
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      try {
        const [updated] = await db
          .update(contactMessages)
          .set({ status })
          .where(eq(contactMessages.id, id))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Message introuvable.' });
          return;
        }
        res.json({ message: updated });
      } catch (error) {
        console.error('Update message failed:', error);
        res.status(500).json({ error: 'Impossible de mettre à jour ce message.' });
      }
    },
  );

  app.delete(
    '/api/admin/messages/:id',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      try {
        const [deleted] = await db
          .delete(contactMessages)
          .where(eq(contactMessages.id, id))
          .returning({ id: contactMessages.id });
        if (!deleted) {
          res.status(404).json({ error: 'Message introuvable.' });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        console.error('Delete message failed:', error);
        res.status(500).json({ error: 'Impossible de supprimer ce message.' });
      }
    },
  );

  // =========================================================
  // SITE CONTENT & SETTINGS
  // =========================================================

  app.get(
    '/api/admin/settings',
    requireAuth,
    requireProfile('staff'),
    async (_req: AuthRequest, res: Response) => {
      try {
        const content = await getSiteContent();
        res.json({ content });
      } catch (error) {
        console.error('Fetch settings failed:', error);
        res.status(500).json({ error: 'Impossible de charger les paramètres.' });
      }
    },
  );

  app.put(
    '/api/admin/settings',
    requireAuth,
    requireProfile('admin'),
    async (req: AuthRequest, res: Response) => {
      const parsed = siteContentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Contenu invalide.' });
        return;
      }
      try {
        const [saved] = await db
          .insert(siteSettings)
          .values({
            settingKey: 'content',
            settingValue: parsed.data as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: siteSettings.settingKey,
            set: {
              settingValue: parsed.data as unknown as Record<string, unknown>,
              updatedAt: new Date(),
            },
          })
          .returning();
        res.json({ content: saved.settingValue });
      } catch (error) {
        console.error('Save settings failed:', error);
        res.status(500).json({ error: 'Impossible d’enregistrer les paramètres.' });
      }
    },
  );

  // =========================================================
  // AUTHORIZED PROFILES / ACCESS CONTROL
  // =========================================================

  app.get(
    '/api/admin/profiles',
    requireAuth,
    requireProfile('admin'),
    async (_req: AuthRequest, res: Response) => {
      try {
        const rows = await db.select().from(profiles).orderBy(profiles.createdAt);
        res.json({ profiles: rows });
      } catch (error) {
        console.error('Fetch profiles failed:', error);
        res.status(500).json({ error: 'Impossible de charger les comptes autorisés.' });
      }
    },
  );

  app.post(
    '/api/admin/profiles',
    requireAuth,
    requireProfile('super_admin'),
    async (req: AuthRequest, res: Response) => {
      const parsed = profileCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
        return;
      }
      try {
        const [created] = await db
          .insert(profiles)
          .values({
            email: parsed.data.email.toLowerCase(),
            fullName: parsed.data.fullName,
            role: parsed.data.role,
            isActive: parsed.data.isActive,
          })
          .returning();
        const access = await deliverAccess(created);
        res.status(201).json({ profile: created, ...access });
      } catch (error) {
        if (isPgUniqueError(error)) {
          res.status(409).json({ error: 'Cette adresse e-mail dispose déjà d’un accès.' });
          return;
        }
        console.error('Create profile failed:', error);
        res.status(500).json({ error: 'Impossible d’ajouter ce compte.' });
      }
    },
  );

  app.post(
    '/api/admin/profiles/:id/send-access',
    requireAuth,
    requireProfile('super_admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      if (id === req.profile!.id) {
        res.status(400).json({ error: 'Vous ne pouvez pas régénérer votre propre mot de passe ici.' });
        return;
      }
      try {
        const [target] = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
        if (!target) {
          res.status(404).json({ error: 'Compte introuvable.' });
          return;
        }
        if (!target.isActive) {
          res.status(400).json({ error: 'Réactivez ce compte avant de renvoyer ses accès.' });
          return;
        }
        const access = await deliverAccess(target);
        if (!access.emailSent) {
          res.status(502).json({ error: access.warning });
          return;
        }
        res.json(access);
      } catch (error) {
        console.error('Send access failed:', error);
        res.status(500).json({ error: 'Impossible de renvoyer les accès.' });
      }
    },
  );

  app.patch(
    '/api/admin/profiles/:id',
    requireAuth,
    requireProfile('super_admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const parsed = profileCreateSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Données invalides.' });
        return;
      }
      const changes = pickProvided(parsed.data, req.body);
      if (id === req.profile!.id && (changes.isActive === false || (changes.role && changes.role !== 'super_admin'))) {
        res.status(400).json({
          error: 'Vous ne pouvez pas désactiver ou rétrograder votre propre compte super administrateur.',
        });
        return;
      }
      try {
        const [updated] = await db
          .update(profiles)
          .set({
            ...changes,
            ...(changes.email ? { email: changes.email.toLowerCase() } : {}),
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, id))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Compte introuvable.' });
          return;
        }
        res.json({ profile: updated });
      } catch (error) {
        console.error('Update profile failed:', error);
        res.status(500).json({ error: 'Impossible de mettre à jour ce compte.' });
      }
    },
  );

  app.delete(
    '/api/admin/profiles/:id',
    requireAuth,
    requireProfile('super_admin'),
    async (req: AuthRequest, res: Response) => {
      const id = String(req.params['id'] || '');
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      if (id === req.profile!.id) {
        res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte.' });
        return;
      }
      try {
        const [deleted] = await db
          .delete(profiles)
          .where(eq(profiles.id, id))
          .returning({ id: profiles.id });
        if (!deleted) {
          res.status(404).json({ error: 'Compte introuvable.' });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        console.error('Delete profile failed:', error);
        res.status(500).json({ error: 'Impossible de supprimer ce compte.' });
      }
    },
  );

  // Unknown API routes return JSON 404
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  // =========================================================
  // FRONTEND SERVING (Vite dev middleware or built dist/)
  // =========================================================

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (process.env['VERCEL'] !== '1') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Build not found. Run npm run build.');
      }
    });
  }

  return app;
}

if (process.env['VERCEL'] !== '1') {
  createApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`SpiritGrowth server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Fatal server startup error:', err);
      process.exit(1);
    });
}
