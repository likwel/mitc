import { MAX_CHAT_LENGTH } from '@formeo/shared';
import { MessageSquare, SendHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatTime, plural } from '../lib/format';
import type { Call } from './CallRoom';
import { ProfileButton } from './Profile';
import { Alert } from './ui';

/** « X est en train d'écrire… », ou rien. */
function whoWrites(names: string[]) {
  if (!names.length) return '';
  if (names.length === 1) return `${names[0]} est en train d’écrire…`;
  if (names.length === 2) return `${names[0]} et ${names[1]} sont en train d’écrire…`;
  return 'Plusieurs personnes sont en train d’écrire…';
}

function Dots() {
  return (
    <span aria-hidden className="flex shrink-0 items-end gap-0.5">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-brand-600 motion-reduce:animate-none"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

/**
 * Discussion de la séance en direct. Le serveur garde les messages en mémoire tant que
 * quelqu'un est dans la salle, sans les enregistrer, et les rend à qui revient.
 */
export function CallChat({ call }: { call: Call }) {
  const messages = call.state?.chat ?? [];
  const writers = (call.state?.typing ?? []).map((writer) => writer.name);
  const writing = whoWrites(writers);
  const self = call.room?.self;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  /** Dernier message vu, panneau ouvert. */
  const [seen, setSeen] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const closed = useRef(false);
  const last = messages.at(-1)?.id ?? 0;
  const unread = open ? 0 : messages.filter((m) => m.id > seen && m.from !== self).length;

  useEffect(() => {
    if (!open) return;
    setSeen(last);
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, last]);

  const close = () => {
    closed.current = true;
    setOpen(false);
    call.session.current?.stopTyping();
  };
  const send = (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText('');
    setError(undefined);
    call.session.current?.chat(message).catch((e: Error) => {
      // Le texte revient : rien n'est perdu.
      setText((typed) => typed || message);
      setError(e.message);
    });
  };

  if (!open) {
    return (
      <>
        {/* Panneau fermé : une bulle dit que quelqu'un est en train d'écrire. */}
        <p
          role="status"
          className={
            writing
              ? 'fixed right-18 bottom-6 z-40 flex max-w-[70vw] animate-fade-in items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-muted shadow-card'
              : 'sr-only'
          }
        >
          {writing && <Dots />}
          <span className="truncate">{writing}</span>
        </p>
        <button
          ref={toggle}
          type="button"
          autoFocus={closed.current}
          className="fixed right-4 bottom-4 z-40 flex size-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-lift transition-transform hover:scale-105 hover:bg-brand-700"
          aria-label={
            unread
              ? `Discussion, ${plural(unread, 'nouveau message', 'nouveaux messages')}`
              : 'Discussion'
          }
          title="Discussion"
          onClick={() => setOpen(true)}
        >
          <MessageSquare className="size-5" aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -top-1 -right-1 flex h-5 min-w-5 animate-pop items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      </>
    );
  }

  return (
    <section
      role="dialog"
      aria-label="Discussion"
      onKeyDown={(event) => event.key === 'Escape' && close()}
      className="fixed inset-x-0 bottom-0 z-40 flex h-[60dvh] animate-slide-down flex-col rounded-t-3xl border border-line bg-white shadow-lift sm:inset-x-auto sm:right-4 sm:bottom-4 sm:h-[min(30rem,70dvh)] sm:w-88 sm:rounded-3xl"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="font-bold">Discussion</h2>
          <p className="text-xs text-muted">
            Non enregistrée : effacée quand tout le monde a quitté.
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Fermer" onClick={close}>
          <X className="size-5" aria-hidden />
        </button>
      </header>
      <div
        ref={list}
        role="log"
        aria-label="Messages"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
      >
        {!messages.length && (
          <p className="text-center text-muted">Aucun message pour l’instant.</p>
        )}
        {messages.map((message) => {
          const mine = message.from === self;
          return (
            <div key={message.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              <p className="text-xs text-muted">
                {mine ? (
                  <strong className="text-ink">Vous</strong>
                ) : (
                  <ProfileButton userId={message.from} name={message.name} newTab>
                    <strong className="text-ink">{message.name}</strong>
                  </ProfileButton>
                )}
                {message.role === 'INSTRUCTOR' && ' · Formateur'} · {formatTime(message.sentAt)}
              </p>
              <p
                className={`mt-0.5 max-w-[85%] rounded-2xl px-3 py-1.5 break-words whitespace-pre-wrap ${mine ? 'rounded-tr-sm bg-brand-600 text-white' : 'rounded-tl-sm bg-brand-100 text-ink'}`}
              >
                {message.text}
              </p>
            </div>
          );
        })}
      </div>
      {/* Toujours présent : les lecteurs d'écran annoncent ce qui s'y inscrit. */}
      <p role="status" className="flex h-6 shrink-0 items-center gap-2 px-4 text-xs text-muted">
        {writing && <Dots />}
        <span className="truncate">{writing}</span>
      </p>
      {error && (
        <div className="px-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
        <input
          className="input !py-2"
          autoFocus
          autoComplete="off"
          maxLength={MAX_CHAT_LENGTH}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            call.session.current?.typed(event.target.value);
          }}
          aria-label="Votre message"
          placeholder="Écrire un message…"
        />
        <button
          type="submit"
          className="btn btn-primary shrink-0 !px-3"
          aria-label="Envoyer"
          disabled={!text.trim()}
        >
          <SendHorizontal className="size-5" aria-hidden />
        </button>
      </form>
    </section>
  );
}
