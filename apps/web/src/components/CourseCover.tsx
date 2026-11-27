import type { Level } from '@formeo/shared';
import { categoryTheme } from '../lib/categories';
import { levelThemes } from '../lib/levels';

/**
 * Visuel de couverture généré : l'icône dit le domaine, la couleur du fond le niveau.
 * Aucune image à héberger.
 */
export function CourseCover({
  category,
  level,
  className = '',
}: {
  category: string;
  level: Level;
  className?: string;
}) {
  const { icon: Icon } = categoryTheme(category);
  const { from, to } = levelThemes[level];
  return (
    <div
      aria-hidden
      data-level={level}
      className={`@container relative overflow-hidden ${className}`}
      style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <div className="absolute -top-1/3 -right-1/6 aspect-square w-2/3 rounded-full bg-white/10 blur-sm transition-transform duration-700 ease-out-soft group-hover:scale-125" />
      <svg
        viewBox="0 0 320 180"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
        fill="none"
        stroke="white"
        strokeWidth="2"
      >
        <g strokeOpacity="0.2">
          <path d="M0 38H42L70 66H96" />
          <path d="M0 142H30L62 110" />
          <path d="M320 52H282L252 82" />
          <path d="M320 138H270L246 114H224" />
          <path d="M120 180V158L142 136" />
        </g>
        <g strokeOpacity="0.38">
          <circle cx="101" cy="66" r="5" />
          <circle cx="66" cy="106" r="5" />
          <circle cx="248" cy="86" r="5" />
          <circle cx="219" cy="114" r="5" />
          <circle cx="146" cy="132" r="5" />
        </g>
      </svg>
      <span className="absolute top-1/2 left-1/2 flex size-[min(5rem,42cqw)] -translate-1/2 items-center justify-center rounded-[28%] border border-white/25 bg-white/15 shadow-xl backdrop-blur-sm transition-transform duration-500 ease-spring group-hover:scale-110 group-hover:-rotate-6">
        <Icon className="size-1/2 text-white" strokeWidth={1.6} />
      </span>
    </div>
  );
}
