import {
  BarChart3,
  BrainCircuit,
  Code,
  Database,
  GraduationCap,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

/**
 * Habillage par domaine, dans la gamme violet-bleu du logo. Les icônes utilisent la
 * couleur `from` en aplat ; le dégradé `from` → `to` est réservé aux couvertures.
 */
const themes: Record<string, { icon: LucideIcon; from: string; to: string }> = {
  'developpement-web': { icon: Code, from: '#3556a3', to: '#222a66' },
  'data-analyst': { icon: BarChart3, from: '#2c7aa8', to: '#363f8f' },
  'data-engineer': { icon: Database, from: '#454e9d', to: '#1d1e45' },
  'ia-generative': { icon: Sparkles, from: '#7b44b0', to: '#43256e' },
  'ia-pour-la-data-science': { icon: BrainCircuit, from: '#653a93', to: '#3556a3' },
};

export const categoryTheme = (slug: string) =>
  themes[slug] ?? { icon: GraduationCap, from: '#454e9d', to: '#2d3167' };
