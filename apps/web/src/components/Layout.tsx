import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import { CallProvider } from './CallHost';
import { Footer } from './Footer';
import { Header } from './Header';
import { LogoMark } from './Logo';
import { NotificationWatcher } from './NotificationWatcher';
import { ProfileProvider } from './Profile';

export function RootLayout() {
  return (
    <ProfileProvider>
      <CallProvider>
        <Outlet />
      </CallProvider>
      <NotificationWatcher />
      {/* Toutes les pages chargées directement ont la même clé « default » : on les
          distingue par leur adresse, sinon l'une reprend le défilement de l'autre. */}
      <ScrollRestoration
        getKey={({ key, pathname, search }) => (key === 'default' ? pathname + search : key)}
      />
    </ProfileProvider>
  );
}

export function RouteError() {
  return (
    <div className="container-page flex flex-col items-center gap-5 py-24 text-center">
      <LogoMark className="size-28" />
      <p className="text-xl">Cette page a rencontré un problème.</p>
      <a href="/" className="btn btn-primary">
        Retour à l’accueil
      </a>
    </div>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3"
      >
        Aller au contenu
      </a>
      <Header />
      {/* La clé relance la transition d'entrée à chaque changement de page. */}
      <main id="contenu" key={pathname} className="flex-1 animate-fade-in">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
