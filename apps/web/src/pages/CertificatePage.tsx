import type { Certificate } from '@formeo/shared';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Link2, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { LogoMark } from '../components/Logo';
import { useToast } from '../components/Toast';
import { ErrorState, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, formatDuration } from '../lib/format';
import { useTitle } from '../lib/hooks';

export function CertificatePage() {
  const { code = '' } = useParams();
  useTitle('Certificat');
  const notify = useToast();
  const query = useQuery({
    queryKey: ['certificate', code],
    queryFn: () => api<Certificate>(`/certificates/${encodeURIComponent(code)}`),
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} />;
  const certificate = query.data;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notify('Lien du certificat copié.');
    } catch {
      notify('Copie impossible : utilisez l’adresse affichée par le navigateur.', 'info');
    }
  };
  const corner = 'absolute size-28 border-brand-600/70';

  return (
    <div className="container-page max-w-4xl py-10">
      <div className="animate-fade-up rounded-3xl bg-brand-gradient p-2 shadow-lift">
        <article className="relative overflow-hidden rounded-[1.1rem] bg-white p-8 text-center sm:p-14">
          <span
            aria-hidden
            className={`${corner} top-4 left-4 rounded-tl-2xl border-t-2 border-l-2`}
          />
          <span
            aria-hidden
            className={`${corner} top-4 right-4 rounded-tr-2xl border-t-2 border-r-2`}
          />
          <span
            aria-hidden
            className={`${corner} bottom-4 left-4 rounded-bl-2xl border-b-2 border-l-2`}
          />
          <span
            aria-hidden
            className={`${corner} right-4 bottom-4 rounded-br-2xl border-r-2 border-b-2`}
          />
          <LogoMark className="mx-auto size-28" animated />
          <p className="text-3xl font-extrabold text-brand-600">formeo</p>
          <h1 className="mt-6 text-lg font-bold tracking-[0.3em] text-plum uppercase">
            Certificat de réussite
          </h1>
          <p className="mt-6 text-muted">décerné à</p>
          <p className="mt-2 text-4xl font-extrabold break-words sm:text-5xl">
            {certificate.learnerName}
          </p>
          <span
            aria-hidden
            className="mx-auto mt-3 block h-1 w-24 rounded-full bg-brand-gradient"
          />
          <p className="mt-6 text-muted">pour avoir terminé la formation</p>
          <p className="mt-2 text-2xl font-bold">{certificate.courseTitle}</p>
          <p className="mt-2 text-muted">
            {formatDuration(certificate.durationMinutes)} · par {certificate.instructorName}
          </p>
          <p className="mt-8 font-semibold">Le {formatDate(certificate.completedAt)}</p>
          <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-brand-50 px-4 py-2 text-sm">
            <BadgeCheck className="size-5 text-emerald-600" aria-hidden />
            Code de vérification : <strong className="font-mono">{certificate.code}</strong>
          </p>
        </article>
      </div>
      <div className="no-print mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden /> Imprimer ou enregistrer en PDF
        </button>
        <button type="button" className="btn btn-secondary" onClick={copy}>
          <Link2 className="size-4" aria-hidden /> Copier le lien
        </button>
        <Link to={`/formations/${certificate.courseSlug}`} className="btn btn-ghost">
          Voir la formation
        </Link>
      </div>
    </div>
  );
}
