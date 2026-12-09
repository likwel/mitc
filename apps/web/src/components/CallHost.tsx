import type { CallInfo } from '@formeo/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router';
import { CallSession, CLOSED, type CallState } from '../lib/call';
import { useCallAlerts } from '../lib/call-alerts';
import { useMe } from '../lib/hooks';
import { Controls, Sound, Tiles, type Call } from './CallRoom';
import { DetachContext, type Detach } from './detach';
import {
  firstPlace,
  fit,
  FloatingVideo,
  InWindow,
  useVideoWindow,
  type Rect,
} from './DetachedVideo';
import { useToast } from './Toast';

interface Hosted {
  info: CallInfo;
  /** Qui a rejoint : une déconnexion raccroche. */
  userId: number | undefined;
  state?: CallState;
}

interface Host {
  hosted: Hosted | null;
  session: MutableRefObject<CallSession | null>;
  join: (info: CallInfo) => void;
  /** Une page de salle de cours est ouverte ; renvoie de quoi le dire quand elle se ferme. */
  attach: (enrollmentId: number) => () => void;
}

const HostContext = createContext<Host | null>(null);

/** L'appel, vu depuis la salle de cours de `info` ; rien tant qu'il porte sur une autre salle. */
function bind(host: Host, info: CallInfo | undefined): Call {
  const mine = !!info && host.hosted?.info.enrollmentId === info.enrollmentId;
  const state = mine ? host.hosted!.state : undefined;
  const live = !!state && !CLOSED.includes(state.status);
  const room = live && state.status !== 'lobby' ? state.room : null;
  return {
    state,
    live,
    room,
    me: room?.participants.find((p) => p.userId === room.self),
    session: host.session,
    join: () => info && host.join(info),
  };
}

/** L'appel et son état, pour la salle de cours. L'appel survit à la page : voir `CallProvider`. */
export function useCall(info: CallInfo): Call {
  const host = useContext(HostContext);
  if (!host) throw new Error('useCall doit être utilisé dans CallProvider');
  const { attach } = host;
  useEffect(() => attach(info.enrollmentId), [attach, info.enrollmentId]);
  return bind(host, info);
}

/**
 * Garde l'appel hors des pages : changer de page ne raccroche pas, et la vidéo suit partout en
 * petite fenêtre. Seuls « Raccrocher », une déconnexion ou la fermeture de l'onglet y mettent fin.
 */
export function CallProvider({ children }: { children: ReactNode }) {
  const [hosted, setHosted] = useState<Hosted | null>(null);
  const [rooms, setRooms] = useState<number[]>([]);
  const session = useRef<CallSession | null>(null);
  const navigate = useNavigate();
  const userId = useMe().data?.id;
  const user = useRef(userId);
  user.current = userId;

  const join = useCallback((info: CallInfo) => {
    session.current?.leave();
    const next = new CallSession(info, (state) => {
      if (session.current === next) setHosted({ info, userId: user.current, state });
    });
    session.current = next;
    setHosted({ info, userId: user.current });
    void next.start();
  }, []);

  const attach = useCallback((enrollmentId: number) => {
    setRooms((list) => [...list, enrollmentId]);
    return () => {
      setRooms((list) => {
        const at = list.indexOf(enrollmentId);
        return list.filter((_, i) => i !== at);
      });
    };
  }, []);

  // Un appel terminé n'a plus rien à montrer hors de sa salle : celle-ci rouverte repart de zéro.
  const over =
    !!hosted?.state &&
    CLOSED.includes(hosted.state.status) &&
    !rooms.includes(hosted.info.enrollmentId);
  useEffect(() => {
    if (over) setHosted(null);
  }, [over]);

  // Déconnexion, ou autre compte : l'appel de l'ancien s'arrête.
  useEffect(() => {
    if (hosted && userId !== hosted.userId) session.current?.leave();
  }, [userId, hosted]);
  useEffect(() => () => session.current?.leave(), []);

  const host = useMemo<Host>(() => ({ hosted, session, join, attach }), [hosted, join, attach]);
  const call = bind(host, hosted?.info);
  useCallAlerts(call);
  const info = hosted?.info;
  return (
    <HostContext.Provider value={host}>
      <Detachable
        call={call}
        info={info}
        inRoom={!!info && rooms.includes(info.enrollmentId)}
        onRoom={() => info && void navigate(`/visio/${info.enrollmentId}`)}
      >
        {children}
      </Detachable>
    </HostContext.Provider>
  );
}

