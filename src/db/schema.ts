import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export interface ProgrammeItem {
  time: string;
  title: string;
  description: string;
}

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    authUid: text('auth_uid').unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('staff'), // 'super_admin' | 'admin' | 'staff'
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_profiles_role').on(table.role)],
);

export const events = pgTable(
  'events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    theme: text('theme').notNull(),
    slug: text('slug').notNull().unique(),
    subtitle: text('subtitle').notNull().default(''),
    description: text('description').notNull(),
    themeDescription: text('theme_description').notNull().default(''),
    coverImage: text('cover_image').notNull().default(''),
    eventDate: text('event_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:mm
    timezone: text('timezone').notNull().default('Africa/Porto-Novo'),
    venue: text('venue').notNull(),
    address: text('address').notNull(),
    directions: jsonb('directions').$type<string[]>().notNull().default([]),
    programme: jsonb('programme').$type<ProgrammeItem[]>().notNull().default([]),
    phonePrimary: text('phone_primary').notNull().default(''),
    phoneSecondary: text('phone_secondary').notNull().default(''),
    status: text('status').notNull().default('draft'), // 'draft' | 'published' | 'archived'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_events_status_date').on(table.status, table.eventDate)],
);

export const guests = pgTable(
  'guests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    phone: text('phone').notNull(),
    phoneNormalized: text('phone_normalized').notNull(),
    email: text('email').notNull().default(''),
    passCode: text('pass_code').notNull(),
    qrToken: text('qr_token').notNull().unique(),
    qrTokenHash: text('qr_token_hash').notNull().unique(),
    registrationSource: text('registration_source').notNull().default('website'), // 'website' | 'admin' | 'scan'
    attendanceStatus: text('attendance_status').notNull().default('registered'), // 'registered' | 'present' | 'absent'
    consentAccepted: boolean('consent_accepted').notNull().default(true),
    registeredAt: timestamp('registered_at', { withTimezone: true }).defaultNow().notNull(),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    checkedInBy: uuid('checked_in_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_guests_event_phone').on(table.eventId, table.phoneNormalized),
    index('idx_guests_event_status').on(table.eventId, table.attendanceStatus),
    index('idx_guests_search_name').on(table.lastName, table.firstName),
  ],
);

export const attendanceLogs = pgTable(
  'attendance_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    guestId: uuid('guest_id')
      .notNull()
      .references(() => guests.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    action: text('action').notNull(), // 'check_in' | 'status_change' | 'correction' | 'manual_register'
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    performedBy: uuid('performed_by').references(() => profiles.id, { onDelete: 'set null' }),
    performedByName: text('performed_by_name').notNull().default('Système'),
    performedAt: timestamp('performed_at', { withTimezone: true }).defaultNow().notNull(),
    notes: text('notes').notNull().default(''),
  },
  (table) => [
    index('idx_attendance_logs_event_time').on(table.eventId, table.performedAt),
    index('idx_attendance_logs_guest').on(table.guestId),
  ],
);

export const contactMessages = pgTable(
  'contact_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    message: text('message').notNull(),
    status: text('status').notNull().default('new'), // 'new' | 'handled'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_contact_messages_status').on(table.status, table.createdAt)],
);

export const siteSettings = pgTable('site_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: jsonb('setting_value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
