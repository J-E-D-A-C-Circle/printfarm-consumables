"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const INACTIVITY_LIMIT_MS = 15 * 60 * 1000; // 15 minutes

export function InactivityGuard() {
  const pathname = usePathname();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (pathname === "/login" || pathname === "/logout") return;

    const triggerLogout = async () => {
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } catch {
        // ignore
      }
      window.location.href = "/login?reason=timeout";
    };

    const resetTimer = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(triggerLogout, INACTIVITY_LIMIT_MS);
    };

    const events = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [pathname]);

  return null;
}
