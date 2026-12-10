import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { getHomePathForRole, useAuth } from "../context/AuthContext";
import { ErrorPage } from "../pages/ErrorPage";
import type { Role } from "../types/ticket";
import { PortalLayout } from "./PortalLayout";

interface ProtectedRouteProps {
  allowedRole?: Role;
  children: ReactNode;
}

export function ProtectedRoute({ allowedRole, children }: ProtectedRouteProps) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRole && user.role !== allowedRole) {
    return (
      <PortalLayout>
        <ErrorPage
          status={403}
          message={`Your account role (${user.role === "admin" ? "Admin" : "User"}) does not have permission to access this page.`}
          embedded
        />
      </PortalLayout>
    );
  }

  return <>{children}</>;
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  if (user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  return <>{children}</>;
}

export function RoleRootRedirect() {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}