/**
 * Où vit la vidéo de l'appel : dans la colonne de la salle, flottante dans la page, ou dans
 * une autre fenêtre. Hors de la salle, elle flotte toujours, comme l'appel de WhatsApp.
 * Le son est joué ici, à part : rien ne le coupe quand la vidéo change de place.
 */
export function Detachable({
  call,
  info,
  inRoom,
  onRoom,
  children,
}: {
  call: Call;
  info: CallInfo | undefined;
  /** La salle de cours de cet appel est ouverte. */
  inRoom: boolean;
  onRoom?: () => void;
  children: ReactNode;
}) {
  const notify = useToast();
  const [floating, setFloating] = useState(false);
  const [rect, setRect] = useState<Rect>(firstPlace);
  const popup = useVideoWindow();
  const hangUp = useRef<(() => void) | undefined>(undefined);
  const state = call.state;
  const inCall = call.live && state?.status !== 'lobby';
  // L'appel terminé, plus rien à détacher.
  useEffect(() => {
    if (inCall) return;
    setFloating(false);
    popup.close();
  }, [inCall, popup.target]);

  const mode: Detach['mode'] = popup.target
    ? 'window'
    : floating || (inCall && !inRoom)
      ? 'floating'
      : 'docked';
  const dock = () => {
    popup.close();
    setFloating(false);
  };
  const openWindow =
    popup.open &&
    (() =>
      void popup.open!().then((opened) => {
        if (opened) return setFloating(false);
        setFloating(true);
        notify(
          'Le navigateur a bloqué la fenêtre : la vidéo reste dans la page. Autorisez les fenêtres pour ce site.',
          'info',
        );
      }));
  const detach: Detach = {
    mode,
    float: () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      setRect(fit(rect));
      setFloating(true);
    },
    openWindow,
    dock,
    hangUp: useCallback((handler) => void (hangUp.current = handler), []),
  };

  const others = call.room?.participants.filter((p) => p.userId !== call.room!.self) ?? [];
  const video = inCall && info && mode !== 'docked' && (
    <div className="flex h-full flex-col bg-brand-950">
      <div className="min-h-0 flex-1">
        <Tiles info={info} call={call} detached />
      </div>
      {state?.offline && (
        <p className="bg-amber-100 px-2 py-1 text-center text-xs font-semibold text-amber-900">
          Connexion au serveur interrompue : reprise automatique…
        </p>
      )}
      <Controls call={call} detached onHangUp={() => hangUp.current?.()} />
    </div>
  );
  return (
    <DetachContext.Provider value={detach}>
      {children}
      {inCall &&
        others.map((p) => <Sound key={p.userId} name={p.name} stream={state?.streams[p.userId]} />)}
      {popup.target && video && <InWindow target={popup.target}>{video}</InWindow>}
      {!popup.target && mode === 'floating' && video && (
        <FloatingVideo
          rect={rect}
          onRect={setRect}
          onWindow={openWindow}
          onDock={() => {
            // Hors de la salle, le bouton y ramène ; la vidéo y retrouve alors sa colonne.
            if (!inRoom) onRoom?.();
            setFloating(false);
          }}
          returns={!inRoom}
          title={info ? `Visio · ${info.peerName}` : 'Visio'}
        >
          {video}
        </FloatingVideo>
      )}
    </DetachContext.Provider>
  );
}
