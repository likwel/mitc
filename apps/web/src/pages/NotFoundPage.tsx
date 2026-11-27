import { Link } from 'react-router';
import { LogoMark } from '../components/Logo';
import { useTitle } from '../lib/hooks';

export function NotFoundPage() {
  useTitle('Page introuvable');
  return (
    <div className="container-page flex flex-col items-center py-20 text-center">
      <LogoMark className="size-40 animate-float" animated live />
      <p className="text-gradient mt-4 text-7xl font-extrabold">404</p>
      <h1 className="mt-2 mb-7 text-2xl font-bold">Cette page n’existe pas.</h1>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/formations" className="btn btn-primary">
          Parcourir le catalogue
        </Link>
        <Link to="/" className="btn btn-secondary">
          Retour à l’accueil
        </Link>
      </div>
    </div>
  );
}
