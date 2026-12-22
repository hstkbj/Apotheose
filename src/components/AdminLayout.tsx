import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  QrCode,
  Users,
  CalendarDays,
  Mail,
  FileText,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { BrandMark } from './BrandMark.tsx';
import { getRoleLabel } from '../lib/format.ts';

interface AdminLayoutProps {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}

const NAV_ITEMS = [
  { to: '/admin', label: 'Tableau de bord', icon: LayoutDashboard, minRole: 'staff', end: true },
  { to: '/admin/check-in', label: 'Contrôle QR', icon: QrCode, minRole: 'staff', end: false },
  { to: '/admin/guests', label: 'Invités', icon: Users, minRole: 'staff', end: false },
  { to: '/admin/events', label: 'Événements', icon: CalendarDays, minRole: 'admin', end: false },
  { to: '/admin/messages', label: 'Messages', icon: Mail, minRole: 'admin', end: false },
  { to: '/admin/content', label: 'Contenu du site', icon: FileText, minRole: 'admin', end: false },
  { to: '/admin/settings', label: 'Paramètres & Accès', icon: Settings, minRole: 'admin', end: false },
];

const ROLE_WEIGHT: Record<string, number> = { staff: 1, admin: 2, super_admin: 3 };

export function AdminLayout({ title, children, actions }: AdminLayoutProps) {
  const { user, profile, loading, authError, signIn, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#101827] flex flex-col items-center justify-center gap-4 px-5">
        <div className="w-10 h-10 border-2 border-[#D8B66E] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-[#A5B0C0]">Vérification de votre session...</p>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div className="min-h-screen bg-[#101827] text-[#F4EEDF] flex flex-col items-center justify-center px-5 py-12">
        <div className="w-full max-w-md border border-[#D8B66E]/25 bg-[#182438] rounded-xl p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <BrandMark size={76} />
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#F4EEDF]">
              Administration SpiritGrowth
            </h1>
            <p className="text-sm text-[#A5B0C0] leading-relaxed">
              Connectez-vous avec un compte e-mail et mot de passe créé dans Supabase
              Authentication. Aucune inscription publique n’est ouverte.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200"
            >
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {user && !profile ? (
            <div className="space-y-3">
              <p className="text-xs text-center text-[#A5B0C0]">
                Connecté en tant que <span className="text-[#F4EEDF]">{user.email}</span>
              </p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full py-3 rounded-lg border border-[#D8B66E]/40 text-sm font-medium text-[#F4EEDF] hover:bg-[#101827] transition-colors"
              >
                Changer de compte
              </button>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void signIn(email, password);
              }}
            >
              <label className="block space-y-1.5">
                <span className="text-sm text-[#F4EEDF]">Adresse e-mail</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-lg border border-[#D8B66E]/25 bg-[#101827] px-3 py-2.5 text-sm text-[#F4EEDF] outline-none focus:border-[#D8B66E]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm text-[#F4EEDF]">Mot de passe</span>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-[#D8B66E]/25 bg-[#101827] px-3 py-2.5 text-sm text-[#F4EEDF] outline-none focus:border-[#D8B66E]"
                />
              </label>
              <button
                type="submit"
                className="w-full px-5 py-3.5 rounded-lg bg-[#D8B66E] text-[#101827] text-sm font-semibold hover:bg-[#F0D9A3] transition-colors"
              >
                Se connecter
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-[#D8B66E]/15 text-center">
            <Link to="/" className="text-xs text-[#A5B0C0] hover:text-[#F0D9A3]">
              Retour au site public
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const allowedNav = NAV_ITEMS.filter(
    (item) => (ROLE_WEIGHT[profile.role] || 0) >= (ROLE_WEIGHT[item.minRole] || 0),
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0D1422] border-r border-[#D8B66E]/15">
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#D8B66E]/15">
        <Link to="/admin" className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={26} className="shrink-0" />
          <span className="font-display text-xl font-semibold text-[#F4EEDF] truncate">
            SpiritGrowth
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Fermer le menu"
          className="lg:hidden p-1.5 text-[#A5B0C0] hover:text-[#F4EEDF]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu administration">
        {allowedNav.map((item) => {
          const Icon = item.icon;
          const active = item.end
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#D8B66E]/15 text-[#F0D9A3]'
                  : 'text-[#A5B0C0] hover:bg-[#182438] hover:text-[#F4EEDF]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D8B66E]' : ''}`} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#D8B66E]/15 space-y-3">
        <div className="px-1">
          <p className="text-sm font-medium text-[#F4EEDF] truncate">{profile.fullName}</p>
          <p className="text-xs text-[#D8B66E] truncate">{getRoleLabel(profile.role)}</p>
        </div>

        <div className="flex flex-col gap-1">
          <Link
            to="/"
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[#A5B0C0] hover:bg-[#182438] hover:text-[#F4EEDF] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>Voir le site public</span>
          </Link>
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[#A5B0C0] hover:bg-rose-500/10 hover:text-rose-300 transition-colors text-left"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#101827] text-[#F4EEDF] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-[#D8B66E]/15 bg-[#101827]/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden p-2 rounded-lg border border-[#D8B66E]/25 text-[#F4EEDF]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#A5B0C0] whitespace-nowrap">
                Administration /
              </span>
              <h1 className="font-semibold text-[#F4EEDF] truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">{actions}</div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
