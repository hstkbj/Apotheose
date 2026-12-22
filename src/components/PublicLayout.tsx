import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Phone } from 'lucide-react';
import { BrandMark } from './BrandMark.tsx';
import type { SiteContentSettings } from '../lib/types.ts';

interface PublicLayoutProps {
  content: SiteContentSettings;
  children: ReactNode;
}

const NAV_LINKS = [
  { label: 'Accueil', to: '/#accueil' },
  { label: "L'événement", to: '/#evenement' },
  { label: 'Programme', to: '/#programme' },
  { label: 'Localisation', to: '/#localisation' },
  { label: 'Contact', to: '/#contact' },
];

export function PublicLayout({ content, children }: PublicLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const handleNavClick = (to: string) => {
    setMenuOpen(false);
    if (to.startsWith('/#') && location.pathname === '/') {
      const id = to.slice(2);
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#101827] text-[#F4EEDF]">
      <header className="sticky top-0 z-40 border-b border-[#D8B66E]/15 bg-[#101827]/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-8">
          {/* Zone 1: Brand mark and wordmark */}
          <Link
            to="/"
            onClick={() => handleNavClick('/#accueil')}
            className="inline-flex items-center gap-2.5 font-display text-lg sm:text-xl font-bold tracking-tight text-[#F4EEDF] whitespace-nowrap shrink-0 hover:text-[#F0D9A3] transition-colors"
          >
            <BrandMark size={34} src={content.logoUrl} alt={content.organizationName} />
            <span>{content.organizationName}</span>
          </Link>

          {/* Zone 2: Clean single-line text links */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A5B0C0]"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.to}
                href={item.to}
                onClick={(e) => {
                  if (location.pathname === '/') {
                    e.preventDefault();
                    handleNavClick(item.to);
                  }
                }}
                className="whitespace-nowrap shrink-0 hover:text-[#F4EEDF] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/inscription"
              className="hidden sm:inline-flex items-center justify-center px-5 py-2 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] transition-colors whitespace-nowrap shrink-0"
            >
              S’inscrire
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#D8B66E]/25 text-[#F4EEDF] hover:bg-[#182438] transition-colors"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-[#D8B66E]/15 bg-[#101827] px-5 py-5 space-y-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.to}
                href={item.to}
                onClick={(e) => {
                  if (location.pathname === '/') {
                    e.preventDefault();
                    handleNavClick(item.to);
                  } else {
                    setMenuOpen(false);
                  }
                }}
                className="block py-2.5 text-base font-medium text-[#F4EEDF] hover:text-[#D8B66E] transition-colors"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-3 border-t border-[#D8B66E]/15">
              <Link
                to="/inscription"
                onClick={() => setMenuOpen(false)}
                className="w-full inline-flex items-center justify-center px-5 py-3 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold"
              >
                S’inscrire maintenant
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#D8B66E]/15 bg-[#0C121E]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-3">
                <BrandMark size={40} src={content.logoUrl} alt={content.organizationName} />
                <span className="font-display text-xl font-bold tracking-tight text-[#F4EEDF]">
                  {content.organizationName}
                </span>
              </div>
              <p className="text-sm text-[#A5B0C0] max-w-sm leading-relaxed">
                {content.slogan}
                {content.tagline ? ` · ${content.tagline}.` : ''}
              </p>
              {content.invitationBanner && (
                <p className="font-display italic text-lg text-[#F0D9A3]">
                  {content.invitationBanner}
                </p>
              )}
            </div>

            <div className="md:col-span-3 space-y-3">
              <p className="text-xs font-semibold tracking-wider text-[#D8B66E]">Navigation</p>
              <ul className="space-y-2 text-sm text-[#A5B0C0]">
                {NAV_LINKS.map((item) => (
                  <li key={item.to}>
                    <a
                      href={item.to}
                      onClick={(e) => {
                        if (location.pathname === '/') {
                          e.preventDefault();
                          handleNavClick(item.to);
                        }
                      }}
                      className="hover:text-[#F4EEDF] transition-colors"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
                <li>
                  <Link to="/inscription" className="hover:text-[#F4EEDF] transition-colors">
                    Inscription
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <p className="text-xs font-semibold tracking-wider text-[#D8B66E]">Contacts</p>
              <div className="space-y-2 text-sm text-[#A5B0C0]">
                {content.phonePrimary && (
                  <a
                    href={`tel:${content.phonePrimary}`}
                    className="flex items-center gap-2 hover:text-[#F4EEDF] transition-colors tabular-nums"
                  >
                    <Phone className="w-4 h-4 text-[#D8B66E] shrink-0" />
                    <span>{content.phonePrimary}</span>
                  </a>
                )}
                {content.phoneSecondary && (
                  <a
                    href={`tel:${content.phoneSecondary}`}
                    className="flex items-center gap-2 hover:text-[#F4EEDF] transition-colors tabular-nums"
                  >
                    <Phone className="w-4 h-4 text-[#D8B66E] shrink-0" />
                    <span>{content.phoneSecondary}</span>
                  </a>
                )}
                {content.emailContact && (
                  <a
                    href={`mailto:${content.emailContact}`}
                    className="block hover:text-[#F4EEDF] transition-colors"
                  >
                    {content.emailContact}
                  </a>
                )}
              </div>
              <div className="flex flex-wrap gap-4 pt-2 text-xs text-[#A5B0C0]">
                {content.facebookUrl && (
                  <a href={content.facebookUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[#F0D9A3]">
                    Facebook
                  </a>
                )}
                {content.instagramUrl && (
                  <a href={content.instagramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[#F0D9A3]">
                    Instagram
                  </a>
                )}
                {content.youtubeUrl && (
                  <a href={content.youtubeUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[#F0D9A3]">
                    YouTube
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#D8B66E]/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A5B0C0]">
            <p>© {new Date().getFullYear()} {content.organizationName}. Tous droits réservés.</p>
            <Link to="/admin" className="hover:text-[#F0D9A3] transition-colors">
              Espace administration
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
