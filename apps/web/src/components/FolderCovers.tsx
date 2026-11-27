import type { FolderSummary } from '@formeo/shared';
import { FolderOpen } from 'lucide-react';
import { CourseCover } from './CourseCover';

/** Aperçu d'un dossier : les couvertures de ses premières formations. */
export function FolderCovers({ covers }: { covers: FolderSummary['covers'] }) {
  if (!covers.length) {
    return (
      <div className="flex h-32 items-center justify-center bg-brand-50 text-brand-300">
        <FolderOpen className="size-12" aria-hidden />
      </div>
    );
  }
  return (
    <div className="flex h-32 gap-0.5">
      {covers.map((cover, i) => (
        <CourseCover key={i} {...cover} className="min-w-0 flex-1" />
      ))}
    </div>
  );
}
