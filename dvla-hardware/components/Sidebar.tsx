"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Monitor,
  Boxes,
  Building2,
  ArrowRightLeft,
  FileText,
  ShieldCheck,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  LogOut,
  User,
  X,
  MapPin,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { clearUserRoleCache } from "@/lib/useUserRole";

const navigation = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Unused Stocks", href: "/stocks", icon: Boxes },
  { name: "Hardware Inventory", href: "/inventory", icon: Monitor },
  { name: "Transfers & Trace", href: "/transfers", icon: ArrowRightLeft },
  { name: "Stations Directory", href: "/stations", icon: Building2 },
  { name: "Reports & Analytics", href: "/reports", icon: FileText },
  { name: "CMS & Settings", href: "/cms", icon: SlidersHorizontal },
  { name: "Audit Logs", href: "/audit-logs", icon: ShieldCheck },
];

const STATION_TYPE_TABS = [
  { key: "all", label: "All" },
  { key: "Head Office", label: "HQ" },
  { key: "Regional Office", label: "Reg" },
  { key: "District Station", label: "Dist" },
  { key: "Ultra Station", label: "Ultra" },
];

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface SidebarStation {
  id: number;
  name: string;
  station_type?: string;
  total_units: number;
}

export function Sidebar({
  isOpen = false,
  onClose,
  collapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentStation = searchParams.get("station");

  const [stationsList, setStationsList] = useState<SidebarStation[]>([]);
  const [stationsExpanded, setStationsExpanded] = useState<boolean>(true);
  const [stationFilter, setStationFilter] = useState("");
  const [stationTypeTab, setStationTypeTab] = useState("all");
  const [userName, setUserName] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [brandTitle, setBrandTitle] = useState("DVLA HARDWARE");
  const [brandSubtitle, setBrandSubtitle] = useState("IT ASSET INVENTORY");

  useEffect(() => {
    let active = true;
    async function loadSidebarData() {
      try {
        const [stRes, meRes, cmsRes] = await Promise.all([
          fetch("/api/stations", { cache: "no-store" }),
          fetch("/api/auth/me", { cache: "no-store" }),
          fetch("/api/cms", { cache: "no-store" }),
        ]);
        if (active && stRes.ok) {
          const d = await stRes.json();
          setStationsList(d.data || []);
        }
        if (active && meRes.ok) {
          const me = await meRes.json();
          setUserName(me?.user?.name || null);
          setUserRole(me?.user?.role || null);
        }
        if (active && cmsRes.ok) {
          const cms = await cmsRes.json();
          if (cms?.settings?.app_title) setBrandTitle(cms.settings.app_title);
          if (cms?.settings?.app_subtitle) setBrandSubtitle(cms.settings.app_subtitle);
        }
      } catch (err) {
        console.error("Failed to load sidebar data:", err);
      }
    }
    loadSidebarData();
    return () => {
      active = false;
    };
  }, [pathname]);

  const filteredStations = useMemo(() => {
    const q = stationFilter.trim().toLowerCase();
    return stationsList.filter((s) => {
      const matchType = stationTypeTab === "all" || s.station_type === stationTypeTab;
      if (!matchType) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q);
    });
  }, [stationsList, stationFilter, stationTypeTab]);

  const totalAllUnits = useMemo(
    () => stationsList.reduce((sum, s) => sum + Number(s.total_units || 0), 0),
    [stationsList]
  );

  const handleSignOut = async () => {
    if (onClose) onClose();
    clearUserRoleCache();
    try {
      await fetch("/api/auth/me", { method: "POST" });
    } catch {
      // ignore
    }
    router.push("/logout");
    router.refresh();
  };

  const visibleNavigation = useMemo(() => {
    return navigation.filter((item) => {
      if (item.href === "/cms") return userRole === "Administrator";
      if (item.href === "/audit-logs") return userRole === "Administrator" || userRole === "Supervisor";
      return true;
    });
  }, [userRole]);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
        />
      )}

      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-full flex-col bg-dvla-green text-white transition-all duration-300 ease-in-out lg:static lg:translate-x-0 shrink-0",
          collapsed ? "w-64 lg:w-[72px]" : "w-64",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Logo Area */}
        <div
          className={cn(
            "flex h-16 items-center border-b border-white/10 bg-dvla-green-light shadow-xs shrink-0",
            collapsed ? "justify-between px-4 lg:justify-center lg:px-2" : "justify-between px-4"
          )}
        >
          <div className={cn("flex items-center gap-2.5 min-w-0", collapsed && "lg:hidden")}>
            <div className="h-9 w-9 rounded-md bg-white p-1 flex items-center justify-center shadow-xs shrink-0 border border-white/20">
              <img src="/oop.png" alt="DVLA Logo" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight text-white tracking-wide truncate">
                {brandTitle}
              </div>
              <div className="text-[10px] text-dvla-gold leading-tight truncate">
                {brandSubtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="hidden lg:flex h-8 w-8 rounded-md items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4 text-dvla-gold" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="lg:hidden p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        <div
          className={cn(
            "flex-1 overflow-y-auto overflow-x-hidden flex flex-col",
            collapsed ? "p-4 lg:p-2.5 space-y-5 lg:space-y-2" : "p-3.5 space-y-4"
          )}
        >
          {/* Main Nav */}
          <nav className="space-y-1 shrink-0">
            {visibleNavigation.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  title={collapsed ? item.name : undefined}
                  onClick={() => onClose && onClose()}
                  className={cn(
                    isActive
                      ? "bg-dvla-green-light text-white font-medium shadow-xs ring-1 ring-dvla-gold/40"
                      : "text-white/80 hover:bg-white/10 hover:text-white",
                    "group flex items-center text-sm font-normal rounded-lg transition-all",
                    collapsed ? "px-3 py-2.5 lg:justify-center lg:px-0" : "px-3 py-2"
                  )}
                >
                  <item.icon
                    className={cn(
                      isActive ? "text-dvla-gold" : "text-white/60 group-hover:text-white",
                      "h-[18px] w-[18px] shrink-0 transition-colors",
                      collapsed ? "mr-3 lg:mr-0" : "mr-3"
                    )}
                  />
                  <span className={cn("truncate", collapsed && "lg:hidden")}>{item.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Redesigned Stations Panel in Sidebar */}
          <div
            className={cn(
              "flex-1 flex flex-col overflow-hidden min-h-0 rounded-xl bg-black/15 border border-white/10 p-2",
              collapsed && "lg:hidden"
            )}
          >
            <button
              type="button"
              onClick={() => setStationsExpanded(!stationsExpanded)}
              className="w-full flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-dvla-gold uppercase tracking-wider hover:bg-white/5 rounded-lg transition-colors shrink-0"
            >
              <span className="flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" />
                Stations
                <span className="text-[10px] font-mono bg-white/10 text-white px-1.5 py-0.2 rounded-full">
                  {stationsList.length}
                </span>
              </span>
              {stationsExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-dvla-gold/80" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-dvla-gold/80" />
              )}
            </button>

            {stationsExpanded && (
              <div className="flex-1 flex flex-col overflow-hidden min-h-0 mt-2 space-y-2">
                {/* Search Input with Clear */}
                <div className="relative shrink-0">
                  <Search className="h-3.5 w-3.5 text-white/50 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={stationFilter}
                    onChange={(e) => setStationFilter(e.target.value)}
                    placeholder="Filter stations..."
                    className="w-full h-7.5 pl-8 pr-6 text-xs rounded-lg bg-white/10 border border-white/10 text-white placeholder:text-white/45 focus:outline-none focus:border-dvla-gold/60 focus:bg-white/15 transition-colors"
                  />
                  {stationFilter && (
                    <button
                      type="button"
                      onClick={() => setStationFilter("")}
                      className="absolute right-2 top-2 text-white/50 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Compact Type Filter Chips */}
                <div className="grid grid-cols-5 gap-1 shrink-0">
                  {STATION_TYPE_TABS.map((tab) => {
                    const active = stationTypeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStationTypeTab(tab.key)}
                        className={cn(
                          "py-1 rounded-md text-[10px] font-medium transition-all text-center",
                          active
                            ? "bg-dvla-gold text-slate-900 font-semibold shadow-xs"
                            : "bg-white/5 text-white/65 hover:bg-white/10 hover:text-white"
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Scrollable Station Items */}
                <div className="space-y-0.5 flex-1 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20">
                  <Link
                    href="/inventory"
                    onClick={() => onClose && onClose()}
                    className={cn(
                      pathname === "/inventory" && !currentStation
                        ? "bg-white/15 text-white font-medium border-l-2 border-dvla-gold"
                        : "text-white/75 hover:bg-white/10 hover:text-white border-l-2 border-transparent",
                      "group flex items-center justify-between px-2.5 py-1.5 text-xs rounded-r-lg transition-all"
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-dvla-gold" />
                      <span>All Stations</span>
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-dvla-gold">
                      {totalAllUnits}
                    </span>
                  </Link>

                  {filteredStations.length === 0 ? (
                    <div className="py-5 text-center text-[11px] text-white/45">
                      No matching stations
                    </div>
                  ) : (
                    filteredStations.map((st) => {
                      const isStActive = currentStation === st.name;
                      return (
                        <Link
                          key={st.id}
                          href={`/inventory?station=${encodeURIComponent(st.name)}`}
                          onClick={() => onClose && onClose()}
                          className={cn(
                            isStActive
                              ? "bg-white/15 text-white font-medium border-l-2 border-dvla-gold shadow-xs"
                              : "text-white/75 hover:bg-white/10 hover:text-white border-l-2 border-transparent",
                            "group flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-r-lg transition-all"
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <MapPin
                              className={cn(
                                isStActive ? "text-dvla-gold" : "text-white/35 group-hover:text-dvla-gold/80",
                                "h-3 w-3 shrink-0 transition-colors"
                              )}
                            />
                            <span className="truncate">{st.name}</span>
                          </span>
                          <span
                            className={cn(
                              "text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 transition-colors",
                              isStActive
                                ? "bg-dvla-gold text-slate-900 font-semibold"
                                : "bg-white/10 text-white/75 group-hover:bg-white/15"
                            )}
                          >
                            {st.total_units}
                          </span>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Nav: User Info & Sign Out */}
          <div className="mt-auto space-y-1.5 pt-2.5 border-t border-white/10 shrink-0">
            {userName && (
              <div
                className={cn(
                  "px-3 py-2 rounded-lg bg-white/5 border border-white/10 flex items-center gap-2.5",
                  collapsed && "lg:hidden"
                )}
              >
                <User className="h-4 w-4 text-dvla-gold shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-white truncate">{userName}</div>
                  <div className="text-[10px] text-white/60 truncate">{userRole}</div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              title={collapsed ? "Sign out" : undefined}
              className={cn(
                "w-full flex items-center px-3 py-2 text-sm font-normal rounded-lg text-red-200 hover:bg-red-500/20 hover:text-white transition-all group",
                collapsed && "lg:justify-center lg:px-0"
              )}
            >
              <LogOut
                className={cn(
                  "h-4 w-4 shrink-0 text-red-300 group-hover:text-white",
                  collapsed ? "mr-3 lg:mr-0" : "mr-3"
                )}
              />
              <span className={cn(collapsed && "lg:hidden")}>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
