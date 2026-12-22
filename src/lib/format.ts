import Swal from 'sweetalert2';

export function formatEventDate(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Porto-Novo',
  }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Porto-Novo',
  }).format(new Date(iso));
}

export function formatTimeOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Africa/Porto-Novo',
  }).format(new Date(iso));
}

export function formatStartTime(hhmm: string): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':');
  return `${h}h${m || '00'}`;
}

export function getEventTargetTimestamp(eventDate: string, startTime: string): number {
  // Africa/Porto-Novo is UTC+1 all year round (WAT)
  const iso = `${eventDate}T${startTime || '15:00'}:00+01:00`;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? Date.now() : ts;
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'present':
      return 'Présent';
    case 'absent':
      return 'Absent';
    case 'registered':
      return 'Inscrit';
    default:
      return status;
  }
}

export function getSourceLabel(source: string): string {
  switch (source) {
    case 'website':
      return 'Site web';
    case 'admin':
      return 'Administration';
    case 'scan':
      return 'Contrôle d’entrée';
    default:
      return source;
  }
}

export function getRoleLabel(role: string): string {
  switch (role) {
    case 'super_admin':
      return 'Super administrateur';
    case 'admin':
      return 'Administrateur';
    case 'staff':
      return 'Agent de contrôle';
    default:
      return role;
  }
}

export function buildWhatsAppInviteUrl(params: {
  guestName: string;
  eventTitle: string;
  theme: string;
  eventDate: string;
  startTime: string;
  venue: string;
  passCode: string;
  confirmationUrl: string;
  recipientPhone?: string;
}): string {
  const lines = [
    `Bonjour${params.guestName ? ` ${params.guestName}` : ''},`,
    '',
    `Je partage avec vous mon invitation pour *${params.eventTitle}* organisé par SpiritGrowth.`,
    `Thème : ${params.theme}`,
    `Date : ${formatEventDate(params.eventDate)} à ${formatStartTime(params.startTime)}`,
    `Lieu : ${params.venue}`,
    `Référence billet : ${params.passCode}`,
    '',
    `Accéder à mon QR Code : ${params.confirmationUrl}`,
    '',
    'Ne viens pas seul(e) !',
  ];
  const encoded = encodeURIComponent(lines.join('\n'));
  const cleanPhone = params.recipientPhone ? params.recipientPhone.replace(/\D/g, '') : '';
  const target = cleanPhone
    ? cleanPhone.startsWith('229')
      ? cleanPhone
      : `229${cleanPhone}`
    : '';
  return target ? `https://wa.me/${target}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function confirmAction(opts: {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}): Promise<boolean> {
  const result = await Swal.fire({
    title: opts.title,
    text: opts.text,
    icon: opts.danger ? 'warning' : 'question',
    showCancelButton: true,
    confirmButtonText: opts.confirmText || 'Confirmer',
    cancelButtonText: opts.cancelText || 'Annuler',
    reverseButtons: true,
    customClass: {
      popup: 'sg-swal',
      title: 'sg-swal-title',
      htmlContainer: 'sg-swal-html',
      confirmButton: 'sg-swal-confirm',
      cancelButton: 'sg-swal-cancel',
    },
    buttonsStyling: false,
  });
  return result.isConfirmed;
}

export function toastSuccess(title: string) {
  return Swal.fire({
    toast: true,
    position: 'top-end',
    icon: 'success',
    title,
    showConfirmButton: false,
    timer: 3200,
    timerProgressBar: true,
    customClass: {
      popup: 'sg-swal',
      title: 'sg-swal-title',
    },
  });
}

export function toastError(title: string, text?: string) {
  return Swal.fire({
    toast: true,
    position: 'top-end',
    icon: 'error',
    title,
    text,
    showConfirmButton: false,
    timer: 4200,
    customClass: {
      popup: 'sg-swal',
      title: 'sg-swal-title',
      htmlContainer: 'sg-swal-html',
    },
  });
}
