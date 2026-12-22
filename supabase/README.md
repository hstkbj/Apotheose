# SpiritGrowth — Guide d'exploitation et de déploiement

Plateforme complète de gestion événementielle pour **SpiritGrowth – L'Apothéose** : site public, inscriptions avec prévention des doublons, génération de QR Codes uniques, validation des présences par caméra, gestion des absents, statistiques réelles et espace d'administration protégé.

## Architecture déployée dans AI Studio

- **Frontend** : React 19, TypeScript, Tailwind CSS v4, React Router, React Hook Form, Zod, Recharts, Lucide React, `qrcode`, `@zxing/browser`, SweetAlert2.
- **Backend** : Express (`server.ts`) avec validation Zod côté serveur, requêtes PostgreSQL paramétrées via Drizzle ORM et hachage SHA-256 des jetons QR.
- **Base de données** : PostgreSQL hébergé (Cloud SQL provisionné dans AI Studio).
- **Authentification** : Vérification serveur des jetons ID Firebase Auth (`Authorization: Bearer`) + contrôle des rôles (`super_admin`, `admin`, `staff`) dans la table `profiles`.

## Création sécurisée du premier administrateur

1. Ouvrez `/admin` et cliquez sur **Se connecter avec Google**.
2. Lors de la toute première connexion (lorsque la table `profiles` est vide), ce compte reçoit automatiquement le rôle **`super_admin`**.
3. Vous pouvez également définir la variable d'environnement `INITIAL_ADMIN_EMAIL` pour désigner explicitement l'adresse autorisée.
4. Une fois le premier administrateur créé, aucune inscription publique n'est autorisée : ajoutez vos administrateurs et agents de contrôle (`staff`) depuis **Administration → Paramètres & Accès**.

## Déploiement ou migration vers Supabase (optionnel)

1. Créez un projet Supabase.
2. Exécutez le script `supabase/migrations/001_spiritgrowth_schema.sql` dans **SQL Editor** pour créer les tables, contraintes d'unicité, index et politiques RLS.
3. Configurez vos variables d'environnement dans votre fichier `.env` local :
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (strictement côté serveur, ne jamais préfixer par `VITE_`)
   Le client prêt à l'emploi est disponible dans `src/lib/supabase.ts` (`@supabase/supabase-js` est déjà installé).
4. Exécutez `npx tsx src/db/seed.ts` (ou insérez les données de L'Apothéose) pour initialiser le contenu par défaut.

## Sécurité des QR Codes

- Le QR Code encode uniquement un jeton aléatoire cryptographique (`SGPASS:<base64url>` de 192 bits), jamais de données personnelles.
- En base de données, les vérifications s'effectuent via le condensat SHA-256 (`qr_token_hash`).
- Les doublons d'inscription sont bloqués par une contrainte d'unicité PostgreSQL sur `(event_id, phone_normalized)`.
- La validation des présences utilise une transaction atomique empêchant toute double validation simultanée.
- Le scanner accepte également les QR Codes de contact **vCard** (préremplissage vérifiable du formulaire d'enregistrement) et détecte honnêtement les liens WhatsApp sans prétendre extraire de données privées.
