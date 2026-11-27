import { createBrowserRouter } from 'react-router';
import { Layout, RootLayout, RouteError } from './components/Layout';
import { RequireRole } from './components/RequireRole';
import { Spinner } from './components/ui';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { CatalogPage } from './pages/CatalogPage';
import { CertificatePage } from './pages/CertificatePage';
import { CoursePage } from './pages/CoursePage';
import { HomePage } from './pages/HomePage';
import { MyLearningPage } from './pages/MyLearningPage';
import { NotFoundPage } from './pages/NotFoundPage';

// Chargés à la demande : la plupart des visiteurs ne les ouvrent jamais.
const lazy = {
  learn: async () => ({ Component: (await import('./pages/LearnPage')).LearnPage }),
  studio: async () => ({ Component: (await import('./pages/studio/StudioPage')).StudioPage }),
  course: async () => ({
    Component: (await import('./pages/studio/StudioCoursePage')).StudioCoursePage,
  }),
  lesson: async () => ({
    Component: (await import('./pages/studio/StudioLessonPage')).StudioLessonPage,
  }),
  admin: async () => ({ Component: (await import('./pages/AdminPage')).AdminPage }),
  payments: async () => ({
    Component: (await import('./pages/AdminPaymentsPage')).AdminPaymentsPage,
  }),
  classroom: async () => ({
    Component: (await import('./pages/ClassroomPage')).ClassroomPage,
  }),
  folders: async () => ({ Component: (await import('./pages/FoldersPage')).FoldersPage }),
  folder: async () => ({ Component: (await import('./pages/FolderPage')).FolderPage }),
  invitation: async () => ({
    Component: (await import('./pages/InvitationPage')).InvitationPage,
  }),
  learners: async () => ({
    Component: (await import('./pages/studio/LearnersPage')).LearnersPage,
  }),
  hours: async () => ({
    Component: (await import('./pages/studio/TimesheetPage')).TimesheetPage,
  }),
};

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <Spinner />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'formations', element: <CatalogPage /> },
          { path: 'formations/:slug', element: <CoursePage /> },
          { path: 'connexion', element: <LoginPage /> },
          { path: 'inscription', element: <RegisterPage /> },
          { path: 'certificats/:code', element: <CertificatePage /> },
          // Lisible sans compte : on y apprend avec quelle adresse se connecter.
          { path: 'invitations/:token', lazy: lazy.invitation },
          {
            element: <RequireRole />,
            children: [
              { path: 'mes-formations', element: <MyLearningPage /> },
              { path: 'favoris', lazy: lazy.folders },
              { path: 'favoris/:folderId', lazy: lazy.folder },
            ],
          },
          {
            element: <RequireRole roles={['INSTRUCTOR', 'ADMIN']} />,
            children: [
              { path: 'studio', lazy: lazy.studio },
              { path: 'studio/heures', lazy: lazy.hours },
              { path: 'studio/apprenants', lazy: lazy.learners },
              { path: 'studio/:courseId', lazy: lazy.course },
              { path: 'studio/:courseId/lecons/:lessonId', lazy: lazy.lesson },
              { path: 'studio/:courseId/modules/:moduleId/lecon', lazy: lazy.lesson },
            ],
          },
          {
            element: <RequireRole roles={['ADMIN']} />,
            children: [
              { path: 'admin/utilisateurs', lazy: lazy.admin },
              { path: 'admin/paiements', lazy: lazy.payments },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      // Le lecteur de leçons a sa propre mise en page, sans en-tête ni pied du site.
      {
        element: <RequireRole />,
        children: [
          { path: 'apprendre/:slug', lazy: lazy.learn },
          { path: 'visio/:enrollmentId', lazy: lazy.classroom },
          { path: 'apprendre/:slug/:lessonId', lazy: lazy.learn },
        ],
      },
    ],
  },
]);
