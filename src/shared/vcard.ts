export type ParsedQrPayload =
  | { kind: 'platform_token'; token: string }
  | { kind: 'vcard'; firstName: string; lastName: string; phone: string; email: string }
  | { kind: 'whatsapp_link'; url: string }
  | { kind: 'unknown'; raw: string };

function extractTokenFromUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    const match = parsed.pathname.match(/\/confirmation\/([A-Za-z0-9_-]{16,128})/);
    if (match) return match[1];
    const queryToken = parsed.searchParams.get('token');
    if (queryToken && /^[A-Za-z0-9_-]{16,128}$/.test(queryToken)) {
      return queryToken;
    }
  } catch {
    return null;
  }
  return null;
}

function unescapeVCardValue(value: string): string {
  return value.replace(/\\n/gi, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').trim();
}

export function parseScannedQr(rawInput: string): ParsedQrPayload {
  const raw = rawInput.trim();
  if (!raw) return { kind: 'unknown', raw };

  // 1. Platform QR token (direct prefix format or bare high-entropy token or confirmation URL)
  if (raw.startsWith('SGPASS:')) {
    const token = raw.slice('SGPASS:'.length).trim();
    if (/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
      return { kind: 'platform_token', token };
    }
  }

  const urlToken = extractTokenFromUrl(raw);
  if (urlToken) {
    return { kind: 'platform_token', token: urlToken };
  }

  if (/^[A-Za-z0-9_-]{24,128}$/.test(raw)) {
    return { kind: 'platform_token', token: raw };
  }

  // 2. Contact vCard QR code
  if (/BEGIN:VCARD/i.test(raw)) {
    let firstName = '';
    let lastName = '';
    let fullName = '';
    let phone = '';
    let email = '';

    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).toUpperCase();
      const val = unescapeVCardValue(line.slice(idx + 1));

      if (key === 'N' || key.startsWith('N;')) {
        const parts = val.split(';');
        lastName = (parts[0] || '').trim();
        firstName = (parts[1] || '').trim();
      } else if (key === 'FN' || key.startsWith('FN;')) {
        fullName = val;
      } else if (!phone && (key === 'TEL' || key.startsWith('TEL;'))) {
        phone = val;
      } else if (!email && (key === 'EMAIL' || key.startsWith('EMAIL;'))) {
        email = val;
      }
    }

    if (!firstName && !lastName && fullName) {
      const parts = fullName.split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    }

    return { kind: 'vcard', firstName, lastName, phone, email };
  }

  // 3. WhatsApp chat / profile link (honest handling: no private data extraction)
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|wa\.link|chat\.whatsapp\.com)\//i.test(raw)) {
    return { kind: 'whatsapp_link', url: raw };
  }

  return { kind: 'unknown', raw };
}
