import { Mic, ShieldCheck, Video, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { KINDS, type Devices, type DeviceState, type Kind } from '../lib/devices';

const device: Record<Kind, { name: string; icon: LucideIcon }> = {
  video: { name: 'Caméra', icon: Video },
  audio: { name: 'Micro', icon: Mic },
};

const GREEN = 'bg-emerald-100 text-emerald-900';
const AMBER = 'bg-amber-100 text-amber-900';
const RED = 'bg-red-100 text-red-800';
const GREY = 'bg-brand-100/70 text-muted';

/** Libellé de l'état, accordé : « Caméra autorisée », « Micro autorisé ». */
const states: Record<DeviceState, { label: (feminine: string) => string; tone: string }> = {
  checking: { label: () => 'vérification…', tone: GREY },
  granted: { label: (e) => `autorisé${e}`, tone: GREEN },
  prompt: { label: () => 'à autoriser', tone: AMBER },
  denied: { label: (e) => `bloqué${e}`, tone: RED },
  missing: { label: (e) => `non détecté${e}`, tone: GREY },
  busy: { label: () => 'indisponible', tone: AMBER },
  unsupported: { label: () => 'inaccessible', tone: RED },
};

/** Ce qu'il y a à faire, pour les états qui le demandent. */
const hints: Partial<Record<DeviceState, string>> = {
  denied:
    'Bloqué : touchez l’icône à gauche de l’adresse du site et autorisez la caméra et le micro (vérifiez aussi les réglages de confidentialité de l’appareil).',
  missing: 'Non détecté : branchez l’appareil puis réessayez (le statut se met aussi à jour seul).',
  busy: 'Indisponible : fermez les autres applications qui utilisent la caméra ou le micro, puis réessayez.',
  unsupported:
    'La caméra et le micro exigent une connexion HTTPS (ou localhost) et un navigateur récent.',
};

/** Il manque une autorisation : à donner, ou à rétablir dans le navigateur. */
export const unauthorized = (state: DeviceState) => state === 'prompt' || state === 'denied';

/** L'appareil est introuvable ou ne s'ouvre pas : à brancher ou à libérer, puis à réessayer. */
export const unavailable = (state: DeviceState) => state === 'missing' || state === 'busy';

/** La fenêtre de la visio a quelque chose à dire sur cet appareil. */
export const needsAttention = (state: DeviceState) => unauthorized(state) || unavailable(state);

const articles: Record<Kind, string> = { video: 'la caméra', audio: 'le micro' };
/** « la caméra », « le micro » ou les deux, selon ce qui est concerné. */
const which = (devices: Devices, concerned: (state: DeviceState) => boolean) =>
  (['video', 'audio'] as const)
    .filter((kind) => concerned(devices[kind]))
    .map((kind) => articles[kind])
    .join(' et ');

/** L'état de la caméra et du micro, avec le bouton pour les autoriser ou réessayer. */
export function DeviceStatus({
  devices,
  action,
  primary,
  onAction,
}: {
  devices: Devices;
  /** Libellé du bouton quand tout est autorisé mais pas encore ouvert. */
  action?: string;
  /** Le bouton est l'action principale de l'écran. */
  primary?: boolean;
  onAction: () => Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const values = KINDS.map((kind) => devices[kind]);
  const advice = [...new Set(values.flatMap((state) => hints[state] ?? []))];
  const label = values.includes('prompt')
    ? `Autoriser ${which(devices, (state) => state === 'prompt')}`
    : values.includes('denied')
      ? 'Vérifier à nouveau'
      : values.some(unavailable)
        ? 'Réessayer'
        : action;

  const run = async () => {
    setPending(true);
    try {
      await onAction();
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="w-full space-y-1.5 text-center">
      <ul
        aria-label="Autorisations de la caméra et du micro"
        aria-live="polite"
        className="flex flex-wrap justify-center gap-2"
      >
        {(['video', 'audio'] as const).map((kind) => {
          const { name, icon: Icon } = device[kind];
          const { label: text, tone } = states[devices[kind]];
          return (
            <li key={kind} className={`chip ${tone}`}>
              <Icon className="size-4" aria-hidden />
              {name} {text(kind === 'video' ? 'e' : '')}
            </li>
          );
        })}
      </ul>
      {advice.map((text) => (
        <p key={text} className="text-sm text-muted">
          {text}
        </p>
      ))}
      {label && !values.includes('unsupported') && (
        <button
          type="button"
          className={`btn ${primary ? 'btn-primary' : 'btn-secondary btn-sm'}`}
          disabled={pending}
          onClick={() => void run()}
        >
          {label}
        </button>
      )}
    </div>
  );
}

/** Ce que l'absence d'un appareil change pour l'autre personne. */
const consequence = (devices: Devices, peerName: string) => {
  const video = needsAttention(devices.video);
  const audio = needsAttention(devices.audio);
  return `${peerName} ne pourra pas ${video && audio ? 'vous voir ni vous entendre' : video ? 'vous voir' : 'vous entendre'}.`;
};

/** Titre : d'abord ce qu'il faut autoriser, sinon ce qui n'est pas détecté ou ne s'ouvre pas. */
function title(devices: Devices) {
  if (KINDS.some((kind) => unauthorized(devices[kind]))) {
    return `Autorisez ${which(devices, unauthorized)}`;
  }
  const names = which(devices, unavailable);
  const subject = names.charAt(0).toUpperCase() + names.slice(1);
  const both = names.includes(' et ');
  if (KINDS.some((kind) => devices[kind] === 'busy')) {
    return `${subject} ne s’ouvre${both ? 'nt' : ''} pas`;
  }
  if (both) return `${subject} ne sont pas détectés`;
  return `${subject} n’est pas détecté${names === 'la caméra' ? 'e' : ''}`;
}

/**
 * Fenêtre proposée à l'ouverture de la visio tant qu'un appareil n'est pas autorisé, détecté ou
 * utilisable. Le bouton réessaie dans la même fenêtre, qui se ferme d'elle-même quand tout va bien.
 */
export function DeviceDialog({
  devices,
  peerName,
  onRequest,
  onClose,
}: {
  devices: Devices;
  peerName: string;
  onRequest: () => Promise<unknown>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  // Après un essai sans effet, la fenêtre le dit : sinon rien ne semble s'être passé.
  const [tried, setTried] = useState(false);
  const retry = async () => {
    try {
      await onRequest();
    } finally {
      setTried(true);
    }
  };
  const authorize = KINDS.some((kind) => unauthorized(devices[kind]));
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal?.();
  }, []);
  // Hors de la colonne vidéo, que certaines dispositions masquent.
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%-2rem))] rounded-3xl p-0 text-base text-ink shadow-lift backdrop:bg-brand-950/60 backdrop:backdrop-blur-sm open:animate-pop"
    >
      <div className="flex flex-col items-center gap-3 p-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <ShieldCheck className="size-7" aria-hidden />
        </span>
        <h2 id={heading} className="text-xl font-bold">
          {title(devices)}
        </h2>
        <p className="text-muted">
          {authorize
            ? `Pour que ${peerName} puisse vous voir et vous entendre pendant la visio. L’appel n’est pas enregistré.`
            : `Vous pouvez rejoindre sans, mais ${consequence(devices, peerName)}`}
        </p>
        <DeviceStatus devices={devices} primary onAction={retry} />
        {tried && (
          <p role="status" className="text-sm font-semibold text-amber-800">
            Rien n’a changé pour l’instant : suivez les conseils ci-dessus, puis réessayez.
          </p>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          Plus tard
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
