import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const secretKey = () =>
  process.env['SUPABASE_SECRET_KEY'] || process.env['SUPABASE_SERVICE_ROLE_KEY'];

export function isAccountAdminConfigured(): boolean {
  return Boolean(process.env['VITE_SUPABASE_URL'] && secretKey());
}

function generatePassword(length = 14): string {
  // Sans caractères ambigus (0/O, 1/l/I) pour faciliter la saisie sur téléphone
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#%?*'];
  const all = sets.join('');
  const pick = (s: string) => s[crypto.randomInt(s.length)];
  const chars = sets.map(pick);
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Crée le compte Supabase Auth (ou remplace son mot de passe) et retourne le nouveau mot de passe. */
export async function issuePassword(email: string, fullName: string): Promise<string> {
  const admin = createClient(process.env['VITE_SUPABASE_URL']!, secretKey()!, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).auth.admin;
  const password = generatePassword();
  const attributes = { password, email_confirm: true, user_metadata: { full_name: fullName } };

  const { error } = await admin.createUser({ email, ...attributes });
  if (!error) return password;
  if (error.code !== 'email_exists') throw error;

  const wanted = email.toLowerCase();
  for (let page = 1; page <= 50; page++) {
    const { data, error: listError } = await admin.listUsers({ page, perPage: 200 });
    if (listError) throw listError;
    const user = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (user) {
      const { error: updateError } = await admin.updateUserById(user.id, attributes);
      if (updateError) throw updateError;
      return password;
    }
    if (data.users.length < 200) break;
  }
  throw new Error('Compte existant introuvable dans Supabase Auth.');
}
