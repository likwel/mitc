import { Link } from 'react-router';
import { useDomains, useMe } from '../lib/hooks';
import { Logo } from './Logo';

const item = 'inline-block text-brand-200 transition-all hover:translate-x-1 hover:text-white';

export function Footer() {
  const domains = useDomains();
  const me = useMe();
  return (
    <footer className="no-print mt-24 bg-night text-white">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo tone="white" />
          <p className="max-w-sm text-brand-200">
            La plateforme pour apprendre à votre rythme, vérifier vos acquis et valoriser vos
            réussites.
          </p>
        </div>
        <div>
          <h2 className="mb-4 font-bold">Domaines</h2>
          <ul className="space-y-2">
            {domains.map((category) => (
              <li key={category.id}>
                <Link to={`/formations?category=${category.slug}`} className={item}>
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="mb-4 font-bold">Formeo</h2>
          <ul className="space-y-2">
            <li>
              <Link to="/formations" className={item}>
                Catalogue
              </Link>
            </li>
            {(!me.data || me.data.role === 'STUDENT') && (
              <li>
                <Link to="/mes-formations" className={item}>
                  Mes formations
                </Link>
              </li>
            )}
          </ul>
        </div>
      </div>
      <p className="container-page border-t border-white/10 py-6 text-sm text-brand-300">
        © {new Date().getFullYear()} Formeo
      </p>
    </footer>
  );
}
