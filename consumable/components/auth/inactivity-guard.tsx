"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { Clock, LogOut, ShieldAlert } from "lucide-react";

const DEFAULT_IDLE_MINUTES = Number(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES || 15);
const IDLE_TIMEOUT_MS = Math.max(1, DEFAULT_IDLE_MINUTES) * 60 * 1000;
const WARNING_DURATION_MS = Math.min(60 * 1000, Math.floor(IDLE_TIMEOUT_MS / 2));

const ACTIVITY_KEY = "dvla_consumables_last_activity";
const LOGOUT_KEY = "dvla_consumables_idle_logout";

export function InactivityGuard() {
  const pathname = usePathname();
  const [showWarning, setShowWarning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(WARNING_DURATION_MS / 1000));
  const [signingOut, setSigningOut] = useState(false);

  const lastActivityRef = useRef<number>(Date.now());
  const loggingOutRef = useRef<boolean>(false);
  const lastWriteRef = useRef<number>(0);

  const isAuthPage = pathname === "/login" || pathname?.startsWith("/login/");

  const performSignOut = useCallback(async (broadcast = true) => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setSigningOut(true);

    try {
      if (broadcast && typeof window !== "undefined") {
        localStorage.setItem(LOGOUT_KEY, String(Date.now()));
      }
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    } catch {
      // Proceed to login redirect even if request fails
    } finally {
      window.location.href = "/login?reason=inactivity";
    }
  }, []);

  const resetActivity = useCallback(() => {
    if (loggingOutRef.current) return;
    const now = Date.now();
    lastActivityRef.current = now;
    setShowWarning(false);

    if (now - lastWriteRef.current > 1000) {
      lastWriteRef.current = now;
      try {
        localStorage.setItem(ACTIVITY_KEY, String(now));
      } catch {
        // Ignore storage quota / private mode errors
      }
    }
  }, []);

  useEffect(() => {
    if (isAuthPage) return;

    loggingOutRef.current = false;
    setSigningOut(false);
    setShowWarning(false);
    lastActivityRef.current = Date.now();

    try {
      localStorage.setItem(ACTIVITY_KEY, String(lastActivityRef.current));
    } catch {}

    const events: Array<keyof WindowEventMap> = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
      "pointerdown",
      "wheel",
    ];

    const onActivity = () => {
      // Only auto-reset if the warning modal is not currently shown;
      // once the warning is shown, require explicit "Stay Signed In" click.
      if (Date.now() - lastActivityRef.current < IDLE_TIMEOUT_MS - WARNING_DURATION_MS) {
        resetActivity();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVITY_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (!Number.isNaN(ts) && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
          setShowWarning(false);
        }
      } else if (e.key === LOGOUT_KEY && e.newValue) {
        performSignOut(false);
      }
    };

    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));
    window.addEventListener("storage", onStorage);

    const interval = window.setInterval(() => {
      if (loggingOutRef.current) return;
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = IDLE_TIMEOUT_MS - elapsed;

      if (remaining <= 0) {
        performSignOut(true);
      } else if (remaining <= WARNING_DURATION_MS) {
        setShowWarning(true);
        setSecondsLeft(Math.max(1, Math.ceil(remaining / 1000)));
      } else {
        setShowWarning(false);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
      window.removeEventListener("storage", onStorage);
      window.clearInterval(interval);
    };
  }, [isAuthPage, resetActivity, performSignOut]);

  if (isAuthPage || !showWarning) return null;

  const progress = Math.max(0, Math.min(100, (secondsLeft / (WARNING_DURATION_MS / 1000)) * 100));

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-slate-100">
          <div
            className="h-full bg-amber-500 transition-all duration-1000 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Session Expiring Due to Inactivity
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                For your security, you will be automatically signed out in{" "}
                <span className="font-bold text-amber-700 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {secondsLeft}s
                </span>
                .
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={signingOut}
              onClick={() => performSignOut(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              Sign Out Now
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={resetActivity}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              Stay Signed In
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
