import type { CallDecision, CallInfo, CallParticipant } from '@formeo/shared';
import {
  Check,
  ChevronDown,
  Hand,
  Maximize,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CallSession, CLOSED, type CallState, type CallStatus } from '../lib/call';
import { Alert, Avatar } from './ui';

function Screen({
  stream,
  muted,
  label,
  className,
}: {
  stream: MediaStream | undefined;
  muted?: boolean;
  label: string;
  className: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream ?? null;
  }, [stream]);
  return (
    <video ref={ref} aria-label={label} autoPlay playsInline muted={muted} className={className} />
  );
}

function Control({
  label,
  icon: Icon,
  active = false,
  disabled,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex size-10 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 lg:size-12 ${active ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-800 hover:bg-brand-200'}`}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}

const messages: Record<CallStatus, (peer: string) => string> = {
  joining: () => 'Connexion à la salle…',
  lobby: () => 'Une séance est en cours : en attente de l’accord du formateur.',
  waiting: (peer) => `En attente de ${peer}. Une notification lui a été envoyée.`,
  connecting: () => 'Connexion avec les participants…',
  connected: (peer) => `En communication avec ${peer}`,
  replaced: () => 'L’appel a été ouvert sur un autre écran.',
  lost: () => 'La connexion à la salle a été perdue.',
  ended: () => 'Appel terminé.',
  rejected: () => 'Le formateur n’a pas pu vous admettre dans la séance en cours.',
  full: () => 'La salle est complète.',
};

/** L'appel et son état, pour la salle de cours. */
export function useCall(info: CallInfo) {
  const [state, setState] = useState<CallState>();
  const session = useRef<CallSession | null>(null);
  // Quitter l'écran raccroche et éteint la caméra.
  useEffect(() => () => session.current?.leave(), []);

  const join = () => {
    session.current?.leave();
    const next = new CallSession(info, (value) => session.current === next && setState(value));
    session.current = next;
    void next.start();
  };
  const live = !!state && !CLOSED.includes(state.status);
  /** Dans la salle : la page est partagée. */
  const room = live && state.status !== 'lobby' ? state.room : null;
  const me = room?.participants.find((p) => p.userId === room.self);
  return { state, live, join, session, room, me };
}

export type Call = ReturnType<typeof useCall>;

/** Présentation des autres participants dans les messages. */
export function companions(call: Call, fallback: string): string {
  const others = call.room?.participants.filter((p) => p.userId !== call.room!.self) ?? [];
  if (!others.length) return fallback;
  return others.length === 1 ? others[0]!.name : `${others.length} personnes`;
}

function Decision({
  label,
  name,
  icon: Icon,
  primary,
  onClick,
}: {
  label: string;
  name: string;
  icon: LucideIcon;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${label} ${name}`}
      className={`btn btn-sm !px-2.5 ${primary ? 'btn-primary' : 'btn-secondary'}`}
      onClick={onClick}
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  );
}

/** Qui est là, qui attend, qui a la main. Le formateur décide ici. */
function Participants({ call }: { call: Call }) {
  const { room, session } = call;
  const [error, setError] = useState<string>();
  // Sur petit écran, la liste se déplie : la leçon garde sa place.
  const [open, setOpen] = useState(false);
  if (!room) return null;
  const teaches = call.me?.role === 'INSTRUCTOR';
  const decide = (userId: number, decision: CallDecision) => {
    setError(undefined);
    session.current?.decide(userId, decision).catch((e: Error) => setError(e.message));
  };
  const status = (p: CallParticipant) =>
    p.role === 'INSTRUCTOR'
      ? 'Formateur'
      : p.requesting
        ? 'Demande la main'
        : !room.group
          ? 'Apprenant'
          : p.control
            ? 'A la main'
            : 'Suit la séance';

  return (
    <section
      aria-label="Participants"
      className="space-y-2 border-t border-line p-3 text-left max-lg:py-1.5"
    >
      <h2>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 text-sm font-bold text-muted lg:cursor-default"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span>
            Participants ({room.participants.length})
            {room.waiting.length > 0 && ` · ${room.waiting.length} en attente`}
          </span>
          <ChevronDown
            className={`size-4 transition-transform lg:hidden ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>
      </h2>
      <ul className={`space-y-2 ${open ? '' : 'max-lg:hidden'}`}>
        {room.participants.map((p) => (
          <li key={p.userId} className="flex flex-wrap items-center gap-2">
            <Avatar name={p.name} className="size-8 text-xs" />
            <p className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-semibold">
                {p.name}
                {p.userId === room.self && ' (vous)'}
              </span>
              <span
                className={`text-xs ${p.requesting ? 'font-bold text-amber-700' : 'text-muted'}`}
              >
                {status(p)}
              </span>
            </p>
            {teaches && room.group && p.role === 'LEARNER' && (
              <span className="flex gap-1.5">
                {p.requesting ? (
                  <>
                    <Decision
                      label="Autoriser"
                      name={p.name}
                      icon={Check}
                      primary
                      onClick={() => decide(p.userId, 'grant')}
                    />
                    <Decision
                      label="Refuser"
                      name={p.name}
                      icon={X}
                      onClick={() => decide(p.userId, 'refuse')}
                    />
                  </>
                ) : p.control ? (
                  <Decision
                    label="Retirer la main à"
                    name={p.name}
                    icon={X}
                    onClick={() => decide(p.userId, 'revoke')}
                  />
                ) : (
                  <Decision
                    label="Donner la main à"
                    name={p.name}
                    icon={Hand}
                    onClick={() => decide(p.userId, 'grant')}
                  />
                )}
              </span>
            )}
          </li>
        ))}
        {room.waiting.map((p) => (
          <li
            key={p.userId}
            className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-2"
          >
            <p className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-semibold">{p.name}</span>
              <span className="text-xs font-bold text-amber-700">Attend d’être admis</span>
            </p>
            <Decision
              label="Admettre"
              name={p.name}
              icon={Check}
              primary
              onClick={() => decide(p.userId, 'admit')}
            />
            <Decision
              label="Écarter"
              name={p.name}
              icon={X}
              onClick={() => decide(p.userId, 'reject')}
            />
          </li>
        ))}
      </ul>
      {error && <Alert>{error}</Alert>}
    </section>
  );
}

/** Image, son, commandes et participants de la salle de cours. */
export function CallPanel({ info, call }: { info: CallInfo; call: Call }) {
  const { state, live } = call;
  const video = useRef<HTMLDivElement>(null);

  if (!state || !live || state.status === 'lobby') {
    return (
      <div className="flex flex-wrap items-center gap-3 p-3 lg:flex-col lg:gap-4 lg:p-6 lg:text-center">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700 lg:size-16">
          <Video className="size-6 lg:size-8" aria-hidden />
        </span>
        <p role="status" className="min-w-0 flex-1 font-semibold lg:flex-none">
          {state ? messages[state.status](info.peerName) : `Appel avec ${info.peerName}`}
        </p>
        {state?.notice && <Alert>{state.notice}</Alert>}
        {state?.status === 'lobby' ? (
          <button
            type="button"
            className="btn btn-secondary shrink-0"
            onClick={() => call.session.current?.leave()}
          >
            Annuler
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary shrink-0 lg:btn-lg"
              onClick={call.join}
            >
              <Video className="size-5" aria-hidden />
              <span className="max-sm:hidden">Rejoindre la visio</span>
              <span className="sm:hidden">Rejoindre</span>
            </button>
            <p className="text-sm text-muted max-lg:hidden">
              Votre navigateur demandera l’accès à la caméra et au micro. L’appel n’est pas
              enregistré.
            </p>
          </>
        )}
      </div>
    );
  }

  const others = call.room?.participants.filter((p) => p.userId !== call.room!.self) ?? [];
  const connected = state.status === 'connected';
  const several = others.length > 1;
  return (
    <div className="max-lg:max-h-[44dvh] max-lg:overflow-y-auto">
      <div className="space-y-2 p-2 lg:space-y-3 lg:p-3">
        <div
          ref={video}
          className={`relative mx-auto grid overflow-hidden rounded-xl bg-brand-950 [&:fullscreen]:rounded-none ${
            several
              ? `grid-cols-2 gap-0.5 max-lg:max-h-[28dvh] max-lg:overflow-y-auto`
              : 'aspect-video max-lg:max-h-[20dvh] [&:fullscreen]:aspect-auto'
          }`}
        >
          {others.map((p) => (
            <figure key={p.userId} className={`relative min-h-0 ${several ? 'aspect-video' : ''}`}>
              <Screen
                stream={state.streams[p.userId]}
                label={`Vidéo de ${p.name}`}
                className={`size-full object-contain ${state.streams[p.userId] ? '' : 'invisible'}`}
              />
              {several && (
                <figcaption className="absolute bottom-1 left-1 max-w-[90%] truncate rounded bg-black/60 px-1.5 text-xs font-semibold text-white">
                  {p.name}
                </figcaption>
              )}
            </figure>
          ))}
          {!connected && (
            <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-white">
              {messages[state.status](info.peerName)}
            </p>
          )}
          {/* À plusieurs, mon image a sa case ; à deux, elle reste en incrustation. */}
          <figure
            className={
              several
                ? 'relative aspect-video min-h-0'
                : `absolute right-2 bottom-2 w-1/4 ${state.camera ? '' : 'hidden'}`
            }
          >
            <Screen
              stream={state.local}
              muted
              label="Votre vidéo"
              className={`w-full -scale-x-100 bg-brand-900 ${several ? 'h-full object-contain' : 'rounded-lg border-2 border-white/70'}`}
            />
            {several && (
              <figcaption className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-xs font-semibold text-white">
                Vous
              </figcaption>
            )}
          </figure>
          {document.fullscreenEnabled && (
            <button
              type="button"
              aria-label="Vidéo en plein écran"
              title="Plein écran (Échap pour quitter)"
              className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-lg bg-black/50 text-white hover:bg-black/70"
              onClick={() =>
                void (document.fullscreenElement
                  ? document.exitFullscreen()
                  : video.current?.requestFullscreen())
              }
            >
              <Maximize className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <p role="status" className="text-center text-sm font-semibold lg:text-base">
          {messages[state.status](companions(call, info.peerName))}
          {state.sharing && ' · Vous partagez votre écran'}
        </p>
        {state.notice && <Alert>{state.notice}</Alert>}
        <div className="flex justify-center gap-3">
          <Control
            label={state.microphone ? 'Couper le micro' : 'Activer le micro'}
            icon={state.microphone ? Mic : MicOff}
            active={!state.microphone}
            disabled={!state.hasMicrophone}
            onClick={() => call.session.current?.toggleMicrophone()}
          />
          <Control
            label={state.camera ? 'Couper la caméra' : 'Activer la caméra'}
            icon={state.camera ? Video : VideoOff}
            active={!state.camera}
            disabled={!state.hasCamera}
            onClick={() => call.session.current?.toggleCamera()}
          />
          {!!navigator.mediaDevices?.getDisplayMedia && (
            <Control
              label={state.sharing ? 'Arrêter le partage d’écran' : 'Partager mon écran'}
              icon={MonitorUp}
              active={state.sharing}
              onClick={() => void call.session.current?.toggleScreen()}
            />
          )}
          <button
            type="button"
            aria-label="Raccrocher"
            title="Raccrocher"
            className="flex size-10 items-center justify-center rounded-full bg-red-700 text-white hover:bg-red-800 lg:size-12"
            onClick={() => call.session.current?.leave()}
          >
            <PhoneOff className="size-5" aria-hidden />
          </button>
        </div>
      </div>
      <Participants call={call} />
    </div>
  );
}
