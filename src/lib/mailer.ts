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

function layout(body: string): string {
  return `<div style="background:#17130c;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:520px;margin:auto;background:#241d12;border:1px solid #6b5a36;border-radius:12px;padding:28px;color:#f4eedf;line-height:1.55">
<p style="margin:0 0 18px;color:#d8b66e;font-weight:bold;letter-spacing:2px">SPIRITGROWTH</p>
${body}
</div></div>`;
}

async function send(options: SendMailOptions): Promise<boolean> {
  if (!isMailConfigured()) {
    console.warn('E-mail non envoyé : variables SMTP_* manquantes.');
    return false;
  }
  try {
    await transport().sendMail({
      from: process.env['MAIL_FROM'] || process.env['SMTP_USER'],
      ...options,
    });
    return true;
  } catch (error) {
    console.error('Envoi e-mail échoué:', error instanceof Error ? error.message : error);
    return false;
  }
}

interface TicketEmail {
  to: string;
  firstName: string;
  lastName: string;
  passCode: string;
  token: string;
  event: { title: string; theme: string; eventDate: string; startTime: string; venue: string; address: string };
}

export async function sendTicketEmail(t: TicketEmail): Promise<boolean> {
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
    html: layout(`<p>Bonjour ${esc(t.firstName)} ${esc(t.lastName)},</p>
<p>Votre inscription à <b>${esc(event.title)}</b> — ${esc(event.theme)} — est confirmée.</p>
<p>${esc(date)} à ${esc(time)}<br>${esc(event.venue)}<br>${esc(event.address)}</p>
<p style="text-align:center"><img src="cid:qr" width="260" height="260" alt="Votre QR Code" style="background:#fff;border-radius:8px"></p>
<p style="text-align:center;font-family:monospace;color:#d8b66e">${esc(t.passCode)}</p>
<p>Téléchargez le QR Code joint à ce message et présentez-le à l’entrée. Il est personnel.</p>
${link ? `<p><a href="${esc(link)}" style="color:#f0d9a3">Voir mon billet en ligne</a></p>` : ''}
<p style="color:#d8b66e">Ne viens pas seul(e) !</p>`),
    attachments: [
      { filename, content: qr, contentType: 'image/png' },
      { filename: `apercu-${filename}`, content: qr, contentType: 'image/png', cid: 'qr', contentDisposition: 'inline' },
    ],
  });
}

export async function sendAccessEmail(a: { to: string; fullName: string; password: string }): Promise<boolean> {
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
    html: layout(`<p>Bonjour ${esc(a.fullName)},</p>
<p>Voici vos accès à l’administration SpiritGrowth.</p>
<p>E-mail : <b>${esc(a.to)}</b><br>Mot de passe : <b style="font-family:monospace;font-size:17px">${esc(a.password)}</b></p>
${url ? `<p><a href="${esc(url)}" style="color:#f0d9a3">Se connecter</a></p>` : ''}
<p style="color:#bcb09a;font-size:13px">Un nouvel envoi remplace ce mot de passe. Ne le partagez pas.</p>`),
  });
}
