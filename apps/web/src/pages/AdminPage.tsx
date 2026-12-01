import { ROLE_LABELS, ROLES, type AdminUser, type Role } from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { ProfileButton } from '../components/Profile';
import { useToast } from '../components/Toast';
import { ScrollRow } from '../components/ScrollRow';
import { SearchSelect } from '../components/SearchSelect';
import { Alert, Avatar, ErrorState, PageBanner, SegmentedTabs, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, plural } from '../lib/format';
import { useMe, useTitle } from '../lib/hooks';

const simplify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function AdminPage() {
  useTitle('Utilisateurs');
  const me = useMe();
  const client = useQueryClient();
  const notify = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Role | 'ALL'>('ALL');
  const query = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api<{ items: AdminUser[] }>('/admin/users')).items,
  });
  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: number; role: Role; name: string }) =>
      api<{ items: AdminUser[] }>(`/admin/users/${id}/role`, { method: 'PATCH', body: { role } }),
    onSuccess: ({ items }, { name, role }) => {
      client.setQueryData(['admin-users'], items);
      notify(`${name} a maintenant le rôle «\u00a0${ROLE_LABELS[role]}\u00a0».`);
    },
  });

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const words = simplify(search.trim());
  const users = query.data.filter(
    (user) =>
      (filter === 'ALL' || user.role === filter) &&
      simplify(`${user.name} ${user.email}`).includes(words),
  );

  return (
    <>
      <PageBanner
        title="Utilisateurs"
        subtitle="Attribuez le rôle « Formateur » pour ouvrir le studio à un compte."
      />
      <div className="container-page space-y-5 py-8">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-60 flex-1">
            <span className="sr-only">Rechercher un utilisateur</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-brand-400"
              aria-hidden
            />
            <input
              type="search"
              className="input !pl-11"
              placeholder="Nom ou adresse e-mail"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <SegmentedTabs
            label="Filtrer par rôle"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: 'Tous' },
              ...ROLES.map((role) => ({
                value: role,
                label: role === 'ADMIN' ? 'Admins' : `${ROLE_LABELS[role]}s`,
              })),
            ]}
            className="w-full lg:w-auto"
          />
        </div>
        <p role="status" className="font-bold">
          {plural(users.length, 'compte')}
        </p>
        {setRole.isError && <Alert>{setRole.error.message}</Alert>}
        <ScrollRow className="card overflow-hidden">
          <table className="w-full min-w-3xl text-left">
            <thead className="bg-brand-50 text-sm text-brand-800">
              <tr>
                {['Compte', 'Inscrit le', 'Cours créés', 'Inscriptions', 'Rôle'].map((h) => (
                  <th key={h} scope="col" className="px-5 py-3.5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {users.map((user) => (
                <tr key={user.id} className="transition-colors hover:bg-brand-50/60">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-3">
                      <Avatar name={user.name} src={user.avatarUrl} />
                      <span>
                        <strong className="block">
                          <ProfileButton userId={user.id} name={user.name}>
                            {user.name}
                          </ProfileButton>
                          {user.id === me.data?.id && <span className="chip ml-2 !py-0">Vous</span>}
                        </strong>
                        <span className="text-sm text-muted">{user.email}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-5 py-3">{formatDate(user.createdAt)}</td>
                  <td className="px-5 py-3">{user.courseCount}</td>
                  <td className="px-5 py-3">{user.enrollmentCount}</td>
                  <td className="px-5 py-3">
                    <SearchSelect
                      className="!w-48"
                      aria-label={`Rôle de ${user.name}`}
                      value={user.role}
                      disabled={user.id === me.data?.id || setRole.isPending}
                      options={ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
                      onChange={(role) =>
                        setRole.mutate({ id: user.id, name: user.name, role: role as Role })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRow>
      </div>
    </>
  );
}
