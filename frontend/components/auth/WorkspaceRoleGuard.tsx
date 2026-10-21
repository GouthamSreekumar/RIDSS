"use client";

import { useQuery } from "@tanstack/react-query";
import { ForbiddenAccessCard } from "@/components/auth/ForbiddenAccessCard";
import { fetchMe } from "@/features/auth/api/authApi";
import { getRouteForRole } from "@/features/auth/schemas/loginSchema";

interface WorkspaceRoleGuardProps {
  allowedRoles: string[];
  workspaceName: string;
  requiredClearance: string;
  children: React.ReactNode;
}

export function WorkspaceRoleGuard({
  allowedRoles,
  workspaceName,
  requiredClearance,
  children,
}: WorkspaceRoleGuardProps) {
  const { data: user, isLoading } = useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
    staleTime: 5 * 60 * 1000,
  });

  // While loading or before user session resolves, render children so SSR/shell doesn't flash
  if (isLoading || !user) {
    return <>{children}</>;
  }

  // System Administrator always has omni-access clearance
  const isAdmin =
    user.role === "Administrator" ||
    user.role?.toLowerCase() === "administrator" ||
    user.role?.toLowerCase() === "admin";

  const normalizedUserRole = user.role.toLowerCase().replace(/[\s_]+/g, "_");
  const isAllowed =
    isAdmin ||
    allowedRoles.some(
      (role) =>
        role.toLowerCase().replace(/[\s_]+/g, "_") === normalizedUserRole ||
        user.role.toLowerCase() === role.toLowerCase()
    );

  if (!isAllowed) {
    return (
      <div className="py-12 flex justify-center">
        <ForbiddenAccessCard
          moduleName={workspaceName}
          requiredPermission={requiredClearance}
          userRole={user.role}
          returnUrl={getRouteForRole(user.role)}
        />
      </div>
    );
  }

  return <>{children}</>;
}
