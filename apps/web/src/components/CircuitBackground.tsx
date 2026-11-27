/** Pistes de circuit reprises du logo, parcourues par des impulsions lumineuses. */
const tracks: [string, number, number][] = [
  ['M-20 70H150L215 135H330', 336, 135],
  ['M-20 230H80L140 290H250', 256, 290],
  ['M60 420V360L130 290', 130, 284],
  ['M1220 60H1040L975 125H880', 874, 125],
  ['M1220 200H1120L1055 265H960', 954, 265],
  ['M1140 420V350L1075 285', 1075, 279],
  ['M420 420V380L470 330H560', 566, 330],
  ['M800 -20V30L740 90H650', 644, 90],
];

export function CircuitBackground({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 400"
      preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none absolute inset-0 size-full ${className}`}
      fill="none"
    >
      {tracks.map(([path, x, y], i) => (
        <g key={path}>
          <path d={path} stroke="white" strokeOpacity="0.09" strokeWidth="2" />
          <circle cx={x} cy={y} r="6" stroke="white" strokeOpacity="0.18" strokeWidth="2.5" />
          <path
            className="circuit-pulse"
            style={{ animationDelay: `${(i * 1.35) % 5}s` }}
            d={path}
            pathLength={1}
            stroke="#c4b5fd"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}
