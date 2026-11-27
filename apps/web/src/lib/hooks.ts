import type { Category, LoginInput, RegisterInput, User } from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from './api';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => (await api<{ user: User | null }>('/auth/me')).user,
    staleTime: 5 * 60_000,
  });
}

/** Connexion, inscription, déconnexion : tout le cache dépend de l'utilisateur. */
export function useSession() {
  const client = useQueryClient();
  const open = (path: '/auth/login' | '/auth/register', body: LoginInput | RegisterInput) =>
    api<{ user: User }>(path, { method: 'POST', body });
  const reset = () => client.resetQueries();

  return {
    login: useMutation({
      mutationFn: (input: LoginInput) => open('/auth/login', input),
      onSuccess: reset,
    }),
    register: useMutation({
      mutationFn: (input: RegisterInput) => open('/auth/register', input),
      onSuccess: reset,
    }),
    logout: useMutation({
      mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
      onSuccess: reset,
    }),
  };
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api<{ items: Category[] }>('/categories')).items,
    staleTime: 5 * 60_000,
  });
}

/** Domaines proposés au public : ceux qui ont au moins une formation publiée. */
export function useDomains() {
  return useCategories().data?.filter((category) => category.courseCount > 0) ?? [];
}

export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} | Formeo` : 'Formeo — Apprenez à votre rythme';
  }, [title]);
}
