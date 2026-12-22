import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { count, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles } from '../db/schema.ts';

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
  user?: DecodedIdToken;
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

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Session expirée ou invalide. Veuillez vous reconnecter.' });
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
        const [{ total }] = await db.select({ total: count() }).from(profiles);
        const configuredAdmin = process.env['INITIAL_ADMIN_EMAIL']?.trim().toLowerCase();

        // Atomic bootstrap: only the very first account (or configured INITIAL_ADMIN_EMAIL) can claim super_admin
        if (total === 0 || (configuredAdmin && configuredAdmin === emailNormalized)) {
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
