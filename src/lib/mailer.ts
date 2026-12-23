import nodemailer, { type SendMailOptions } from 'nodemailer';
import QRCode from 'qrcode';

export function isMailConfigured(): boolean {
  return Boolean(process.env['SMTP_HOST'] && process.env['SMTP_USER'] && process.env['SMTP_PASSWORD']);
}

function transport() {
  const port = Number(process.env['SMTP_PORT'] || 465);
  return nodemailer.createTransport({
    host: process.env['SMTP_HOST'],
    port,
    secure: port === 465,
    auth: { user: process.env['SMTP_USER'], pass: process.env['SMTP_PASSWORD'] },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
}

/** Adresse publique du site. Jamais déduite des en-têtes de la requête (falsifiables). */
function siteUrl(): string {
  const configured = process.env['APP_URL']?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const vercel = process.env['VERCEL_PROJECT_PRODUCTION_URL'];
  return vercel ? `https://${vercel}` : '';
}

const esc = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const FONT = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
const SERIF = "font-family:Georgia,'Times New Roman',serif";

/** Mise en page en tableaux avec styles en ligne : compatible Gmail, Outlook et mobiles. */
function layout(o: { preheader: string; banner?: string; content: string; footer: string }): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#f3efe6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3efe6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6dfcf">
<tr><td align="center" style="background:#17130c;padding:20px;${FONT};font-size:14px;font-weight:bold;letter-spacing:5px;color:#d8b66e">SPIRITGROWTH</td></tr>
${o.banner ? `<tr><td style="background:#17130c"><img src="${esc(o.banner)}" width="600" alt="L’Apothéose" style="display:block;width:100%;height:auto;border:0;${SERIF};font-size:28px;color:#f0d9a3;text-align:center"></td></tr>` : ''}
<tr><td style="padding:32px 28px;${FONT};font-size:15px;line-height:1.65;color:#2b261c">${o.content}</td></tr>
<tr><td align="center" style="background:#faf8f3;border-top:1px solid #e6dfcf;padding:20px 28px;${FONT};font-size:12px;line-height:1.7;color:#7a7263">${o.footer}<br>Le chemin, la vérité, la vie · Méditons chaque jour</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto"><tr><td style="border-radius:30px;background:#17130c"><a href="${esc(href)}" style="display:inline-block;padding:14px 30px;${FONT};font-size:15px;font-weight:bold;color:#f0d9a3;text-decoration:none">${esc(label)}</a></td></tr></table>`;

const row = (label: string, value: string) =>
  `<tr><td valign="top" width="90" style="padding:8px 0;border-bottom:1px solid #eee8da;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#96702a">${label}</td><td style="padding:8px 0;border-bottom:1px solid #eee8da;font-size:15px;color:#2b261c">${value}</td></tr>`;

/** Si MAIL_FROM ne contient qu'un nom, l'adresse SMTP_USER est ajoutée. */
function sender() {
  const from = process.env['MAIL_FROM']?.trim().replace(/^["']|["']$/g, '');
  const user = process.env['SMTP_USER']!;
  if (!from) return { name: 'SpiritGrowth', address: user };
  return from.includes('@') ? from : { name: from, address: user };
}

/** Traduit l'erreur SMTP en explication, suivie du message exact du serveur. */
function describeError(error: unknown): string {
  const e = error as { code?: string; message?: string };
  const hints: Record<string, string> = {
    EAUTH: 'Identifiants refusés : vérifiez SMTP_USER et SMTP_PASSWORD (Gmail exige un mot de passe d’application).',
    EDNS: 'Serveur introuvable : vérifiez SMTP_HOST.',
    ETIMEDOUT: 'Le serveur e-mail ne répond pas : vérifiez SMTP_HOST et SMTP_PORT.',
    ESOCKET: 'Connexion impossible : vérifiez SMTP_HOST et SMTP_PORT (465 ou 587).',
    EENVELOPE: 'Adresse refusée : vérifiez MAIL_FROM et l’adresse du destinataire.',
  };
  const hint = hints[e.code ?? ''] ?? 'Échec de l’envoi.';
  return `${hint} Détail : ${e.code ? `${e.code} - ` : ''}${e.message ?? String(error)}`;
}

/** Retourne null si l'e-mail est parti, sinon la raison de l'échec. */
async function send(options: SendMailOptions): Promise<string | null> {
  if (!isMailConfigured()) {
    const missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'].filter((name) => !process.env[name]);
    const reason = `Variables manquantes sur le serveur : ${missing.join(', ')}.`;
    console.warn(reason);
    return reason;
  }
  try {
    await transport().sendMail({
      from: sender(),
      ...options,
    });
    return null;
  } catch (error) {
    const reason = describeError(error);
    console.error('Envoi e-mail échoué:', reason);
    return reason;
  }
}

interface TicketEmail {
  to: string;
  firstName: string;
  lastName: string;
  passCode: string;
  token: string;
  event: {
    title: string;
    theme: string;
    eventDate: string;
    startTime: string;
    venue: string;
    address: string;
    directions?: string[] | null;
    phonePrimary?: string | null;
    phoneSecondary?: string | null;
  };
}

/** Retourne null si le billet est parti, sinon la raison de l'échec. */
export async function sendTicketEmail(t: TicketEmail): Promise<string | null> {
  if (!isMailConfigured()) return send({});
  const { event } = t;
  const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(`${event.eventDate}T12:00:00Z`),
  );
  const time = event.startTime.replace(':', 'h');
  // Même contenu que le QR affiché sur le site : reconnu par le scanner d'entrée
  const qr = await QRCode.toBuffer(`SGPASS:${t.token}`, { width: 600, margin: 3, errorCorrectionLevel: 'H' });
  const base = siteUrl();
  const link = base ? `${base}/confirmation/${t.token}` : '';
  const filename = `qr-${t.passCode.toLowerCase()}.png`;

  return send({
    to: t.to,
    subject: `Votre QR Code — ${event.title}, ${date}`,
    text: [
      `Bonjour ${t.firstName} ${t.lastName},`,
      '',
      `Votre inscription à ${event.title} (${event.theme}) est confirmée.`,
      `${date} à ${time} — ${event.venue}, ${event.address}`,
      `Référence : ${t.passCode}`,
      '',
      'Votre QR Code est en pièce jointe. Téléchargez-le et présentez-le à l’entrée.',
      link,
    ].join('\n'),
    html: layout({
      preheader: `Votre place est réservée : ${date} à ${time}. Votre QR Code d’entrée est à l’intérieur.`,
      banner: base && /apoth/i.test(event.title) ? `${base}/email-banniere.jpg` : undefined,
      content: `<p style="margin:0 0 4px;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#96702a">Inscription confirmée</p>
<h1 style="margin:0;${SERIF};font-size:30px;line-height:1.2;color:#17130c">${esc(event.title)}</h1>
<p style="margin:4px 0 22px;${SERIF};font-style:italic;font-size:19px;color:#96702a">${esc(event.theme)}</p>
<p style="margin:0 0 18px">Bonjour <b>${esc(t.firstName)}</b>,<br>Nous avons le plaisir de vous confirmer votre place. Voici tout ce qu’il vous faut pour le jour J.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${row('Date', esc(date.charAt(0).toUpperCase() + date.slice(1)))}
${row('Heure', esc(time))}
${row('Lieu', `<b>${esc(event.venue)}</b><br><span style="color:#7a7263;font-size:13px">${esc(event.address)}</span>`)}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:26px;border:2px dashed #d8b66e;border-radius:14px;background:#fdfbf6"><tr><td align="center" style="padding:24px 16px">
<p style="margin:0 0 12px;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#96702a">Votre billet d’entrée</p>
<img src="cid:qr" width="230" height="230" alt="Votre QR Code (joint à ce message)" style="display:block;border:0;background:#ffffff">
<p style="margin:14px 0 2px;font-size:17px;font-weight:bold;color:#17130c">${esc(t.firstName)} ${esc(t.lastName)}</p>
<p style="margin:0;font-family:Consolas,Menlo,monospace;font-size:13px;letter-spacing:1px;color:#7a7263">${esc(t.passCode)}</p>
</td></tr></table>
<p style="margin:14px 0 0;text-align:center;font-size:13px;color:#7a7263">Téléchargez le QR Code joint et présentez-le à l’entrée. Il est personnel et valable pour une personne.</p>
${link ? button(link, 'Voir mon billet en ligne') : ''}
${
  event.directions?.length
    ? `<h2 style="margin:28px 0 8px;${SERIF};font-size:19px;color:#17130c">Comment venir</h2><ol style="margin:0;padding-left:20px;font-size:14px;color:#4a4436">${event.directions.map((d) => `<li style="margin-bottom:6px">${esc(d)}</li>`).join('')}</ol>`
    : ''
}
<p style="margin:28px 0 0;text-align:center;${SERIF};font-style:italic;font-size:22px;color:#96702a">Ne viens pas seul(e) !</p>`,
      footer: [event.phonePrimary, event.phoneSecondary].some(Boolean)
        ? `Une question ? Appelez le ${[event.phonePrimary, event.phoneSecondary].filter(Boolean).map((p) => esc(String(p))).join(' ou le ')}`
        : 'SpiritGrowth',
    }),
    attachments: [
      { filename, content: qr, contentType: 'image/png' },
      { filename: `apercu-${filename}`, content: qr, contentType: 'image/png', cid: 'qr', contentDisposition: 'inline' },
    ],
  });
}

export async function sendAccessEmail(a: {
  to: string;
  fullName: string;
  password: string;
}): Promise<string | null> {
  const base = siteUrl();
  const url = base ? `${base}/admin` : '';
  return send({
    to: a.to,
    subject: 'Vos accès à l’administration SpiritGrowth',
    text: [
      `Bonjour ${a.fullName},`,
      '',
      'Voici vos accès à l’administration SpiritGrowth.',
      `E-mail : ${a.to}`,
      `Mot de passe : ${a.password}`,
      url ? `Connexion : ${url}` : '',
      '',
      'Un nouvel envoi remplace ce mot de passe. Ne le partagez pas.',
    ].join('\n'),
    html: layout({
      preheader: 'Vos identifiants pour l’espace d’administration SpiritGrowth.',
      content: `<p style="margin:0 0 4px;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#96702a">Espace d’administration</p>
<h1 style="margin:0 0 20px;${SERIF};font-size:28px;line-height:1.25;color:#17130c">Vos accès sont prêts</h1>
<p style="margin:0 0 20px">Bonjour <b>${esc(a.fullName)}</b>,<br>Un compte vous permet désormais d’accéder à l’administration SpiritGrowth. Voici vos identifiants :</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdfbf6;border:1px solid #e6dfcf;border-radius:12px"><tr><td style="padding:20px 22px">
<p style="margin:0;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#96702a">Adresse e-mail</p>
<p style="margin:2px 0 16px;font-size:15px;font-weight:bold;color:#17130c">${esc(a.to)}</p>
<p style="margin:0;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#96702a">Mot de passe</p>
<p style="margin:6px 0 0"><span style="display:inline-block;background:#17130c;color:#f0d9a3;border-radius:8px;padding:10px 16px;font-family:Consolas,Menlo,monospace;font-size:19px;letter-spacing:2px">${esc(a.password)}</span></p>
</td></tr></table>
${url ? button(url, 'Se connecter') : ''}
<p style="margin:0;padding:14px 16px;border-left:3px solid #d8b66e;background:#faf8f3;font-size:13px;color:#4a4436"><b>Pour votre sécurité :</b> ne transmettez ce mot de passe à personne. Chaque nouvel envoi le remplace. Si vous n’attendiez pas ce message, prévenez l’équipe SpiritGrowth.</p>`,
      footer: 'Message automatique de SpiritGrowth.',
    }),
  });
}
