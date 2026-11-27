import { LEVEL_LABELS, type Level } from '@formeo/shared';
import { levelThemes } from '../lib/levels';

export function LevelBadge({ level, className = '' }: { level: Level; className?: string }) {
  const { chip, dot } = levelThemes[level];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${chip} ${className}`}
    >
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      {LEVEL_LABELS[level]}
    </span>
  );
}
