import { useEffect } from 'react';
import {
  Route,
  RouterProvider,
  createBrowserRouter,
  createRoutesFromElements,
  useRouteError,
} from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { Toaster } from '@/components/ui/toast';
import { useAuthStore } from '@/stores/auth';
import ProtectedRoute from '@/routes/ProtectedRoute';
import RoleGuard from '@/routes/RoleGuard';
import AdminOnlyGuard from '@/routes/AdminOnlyGuard';
import AppShell from '@/components/layout/AppShell';
import EntryPage from '@/pages/EntryPage';
import LoginForm from '@/components/entry/LoginForm';
import ForgotPasswordForm from '@/components/entry/ForgotPasswordForm';
import ResetPasswordForm from '@/components/entry/ResetPasswordForm';
import RegisterPage from '@/pages/RegisterPage';
import PricingPage from '@/pages/PricingPage';
import VerifyEmailPage from '@/pages/VerifyEmailPage';
import InviteAcceptPage from '@/pages/InviteAcceptPage';
import BankAccountUndoPage from '@/pages/BankAccountUndoPage';
import EmailTurnOffPage from '@/pages/EmailTurnOffPage';
import DownloadAppPage from '@/pages/DownloadAppPage';
import CoachOverviewPage from '@/pages/CoachOverviewPage';
import ClientsPage from '@/pages/ClientsPage';
import ClientDetailPage from '@/pages/ClientDetailPage';
import InboxPage from '@/pages/InboxPage';
import FormsPage from '@/pages/FormsPage';
import AutomationsPage from '@/pages/AutomationsPage';
import CheckInsPage from '@/pages/CheckInsPage';
import PackagesPage from '@/pages/PackagesPage';
import AdminOverviewPage from '@/pages/AdminOverviewPage';
import AdminPlansPage from '@/pages/AdminPlansPage';
import AdminPlanEditorPage from '@/pages/AdminPlanEditorPage';
import AdminCoachesPage from '@/pages/AdminCoachesPage';
import AdminPromotionsPage from '@/pages/AdminPromotionsPage';
import AdminCoachProfilePage from '@/pages/AdminCoachProfilePage';
import AdminReportsPage from '@/pages/AdminReportsPage';
import FormBuilderPage from '@/pages/FormBuilderPage';
import IngredientsPage from '@/pages/IngredientsPage';
import ExercisesPage from '@/pages/ExercisesPage';
import SessionEditorPage from '@/pages/SessionEditorPage';
import SessionsPage from '@/pages/SessionsPage';
import ClientTrainingPlanEditorPage from '@/pages/ClientTrainingPlanEditorPage';
import TrainingTemplateEditorPage from '@/pages/TrainingTemplateEditorPage';
import TrainingTemplatesPage from '@/pages/TrainingTemplatesPage';
import WorkoutEditorPage from '@/pages/WorkoutEditorPage';
import WorkoutsPage from '@/pages/WorkoutsPage';
import RecipesPage from '@/pages/RecipesPage';
import PlanTemplatesPage from '@/pages/PlanTemplatesPage';
import PlanTemplateEditorPage from '@/pages/PlanTemplateEditorPage';
import ClientPlanEditorPage from '@/pages/ClientPlanEditorPage';
import LapseKeepClientsPage from '@/pages/LapseKeepClientsPage';
import PlanChoicePage from '@/pages/PlanChoicePage';
import PlanChoiceGuard from '@/routes/PlanChoiceGuard';
import PlanPickerPage from '@/pages/PlanPickerPage';
import RegisterPlanPage from '@/pages/RegisterPlanPage';
import BillingReturnPage from '@/pages/BillingReturnPage';
import {
  BILLING_CANCEL_PATH,
  BILLING_PORTAL_RETURN_PATH,
  BILLING_SUCCESS_PATH,
  KEEP_CLIENTS_PATH,
  PLAN_CHOICE_PATH,
  PLAN_PICKER_PATH,
  REGISTER_PLAN_PATH,
} from '@/components/subscription/planLinks';
import ProfilePage from '@/pages/ProfilePage';
import SettingsPage from '@/pages/SettingsPage';
import NotFoundPage from '@/pages/NotFoundPage';
import { ErrorFallback } from '@/ErrorBoundary';

/** Route render errors that escape AppShell's RouteErrorBoundary land here, same fallback as the app root. */
function RootErrorElement() {
  const error = useRouteError();
  return <ErrorFallback error={error instanceof Error ? error : null} />;
}

