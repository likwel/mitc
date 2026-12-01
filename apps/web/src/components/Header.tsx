import { ROLE_LABELS, type User } from '@formeo/shared';
import {
  Banknote,
  ChevronDown,
  Clock,
  Contact,
  GraduationCap,
  HandCoins,
  Heart,
  LayoutGrid,
  LogOut,
  Menu,
  PenTool,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { categoryTheme } from '../lib/categories';
import { plural } from '../lib/format';
import { useDomains, useMe, useSession } from '../lib/hooks';
import { Dropdown } from './Dropdown';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';
import { RunningTimer } from './RunningTimer';
import { useToast } from './Toast';
import { Avatar } from './ui';

const menuItem =
  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left font-semibold transition-colors hover:bg-brand-50 hover:text-brand-700';

/** Raccourci « / » : place le curseur dans la recherche. */
function SearchBar() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const current = pathname === '/formations' ? (params.get('q') ?? '') : '';
  const [value, setValue] = useState(current);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setValue(current), [current]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== '/' || event.ctrlKey || event.metaKey) return;
      if (target.closest('input, textarea, select, [contenteditable], dialog')) return;
      event.preventDefault();
      input.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    input.current?.blur();
    const q = value.trim();
    void navigate(q ? `/formations?q=${encodeURIComponent(q)}` : '/formations');
  };

  return (
    <form role="search" onSubmit={submit} className="group relative flex-1">
      <Search
        className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted transition-colors group-focus-within:text-brand-600"
        aria-hidden
      />
      <input
        ref={input}
        type="search"
        value={value}
        maxLength={100}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Que voulez-vous apprendre ?"
        aria-label="Rechercher une formation"
        aria-keyshortcuts="/"
        className="w-full rounded-full border border-transparent bg-brand-50 py-2.5 pr-14 pl-12 transition-all duration-300 hover:border-brand-200 focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
      />
      <button
        type="submit"
        aria-label="Lancer la recherche"
        className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700"
      >
        <Search className="size-4" aria-hidden />
      </button>
    </form>
  );
}

function userLinks(user: User) {
  const teaches = user.role !== 'STUDENT';
  return [
    { to: '/mes-formations', label: 'Mes formations', icon: GraduationCap, show: !teaches },
    { to: '/favoris', label: 'Mes favoris', icon: Heart, show: true },
    { to: '/studio', label: 'Studio formateur', icon: PenTool, show: teaches },
    { to: '/studio/apprenants', label: 'Mes apprenants', icon: Contact, show: teaches },
    { to: '/studio/heures', label: 'Mes heures', icon: Clock, show: teaches },
    { to: '/studio/reglements', label: 'Règlements apprenants', icon: HandCoins, show: teaches },
    { to: '/parametres', label: 'Paramètres', icon: Settings, show: true },
    { to: '/admin/utilisateurs', label: 'Utilisateurs', icon: Users, show: user.role === 'ADMIN' },
    {
      to: '/admin/paiements',
      label: 'Paiements formateurs',
      icon: Banknote,
      show: user.role === 'ADMIN',
    },
  ].filter((link) => link.show);
}

