import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Share2, MessageCircle, Copy, Check } from 'lucide-react';
import {
  buildWhatsAppInviteUrl,
  formatEventDate,
  formatStartTime,
  toastSuccess,
} from '../lib/format.ts';

interface QrPassCardProps {
  token: string;
  passCode: string;
  firstName: string;
  lastName: string;
  eventTitle: string;
  eventTheme: string;
  eventDate: string;
  startTime: string;
  venue: string;
  recipientPhone?: string;
  compact?: boolean;
}

export function QrPassCard({
  token,
  passCode,
  firstName,
  lastName,
  eventTitle,
  eventTheme,
  eventDate,
  startTime,
  venue,
  recipientPhone,
  compact = false,
}: QrPassCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const confirmationUrl = `${window.location.origin}/confirmation/${token}`;
  // QR payload contains strictly an opaque token prefix — zero personal data
  const qrPayload = `SGPASS:${token}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#101827',
        light: '#F4EEDF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const handleDownload = async () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 760;
      canvas.height = 980;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Deep midnight card background
      ctx.fillStyle = '#101827';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Hairline gold frame
      ctx.strokeStyle = 'rgba(216, 182, 110, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

      // Circular SpiritGrowth logo emblem
      const logoImg = new Image();
      logoImg.src = '/assets/aistudio/image_44020808.png';
      await new Promise<void>((resolve) => {
        logoImg.onload = () => resolve();
        logoImg.onerror = () => resolve();
      });
      if (logoImg.complete && logoImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(canvas.width / 2, 92, 42, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(216, 182, 110, 0.7)';
        ctx.stroke();
        ctx.clip();
        ctx.drawImage(logoImg, canvas.width / 2 - 36, 56, 72, 72);
        ctx.restore();
      } else {
        ctx.fillStyle = '#D8B66E';
        ctx.font = '700 22px Montserrat, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SPIRITGROWTH', canvas.width / 2, 92);
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = '#F4EEDF';
      ctx.font = '700 42px Montserrat, system-ui, sans-serif';
      ctx.fillText(eventTitle, canvas.width / 2, 178);

      ctx.fillStyle = '#F0D9A3';
      ctx.font = 'italic 500 24px Montserrat, system-ui, sans-serif';
      ctx.fillText(eventTheme, canvas.width / 2, 218);

      // Divider
      ctx.strokeStyle = 'rgba(216, 182, 110, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(120, 244);
      ctx.lineTo(canvas.width - 120, 244);
      ctx.stroke();

      // Draw QR image
      if (qrDataUrl) {
        const img = new Image();
        img.src = qrDataUrl;
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
        ctx.fillStyle = '#F4EEDF';
        ctx.fillRect(canvas.width / 2 - 190, 260, 380, 380);
        ctx.drawImage(img, canvas.width / 2 - 176, 274, 352, 352);
      }

      // Guest details
      ctx.fillStyle = '#F4EEDF';
      ctx.font = '700 32px Montserrat, system-ui, sans-serif';
      ctx.fillText(`${firstName} ${lastName}`, canvas.width / 2, 706);

      ctx.fillStyle = '#D8B66E';
      ctx.font = '600 22px monospace';
      ctx.fillText(`RÉF. ${passCode}`, canvas.width / 2, 752);

      ctx.fillStyle = '#A5B0C0';
      ctx.font = '500 20px Montserrat, system-ui, sans-serif';
      ctx.fillText(
        `${formatEventDate(eventDate)} · ${formatStartTime(startTime)}`,
        canvas.width / 2,
        822,
      );
      ctx.fillText(venue, canvas.width / 2, 860);

      ctx.fillStyle = 'rgba(240, 217, 163, 0.78)';
      ctx.font = '400 17px Montserrat, system-ui, sans-serif';
      ctx.fillText('Présentez ce QR Code à l’accueil · Ne viens pas seul(e)', canvas.width / 2, 916);

      const link = document.createElement('a');
      link.download = `spiritgrowth-${passCode.toLowerCase()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toastSuccess('Billet QR téléchargé');
    } catch (err) {
      console.error('Download pass failed:', err);
    }
  };

  const handleShare = async () => {
    const shareText = `Invitation ${eventTitle} (${eventTheme}) · ${formatEventDate(eventDate)} à ${formatStartTime(startTime)} · ${venue} · Réf ${passCode}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${eventTitle} — Billet SpiritGrowth`,
          text: shareText,
          url: confirmationUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(confirmationUrl);
      setCopied(true);
      toastSuccess('Lien du QR Code copié');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      console.error('Clipboard copy unavailable');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(confirmationUrl);
      setCopied(true);
      toastSuccess('Lien copié dans le presse-papiers');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      console.error('Clipboard copy unavailable');
    }
  };

  const whatsappUrl = buildWhatsAppInviteUrl({
    guestName: `${firstName} ${lastName}`.trim(),
    eventTitle,
    theme: eventTheme,
    eventDate,
    startTime,
    venue,
    passCode,
    confirmationUrl,
    recipientPhone,
  });

  return (
    <div className={`border border-[#D8B66E]/30 bg-[#182438] rounded-xl ${compact ? 'p-5' : 'p-6 sm:p-8'}`}>
      <div className="flex flex-col items-center text-center">
        <p className="text-xs font-medium tracking-[0.18em] text-[#D8B66E] mb-1">
          Billet personnel d’accès
        </p>
        <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4EEDF]">
          {firstName} {lastName}
        </h3>
        <p className="mt-1 text-xs text-[#A5B0C0] font-mono tabular-nums">
          Référence : {passCode}
        </p>

        <div className="mt-6 p-4 bg-[#F4EEDF] rounded-lg inline-block">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code personnel pour ${firstName} ${lastName}`}
              className={compact ? 'w-44 h-44 object-contain' : 'w-52 h-52 sm:w-56 sm:h-56 object-contain'}
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className={`${compact ? 'w-44 h-44' : 'w-52 h-52'} bg-[#101827]/10 animate-pulse rounded`} />
          )}
        </div>

        <div className="mt-5 text-sm text-[#A5B0C0] space-y-1">
          <p className="text-[#F4EEDF] font-medium">{eventTitle} — {eventTheme}</p>
          <p>{formatEventDate(eventDate)} · {formatStartTime(startTime)}</p>
          <p>{venue}</p>
        </div>

        <div className="mt-6 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Télécharger le QR</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#D8B66E]/45 text-[#F0D9A3] text-sm font-medium hover:bg-[#D8B66E]/10 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Partager via WhatsApp</span>
          </a>
        </div>

        <div className="mt-3 w-full flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#A5B0C0] hover:text-[#F4EEDF] transition-colors whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>Partager le billet</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#A5B0C0] hover:text-[#F4EEDF] transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
            <span>{copied ? 'Lien copié' : 'Copier le lien'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
