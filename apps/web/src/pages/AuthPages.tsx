import { loginSchema, registerSchema } from '@formeo/shared';
import {
  Award,
  Eye,
  EyeOff,
  ListChecks,
  Lock,
  Mail,
  User,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type HTMLInputAutoCompleteAttribute } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { CircuitBackground } from '../components/CircuitBackground';
import { LogoMark } from '../components/Logo';
import { Alert, Field } from '../components/ui';
import { ApiError } from '../lib/api';
import { homePath, safeRedirect } from '../lib/format';
import { useMe, useSession, useTitle } from '../lib/hooks';

interface FieldSpec {
  name: 'name' | 'email' | 'password';
  label: string;
  type: string;
  icon: LucideIcon;
  autoComplete: HTMLInputAutoCompleteAttribute;
  hint?: string;
}

const email: FieldSpec = {
  name: 'email',
  label: 'Adresse e-mail',
  type: 'email',
  icon: Mail,
  autoComplete: 'email',
};

/** Indication sur la longueur du mot de passe pendant la saisie. */
function Strength({ password }: { password: string }) {
  const level = password.length === 0 ? 0 : password.length < 8 ? 1 : password.length < 12 ? 2 : 3;
  const labels = ['8 caractères minimum.', 'Encore trop court.', 'Correct.', 'Robuste !'];
  const colors = ['', 'bg-red-500', 'bg-amber-500', 'bg-emerald-500'];
  return (
    <div className="mt-2" aria-live="polite">
      <div aria-hidden className="flex gap-1.5">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${n <= level ? colors[level] : 'bg-brand-100'}`}
          />
        ))}
      </div>
      <p className="mt-1 text-sm text-muted">{labels[level]}</p>
    </div>
  );
}

const benefits = [
  { icon: Zap, text: 'Accès immédiat à toutes les formations' },
  { icon: ListChecks, text: 'Quiz corrigés et progression enregistrée' },
  { icon: Award, text: 'Certificat vérifiable à la clé' },
];

const demoAccounts = [
  ['Apprenant', 'apprenant@formeo.local'],
  ['Formateur', 'formateur@formeo.local'],
  ['Admin', 'admin@formeo.local'],
] as const;

function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const isLogin = mode === 'login';
  const title = isLogin ? 'Se connecter' : 'Créer un compte';
  useTitle(title);
  const me = useMe();
  const session = useSession();
  const [params] = useSearchParams();
  // Une invitation indique l'adresse à utiliser.
  const [values, setValues] = useState({
    name: '',
    email: params.get('email') ?? '',
    password: '',
  });
  /** Venu d'une invitation : seul un compte à l'adresse invitée l'ouvrira. */
  const invited =
    !!params.get('email') && (params.get('redirect') ?? '').startsWith('/invitations/');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reveal, setReveal] = useState(false);
  const mutation = isLogin ? session.login : session.register;

  if (me.data) {
    const redirect = safeRedirect(params.get('redirect'), homePath(me.data.role));
    return <Navigate to={redirect} replace />;
  }

  const fields: FieldSpec[] = isLogin
    ? [
        email,
        {
          name: 'password',
          label: 'Mot de passe',
          type: 'password',
          icon: Lock,
          autoComplete: 'current-password',
        },
      ]
    : [
        {
          name: 'name',
          label: 'Nom complet',
          type: 'text',
          icon: User,
          autoComplete: 'name',
          hint: 'Il figurera sur vos certificats.',
        },
        email,
        {
          name: 'password',
          label: 'Mot de passe',
          type: 'password',
          icon: Lock,
          autoComplete: 'new-password',
        },
      ];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = (isLogin ? loginSchema : registerSchema).safeParse(values);
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message])));
      return;
    }
    setErrors({});
    if (isLogin) session.login.mutate(values);
    else session.register.mutate(values);
  };

  const serverFields = mutation.error instanceof ApiError ? mutation.error.fields : {};
  const other = `${isLogin ? '/inscription' : '/connexion'}${params.size ? `?${params}` : ''}`;

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="card mx-auto grid max-w-5xl animate-fade-up overflow-hidden !rounded-3xl shadow-lift lg:grid-cols-2">
        <aside className="relative hidden flex-col justify-center gap-8 overflow-hidden bg-night p-12 text-white lg:flex">
          <CircuitBackground />
          <span className="relative mx-auto flex size-48 animate-float items-center justify-center rounded-full bg-white shadow-2xl">
            <LogoMark className="size-40" animated live />
          </span>
          <p className="relative text-center text-3xl leading-tight font-extrabold">
            {isLogin ? 'Heureux de vous revoir !' : 'Commencez à apprendre aujourd’hui'}
          </p>
          <ul className="relative mx-auto space-y-3 *:animate-fade-up">
            {benefits.map(({ icon: Icon, text }, i) => (
              <li
                key={text}
                className="flex items-center gap-3"
                style={{ animationDelay: `${600 + i * 120}ms` }}
              >
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/10">
                  <Icon className="size-5 text-glow" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </aside>

        <div className="p-7 sm:p-12">
          <LogoMark className="mx-auto mb-3 size-20 lg:hidden" animated />
          <h1 className="text-3xl font-extrabold">{title}</h1>
          <p className="mt-1 mb-7 text-muted">
            {isLogin ? 'Reprenez là où vous vous étiez arrêté.' : 'L’inscription prend une minute.'}
          </p>
          <form onSubmit={submit} noValidate className="space-y-4">
            {fields.map(({ icon: Icon, ...field }) => (
              <div key={field.name}>
                <Field
                  label={field.label}
                  hint={
                    invited && field.name === 'email'
                      ? 'Adresse invitée : le dossier partagé ne s’ouvre qu’avec elle.'
                      : field.hint
                  }
                  error={errors[field.name] ?? serverFields[field.name]}
                >
                  {(props) => (
                    <div className="relative">
                      <Icon
                        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-brand-400"
                        aria-hidden
                      />
                      <input
                        {...props}
                        className={`input !pl-11 ${field.type === 'password' ? '!pr-12' : ''}`}
                        type={field.type === 'password' && reveal ? 'text' : field.type}
                        autoComplete={field.autoComplete}
                        readOnly={invited && field.name === 'email'}
                        value={values[field.name]}
                        onChange={(e) => setValues({ ...values, [field.name]: e.target.value })}
                      />
                      {field.type === 'password' && (
                        <button
                          type="button"
                          className="icon-btn absolute top-1/2 right-1.5 -translate-y-1/2"
                          aria-label={
                            reveal ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                          }
                          aria-pressed={reveal}
                          onClick={() => setReveal(!reveal)}
                        >
                          {reveal ? (
                            <EyeOff className="size-5" aria-hidden />
                          ) : (
                            <Eye className="size-5" aria-hidden />
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </Field>
                {!isLogin && field.name === 'password' && <Strength password={values.password} />}
              </div>
            ))}
            {mutation.isError && <Alert>{mutation.error.message}</Alert>}
            <button
              type="submit"
              className="btn btn-primary btn-lg w-full"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? 'Patientez…' : title}
            </button>
          </form>
          <p className="mt-6 text-center">
            {isLogin ? 'Pas encore de compte ? ' : 'Déjà un compte ? '}
            <Link to={other} className="font-bold text-brand-600 hover:underline">
              {isLogin ? 'S’inscrire' : 'Se connecter'}
            </Link>
          </p>
          {import.meta.env.DEV && isLogin && (
            <div className="mt-6 rounded-2xl border border-dashed border-brand-300 bg-brand-50 p-4 text-center">
              <p className="text-sm text-muted">Démonstration : connexion en un clic</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                {demoAccounts.map(([label, address]) => (
                  <button
                    key={address}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={session.login.isPending}
                    onClick={() => session.login.mutate({ email: address, password: 'formeo123' })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const LoginPage = () => <AuthForm key="login" mode="login" />;
export const RegisterPage = () => <AuthForm key="register" mode="register" />;
