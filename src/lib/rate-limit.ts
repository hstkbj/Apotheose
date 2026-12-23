import type { NextFunction, Request, Response } from 'express';

/** Limite simple par adresse IP, en mémoire (par instance serveur). */
export function rateLimit({ max, windowMs }: { max: number; windowMs: number }) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || 'inconnu';
    let entry = hits.get(key);
    if (!entry || entry.reset < now) {
      if (hits.size > 5000) hits.clear();
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    if (++entry.count > max) {
      res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
      return;
    }
    next();
  };
}
