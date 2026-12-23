-- À exécuter dans Supabase : SQL Editor. Peut être relancé sans risque.

-- 1. Protection des tables (le serveur, connecté en propriétaire, n'est pas affecté)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- 2. Nouveaux textes de l'événement (l'ancien texte par défaut uniquement : vos modifications sont gardées)
UPDATE public.events
SET description = 'Pour clore l’année, SpiritGrowth vous donne rendez-vous pour un après-midi de louange, de prière et d’adoration.',
    updated_at = now()
WHERE slug = 'l-apotheose-2026' AND description LIKE 'Un rassemblement solennel de louange%';

UPDATE public.events
SET theme_description = 'Plus que des chants : un cœur sincère, aligné en esprit et en vérité.',
    updated_at = now()
WHERE slug = 'l-apotheose-2026' AND theme_description LIKE 'Au-delà des chants%';
