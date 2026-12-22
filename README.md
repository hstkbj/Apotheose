# SpiritGrowth — L'Apothéose

Plateforme web complète de gestion événementielle pour **SpiritGrowth** : site public avec compte à rebours, carte Google Maps interactive, formulaire d'inscription avec détection des doublons, génération de QR Codes individuels téléchargeables/partageables sur WhatsApp, scanner de contrôle des présences (`/admin/check-in`), gestion des absents, statistiques réelles et espace d'administration protégé.

---

## 1. Prérequis

- Node.js 20+ (ou Bun)
- Un projet **Supabase** (PostgreSQL) ou une instance PostgreSQL

---

## 2. Installation

```bash
npm install
```

Copiez le fichier d'exemple pour créer votre `.env` local :

```bash
cp .env.example .env
```

---

## 3. Configuration `.env` pour le PostgreSQL de Supabase

Dans votre tableau de bord Supabase, ouvrez **Project Settings → Database → Connect** (mode **Session pooler** recommandé si votre réseau est en IPv4, ou **Direct connection** en IPv6) et renseignez :

```env
# PostgreSQL Supabase
SQL_HOST=aws-0-<region>.pooler.supabase.com   # ou db.<ref>.supabase.co (connexion directe)
SQL_PORT=5432                                 # 5432 (Direct / Session) ou 6543 (Transaction pooler)
SQL_DB_NAME=postgres
SQL_USER=postgres.<ref>                       # ou postgres (connexion directe)
SQL_PASSWORD=VOTRE_MOT_DE_PASSE_DB
SQL_SSL=true

# Migrations Drizzle (laissez identique à SQL_USER/SQL_PASSWORD si vous n'avez qu'un compte)
SQL_ADMIN_USER=postgres.<ref>
SQL_ADMIN_PASSWORD=VOTRE_MOT_DE_PASSE_DB

# Google Maps (carte interactive)
VITE_GOOGLE_MAPS_API_KEY=VOTRE_CLE_MAPS

# Client Supabase
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=VOTRE_CLE_PUBLISHABLE
SUPABASE_SERVICE_ROLE_KEY=VOTRE_CLE_SERVICE_ROLE

# Optionnel : e-mail autorisé comme premier super administrateur
INITIAL_ADMIN_EMAIL=votre.email@gmail.com
```

> **Sécurité :** Ne préfixez jamais `SQL_PASSWORD` ni `SUPABASE_SERVICE_ROLE_KEY` par `VITE_`. Ne commitez jamais votre fichier `.env`.

### À propos de `SQL_PORT` et `SQL_SSL`
- `SQL_PORT=5432` : recommandé pour les migrations (`drizzle-kit push`) et le **Session pooler** / connexion directe.
- `SQL_PORT=6543` : Transaction pooler Supabase (non recommandé pour exécuter les migrations DDL).
- `SQL_SSL=true` : requis pour Supabase PostgreSQL (désactivé automatiquement si `SQL_HOST` est un socket Unix commençant par `/`).

---

## 4. Commandes de migration vers Supabase PostgreSQL

### Méthode A — Via Drizzle Kit (recommandée)

1. **Vérifier et appliquer le schéma directement sur Supabase :**

```bash
npm run db:push
```

*(Équivalent : `npx drizzle-kit push --config=src/db/drizzle.config.ts`)*

2. **Initialiser l'événement « L'Apothéose » et les paramètres du site (idempotent) :**

```bash
npm run db:seed
```

*(Équivalent : `npx tsx src/db/seed.ts`)*

*(Optionnel)* Pour générer des fichiers de migration SQL versionnés dans `./drizzle` :

```bash
npm run db:generate
```

### Méthode B — Via le SQL Editor de Supabase (avec politiques RLS)

Si vous préférez créer les tables **et** activer les politiques **Row Level Security (RLS)** en une fois :

1. Ouvrez **SQL Editor** dans votre projet Supabase.
2. Copiez-collez le contenu de `supabase/migrations/001_spiritgrowth_schema.sql`.
3. Cliquez sur **Run**.
4. Ensuite, lancez le seed depuis votre terminal :

```bash
npm run db:seed
```

---

## 5. Vérifier les tables créées

Dans **Table Editor** sur Supabase (ou dans **SQL Editor**), vous devez voir les 6 tables suivantes :

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
```

- `profiles`
- `events`
- `guests`
- `attendance_logs`
- `contact_messages`
- `site_settings`

---

## 6. Lancer l'application en local

```bash
npm run dev
```

L'application démarre sur **http://localhost:3000** :
- Site public : `http://localhost:3000/`
- Inscription : `http://localhost:3000/inscription`
- Administration : `http://localhost:3000/admin`
- Scanner QR Code : `http://localhost:3000/admin/check-in`

Pour compiler et lancer en mode production :

```bash
npm run build
NODE_ENV=production npm start
```

---

## 7. Premier administrateur

1. Accédez à `/admin`.
2. Connectez-vous avec Google (ou avec l'e-mail défini dans `INITIAL_ADMIN_EMAIL`).
3. Le tout premier compte enregistré dans une table `profiles` vide obtient automatiquement le rôle **`super_admin`**.
4. Ajoutez ensuite les autres administrateurs et agents de contrôle (`staff`) depuis **Administration → Paramètres & Accès**.