export function Header() {
  const me = useMe();
  const domains = useDomains();
  const { logout } = useSession();
  const navigate = useNavigate();
  const notify = useToast();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const user = me.data;
  const signOut = async () => {
    await navigate('/');
    logout.mutate(undefined, { onSuccess: () => notify('Vous êtes déconnecté.', 'info') });
  };

  return (
    <header
      className={`no-print sticky top-0 z-30 border-b backdrop-blur-lg transition-all duration-300 ${scrolled ? 'border-line bg-white/85 shadow-card' : 'border-transparent bg-white/95'}`}
    >
      <div className="container-page flex flex-wrap items-center gap-x-5 gap-y-3 py-3">
        <Logo />
        <Dropdown
          className="hidden md:block"
          panelClass="w-80"
          button={(open) => (
            <span className="btn btn-ghost btn-sm !rounded-full !px-4 !py-2 !text-base">
              <LayoutGrid className="size-4" aria-hidden />
              Explorer
              <ChevronDown
                className={`size-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </span>
          )}
        >
          {domains.map((category) => {
            const { icon: Icon, from } = categoryTheme(category.slug);
            return (
              <Link
                key={category.id}
                to={`/formations?category=${category.slug}`}
                className={menuItem}
              >
                <span
                  className="flex size-9 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: from }}
                >
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <span className="flex-1">{category.name}</span>
                <span className="text-sm font-normal text-muted">
                  {plural(category.courseCount, 'cours', 'cours')}
                </span>
              </Link>
            );
          })}
          <Link
            to="/formations"
            className={`${menuItem} mt-1 justify-center bg-brand-50 text-brand-700`}
          >
            Toutes les formations
          </Link>
        </Dropdown>
        <div className="order-last flex w-full md:order-none md:w-auto md:max-w-xl md:flex-1">
          <SearchBar />
        </div>

        <nav aria-label="Compte" className="ml-auto flex items-center gap-3 sm:gap-5">
          {user ? (
            <>
              {user.role === 'STUDENT' && (
                <NavLink to="/mes-formations" className="nav-link hidden lg:block">
                  Mes formations
                </NavLink>
              )}
              {user.role !== 'STUDENT' && (
                <>
                  <NavLink to="/studio" end className="nav-link hidden lg:block">
                    Studio
                  </NavLink>
                  <NavLink to="/studio/heures" className="nav-link hidden xl:block">
                    Mes heures
                  </NavLink>
                  <NavLink to="/studio/reglements" className="nav-link hidden xl:block">
                    Règlements
                  </NavLink>
                  <div className="max-sm:hidden">
                    <RunningTimer />
                  </div>
                </>
              )}
              {/* Profil, favoris et notifications, réunis. */}
              <div
                role="group"
                aria-label="Mon espace"
                className="flex items-center gap-1 rounded-full border border-line bg-white p-1 shadow-card"
              >
                <NavLink
                  to="/favoris"
                  aria-label="Mes favoris"
                  title="Mes favoris"
                  className={({ isActive }) =>
                    `icon-btn ${isActive ? '!bg-brand-50 !text-brand-600 [&>svg]:fill-current' : ''}`
                  }
                >
                  <Heart className="size-5" aria-hidden />
                </NavLink>
                <NotificationBell />

                <Dropdown
                  align="right"
                  label="Mon compte"
                  panelClass="w-72 max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto"
                  button={() => (
                    <Avatar
                      name={user.name}
                      src={user.avatarUrl}
                      className="size-9 text-sm transition-transform hover:scale-105"
                    />
                  )}
                >
                  <div className="mb-1 rounded-xl bg-brand-50 p-3">
                    <p className="truncate font-bold">{user.name}</p>
                    <p className="truncate text-sm text-muted">{user.email}</p>
                    <p className="chip mt-2 !bg-white">{ROLE_LABELS[user.role]}</p>
                  </div>
                  {userLinks(user).map(({ to, label, icon: Icon }) => (
                    <Link key={to} to={to} className={menuItem}>
                      <Icon className="size-5 text-brand-500" aria-hidden />
                      {label}
                    </Link>
                  ))}
                  <button type="button" className={`${menuItem} text-red-700`} onClick={signOut}>
                    <LogOut className="size-5" aria-hidden /> Se déconnecter
                  </button>
                </Dropdown>
              </div>
            </>
          ) : me.isPending ? null : (
            <>
              <Link to="/connexion" className="nav-link max-md:hidden">
                Se connecter
              </Link>
              <Link
                to="/inscription"
                className="btn btn-primary btn-sm !rounded-full !px-5 !py-2 max-md:hidden"
              >
                S’inscrire
              </Link>
            </>
          )}

          <Dropdown
            align="right"
            label="Menu"
            className="md:hidden"
            panelClass="w-72 max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto max-h-[70dvh] overflow-y-auto"
            button={(open) => (
              <span className="icon-btn !size-11 border border-line bg-white shadow-card">
                {open ? <X aria-hidden /> : <Menu aria-hidden />}
              </span>
            )}
          >
            <Link to="/formations" className={menuItem}>
              <LayoutGrid className="size-5 text-brand-500" aria-hidden />
              Toutes les formations
            </Link>
            {user ? (
              <>
                {userLinks(user).map(({ to, label, icon: Icon }) => (
                  <Link key={to} to={to} className={menuItem}>
                    <Icon className="size-5 text-brand-500" aria-hidden />
                    {label}
                  </Link>
                ))}
                {user.role !== 'STUDENT' && (
                  <div className="px-3 py-1 sm:hidden">
                    <RunningTimer />
                  </div>
                )}
                <button type="button" className={`${menuItem} text-red-700`} onClick={signOut}>
                  <LogOut className="size-5" aria-hidden /> Se déconnecter
                </button>
              </>
            ) : (
              <div className="mt-2 grid gap-2">
                <Link to="/inscription" className="btn btn-primary">
                  S’inscrire
                </Link>
                <Link to="/connexion" className="btn btn-secondary">
                  Se connecter
                </Link>
              </div>
            )}
          </Dropdown>
        </nav>
      </div>
    </header>
  );
}
