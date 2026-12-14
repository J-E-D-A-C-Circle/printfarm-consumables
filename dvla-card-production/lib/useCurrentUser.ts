"use client";

import { useEffect, useState } from "react";
import type { SessionUser, UserRole } from "./auth";

const ROLE_WEIGHT: Record<UserRole, number> = {
  Administrator: 5,
  "Production Supervisor": 4,
  "Production Officer": 3,
  "Dispatch Officer": 2,
  Viewer: 1,
};

export function useCurrentUser() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.user) setUser(d.user);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const weight = user ? ROLE_WEIGHT[user.role] || 0 : 0;

  return {
    user,
    loaded,
    role: user?.role || null,
    isViewer: user?.role === "Viewer",
    isDispatchOnly: user?.role === "Dispatch Officer",
    canRecordPickup: weight >= 2,      // Dispatch Officer+
    canCreateOrImport: weight >= 3,    // Production Officer+
    canEditFullRecord: weight >= 3,    // Production Officer+
    canDeleteRecord: weight >= 4,      // Production Supervisor+
    canManageCms: weight >= 4,         // Production Supervisor+
    canViewUsers: weight >= 4,         // Production Supervisor+
    canManageUsers: weight >= 5,       // Administrator only
    canViewAudit: weight >= 4,         // Production Supervisor+
  };
}
