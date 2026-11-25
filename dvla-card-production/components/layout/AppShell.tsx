"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CreditCard,
  Building2,
  BarChart3,
  Users,
  ShieldCheck,
  SlidersHorizontal,
  LogOut,
  Menu,
  X,
  ArrowLeft,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, minRole: 1 },
  { href: "/records", label: "Production Records", icon: CreditCard, minRole: 1 },
  { href: "/stations", label: "Station Sheets", icon: Building2, minRole: 1 },
  { href: "/reports", label: "Dynamic Reports", icon: BarChart3, minRole: 1 },
  { href: "/cms", label: "CMS & Stations", icon: SlidersHorizontal, minRole: 4 },
  { href: "/users", label: "Users & Roles", icon: Users, minRole: 4 },
  { href: "/audit-logs", label: "Audit Trail", icon: ShieldCheck, minRole: 4 },
];

const ROLE_WEIGHT: Record<string, number> = {
  Administrator: 5,
  "Production Supervisor": 4,
  "Production Officer": 3,
  "Dispatch Officer": 2,
  Viewer: 1,
};

export function AppShell({
  children,
  title,
  subtitle,
  actions,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .catch(() => {});
  }, []);

  const weight = user ? ROLE_WEIGHT[user.role] || 1 : 1;
  const visibleNav = NAV_ITEMS.filter((item) => weight >= item.minRole);

  const portalHref =
    typeof window !== "undefined"
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : "http://localhost:4000";

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#004D2C] text-white">
      <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
          <img src="/oop.png" alt="DVLA" className="w-full h-full object-contain" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold tracking-tight leading-tight truncate">
            License Card Production
          </div>
          <div className="text-[11px] text-emerald-200/90 font-medium">
            DVLA IT Cluster · LCP
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? "bg-white text-[#004D2C] shadow-sm font-semibold"
                  : "text-emerald-100 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2">
        <a
          href={portalHref}
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-emerald-100 hover:bg-white/10 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to IT Cluster Portal</span>
        </a>

        {user && (
          <div className="px-3.5 py-2.5 rounded-xl bg-black/20">
            <div className="text-xs font-semibold truncate">{user.name}</div>
            <div className="text-[11px] text-emerald-200/80 truncate">{user.role}</div>
          </div>
        )}

        <Link
          href="/logout"
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-amber-200 hover:bg-white/10 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-64 h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(!drawerOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Toggle menu"
            >
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && (
                <p className="text-xs text-slate-500 truncate">{subtitle}</p>
              )}
            </div>
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
