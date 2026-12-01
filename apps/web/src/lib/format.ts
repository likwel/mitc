import type { PriceSummary, Role } from '@formeo/shared';

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}

export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count.toLocaleString('fr-FR')} ${count > 1 ? many : word}`;
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export const formatRating = (value: number) =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Page d'arrivée après connexion : seuls les apprenants suivent des formations. */
export const homePath = (role: Role) => (role === 'STUDENT' ? '/mes-formations' : '/studio');

/** N'accepte qu'un chemin interne, pour ne jamais rediriger vers un autre site. */
export function safeRedirect(target: string | null, fallback = '/mes-formations'): string {
  return target && /^\/(?![/\\])[^\\]*$/.test(target) && !/[\u0000-\u001f]/.test(target)
    ? target
    : fallback;
}

/** Adresse du lecteur intégré pour YouTube et Vimeo, ou null pour un fichier vidéo. */
export function embedUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^(www|m)\./, '');
  if (host === 'youtu.be' || host === 'youtube.com') {
    const id =
      host === 'youtu.be'
        ? parsed.pathname.slice(1)
        : (parsed.searchParams.get('v') ??
          /^\/(?:embed|shorts|live)\/([^/]+)/.exec(parsed.pathname)?.[1]);
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === 'vimeo.com') {
    const id = /^\/(\d+)/.exec(parsed.pathname)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  return null;
}

/** Montant en ariary ; l'unité ne passe pas seule à la ligne. */
export const formatAr = (amount: number) => `${amount.toLocaleString('fr-FR')}\u00a0Ar`;

/** Prix d'une heure : un montant, une fourchette entre modules, ou « Non défini ». */
export function formatHourlyPrice(price: PriceSummary | null): string {
  const { hourlyMinAr: low, hourlyMaxAr: high } = price ?? {};
  if (!low || !high) return 'Non défini';
  const range = low === high ? '' : `${low.toLocaleString('fr-FR')} – `;
  return `${range}${formatAr(high)} / heure`;
}

/** « 36 h · 12 séances de 3 h », ou la seule durée si les séances ne sont pas précisées. */
export function courseLength(course: { durationMinutes: number; sessionCount: number }): string {
  const duration = formatDuration(course.durationMinutes);
  if (!course.sessionCount) return duration;
  const each = course.durationMinutes / course.sessionCount;
  const sessions = plural(course.sessionCount, 'séance');
  return Number.isInteger(each) && each > 0
    ? `${duration} · ${sessions} de ${formatDuration(each)}`
    : `${duration} · ${sessions}`;
}

/** Durée écoulée « 01:23:45 ». */
export function formatClock(seconds: number): string {
  const parts = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  return parts.map((part) => String(part).padStart(2, '0')).join(':');
}

export const formatWorked = (seconds: number) => formatDuration(Math.floor(seconds / 60));

/** Temps réellement passé : les secondes comptent tant qu'il y en a moins d'une heure. */
export function formatSpent(seconds: number): string {
  if (seconds >= 3600) return formatWorked(seconds);
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return minutes ? `${minutes} min ${String(rest).padStart(2, '0')} s` : `${rest} s`;
}

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