/*
 * A data router (not <BrowserRouter>) so screens can veto navigation with
 * useBlocker. Created once at module scope: building it inside App's render
 * would reset history state on every re-render.
 */
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<RootErrorElement />}>
      {/*
       * Public routes — MUST stay outside ProtectedRoute. ProtectedRoute
       * redirects an unauthenticated visitor to "/login", an unconfirmed
       * user to "/verify-email", and a client-only user to "/download-app";
       * mounting any of these inside ProtectedRoute re-enters the same
       * guard and infinite-loops instead of rendering.
       *
       * EntryPage is a pathless layout route: it renders the landing page
       * once plus one sign-in dialog, which is open on every child route
       * except "/" and renders whichever form route is active (via
       * useOutlet(), see that component). Do NOT collapse these into a
       * single `path="/:authMode?"` route — an optional param segment
       * swallows every unmatched path ahead of the catch-all NotFound
       * route.
       */}
      <Route element={<EntryPage />}>
        <Route path="/" element={null} />
        <Route path="/login" element={<LoginForm />} />
        <Route path="/forgot-password" element={<ForgotPasswordForm />} />
        <Route path="/auth/reset-password" element={<ResetPasswordForm />} />
      </Route>
      {/* Outside EntryPage on purpose: that layout redirects signed-in visitors, and /pricing is for everyone. */}
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/invite/accept" element={<InviteAcceptPage />} />
      <Route path="/bank-account/undo" element={<BankAccountUndoPage />} />
      <Route path="/email-off" element={<EmailTurnOffPage />} />
      <Route path="/download-app" element={<DownloadAppPage />} />

      <Route element={<ProtectedRoute />}>
       {/* Admin-only accounts get the 403 page everywhere except the libraries and /admin/*. */}
       <Route element={<AdminOnlyGuard />}>
       {/* Outside PlanChoiceGuard on purpose: the sign-up plan step and the Stripe return pages must stay reachable
           while a plan decision is pending, or the guard would bounce the coach before the purchase registers. */}
       <Route element={<RoleGuard allowedRoles={['Trainer', 'Nutritionist']} />}>
        <Route path={REGISTER_PLAN_PATH} element={<RegisterPlanPage />} />
        <Route path={BILLING_SUCCESS_PATH} element={<BillingReturnPage />} />
        <Route path={BILLING_CANCEL_PATH} element={<BillingReturnPage />} />
        <Route path={BILLING_PORTAL_RETURN_PATH} element={<BillingReturnPage />} />
       </Route>
       {/* Keeps a coach with an ended given plan on the picker; the picker route itself is full screen, no AppShell. */}
       <Route element={<PlanChoiceGuard />}>
        <Route element={<RoleGuard allowedRoles={['Trainer', 'Nutritionist']} />}>
          <Route path={PLAN_CHOICE_PATH} element={<PlanChoicePage />} />
        </Route>
        <Route element={<AppShell />}>
          <Route element={<RoleGuard allowedRoles={['Trainer', 'Nutritionist']} />}>
            <Route path="/overview" element={<CoachOverviewPage />} />
          </Route>
          <Route path="/clients" element={<ClientsPage />} />
          <Route path="/clients/:clientId" element={<ClientDetailPage />}>
            <Route path="training" element={null} />
            <Route path="nutrition" element={null} />
            <Route path="photos" element={null} />
            <Route path="payment" element={null} />
            <Route path="automations" element={null} />
            <Route path="forms" element={null} />
          </Route>
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/forms" element={<FormsPage />} />
          <Route path="/automations" element={<AutomationsPage />} />
          <Route path="/check-ins" element={<CheckInsPage />} />
          <Route path="/packages" element={<PackagesPage />} />
          {/* The system libraries: nutritionists, and admin-only accounts (they manage the system items). */}
          <Route element={<RoleGuard allowedRoles={['Nutritionist']} allowAdminOnly />}>
            <Route path="/ingredients" element={<IngredientsPage />} />
            <Route path="/recipes" element={<RecipesPage />} />
          </Route>
          <Route element={<RoleGuard allowedRoles={['Nutritionist']} />}>
            <Route path="/plan-templates" element={<PlanTemplatesPage />} />
          </Route>
          <Route element={<RoleGuard allowedRoles={['Trainer']} />}>
            <Route path="/exercises" element={<ExercisesPage />} />
            <Route path="/workouts" element={<WorkoutsPage />} />
            <Route path="/sessions" element={<SessionsPage />} />
            <Route path="/training-templates" element={<TrainingTemplatesPage />} />
          </Route>
          <Route element={<RoleGuard allowedRoles={['Admin']} />}>
            <Route path="/admin" element={<AdminOverviewPage />} />
            <Route path="/admin/plans" element={<AdminPlansPage />} />
            <Route path="/admin/plans/new" element={<AdminPlanEditorPage />} />
            <Route path="/admin/plans/:planId" element={<AdminPlanEditorPage />} />
            <Route path="/admin/promotion-offers" element={<AdminPromotionsPage />} />
            <Route path="/admin/coach-accounts" element={<AdminCoachesPage />} />
            <Route path="/admin/coach-accounts/:coachId" element={<AdminCoachProfilePage />} />
            <Route path="/admin/business-reports" element={<AdminReportsPage />} />
          </Route>
          <Route element={<RoleGuard allowedRoles={['Trainer', 'Nutritionist']} />}>
            <Route path={KEEP_CLIENTS_PATH} element={<LapseKeepClientsPage />} />
            <Route path={PLAN_PICKER_PATH} element={<PlanPickerPage />} />
          </Route>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        {/* Full-bleed workspace: icon-rail sidebar, no main padding (PageTemplateEditor). */}
        <Route element={<AppShell variant="editor" />}>
          <Route path="/forms/:id" element={<FormBuilderPage />} />
          <Route element={<RoleGuard allowedRoles={['Trainer']} />}>
            <Route path="/workouts/:templateId" element={<WorkoutEditorPage />} />
            <Route path="/sessions/:templateId" element={<SessionEditorPage />} />
            <Route path="/clients/:clientId/training/:planId" element={<ClientTrainingPlanEditorPage />} />
            <Route path="/training-templates/:templateId" element={<TrainingTemplateEditorPage />} />
          </Route>
          <Route element={<RoleGuard allowedRoles={['Nutritionist']} />}>
            <Route path="/plan-templates/:templateId" element={<PlanTemplateEditorPage />} />
            <Route path="/clients/:clientId/nutrition/plans/:planId" element={<ClientPlanEditorPage />} />
          </Route>
        </Route>
       </Route>
       </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Route>,
  ),
);

export default function App() {
  const restoreSession = useAuthStore((s) => s.restoreSession);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  if (!isInitialized) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  );
}
