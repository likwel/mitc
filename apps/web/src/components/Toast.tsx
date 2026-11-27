import { CircleCheck, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type Tone = 'success' | 'info';
interface Item {
  id: number;
  message: string;
  tone: Tone;
}

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});

/** Confirmation brève d'une action, sans déplacer la page. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const nextId = useRef(0);
  const dismiss = useCallback(
    (id: number) => setItems((list) => list.filter((item) => item.id !== id)),
    [],
  );
  const notify = useCallback(
    (message: string, tone: Tone = 'success') => {
      const id = ++nextId.current;
      setItems((list) => [...list.slice(-2), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={notify}>
      {children}
      {/* Toujours présent : les lecteurs d'écran annoncent ce qui y est ajouté. */}
      <div
        role="status"
        aria-live="polite"
        // En salle de cours, en bas : les boutons de la barre restent accessibles.
        className="no-print pointer-events-none fixed inset-x-4 top-34 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:top-20 md:right-6 md:items-end [body:has([data-classroom])_&]:top-auto [body:has([data-classroom])_&]:bottom-4 md:[body:has([data-classroom])_&]:right-auto md:[body:has([data-classroom])_&]:left-6 md:[body:has([data-classroom])_&]:items-start"
      >
        {items.map((item) => {
          const Icon = item.tone === 'success' ? CircleCheck : Info;
          return (
            <div
              key={item.id}
              className="pointer-events-auto relative flex w-full max-w-md animate-slide-down items-center gap-3 overflow-hidden rounded-2xl bg-brand-950 py-3 pr-2 pl-4 text-white shadow-lift"
            >
              <Icon
                className={`size-5 shrink-0 ${item.tone === 'success' ? 'text-emerald-400' : 'text-glow'}`}
                aria-hidden
              />
              <p className="flex-1 font-semibold">{item.message}</p>
              <button
                type="button"
                aria-label="Fermer la notification"
                className="rounded-full p-1.5 text-brand-200 hover:bg-white/10 hover:text-white"
                onClick={() => dismiss(item.id)}
              >
                <X className="size-4" aria-hidden />
              </button>
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brand-gradient [animation:shrink_4.5s_linear_forwards]"
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
