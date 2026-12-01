/** Styles communs aux barres flottantes de l'ardoise. */
export const panel =
  'flex items-center gap-0.5 rounded-2xl border border-line bg-white/95 p-1 shadow-lift backdrop-blur-sm';
export const button =
  'flex size-9 shrink-0 items-center justify-center rounded-xl text-ink transition-colors hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-35 max-sm:size-[2.1rem]';
export const pressed = '!bg-brand-600 !text-white hover:!bg-brand-700';
export const divider = 'mx-0.5 h-6 w-px shrink-0 bg-line max-sm:mx-0';

/** Épaisseurs du trait, et tailles de texte qui les accompagnent. */
export const SIZES = [
  { width: 3, textSize: 26, label: 'Trait fin' },
  { width: 6, textSize: 36, label: 'Trait moyen' },
  { width: 12, textSize: 52, label: 'Trait épais' },
];
