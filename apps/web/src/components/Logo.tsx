import { useId, type CSSProperties } from 'react';
import { Link } from 'react-router';

/** Pistes du circuit, du bas de la toque vers chaque nœud : [tracé, centre x, centre y]. */
const circuits: [string, number, number][] = [
  ['M245 362V463L191 514', 177, 526],
  ['M298.5 368V458L256 509', 245, 521],
  ['M346.5 395V547L293 598', 279, 610],
  ['M408 402V543', 408, 561],
  ['M461.5 383V547L515 598', 529, 610],
  ['M509.5 366V458L552 509', 563, 521],
];

const delay = (seconds: number) => ({ animationDelay: `${seconds}s` }) as CSSProperties;

/**
 * Le logo Formeo en vectoriel. `animated` dessine la toque puis le circuit ;
 * `live` ajoute les impulsions qui circulent en continu.
 */
export function LogoMark({
  className = '',
  animated = false,
  live = false,
  tone = 'brand',
}: {
  className?: string;
  animated?: boolean;
  live?: boolean;
  tone?: 'brand' | 'white';
}) {
  const id = useId();
  const paint = tone === 'white' ? '#fff' : `url(#${id})`;
  return (
    <svg
      viewBox="104 92 590 590"
      className={`logo-mark ${animated ? 'logo-animated' : ''} ${className}`}
      aria-hidden
      focusable="false"
    >
      {tone === 'brand' && (
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="112" y1="0" x2="620" y2="0">
            <stop offset="0" stopColor="#673994" />
            <stop offset="0.38" stopColor="#4a4997" />
            <stop offset="0.55" stopColor="#454e9d" />
            <stop offset="1" stopColor="#3556a3" />
          </linearGradient>
        </defs>
      )}
      <g fill="none" stroke={paint} strokeWidth="16" strokeLinejoin="miter">
        {circuits.map(([path, x, y], i) => (
          <g key={path}>
            <path className="logo-track" style={delay(0.45 + i * 0.07)} d={path} pathLength={1} />
            <circle className="logo-node" style={delay(0.95 + i * 0.07)} cx={x} cy={y} r="19" />
          </g>
        ))}
      </g>
      {live && (
        <g fill="none" stroke="#c4b5fd" strokeWidth="6" strokeLinecap="round">
          {circuits.map(([path], i) => (
            <path
              key={path}
              className="logo-pulse"
              style={delay(1.6 + ((i * 5) % 6) * 0.35)}
              d={path}
              pathLength={1}
            />
          ))}
        </g>
      )}
      <g fill={paint}>
        <path className="logo-band" d="M222 282 383 332 543 282V359L383 415 222 359Z" />
        <path className="logo-cap" d="M112 231 383 126 653 231 381 316Z" />
        <g className="logo-tassel">
          <path d="M645 229h8v134h-8z" />
          <circle cx="649" cy="374" r="22" />
          <path d="M635 388C622 420 615 462 615 511h69c0-49-7-91-21-123Z" />
        </g>
      </g>
    </svg>
  );
}

export function Logo({
  className = '',
  tone = 'brand',
}: {
  className?: string;
  tone?: 'brand' | 'white';
}) {
  return (
    <Link to="/" className={`logo-link inline-flex shrink-0 items-center gap-2 ${className}`}>
      <LogoMark className="size-11" tone={tone} />
      <span
        className={`text-[1.75rem] leading-none font-extrabold tracking-tight ${tone === 'white' ? 'text-white' : 'text-gradient'}`}
      >
        formeo
      </span>
    </Link>
  );
}
