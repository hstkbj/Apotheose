-- Migration Supabase / PostgreSQL complète pour SpiritGrowth
-- Inclut tables, index, contraintes d'unicité, triggers updated_at et politiques RLS.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Table profiles (liée à auth.users sur Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid text UNIQUE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('super_admin', 'admin', 'staff')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- 2. Table events
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  theme text NOT NULL,
  slug text NOT NULL UNIQUE,
  subtitle text NOT NULL DEFAULT '',
  description text NOT NULL,
  theme_description text NOT NULL DEFAULT '',
  cover_image text NOT NULL DEFAULT '',
  event_date text NOT NULL,
  start_time text NOT NULL,
  timezone text NOT NULL DEFAULT 'Africa/Porto-Novo',
  venue text NOT NULL,
  address text NOT NULL,
  directions jsonb NOT NULL DEFAULT '[]'::jsonb,
  programme jsonb NOT NULL DEFAULT '[]'::jsonb,
  phone_primary text NOT NULL DEFAULT '',
  phone_secondary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_status_date ON public.events(status, event_date);

-- 3. Table guests
CREATE TABLE IF NOT EXISTS public.guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text NOT NULL,
  phone_normalized text NOT NULL,
  email text NOT NULL DEFAULT '',
  pass_code text NOT NULL,
  qr_token text NOT NULL UNIQUE,
  qr_token_hash text NOT NULL UNIQUE,
  registration_source text NOT NULL DEFAULT 'website' CHECK (registration_source IN ('website', 'admin', 'scan')),
  attendance_status text NOT NULL DEFAULT 'registered' CHECK (attendance_status IN ('registered', 'present', 'absent')),
  consent_accepted boolean NOT NULL DEFAULT true,
  registered_at timestamptz NOT NULL DEFAULT now(),
  checked_in_at timestamptz,
  checked_in_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_guests_event_phone ON public.guests(event_id, phone_normalized);
CREATE INDEX IF NOT EXISTS idx_guests_event_status ON public.guests(event_id, attendance_status);
CREATE INDEX IF NOT EXISTS idx_guests_search_name ON public.guests(last_name, first_name);

-- 4. Table attendance_logs
CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id uuid NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  action text NOT NULL,
  previous_status text,
  new_status text NOT NULL,
  performed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_by_name text NOT NULL DEFAULT 'Système',
  performed_at timestamptz NOT NULL DEFAULT now(),
  notes text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_event_time ON public.attendance_logs(event_id, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_guest ON public.attendance_logs(guest_id);

-- 5. Table contact_messages
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'handled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON public.contact_messages(status, created_at DESC);

-- 6. Table site_settings
CREATE TABLE IF NOT EXISTS public.site_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key text NOT NULL UNIQUE,
  setting_value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =========================================================
-- ROW LEVEL SECURITY (RLS) POUR DÉPLOIEMENT SUPABASE
-- =========================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- Fonctions utilitaires sécurisées
CREATE OR REPLACE FUNCTION public.has_sg_role(min_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.auth_uid = auth.uid()::text
      AND p.is_active = true
      AND p.role = ANY(min_roles)
  );
$$;

-- Politiques Events
CREATE POLICY "Public reads published events"
  ON public.events FOR SELECT
  USING (status = 'published');

CREATE POLICY "Staff reads all events"
  ON public.events FOR SELECT
  USING (public.has_sg_role(ARRAY['staff', 'admin', 'super_admin']));

CREATE POLICY "Admins manage events"
  ON public.events FOR ALL
  USING (public.has_sg_role(ARRAY['admin', 'super_admin']))
  WITH CHECK (public.has_sg_role(ARRAY['admin', 'super_admin']));

-- Politiques Site Settings
CREATE POLICY "Public reads site settings"
  ON public.site_settings FOR SELECT
  USING (setting_key = 'content');

CREATE POLICY "Admins update site settings"
  ON public.site_settings FOR ALL
  USING (public.has_sg_role(ARRAY['admin', 'super_admin']))
  WITH CHECK (public.has_sg_role(ARRAY['admin', 'super_admin']));

-- Politiques Guests (strictement protégé : jamais lisible anonymement)
CREATE POLICY "Staff reads guests"
  ON public.guests FOR SELECT
  USING (public.has_sg_role(ARRAY['staff', 'admin', 'super_admin']));

CREATE POLICY "Staff inserts guests"
  ON public.guests FOR INSERT
  WITH CHECK (public.has_sg_role(ARRAY['staff', 'admin', 'super_admin']));

CREATE POLICY "Staff updates guests"
  ON public.guests FOR UPDATE
  USING (public.has_sg_role(ARRAY['staff', 'admin', 'super_admin']));

CREATE POLICY "Admins delete guests"
  ON public.guests FOR DELETE
  USING (public.has_sg_role(ARRAY['admin', 'super_admin']));

-- Politiques Attendance Logs
CREATE POLICY "Staff reads attendance logs"
  ON public.attendance_logs FOR SELECT
  USING (public.has_sg_role(ARRAY['staff', 'admin', 'super_admin']));

CREATE POLICY "Staff appends attendance logs"
  ON public.attendance_logs FOR INSERT
  WITH CHECK (public.has_sg_role(ARRAY['staff', 'admin', 'super_admin']));

-- Politiques Contact Messages
CREATE POLICY "Public submits contact message"
  ON public.contact_messages FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Admins manage contact messages"
  ON public.contact_messages FOR ALL
  USING (public.has_sg_role(ARRAY['admin', 'super_admin']));

-- Politiques Profiles
CREATE POLICY "Users read own profile"
  ON public.profiles FOR SELECT
  USING (auth_uid = auth.uid()::text OR public.has_sg_role(ARRAY['admin', 'super_admin']));

CREATE POLICY "Super admins manage profiles"
  ON public.profiles FOR ALL
  USING (public.has_sg_role(ARRAY['super_admin']))
  WITH CHECK (public.has_sg_role(ARRAY['super_admin']));
