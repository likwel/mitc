import { CirclePause, Send, Trash2 } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface Request {
  title: string;
  message: string;
  confirmLabel: string;
  /** « send » et « pause » : actions importantes mais réversibles. */
  tone?: 'danger' | 'send' | 'pause';
}

const ConfirmContext = createContext<(request: Request) => Promise<boolean>>(async () => false);

/** Demande de confirmation avant une suppression. */
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const resolver = useRef<(answer: boolean) => void>(() => {});
  const dialog = useRef<HTMLDialogElement>(null);

  const confirm = useCallback((next: Request) => {
    resolver.current(false);
    setRequest(next);
    return new Promise<boolean>((resolve) => (resolver.current = resolve));
  }, []);

  useEffect(() => {
    if (request && !dialog.current?.open) dialog.current?.showModal();
  }, [request]);

  const answer = (value: boolean) => {
    resolver.current(value);
    resolver.current = () => {};
    dialog.current?.close();
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        // Échap : même effet que « Annuler ».
        onCancel={(event) => {
          event.preventDefault();
          answer(false);
        }}
        className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-3xl p-0 text-ink shadow-lift backdrop:bg-brand-950/60 backdrop:backdrop-blur-sm open:animate-pop"
      >
        {request && (
          <div className="p-7 text-center">
            <span
              className={`mx-auto flex size-14 items-center justify-center rounded-full ${request.tone === 'send' ? 'bg-brand-100 text-brand-700' : request.tone === 'pause' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700'}`}
            >
              {request.tone === 'pause' ? (
                <CirclePause className="size-7" aria-hidden />
              ) : request.tone === 'send' ? (
                <Send className="size-7" aria-hidden />
              ) : (
                <Trash2 className="size-7" aria-hidden />
              )}
            </span>
            <h2 id="confirm-title" className="mt-4 text-xl font-bold">
              {request.title}
            </h2>
            <p id="confirm-message" className="mt-2 text-muted">
              {request.message}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              {/* « Annuler » reçoit le focus : Entrée ne supprime pas par accident. */}
              <button
                type="button"
                autoFocus
                className="btn btn-secondary"
                onClick={() => answer(false)}
              >
                Annuler
              </button>
              <button
                type="button"
                className={`btn ${request.tone === 'send' || request.tone === 'pause' ? 'btn-primary' : 'btn-danger-solid'}`}
                onClick={() => answer(true)}
              >
                {request.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}
