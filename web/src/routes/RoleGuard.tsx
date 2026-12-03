import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { useActiveRoles } from '@/hooks/useActiveRoles';
import { defaultLandingPath } from '@/lib/landing';

interface Props {
  allowedRoles: string[];
  /** Also lets an admin-only account (Admin, no coach role) through; an Admin with a coach role still needs an allowed role. */
  allowAdminOnly?: boolean;
}

/** Renders the child routes only when the viewer holds one of the allowed ACTIVE roles; fails closed on error. */
export default function RoleGuard({ allowedRoles, allowAdminOnly = false }: Props) {
  const user = useAuthStore((s) => s.user);
  const { hasRole, isLoading, isError, isAdminOnly, roles } = useActiveRoles();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (isLoading) {
    return null;
  }

  const allowed = (allowAdminOnly && isAdminOnly) || allowedRoles.some(hasRole);
  // A failed roles lookup fails closed to the unguarded /clients; otherwise bounce to the landing of the ACTIVE roles
  // (the coach landing is only returned for a verified coach role, which passes its own guard, so this cannot loop).
  if (isError) {
    return <Navigate to="/clients" replace />;
  }
  if (!allowed) {
    return <Navigate to={defaultLandingPath(roles)} replace />;
  }

  return <Outlet />;
}
