"use client";

import { useActionState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { login, type LoginState } from "@/app/actions/auth";
import { ShieldAlert, Loader2 } from "lucide-react";

function LoginFormInner() {
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const [state, formAction, pending] = useActionState<LoginState, FormData>(login, {});

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#002716] via-[#004D2C] to-[#006B3F] p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border-t-4 border-[#EAB308] p-7 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <Image src="/oop.png" alt="DVLA Logo" width={64} height={64} className="h-14 w-auto object-contain mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">DVLA IT Helpdesk</h1>
          <p className="text-xs text-slate-500 mt-1">Sign in to log or manage IT support tickets</p>
        </div>

        {reason === "inactivity" && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>You were automatically signed out due to inactivity.</span>
          </div>
        )}

        {state?.error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {state.error}
          </div>
        )}

        <form action={formAction} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              name="email"
              type="email"
              required
              placeholder="admin@dvla.gov.gh"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
            <input
              name="password"
              type="password"
              required
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#004D2C]"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="w-full py-3 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            Sign In
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100 text-[11px] text-slate-400 text-center">
          Default Admin: <span className="font-mono text-slate-600">admin@dvla.gov.gh</span> /{" "}
          <span className="font-mono text-slate-600">Admin@2026</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#004D2C]" />}>
      <LoginFormInner />
    </Suspense>
  );
}
