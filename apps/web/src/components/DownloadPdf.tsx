import { Download } from 'lucide-react';

/** Télécharge le support complet de la formation ; l'API vérifie qu'elle est terminée. */
export function DownloadPdf({
  slug,
  className = 'btn btn-secondary',
  label = 'Télécharger en PDF',
}: {
  slug: string;
  className?: string;
  label?: string;
}) {
  return (
    <a href={`/api/courses/${encodeURIComponent(slug)}/pdf`} download className={className}>
      <Download className="size-4" aria-hidden /> {label}
    </a>
  );
}
