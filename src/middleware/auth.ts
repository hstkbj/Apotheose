import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { profiles } from '../db/schema.ts';
import { supabaseAuth } from '../lib/supabase-server.ts';

export type AdminRole = 'super_admin' | 'admin' | 'staff';

export interface AuthorizedProfile {
  id: string;
  authUid: string | null;
  email: string;
  fullName: string;
  role: AdminRole;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    name?: string;
  };
  profile?: AuthorizedProfile;
}

const ROLE_WEIGHT: Record<AdminRole, number> = {
  staff: 1,
  admin: 2,
  super_admin: 3,
};

export function hasRole(role: string, minRole: AdminRole): boolean {
  if (!(role in ROLE_WEIGHT)) return false;
  return ROLE_WEIGHT[role as AdminRole] >= ROLE_WEIGHT[minRole];
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Jeton d’authentification manquant.' });
    return;
  }

  if (!supabaseAuth) {
    console.error('Supabase authentication is not configured.');
    res.status(503).json({ error: 'Authentification Supabase non configurée.' });
    return;
  }

  try {
    const { data, error } = await supabaseAuth.auth.getUser(token);
    if (error || !data.user) {
      console.error('Supabase token verification failed:', error?.code || 'user-not-found');
      res.status(error?.name === 'AuthRetryableFetchError' ? 503 : 401).json({
        error:
          error?.name === 'AuthRetryableFetchError'
            ? 'Service d’authentification temporairement indisponible.'
            : 'Session expirée ou invalide. Veuillez vous reconnecter.',
      });
      return;
    }

    const metadataName =
      data.user.user_metadata['full_name'] || data.user.user_metadata['name'];
    req.user = {
      uid: data.user.id,
      email: data.user.email,
      name: typeof metadataName === 'string' ? metadataName : undefined,
    };
    next();
  } catch (error) {
    const code =
      error &&
      typeof error === 'object' &&
      'code' in error &&
      typeof error.code === 'string'
        ? error.code
        : 'unknown';
    console.error('Supabase token verification failed:', code);
    res.status(503).json({ error: 'Impossible de vérifier la session auprès de Supabase.' });
  }
};

export const requireProfile = (minRole: AdminRole = 'staff') => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const decoded = req.user;
    if (!decoded || !decoded.email) {
      res.status(401).json({ error: 'Compte utilisateur invalide.' });
      return;
    }

    const emailNormalized = decoded.email.trim().toLowerCase();
    const uid = decoded.uid;
    const displayName = decoded.name?.trim() || emailNormalized.split('@')[0];

    try {
      let [existing] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, emailNormalized))
        .limit(1);

      if (!existing) {
        const configuredAdmin = process.env['INITIAL_ADMIN_EMAIL']?.trim().toLowerCase();

        if (configuredAdmin && configuredAdmin === emailNormalized) {
          const [created] = await db
            .insert(profiles)
            .values({
              authUid: uid,
              email: emailNormalized,
              fullName: displayName,
              role: 'super_admin',
              isActive: true,
            })
            .onConflictDoUpdate({
              target: profiles.email,
              set: {
                authUid: uid,
                updatedAt: new Date(),
              },
            })
            .returning();
          existing = created;
        }
      } else if (!existing.authUid || existing.authUid !== uid) {
        const [updated] = await db
          .update(profiles)
          .set({
            authUid: uid,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, existing.id))
          .returning();
        existing = updated;
      }

      if (!existing || !existing.isActive) {
        res.status(403).json({
          error:
            "Accès refusé. Ce compte n'est pas autorisé dans l'espace d'administration SpiritGrowth.",
        });
        return;
      }

      if (!hasRole(existing.role, minRole)) {
        res.status(403).json({
          error: "Vous n'avez pas les permissions nécessaires pour effectuer cette action.",
        });
        return;
      }

      req.profile = {
        id: existing.id,
        authUid: existing.authUid,
        email: existing.email,
        fullName: existing.fullName,
        role: existing.role as AdminRole,
        isActive: existing.isActive,
      };
      next();
    } catch (error) {
      console.error('Authorization check failed:', error);
      res.status(500).json({ error: 'Erreur lors de la vérification des droits.' });
    }
  };
};
