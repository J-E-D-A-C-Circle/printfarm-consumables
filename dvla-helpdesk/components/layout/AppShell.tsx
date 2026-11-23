"use client";

import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Ticket,
  BarChart3,
  Users,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Plus,
  ExternalLink,
  QrCode,
  LifeBuoy,
  SlidersHorizontal,
} from "lucide-react";

export interface CurrentUser {
  id: number;
  email: string;
  name: string;
  role: string;
  stationName: string | null;
}

export function AppShell({
  children,
  onNewTicket,
  title,
  subtitle,
}: {
  children: ReactNode;
  onNewTicket?: () => void;
  title: string;
  subtitle?: string;
}) {
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .catch(() => {});
  }, []);

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, show: true },
    { href: "/tickets", label: "Ticket Board", icon: Ticket, show: true },
    { href: "/reports", label: "Reports & SLA", icon: BarChart3, show: true },
    { href: "/qr-poster", label: "Station QR Poster", icon: QrCode, show: true },
    {
      href: "/audit-logs",
      label: "Audit Logs",
      icon: ShieldCheck,
      show: user?.role === "Administrator" || user?.role === "IT Supervisor",
    },
    {
      href: "/cms",
      label: "Helpdesk CMS",
      icon: SlidersHorizontal,
      show: user?.role === "Administrator",
    },
    {
      href: "/users",
      label: "Users",
      icon: Users,
      show: user?.role === "Administrator",
    },
  ].filter((i) => i.show);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const portalHref =
    typeof window !== "undefined"
      ? `${window.location.protocol}//${window.location.hostname}`
      : "http://localhost";

  const employeeDeskHref =
    typeof window !== "undefined"
      ? `${window.location.protocol}//${window.location.hostname}:4004`
      : "http://localhost:4004";

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#00361E] text-white">
      <div className="p-4 border-b border-white/10 flex items-center gap-3">
        <div className="p-1 rounded-xl bg-white shrink-0">
          <Image src="/oop.png" alt="DVLA" width={36} height={36} className="h-8 w-auto object-contain" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-sm leading-tight truncate">DVLA IT Helpdesk</div>
          <div className="text-[10px] text-emerald-200/75 uppercase tracking-wider">ITSM Portal</div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? "bg-[#006B3F] text-white shadow-sm ring-1 ring-[#EAB308]/40"
                  : "text-emerald-100/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? "text-[#EAB308]" : ""}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2">
        <a
          href={employeeDeskHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#EAB308]/15 hover:bg-[#EAB308]/25 text-xs font-semibold text-[#fde047] transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <LifeBuoy className="w-3.5 h-3.5" /> Employee Desk (:4004)
          </span>
          <ExternalLink className="w-3 h-3" />
        </a>

        <a
          href={portalHref}
          className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-emerald-100 transition-colors"
        >
          <span>IT Cluster Portal</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#EAB308]" />
        </a>

        {user && (
          <div className="px-3 py-2 rounded-xl bg-black/20">
            <div className="text-xs font-semibold text-white truncate">{user.name}</div>
            <div className="text-[10px] text-[#EAB308] font-medium">{user.role}</div>
          </div>
        )}

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-200 hover:bg-red-500/20 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[80vw] h-full shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
            </div>
          </div>

          {onNewTicket && user?.role !== "Viewer" && (
            <button
              onClick={onNewTicket}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Ticket</span>
            </button>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
