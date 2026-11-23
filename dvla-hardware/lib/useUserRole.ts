"use client";

import { useEffect, useState } from "react";

export interface ClientUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

let cachedUser: ClientUser | null | undefined = undefined;
let inflight: Promise<ClientUser | null> | null = null;

export function clearUserRoleCache() {
  cachedUser = undefined;
  inflight = null;
}

async function fetchMe(): Promise<ClientUser | null> {
  if (cachedUser !== undefined) return cachedUser;
  if (!inflight) {
    inflight = fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        cachedUser = data?.user ?? null;
        return cachedUser ?? null;
      })
      .catch(() => null)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useUserRole() {
  const [user, setUser] = useState<ClientUser | null>(cachedUser ?? null);
  const [loaded, setLoaded] = useState(cachedUser !== undefined);

  useEffect(() => {
    let active = true;
    fetchMe().then((u) => {
      if (active) {
        setUser(u);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const role = user?.role ?? "";
  const canManage = Boolean(role && role !== "Viewer");
  const canDelete = role === "Administrator" || role === "Supervisor";
  const isAdmin = role === "Administrator";

  return { user, loaded, role, canManage, canDelete, isAdmin };
}

export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
