/** Hors de la salle, l'ardoise appartient à cet appareil, qui la garde d'une visite à l'autre. */
import {
  applyBoardOp,
  BOARD_BACKGROUNDS,
  boardElementSchema,
  emptyBoard,
  type BoardError,
  type BoardOp,
  type BoardState,
} from '@formeo/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

const SAVE_AFTER_MS = 400;
const storageKey = (enrollmentId: number) => `formeo-ardoise-${enrollmentId}`;

export function readBoard(enrollmentId: number): BoardState {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(enrollmentId)) ?? 'null') as Omit<
      BoardState,
      'open'
    > | null;
    if (!saved?.pages.length) return emptyBoard();
    // Ce qui a été enregistré est relu : un contenu abîmé ne casse pas la salle.
    const pages = saved.pages.map(({ id, name, background, elements }) => ({
      id: String(id),
      name: String(name),
      ...(BOARD_BACKGROUNDS.includes(background!) && { background }),
      elements: elements.map((element) => ({ ...boardElementSchema.parse(element), from: 0 })),
    }));
    const active = pages.some((page) => page.id === saved.active) ? saved.active : pages[0]!.id;
    return { open: false, active, pages };
  } catch {
    return emptyBoard();
  }
}

export function useLocalBoard(enrollmentId: number) {
  const [board, setBoard] = useState(() => readBoard(enrollmentId));
  const latest = useRef(board);

  const save = useCallback(() => {
    const { active, pages } = latest.current;
    try {
      localStorage.setItem(storageKey(enrollmentId), JSON.stringify({ active, pages }));
    } catch {
      // Stockage plein ou interdit : l'ardoise reste le temps de la visite.
    }
  }, [enrollmentId]);
  const changed = useRef(false);
  useEffect(() => {
    if (!changed.current) return;
    const timer = window.setTimeout(save, SAVE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [board, save]);
  useEffect(() => {
    const leave = () => changed.current && save();
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [save]);

  /** Renvoie le motif du refus, le cas échéant. */
  const apply = useCallback((op: BoardOp): BoardError | null => {
    const next = applyBoardOp(latest.current, op, 0);
    if (typeof next === 'string') return next;
    // La visibilité et le défilement seuls ne s'enregistrent pas.
    if (op.type !== 'open' && op.type !== 'view') changed.current = true;
    latest.current = next;
    setBoard(next);
    return null;
  }, []);

  return { board, apply };
}
