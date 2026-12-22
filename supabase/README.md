# SpiritGrowth — Guide d'exploitation et de déploiement

Plateforme complète de gestion événementielle pour **SpiritGrowth – L'Apothéose** : site public, inscriptions avec prévention des doublons, génération de QR Codes uniques, validation des présences par caméra, gestion des absents, statistiques réelles et espace d'administration protégé.

## Architecture déployée dans AI Studio

- **Frontend** : React 19, TypeScript, Tailwind CSS v4, React Router, React Hook Form, Zod, Recharts, Lucide React, `qrcode`, `@zxing/browser`, SweetAlert2.
- **Backend** : Express (`server.ts`) avec validation Zod côté serveur, requêtes PostgreSQL paramétrées via Drizzle ORM et hachage SHA-256 des jetons QR.
- **Base de données** : PostgreSQL hébergé sur Supabase.
- **Authentification** : Supabase Auth par e-mail/mot de passe ; vérification serveur du jeton d’accès (`Authorization: Bearer`) et contrôle des rôles (`super_admin`, `admin`, `staff`) dans `profiles`.

## Création sécurisée du premier administrateur

1. Définissez `INITIAL_ADMIN_EMAIL` avec l'adresse e-mail de l'administrateur.
2. Dans Supabase, ouvrez **Authentication → Users → Add user** et créez ce compte avec un mot de passe.
3. Connectez-vous sur `/admin`. Seule l'adresse configurée dans `INITIAL_ADMIN_EMAIL` peut créer le premier profil **`super_admin`**.
4. Aucune inscription publique n'est proposée : ajoutez ensuite les autres administrateurs et agents (`staff`) depuis **Administration → Paramètres & Accès**.

## Déploiement ou migration vers Supabase (optionnel)

1. Créez un projet Supabase.
2. Exécutez le script `supabase/migrations/001_spiritgrowth_schema.sql` dans **SQL Editor** pour créer les tables, contraintes d'unicité, index et politiques RLS.
3. Configurez vos variables d'environnement dans votre fichier `.env` local :
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   Le client Supabase et la connexion e-mail/mot de passe sont disponibles dans `src/lib/supabase.ts`. La vérification serveur du jeton utilise la clé publishable ; aucune clé `service_role` n'est requise.
4. Exécutez `npm run db:seed` (ou insérez les données de L'Apothéose) pour initialiser le contenu par défaut.

## Sécurité des QR Codes

- Le QR Code encode uniquement un jeton aléatoire cryptographique (`SGPASS:<base64url>` de 192 bits), jamais de données personnelles.
- En base de données, les vérifications s'effectuent via le condensat SHA-256 (`qr_token_hash`).
- Les doublons d'inscription sont bloqués par une contrainte d'unicité PostgreSQL sur `(event_id, phone_normalized)`.
- La validation des présences utilise une transaction atomique empêchant toute double validation simultanée.
- Le scanner accepte également les QR Codes de contact **vCard** (préremplissage vérifiable du formulaire d'enregistrement) et détecte honnêtement les liens WhatsApp sans prétendre extraire de données privées.
