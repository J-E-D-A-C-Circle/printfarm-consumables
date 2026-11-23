"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CheckCircle2, LogIn } from "lucide-react";

export default function LogoutPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4">
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-8 max-w-md w-full text-center space-y-4">
        <div className="h-12 w-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900">Signed out successfully</h1>
        <p className="text-xs text-slate-500">
          Your DVLA Hardware Asset Management session has been securely closed.
        </p>
        <Link href="/login" className="block pt-2">
          <Button className="w-full bg-dvla-green hover:bg-dvla-green-light text-white gap-2 text-xs h-9">
            <LogIn className="h-4 w-4" /> Sign in again
          </Button>
        </Link>
      </div>
    </div>
  );
}
