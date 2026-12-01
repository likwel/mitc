import {
  invitationSchema,
  type CreatedInvitation,
  type FolderDetail,
  type MailStatus,
} from '@formeo/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Mail, Send, UserMinus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../lib/api';
import { useFolderAction } from '../lib/folders';
import { formatDate } from '../lib/format';
import { useConfirm } from './ConfirmDialog';
import { Alert, Field } from './ui';

const statusLabels = {
  PENDING: 'Invitation en attente',
  ACCEPTED: 'A accès',
  EXPIRED: 'Invitation expirée',
};
const statusColors = {
  PENDING: 'bg-amber-100 text-amber-900',
  ACCEPTED: 'bg-emerald-100 text-emerald-800',
  EXPIRED: 'bg-slate-200 text-slate-700',
};

const outcomes: Record<MailStatus, (email: string) => string> = {
  SENT: (email) => `Invitation envoyée par e-mail à ${email}.`,
  NOT_CONFIGURED: (email) =>
    `Aucun e-mail n’est parti : aucun serveur d’envoi n’est configuré. Transmettez ce lien à ${email}.`,
  FAILED: (email) =>
    `L’envoi a échoué (serveur d’e-mail injoignable ou identifiants refusés). Transmettez ce lien à ${email}.`,
};

/** Lien d'une invitation tout juste créée : à transmettre si l'e-mail n'est pas parti. */
function InvitationLink({ created, email }: { created: CreatedInvitation; email: string }) {
  const [copied, setCopied] = useState(false);
  const sent = created.emailStatus === 'SENT';
  const url = `${window.location.origin}${created.link}`;
  const mail = new URLSearchParams({
    subject: `Dossier « ${created.folder.name} » sur Formeo`,
    body: `Bonjour,\n\nVoici votre invitation à consulter le dossier « ${created.folder.name} » :\n${url}\n\nConnectez-vous avec l’adresse ${email}.`,
  })
    .toString()
    .replace(/\+/g, '%20');
  const copy = () =>
    void navigator.clipboard?.writeText(url).then(
      () => setCopied(true),
      () => setCopied(false),
    );

  return (
    <div role="status" className="space-y-3 rounded-xl border border-brand-300 bg-brand-50 p-4">
      <p className="font-semibold">{outcomes[created.emailStatus](email)}</p>
      {sent && created.localLink && (
        <Alert>
          Le lien écrit dans l’e-mail pointe vers cet ordinateur (localhost) : il ne s’ouvrira pas
          ailleurs. Réglez APP_URL avec l’adresse publique du site, puis invitez à nouveau.
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          className="input min-w-0 flex-1 basis-60 !py-1.5 text-sm"
          aria-label="Lien d’invitation"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
          {copied ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? 'Copié' : 'Copier'}
        </button>
        {!sent && (
          <a
            className="btn btn-primary btn-sm"
            href={`mailto:${encodeURIComponent(email)}?${mail}`}
          >
            <Mail className="size-4" aria-hidden /> Ouvrir ma messagerie
          </a>
        )}
      </div>
      <p className="text-sm text-muted">
        Ce lien ne sera plus affiché. Il ne fonctionne que pour un compte à cette adresse.
      </p>
    </div>
  );
}

/** Invitations d'un dossier, réservées à son propriétaire. */
export function FolderSharing({ folder }: { folder: FolderDetail }) {
  const client = useQueryClient();
  const action = useFolderAction();
  const confirm = useConfirm();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [last, setLast] = useState<{ created: CreatedInvitation; email: string }>();
  const invite = useMutation({
    mutationFn: (address: string) =>
      api<CreatedInvitation>(`/folders/${folder.id}/invitations`, {
        method: 'POST',
        body: { email: address },
      }),
    onSuccess: async (created, address) => {
      setLast({ created, email: address });
      setEmail('');
      client.setQueryData(['folder', String(folder.id)], created.folder);
      await client.invalidateQueries({ queryKey: ['folders'] });
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = invitationSchema.safeParse({ email });
    if (!result.success) return setError(result.error.issues[0]?.message);
    setError(undefined);
    setLast(undefined);
    invite.mutate(result.data.email);
  };
  const remove = async (id: number, address: string, member: boolean) => {
    const confirmed = await confirm({
      title: member ? 'Retirer l’accès ?' : 'Annuler l’invitation ?',
      message: member
        ? `${address} ne verra plus ce dossier.`
        : `Le lien envoyé à ${address} ne fonctionnera plus.`,
      confirmLabel: 'Retirer',
    });
    if (!confirmed) return;
    setLast(undefined);
    action.mutate({
      path: `/${folder.id}/invitations/${id}`,
      method: 'DELETE',
      success: 'Accès retiré.',
    });
  };
  const fieldError = error ?? (invite.error instanceof ApiError && invite.error.fields.email);

  return (
    <section aria-label="Partage" className="card space-y-4 p-5">
      <div>
        <h2 className="text-xl font-bold">Partager ce dossier</h2>
        <p className="text-sm text-muted">
          La personne invitée voit uniquement les formations de ce dossier, sans pouvoir le
          modifier.
        </p>
      </div>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Adresse e-mail à inviter" error={fieldError || undefined}>
          {(p) => (
            <input
              {...p}
              className="input"
              type="email"
              autoComplete="off"
              placeholder="prenom.nom@exemple.mg"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </Field>
        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={!email.trim() || invite.isPending}
        >
          <Send className="size-4" aria-hidden />
          {invite.isPending ? 'Envoi…' : 'Inviter'}
        </button>
      </form>
      {invite.isError && !fieldError && <Alert>{invite.error.message}</Alert>}
      {last && <InvitationLink {...last} />}
      {action.isError && <Alert>{action.error.message}</Alert>}
      {folder.invitations.length > 0 && (
        <ul aria-label="Personnes invitées" className="divide-y divide-line">
          {folder.invitations.map((invitation) => (
            <li key={invitation.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {invitation.memberName ?? invitation.email}
                </p>
                {invitation.memberName && (
                  <p className="truncate text-sm text-muted">{invitation.email}</p>
                )}
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${statusColors[invitation.status]}`}
                  >
                    {statusLabels[invitation.status]}
                  </span>
                  {invitation.status === 'PENDING' && (
                    <span className="text-xs text-muted">
                      jusqu’au {formatDate(invitation.expiresAt)}
                    </span>
                  )}
                  {invitation.status !== 'ACCEPTED' && (
                    <button
                      type="button"
                      className="text-sm font-semibold text-brand-700 underline"
                      disabled={invite.isPending}
                      onClick={() => invite.mutate(invitation.email)}
                    >
                      Nouveau lien
                    </button>
                  )}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Retirer ${invitation.email}`}
                onClick={() =>
                  void remove(invitation.id, invitation.email, invitation.status === 'ACCEPTED')
                }
              >
                <UserMinus className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
