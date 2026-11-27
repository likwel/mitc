import type { StudioCourse } from '@formeo/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useToast } from '../../components/Toast';
import { api } from '../../lib/api';

export function useStudioCourse(courseId: string) {
  return useQuery({
    queryKey: ['studio', 'course', courseId],
    queryFn: () => api<StudioCourse>(`/studio/courses/${encodeURIComponent(courseId)}`),
  });
}

/** Le contenu a changé : catalogue, fiches et lecteur doivent être rechargés. */
export function invalidateContent(client: QueryClient) {
  return Promise.all(
    [
      ['studio', 'list'],
      ['courses'],
      ['course'],
      ['categories'],
      ['learn'],
      ['lesson'],
      ['enrollments'],
    ].map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}

type Method = 'POST' | 'PATCH' | 'DELETE';

/** Modification qui renvoie la formation à jour. */
export function useCourseAction() {
  const client = useQueryClient();
  const notify = useToast();
  return useMutation({
    mutationFn: ({
      path,
      method,
      body,
    }: {
      path: string;
      method: Method;
      body?: unknown;
      /** Message affiché quand l'action a réussi. */
      success?: string;
    }) => api<StudioCourse>(`/studio${path}`, { method, body }),
    onSuccess: async (course, { success }) => {
      client.setQueryData(['studio', 'course', String(course.id)], course);
      if (success) notify(success);
      await invalidateContent(client);
    },
  });
}
