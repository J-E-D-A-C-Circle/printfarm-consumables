"use client";

import React, { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { Lock, Mail, CreditCard } from "lucide-react";

export default function LoginPage() {
  const [state, formAction, isPending] = useActionState(loginAction, null);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#00331D] via-[#004D2C] to-[#006B3F] p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-white/20 overflow-hidden">
        <div className="px-8 pt-8 pb-6 text-center border-b border-slate-100">
          <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-slate-50 border border-slate-200 p-2 flex items-center justify-center shadow-xs">
            <img src="/oop.png" alt="DVLA Logo" className="w-full h-full object-contain" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#004D2C] text-[11px] font-bold mb-2">
            <CreditCard className="w-3.5 h-3.5" />
            DVLA IT CLUSTER · LCP
          </div>
          <h1 className="text-xl font-bold text-slate-900">License Card Production</h1>
          <p className="text-xs text-slate-500 mt-1">
            Sign in to manage station card batches, yields, and dispatch pickups
          </p>
        </div>

        <form action={formAction} className="p-8 space-y-4">
          {state?.error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {state.error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Official Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                name="email"
                type="email"
                required
                defaultValue="admin@dvla.gov.gh"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-[#004D2C] focus:ring-2 focus:ring-[#004D2C]/20 outline-none"
                placeholder="admin@dvla.gov.gh"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                name="password"
                type="password"
                required
                className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-[#004D2C] focus:ring-2 focus:ring-[#004D2C]/20 outline-none"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full py-3 bg-[#004D2C] hover:bg-[#006B3F] text-white text-sm font-semibold rounded-xl shadow-sm transition-colors disabled:opacity-60"
          >
            {isPending ? "Signing in..." : "Sign In"}
          </button>

          <div className="pt-2 text-center text-[11px] text-slate-400">
            Default Admin: <span className="font-mono text-slate-600">admin@dvla.gov.gh</span> /{" "}
            <span className="font-mono text-slate-600">admin123</span>
          </div>
        </form>
      </div>
    </div>
  );
}
