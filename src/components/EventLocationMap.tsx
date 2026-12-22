import { useState } from 'react';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Navigation } from 'lucide-react';

export const DEFAULT_VENUE_COORDS = {
  lat: 6.379972,
  lng: 2.481663,
};

export const DEFAULT_MAPS_URL = 'https://goo.gl/maps/UgcpLiSGmpNA842T7';

interface VenueMarkerProps {
  venue: string;
  address: string;
  lat: number;
  lng: number;
  mapsUrl: string;
}

function VenueMarker({ venue, address, lat, lng, mapsUrl }: VenueMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat, lng }}
        onClick={() => setInfoOpen((prev) => !prev)}
        title={venue}
      >
        <Pin
          background="#D8B66E"
          borderColor="#101827"
          glyphColor="#101827"
          scale={1.15}
        />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={260}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="text-[#101827] space-y-1.5 pr-2">
            <p className="font-semibold text-sm leading-snug">{venue}</p>
            {address && <p className="text-xs text-slate-600 leading-snug">{address}</p>}
            <a
              href={directionsUrl || mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline pt-1"
            >
              <span>Lancer l’itinéraire</span>
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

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
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  return (
    <div className="flex flex-col h-full gap-3">
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#D8B66E]/25 bg-[#182438]`}
      >
        {apiKey ? (
          <APIProvider apiKey={apiKey} libraries={['marker']} language="fr" region="BJ">
            <Map
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              defaultCenter={{ lat, lng }}
              defaultZoom={16}
              gestureHandling="cooperative"
              mapTypeControl={false}
              streetViewControl={false}
              className="w-full h-full"
            >
              <VenueMarker
                venue={venue}
                address={address}
                lat={lat}
                lng={lng}
                mapsUrl={mapsUrl}
              />
            </Map>
          </APIProvider>
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#182438]">
            <img
              src="/src/assets/images/venue_mont_sion_gathering_1797930832480.jpg"
              alt={venue}
              className="absolute inset-0 w-full h-full object-cover opacity-35"
              referrerPolicy="no-referrer"
            />
            <div className="relative z-10 space-y-3 max-w-sm">
              <p className="font-semibold text-[#F4EEDF]">{venue}</p>
              <p className="text-xs text-[#A5B0C0]">{address}</p>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D8B66E] text-[#101827] text-xs font-semibold hover:bg-[#F0D9A3]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Ouvrir dans Google Maps</span>
              </a>
            </div>
          </div>
        )}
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
          className="inline-flex items-center gap-1.5 text-[#A5B0C0] hover:text-[#F4EEDF] transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>Voir sur Google Maps</span>
        </a>
      </div>
    </div>
  );
}
