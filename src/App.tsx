import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { PublicLayout } from './components/PublicLayout.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';
import { ConfirmationPage } from './pages/ConfirmationPage.tsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.tsx';
import { CheckInPage } from './pages/admin/CheckInPage.tsx';
import { GuestsPage } from './pages/admin/GuestsPage.tsx';
import { EventsPage } from './pages/admin/EventsPage.tsx';
import { MessagesPage } from './pages/admin/MessagesPage.tsx';
import { ContentPage } from './pages/admin/ContentPage.tsx';
import { SettingsPage } from './pages/admin/SettingsPage.tsx';
import type { PublicEvent, SiteContentSettings } from './lib/types.ts';

const FALLBACK_CONTENT: SiteContentSettings = {
  organizationName: 'SpiritGrowth',
  slogan: 'Le chemin, la vérité, la vie.',
  tagline: 'Méditons chaque jour',
  invitationBanner: 'Ne viens pas seul(e)',
  presentationText:
    "SpiritGrowth est un espace de foi, de méditation quotidienne et de louange dédié à la croissance spirituelle.",
  practicalInfo: [],
  phonePrimary: '0159031452',
  phoneSecondary: '0159326270',
  emailContact: '',
  facebookUrl: '',
  instagramUrl: '',
  youtubeUrl: '',
  whatsappNumber: '',
  logoUrl: '/assets/aistudio/image_44020808.png',
};

export default function App() {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [content, setContent] = useState<SiteContentSettings>(FALLBACK_CONTENT);
  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    fetch('/api/public/bootstrap')
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setBootError(data.error || 'Impossible de charger les données.');
          return;
        }
        setEvents(data.events || []);
        if (data.content) setContent(data.content);
      })
      .catch(() => {
        setBootError('Impossible de joindre le serveur.');
      })
      .finally(() => {
        setBootLoading(false);
      });
  }, []);

  return (
    <AuthProvider>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route
            path="/"
            element={
              <PublicLayout content={content}>
                {bootLoading ? (
                  <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4">
                    <div className="w-9 h-9 border-2 border-[#D8B66E] border-t-transparent rounded-full animate-spin" />
                    <p className="text-sm text-[#A5B0C0]">Chargement de SpiritGrowth...</p>
                  </div>
                ) : bootError ? (
                  <div className="mx-auto max-w-xl px-6 py-24 text-center space-y-3">
                    <h1 className="font-display text-3xl text-[#F4EEDF]">
                      Connexion momentanément indisponible
                    </h1>
                    <p className="text-sm text-[#A5B0C0]">{bootError}</p>
                  </div>
                ) : (
                  <HomePage events={events} content={content} />
                )}
              </PublicLayout>
            }
          />
          <Route
            path="/inscription"
            element={
              <PublicLayout content={content}>
                <RegisterPage events={events} />
              </PublicLayout>
            }
          />
          <Route
            path="/confirmation/:token"
            element={
              <PublicLayout content={content}>
                <ConfirmationPage />
              </PublicLayout>
            }
          />

          {/* Protected Admin Routes */}
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/check-in" element={<CheckInPage />} />
          <Route path="/admin/guests" element={<GuestsPage />} />
          <Route path="/admin/events" element={<EventsPage />} />
          <Route path="/admin/messages" element={<MessagesPage />} />
          <Route
            path="/admin/content"
            element={<ContentPage onContentSaved={(c) => setContent(c)} />}
          />
          <Route path="/admin/settings" element={<SettingsPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
