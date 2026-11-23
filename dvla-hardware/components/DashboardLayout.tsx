"use client";

import { Sidebar } from "./Sidebar";
import { TopHeader } from "./TopHeader";
import { Suspense, useState, useEffect } from "react";
import { Megaphone } from "lucide-react";

const COLLAPSE_KEY = "dvla_sidebar_collapsed";

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [banner, setBanner] = useState<{ text: string; type: string } | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(COLLAPSE_KEY) === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    fetch("/api/cms", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (
          active &&
          d?.settings?.announcement_enabled === "true" &&
          d?.settings?.announcement_text?.trim()
        ) {
          setBanner({
            text: d.settings.announcement_text.trim(),
            type: d.settings.announcement_type || "info",
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const bannerClasses =
    banner?.type === "warning"
      ? "bg-amber-50 border-amber-200 text-amber-800"
      : banner?.type === "success"
      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
      : "bg-blue-50 border-blue-200 text-blue-800";

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Suspense fallback={<div className="h-full w-64 bg-dvla-green" />}>
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleCollapse}
        />
      </Suspense>
      <div className="flex flex-1 flex-col overflow-hidden w-full min-w-0">
        <TopHeader onMobileToggle={() => setSidebarOpen(!sidebarOpen)} />
        {banner && (
          <div className={`px-4 sm:px-6 py-2 border-b text-xs flex items-center gap-2 ${bannerClasses}`}>
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            <span className="font-medium">{banner.text}</span>
          </div>
        )}
        <main className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
