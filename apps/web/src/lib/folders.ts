import type { FolderDetail, FolderList } from '@formeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/Toast';
import { api } from './api';
import { useMe } from './hooks';

export function useFolders() {
  const me = useMe();
  return useQuery({
    queryKey: ['folders'],
    queryFn: () => api<FolderList>('/folders'),
    enabled: !!me.data,
    refetchOnWindowFocus: true,
  });
}

/** Modification qui renvoie le dossier à jour. */
export function useFolderAction() {
  const client = useQueryClient();
  const notify = useToast();
  return useMutation({
    mutationFn: ({
      path,
      method,
      body,
    }: {
      path: string;
      method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      body?: unknown;
      /** Message affiché quand l'action a réussi. */
      success?: string;
    }) => api<FolderDetail | undefined>(`/folders${path}`, { method, body }),
    onSuccess: async (folder, { success }) => {
      if (folder) client.setQueryData(['folder', String(folder.id)], folder);
      if (success) notify(success);
      await client.invalidateQueries({ queryKey: ['folders'] });
    },
  });
}
