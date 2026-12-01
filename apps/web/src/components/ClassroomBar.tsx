import { Check, Hand, Lock, RefreshCw, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { companions, type Call } from './CallRoom';
import { useToast } from './Toast';

function Bar({
  tone,
  icon: Icon,
  children,
  actions,
  quiet,
}: {
  tone: 'idle' | 'shared' | 'locked' | 'asking';
  icon: typeof Hand;
  children: ReactNode;
  actions?: ReactNode;
  /** Informations fermées : un message sans rien à faire disparaît. */
  quiet?: boolean;
}) {
  if (quiet && !actions) return null;
  const colors = {
    idle: 'border-line bg-brand-50',
    shared: 'border-emerald-200 bg-emerald-50',
    locked: 'border-line bg-brand-50',
    asking: 'border-amber-300 bg-amber-50',
  };
  return (
    <div
      className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-sm font-semibold ${colors[tone]}`}
    >
      <p role="status" className="min-w-0">
        <Icon className="mr-2 inline size-4" aria-hidden />
        {children}
      </p>
      {actions && <div className="flex shrink-0 flex-wrap justify-end gap-2">{actions}</div>}
    </div>
  );
}

/** Qui voit quoi, qui peut agir : et les demandes de main, à traiter sur place. */
export function ClassroomBar({
  call,
  peerName,
  quiet = false,
}: {
  call: Call;
  peerName: string;
  /** Ne montrer que ce qui appelle une action ou une attente. */
  quiet?: boolean;
}) {
  const notify = useToast();
  const { room, me, session } = call;
  const run = (action: Promise<unknown> | undefined) =>
    action?.catch((error: Error) => notify(error.message, 'info'));

  if (!room || !me) {
    return (
      // L'attente en salon reste annoncée : sans cela, rien n'expliquerait le silence.
      <Bar tone="idle" icon={RefreshCw} quiet={quiet && call.state?.status !== 'lobby'}>
        {call.state?.status === 'lobby'
          ? 'En attente du formateur ; vous pouvez lire de votre côté.'
          : 'Rejoignez la visio pour partager la même page.'}
      </Bar>
    );
  }
  const others = room.participants.filter((p) => p.userId !== room.self);
  const teaches = me.role === 'INSTRUCTOR';

  if (!others.length && !room.waiting.length) {
    return (
      <Bar tone="idle" icon={RefreshCw} quiet={quiet}>
        Vous êtes seul dans la salle : la page sera partagée dès qu’on vous rejoint.
      </Bar>
    );
  }

  // Le formateur traite les demandes une à une, la plus ancienne d'abord.
  const arriving = room.waiting[0];
  const asking = teaches ? room.participants.find((p) => p.requesting) : undefined;
  const request = arriving
    ? { person: arriving, text: 'souhaite rejoindre la séance', yes: 'admit', no: 'reject' }
    : asking
      ? {
          person: asking,
          text: asking.wants
            ? `lève la main pour aller à « ${asking.wants.title} »`
            : 'lève la main',
          yes: 'grant',
          no: 'refuse',
        }
      : null;
  if (teaches && request && !arriving && !room.group) {
    const { person } = request;
    return (
      <Bar
        tone="asking"
        icon={Hand}
        actions={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => run(session.current?.decide(person.userId, 'refuse'))}
          >
            <Check className="size-4" aria-hidden /> Vu
          </button>
        }
      >
        <span className="font-extrabold">{person.name}</span> lève la main.
      </Bar>
    );
  }
  if (teaches && request) {
    const { person, text, yes, no } = request;
    return (
      <Bar
        tone="asking"
        icon={Hand}
        actions={
          <>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => run(session.current?.decide(person.userId, yes as 'grant'))}
            >
              <Check className="size-4" aria-hidden />
              {yes === 'admit' ? 'Admettre' : 'Autoriser'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => run(session.current?.decide(person.userId, no as 'refuse'))}
            >
              <X className="size-4" aria-hidden />
              {no === 'reject' ? 'Écarter' : 'Refuser'}
            </button>
          </>
        }
      >
        <span className="font-extrabold">{person.name}</span> {text}.
      </Bar>
    );
  }

  if (!room.group) {
    if (me.requesting) {
      return (
        <Bar
          tone="asking"
          icon={Hand}
          actions={
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => run(session.current?.releaseControl())}
            >
              Annuler
            </button>
          }
        >
          Main levée : le formateur est prévenu.
        </Bar>
      );
    }
    return (
      <Bar tone="shared" icon={RefreshCw} quiet={quiet}>
        Page synchronisée avec {companions(call, peerName)}
        <span className="max-sm:sr-only"> : chacun voit et fait défiler la même chose</span>.
      </Bar>
    );
  }

  if (teaches) {
    const holder = room.participants.find((p) => p.role === 'LEARNER' && p.control);
    return (
      <Bar
        tone="shared"
        icon={RefreshCw}
        quiet={quiet}
        actions={
          holder && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => run(session.current?.decide(holder.userId, 'revoke'))}
            >
              Retirer la main
            </button>
          )
        }
      >
        {holder
          ? `${holder.name} a la main : tout le monde voit sa page.`
          : 'Vous menez la séance : tout le monde voit votre page.'}
      </Bar>
    );
  }

  if (me.control) {
    return (
      <Bar
        tone="shared"
        icon={Hand}
        actions={
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => run(session.current?.releaseControl())}
          >
            Rendre la main
          </button>
        }
      >
        Vous avez la main : tout le monde voit votre page.
      </Bar>
    );
  }
  return (
    <Bar
      tone={me.requesting ? 'asking' : 'locked'}
      icon={Lock}
      actions={
        me.requesting ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => run(session.current?.releaseControl())}
          >
            Annuler
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => run(session.current?.requestControl())}
          >
            <Hand className="size-4" aria-hidden /> Lever la main
          </button>
        )
      }
    >
      {!me.requesting ? (
        <>
          Vous suivez le formateur.
          <span className="max-sm:sr-only"> Levez la main, ou choisissez la leçon à proposer.</span>
        </>
      ) : me.wants ? (
        `Main levée pour aller à « ${me.wants.title} » : en attente du formateur.`
      ) : (
        'Main levée : en attente du formateur.'
      )}
    </Bar>
  );
}
