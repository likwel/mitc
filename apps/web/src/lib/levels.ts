import type { Level } from '@formeo/shared';

/**
 * Une couleur par niveau, pour le reconnaître d'un coup d'œil : fond des couvertures
 * (`from` → `to`) et des pastilles. Le domaine, lui, se lit à l'icône.
 */
export const levelThemes: Record<Level, { from: string; to: string; chip: string; dot: string }> = {
  BEGINNER: {
    from: '#0f7f74',
    to: '#0a4f49',
    chip: 'bg-teal-100 text-teal-900',
    dot: 'bg-teal-600',
  },
  INTERMEDIATE: {
    from: '#2f63c4',
    to: '#1d3672',
    chip: 'bg-blue-100 text-blue-900',
    dot: 'bg-blue-600',
  },
  ADVANCED: {
    from: '#7d3fb0',
    to: '#44206a',
    chip: 'bg-purple-100 text-purple-900',
    dot: 'bg-purple-600',
  },
  EXPERT: {
    from: '#b4530f',
    to: '#5f2609',
    chip: 'bg-orange-100 text-orange-950',
    dot: 'bg-orange-600',
  },
};
