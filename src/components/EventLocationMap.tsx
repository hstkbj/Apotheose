import { ExternalLink, Navigation } from 'lucide-react';

export const DEFAULT_VENUE_COORDS = {
  lat: 6.379972,
  lng: 2.481663,
};

export const DEFAULT_MAPS_URL = 'https://goo.gl/maps/UgcpLiSGmpNA842T7';

interface EventLocationMapProps {
  venue: string;
  address: string;
  lat?: number;
  lng?: number;
  mapsUrl?: string;
  heightClass?: string;
}

export function EventLocationMap({
  venue,
  address,
  lat = DEFAULT_VENUE_COORDS.lat,
  lng = DEFAULT_VENUE_COORDS.lng,
  mapsUrl = DEFAULT_MAPS_URL,
  heightClass = 'h-[360px] lg:h-full min-h-[340px]',
}: EventLocationMapProps) {
  const safeLat = Number.isFinite(lat) ? lat : DEFAULT_VENUE_COORDS.lat;
  const safeLng = Number.isFinite(lng) ? lng : DEFAULT_VENUE_COORDS.lng;
  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(`${safeLat},${safeLng}`)}&z=16&hl=fr&output=embed`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${safeLat},${safeLng}`;

  return (
    <div className="flex flex-col h-full gap-3">
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#D8B66E]/25 bg-[#241D12]`}
      >
        <iframe
          title={`Localisation — ${venue}${address ? `, ${address}` : ''}`}
          src={embedUrl}
          className="w-full h-full border-0"
          loading="lazy"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-[#D8B66E] hover:text-[#F0D9A3] transition-colors"
        >
          <Navigation className="w-3.5 h-3.5 shrink-0" />
          <span>Itinéraire GPS vers le Centre Mont Sion</span>
        </a>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[#BCB09A] hover:text-[#F4EEDF] transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>Voir sur Google Maps</span>
        </a>
      </div>
    </div>
  );
}
