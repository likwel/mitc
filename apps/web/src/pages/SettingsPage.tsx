import { passwordChangeSchema, profileSchema, ROLE_LABELS, type User } from '@formeo/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useToast } from '../components/Toast';
import { Alert, Avatar, Field, PageBanner, Spinner } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { prepareAvatar } from '../lib/avatar';
import { useMe, useTitle } from '../lib/hooks';

/** Le nom et la photo paraissent partout : tout est relu après un changement. */
function useAccount() {
  const client = useQueryClient();
  return (user: User) => {
    client.setQueryData(['me'], user);
    void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'me' });
  };
}

type Errors = Record<string, string>;
const issues = (result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) => {
  const errors: Errors = {};
  for (const issue of result.error?.issues ?? []) errors[issue.path.join('.')] ??= issue.message;
  return errors;
};
const serverFields = (error: Error | null): Errors =>
  error instanceof ApiError ? (error.fields ?? {}) : {};

function Photo({ user }: { user: User }) {
  const apply = useAccount();
  const notify = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: async (file: File | null) =>
      file
        ? api<{ user: User }>('/me/avatar', {
            method: 'PUT',
            body: { image: await prepareAvatar(file) },
          })
        : api<{ user: User }>('/me/avatar', { method: 'DELETE' }),
    onSuccess: ({ user }) => {
      apply(user);
      notify(user.avatarUrl ? 'Photo enregistrée.' : 'Photo retirée.');
    },
    onError: (error) => setProblem(error.message),
  });
  const send = (file: File | null) => {
    setProblem(undefined);
    save.mutate(file);
  };

  return (
    <section aria-labelledby="photo" className="card space-y-4 p-5 sm:p-6">
      <h2 id="photo" className="text-xl font-bold">
        Photo de profil
      </h2>
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={user.name} src={user.avatarUrl} className="size-24 text-3xl shadow-card" />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-primary"
            disabled={save.isPending}
            onClick={() => input.current?.click()}
          >
            <Camera className="size-5" aria-hidden />
            {save.isPending ? 'Envoi…' : user.avatarUrl ? 'Changer la photo' : 'Ajouter une photo'}
          </button>
          {user.avatarUrl && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={save.isPending}
              onClick={() => send(null)}
            >
              <Trash2 className="size-4" aria-hidden /> Retirer
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choisir une photo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // La même photo peut être choisie de nouveau.
              event.target.value = '';
              if (file) send(file);
            }}
          />
        </div>
      </div>
      <p className="text-sm text-muted">
        La photo est recadrée au centre et réduite sur votre appareil. Elle est visible avec votre
        nom.
      </p>
      {problem && <Alert>{problem}</Alert>}
    </section>
  );
}

function Information({ user }: { user: User }) {
  const apply = useAccount();
  const notify = useToast();
  const [values, setValues] = useState({
    name: user.name,
    headline: user.headline,
    email: user.email,
    currentPassword: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const save = useMutation({
    mutationFn: (body: typeof values) =>
      api<{ user: User }>('/me/profile', { method: 'PATCH', body }),
    onSuccess: ({ user }) => {
      apply(user);
      setValues((v) => ({ ...v, email: user.email, currentPassword: '' }));
      notify('Informations enregistrées.');
    },
  });
  const changesEmail = values.email.trim().toLowerCase() !== user.email;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = issues(profileSchema.safeParse(values));
    if (changesEmail && !values.currentPassword) {
      found.currentPassword = 'Saisissez votre mot de passe pour changer d’adresse.';
    }
    setErrors(found);
    if (!Object.keys(found).length) save.mutate(values);
  };
  const shown = { ...serverFields(save.error), ...errors };
  const field = (name: keyof typeof values) => ({
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      setValues({ ...values, [name]: event.target.value }),
  });

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="infos"
      className="card space-y-4 p-5 sm:p-6"
    >
      <h2 id="infos" className="text-xl font-bold">
        Mes informations
      </h2>
      <p className="chip">{ROLE_LABELS[user.role]}</p>
      <Field label="Nom complet" error={shown.name} hint="Il figure sur vos certificats.">
        {(p) => <input {...p} {...field('name')} className="input" autoComplete="name" />}
      </Field>
      <Field
        label="Présentation (facultatif)"
        error={shown.headline}
        hint="Votre métier ou votre spécialité, affichée sur vos formations."
      >
        {(p) => <input {...p} {...field('headline')} className="input" maxLength={160} />}
      </Field>
      <Field label="Adresse e-mail" error={shown.email} hint="Elle sert à vous connecter.">
        {(p) => (
          <input {...p} {...field('email')} className="input" type="email" autoComplete="email" />
        )}
      </Field>
      {changesEmail && (
        <Field label="Mot de passe actuel" error={shown.currentPassword}>
          {(p) => (
            <input
              {...p}
              {...field('currentPassword')}
              className="input"
              type="password"
              autoComplete="current-password"
            />
          )}
        </Field>
      )}
      {save.isError && !Object.keys(serverFields(save.error)).length && (
        <Alert>{save.error.message}</Alert>
      )}
      <button type="submit" className="btn btn-primary" disabled={save.isPending}>
        Enregistrer
      </button>
    </form>
  );
}

function Password() {
  const notify = useToast();
  const empty = { currentPassword: '', newPassword: '', confirmation: '' };
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const save = useMutation({
    mutationFn: ({ currentPassword, newPassword }: typeof empty) =>
      api<void>('/me/password', { method: 'PUT', body: { currentPassword, newPassword } }),
    onSuccess: () => {
      setValues(empty);
      notify('Mot de passe modifié. Les autres appareils sont déconnectés.');
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = issues(passwordChangeSchema.safeParse(values));
    if (values.confirmation !== values.newPassword) {
      found.confirmation = 'Les deux saisies sont différentes.';
    }
    setErrors(found);
    if (!Object.keys(found).length) save.mutate(values);
  };
  const shown = { ...serverFields(save.error), ...errors };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="secret"
      className="card space-y-4 p-5 sm:p-6"
    >
      <h2 id="secret" className="text-xl font-bold">
        Mot de passe
      </h2>
      {(
        [
          ['currentPassword', 'Mot de passe actuel', 'current-password'],
          ['newPassword', 'Nouveau mot de passe', 'new-password'],
          ['confirmation', 'Confirmer le nouveau mot de passe', 'new-password'],
        ] as const
      ).map(([name, label, autoComplete]) => (
        <Field key={name} label={label} error={shown[name]}>
          {(p) => (
            <input
              {...p}
              className="input"
              type="password"
              autoComplete={autoComplete}
              value={values[name]}
              onChange={(event) => setValues({ ...values, [name]: event.target.value })}
            />
          )}
        </Field>
      ))}
      {save.isError && !Object.keys(serverFields(save.error)).length && (
        <Alert>{save.error.message}</Alert>
      )}
      <button type="submit" className="btn btn-primary" disabled={save.isPending}>
        Changer le mot de passe
      </button>
    </form>
  );
}

export function SettingsPage() {
  useTitle('Paramètres');
  const me = useMe();
  if (!me.data) return <Spinner />;
  return (
    <>
      <PageBanner
        title="Paramètres"
        subtitle="Votre photo, vos informations et votre mot de passe."
      />
      <div className="container-page max-w-2xl space-y-6 py-8">
        <Photo user={me.data} />
        <Information key={me.data.id} user={me.data} />
        <Password />
      </div>
    </>
  );
}
