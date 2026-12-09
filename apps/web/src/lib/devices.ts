/**
 * Caméra et micro : où en est l'autorisation, sans rien demander, puis ouverture des appareils
 * avec la raison de chaque échec.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type Kind = 'audio' | 'video';
export const KINDS: Kind[] = ['audio', 'video'];

export type DeviceState =
  | 'checking'
  /** Autorisé et présent. */
  | 'granted'
  /** Le navigateur posera la question. */
  | 'prompt'
  /** Refusé par le navigateur ou par le système. */
  | 'denied'
  | 'missing'
  /** Présent et autorisé, mais ne s'ouvre pas : souvent pris par une autre application. */
  | 'busy'
  /** Page non sécurisée ou navigateur trop ancien. */
  | 'unsupported';

export type Devices = Record<Kind, DeviceState>;
export type Problems = Partial<Devices>;

const PERMISSIONS = { audio: 'microphone', video: 'camera' } as const;

/** Certains navigateurs ne savent pas répondre pour la caméra ou le micro. */
async function permission(kind: Kind): Promise<PermissionStatus | null> {
  try {
    return await navigator.permissions.query({ name: PERMISSIONS[kind] as PermissionName });
  } catch {
    return null;
  }
}

/** L'état d'un appareil, sans l'ouvrir ni faire apparaître la question du navigateur. */
export async function detect(kind: Kind): Promise<DeviceState> {
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
  const state = (await permission(kind))?.state;
  if (state === 'denied') return 'denied';
  const found = (await navigator.mediaDevices.enumerateDevices?.().catch(() => undefined))?.filter(
    (device) => device.kind === `${kind}input`,
  );
  if (found && !found.length) return 'missing';
  // Sans réponse du navigateur : les noms des appareils ne sont donnés qu'une fois autorisés.
  return state ?? (found?.some((device) => device.label) ? 'granted' : 'prompt');
}

/** Pourquoi l'ouverture a échoué. */
export async function failure(kind: Kind, error: unknown): Promise<DeviceState> {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name !== 'NotAllowedError' && name !== 'SecurityError') return 'busy';
  // Question fermée sans réponse : elle sera reposée.
  return (await permission(kind))?.state === 'prompt' ? 'prompt' : 'denied';
}

/** Caméra et micro si possible ; sinon l'un des deux ; sinon simple spectateur. */
export async function openDevices(): Promise<{ stream: MediaStream; problems: Problems }> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    return { stream, problems: {} };
  } catch (error) {
    // La question vient d'être fermée : ne pas la reposer aussitôt, le navigateur finirait
    // par la bloquer.
    const states = await Promise.all(KINDS.map((kind) => permission(kind)));
    if ((error as Error).name === 'NotAllowedError' && states.every((s) => s?.state === 'prompt')) {
      return { stream: new MediaStream(), problems: { audio: 'prompt', video: 'prompt' } };
    }
  }
  const tracks: MediaStreamTrack[] = [];
  const problems: Problems = {};
  for (const kind of KINDS) {
    try {
      tracks.push(...(await navigator.mediaDevices.getUserMedia({ [kind]: true })).getTracks());
    } catch (error) {
      problems[kind] = await failure(kind, error);
    }
  }
  return { stream: new MediaStream(tracks), problems };
}

/**
 * Surveille la caméra et le micro tant que l'écran est ouvert : autorisation changée dans le
 * navigateur, appareil branché ou débranché.
 */
export function useDevices(onGranted?: () => void) {
  const [devices, setDevices] = useState<Devices>({ audio: 'checking', video: 'checking' });
  const granted = useRef(onGranted);
  useEffect(() => {
    granted.current = onGranted;
  });

  const check = useCallback(async () => {
    const [audio, video] = await Promise.all([detect('audio'), detect('video')]);
    setDevices({ audio, video });
  }, []);

  useEffect(() => {
    let gone = false;
    const stop: (() => void)[] = [];
    void check();
    for (const kind of KINDS) {
      void permission(kind).then((status) => {
        if (gone || !status) return;
        const changed = () => {
          void check();
          if (status.state === 'granted') granted.current?.();
        };
        status.addEventListener('change', changed);
        stop.push(() => status.removeEventListener('change', changed));
      });
    }
    const media = navigator.mediaDevices;
    const plugged = () => void check();
    media?.addEventListener?.('devicechange', plugged);
    stop.push(() => media?.removeEventListener?.('devicechange', plugged));
    return () => {
      gone = true;
      stop.forEach((undo) => undo());
    };
  }, [check]);

  /** Pose la question du navigateur et essaie les appareils, qui sont aussitôt refermés. */
  const request = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    const { stream, problems } = await openDevices();
    stream.getTracks().forEach((track) => track.stop());
    setDevices({ audio: problems.audio ?? 'granted', video: problems.video ?? 'granted' });
  }, []);

  return { devices, check, request };
}
