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
import { ProfileButton } from './Profile';
import { useToast } from './Toast';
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
  text = label,
  name,
  icon: Icon,
  primary,
  onClick,
}: {
  label: string;
  /** Texte du bouton quand le libellé complet attend le nom de la personne. */
  text?: string;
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
      {text}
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
    p.away
      ? 'Reconnexion…'
      : p.role === 'INSTRUCTOR'
        ? 'Formateur'
        : p.requesting
          ? 'Lève la main'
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
            <ProfileButton
              userId={p.userId}
              name={p.name}
              newTab
              className="group flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <Avatar name={p.name} src={p.avatarUrl} className="size-8 text-xs" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-semibold group-hover:underline">
                  {p.name}
                  {p.userId === room.self && ' (vous)'}
                </span>
                <span
                  className={`block text-xs ${p.requesting ? 'font-bold text-amber-700' : 'text-muted'}`}
                >
                  {status(p)}
                </span>
              </span>
            </ProfileButton>
            {teaches && !room.group && p.requesting && (
              <Decision
                label="Baisser la main de"
                text="Baisser la main"
                name={p.name}
                icon={Check}
                primary
                onClick={() => decide(p.userId, 'refuse')}
              />
            )}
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
                    text="Retirer la main"
                    name={p.name}
                    icon={X}
                    onClick={() => decide(p.userId, 'revoke')}
                  />
                ) : (
                  <Decision
                    label="Donner la main à"
                    text="Donner la main"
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
            <ProfileButton
              userId={p.userId}
              name={p.name}
              newTab
              className="group min-w-0 flex-1 text-left leading-tight"
            >
              <span className="block truncate font-semibold group-hover:underline">{p.name}</span>
              <span className="block text-xs font-bold text-amber-700">Attend d’être admis</span>
            </ProfileButton>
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

/** La main de l'apprenant : la lever, la baisser, ou rendre celle qu'on a reçue. */
function HandControl({ call }: { call: Call }) {
  const { me, room, session } = call;
  const notify = useToast();
  const holding = !!room?.group && !!me?.control;
  const raised = !!me?.requesting;
  return (
    <Control
      label={holding ? 'Rendre la main' : raised ? 'Baisser la main' : 'Lever la main'}
      icon={Hand}
      active={raised || holding}
      onClick={() => {
        const action =
          raised || holding ? session.current?.releaseControl() : session.current?.requestControl();
        action?.catch((error: Error) => notify(error.message, 'info'));
      }}
    />
  );
}

/** À la place de l'image : la photo (ou les initiales) et le nom de la personne. */
function Absent({
  name,
  avatarUrl,
  reason,
  small,
}: {
  name: string;
  avatarUrl: string | null | undefined;
  reason: string;
  /** Vignette de sa propre image : la photo suffit. */
  small?: boolean;
}) {
  return (
    <div
      role="img"
      aria-label={`${name} : ${reason}`}
      className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-brand-900 p-1 text-center text-white"
    >
      <Avatar
        name={name}
        src={avatarUrl}
        className={`${small ? 'size-7 text-xs sm:size-9' : 'size-12 text-lg lg:size-16 lg:text-xl'} ring-2 ring-white/40`}
      />
      {!small && (
        <>
          <span className="max-w-full truncate text-sm font-bold">{name}</span>
          <span className="text-xs text-brand-200">{reason}</span>
        </>
      )}
    </div>
  );
}

function MicrophoneOff({ name }: { name: string }) {
  return (
    <span
      role="img"
      aria-label={`Micro de ${name} coupé`}
      className="absolute right-1 bottom-1 flex size-6 items-center justify-center rounded-full bg-black/70 text-white"
    >
      <MicOff className="size-3.5" aria-hidden />
    </span>
  );
}

/** Image, son, commandes et participants de la salle de cours. */
export function CallPanel({
  info,
  call,
  onJoin,
  onHangUp,
}: {
  info: CallInfo;
  call: Call;
  /** La personne rejoint l'appel, ou le quitte de son plein gré. */
  onJoin?: () => void;
  onHangUp?: () => void;
}) {
  const { state, live, me } = call;
  const notify = useToast();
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
              onClick={() => {
                call.join();
                onJoin?.();
              }}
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
  /** Mon image est visible des autres. */
  const showing = state.sharing || (state.hasCamera && state.camera);
  const myName = me?.name ?? 'Vous';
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
              {/* Toujours monté, même sans image : il porte le son. */}
              <Screen
                stream={state.streams[p.userId]}
                label={`Vidéo de ${p.name}`}
                className={`size-full object-contain ${p.video && state.streams[p.userId] ? '' : 'invisible'}`}
              />
              {(!p.video || !state.streams[p.userId]) && connected && (
                <Absent
                  name={p.name}
                  avatarUrl={p.avatarUrl}
                  reason={
                    p.away
                      ? 'Reconnexion en cours'
                      : p.video
                        ? 'Image en cours de connexion'
                        : 'Caméra désactivée'
                  }
                />
              )}
              {!p.audio && <MicrophoneOff name={p.name} />}
              {several && (
                <figcaption className="absolute bottom-1 left-1 max-w-[90%] truncate rounded bg-black/60 px-1.5 text-xs font-semibold text-white">
                  {p.name}
                </figcaption>
              )}
              {p.requesting && (
                <span
                  role="img"
                  aria-label={`${p.name} lève la main`}
                  className="absolute top-1 left-1 flex size-8 animate-pop items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-lift"
                >
                  <Hand className="size-4" aria-hidden />
                </span>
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
                : 'absolute right-2 bottom-2 aspect-video w-1/4 overflow-hidden rounded-lg border-2 border-white/70'
            }
          >
            <Screen
              stream={state.local}
              muted
              label="Votre vidéo"
              // L'écran partagé se lit à l'endroit ; la caméra, comme dans un miroir.
              className={`size-full bg-brand-900 ${state.sharing ? '' : '-scale-x-100'} ${several ? 'object-contain' : 'object-cover'} ${showing ? '' : 'invisible'}`}
            />
            {!showing && (
              <Absent
                name={myName}
                avatarUrl={me?.avatarUrl}
                reason={state.hasCamera ? 'Votre caméra est désactivée' : 'Caméra indisponible'}
                small={!several}
              />
            )}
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
        {/* Sur petit écran, l'attente est déjà écrite sur l'image : les boutons gardent la place. */}
        <p
          role="status"
          className={`text-center text-sm font-semibold lg:text-base ${connected ? '' : 'max-lg:sr-only'}`}
        >
          {messages[state.status](companions(call, info.peerName))}
          {state.sharing && ' · Vous partagez votre écran'}
        </p>
        {state.offline && (
          <p
            role="status"
            className="rounded-xl bg-amber-100 px-3 py-1.5 text-center text-sm font-semibold text-amber-900"
          >
            Connexion au serveur interrompue : reprise automatique…
          </p>
        )}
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
          <Control
            label={state.sharing ? 'Arrêter le partage d’écran' : 'Partager mon écran'}
            icon={MonitorUp}
            active={state.sharing}
            onClick={() => {
              if (typeof navigator.mediaDevices?.getDisplayMedia === 'function') {
                void call.session.current?.toggleScreen();
              } else {
                notify(
                  'Ce navigateur ne permet pas de partager l’écran (c’est le cas de la plupart des téléphones et tablettes). Utilisez un ordinateur.',
                  'info',
                );
              }
            }}
          />
          {me?.role === 'LEARNER' && <HandControl call={call} />}
          <button
            type="button"
            aria-label="Raccrocher"
            title="Raccrocher"
            className="flex size-10 items-center justify-center rounded-full bg-red-700 text-white hover:bg-red-800 lg:size-12"
            onClick={() => {
              call.session.current?.leave();
              onHangUp?.();
            }}
          >
            <PhoneOff className="size-5" aria-hidden />
          </button>
        </div>
      </div>
      <Participants call={call} />
    </div>
  );
}
