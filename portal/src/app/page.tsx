'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Image from 'next/image';
import {
  Package,
  Monitor,
  Headphones,
  CreditCard,
  ArrowRight,
  Clock,
  RefreshCw,
  Play,
  Square,
  RotateCw,
  Loader2,
} from 'lucide-react';

type ServiceId = 'consumable' | 'hardware' | 'helpdesk' | 'production';
type ProcessStatus = 'stopped' | 'starting' | 'running' | 'stopping' | 'error';

interface ProcessInfo {
  status: ProcessStatus;
  pid: number | null;
  managed: boolean;
  mode: 'dev' | 'start';
  lastError: string | null;
}

interface ServiceStatus {
  consumable: boolean | null;
  hardware: boolean | null;
  helpdesk: boolean | null;
  production: boolean | null;
  localControlAvailable?: boolean;
  processes?: {
    consumable: ProcessInfo;
    hardware: ProcessInfo;
    helpdesk: ProcessInfo;
    production: ProcessInfo;
  };
}

export default function CentralPortal() {
  const [status, setStatus] = useState<ServiceStatus>({
    consumable: null,
    hardware: null,
    helpdesk: null,
    production: null,
  });
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [host, setHost] = useState('localhost');

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((prev) => (prev === msg ? null : prev)), 3500);
  };

  const fetchStatus = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setStatus({
          consumable: data.consumable,
          hardware: data.hardware,
          helpdesk: data.helpdesk,
          production: data.production,
          localControlAvailable: data.localControlAvailable,
          processes: data.processes,
        });
        setIsRefreshing(false);
        return;
      }
    } catch {
      // Browser direct fallback
    }

    const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const checkClient = async (url: string) => {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 2000);
        await fetch(url, { mode: 'no-cors', signal: ctrl.signal });
        clearTimeout(tid);
        return true;
      } catch {
        return false;
      }
    };

    const [consumableOnline, hardwareOnline, helpdeskOnline, productionOnline] = await Promise.all([
      checkClient(`http://${currentHost}:4001`),
      checkClient(`http://${currentHost}:4002`),
      checkClient(`http://${currentHost}:4003`),
      checkClient(`http://${currentHost}:4005`),
    ]);

    setStatus({
      consumable: consumableOnline,
      hardware: hardwareOnline,
      helpdesk: helpdeskOnline,
      production: productionOnline,
    });
    setIsRefreshing(false);
  }, []);

  const controlService = async (
    target: 'all' | ServiceId,
    action: 'start' | 'stop' | 'restart'
  ) => {
    const key = `${target}:${action}`;
    setBusyKey(key);
    try {
      const res = await fetch('/api/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, action, mode: 'dev' }),
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback(data.error || data.errors?.[0] || 'Action failed');
      } else if (data.errors?.length) {
        showFeedback(data.errors[0]);
      } else {
        const label =
          target === 'all'
            ? 'all systems'
            : target === 'consumable'
              ? 'Consumables'
              : target === 'hardware'
                ? 'Hardware Assets'
                : target === 'helpdesk'
                  ? 'IT Helpdesk'
                  : 'License Card Production';
        showFeedback(
          `${action === 'start' ? 'Starting' : action === 'stop' ? 'Stopped' : 'Restarting'} ${label}`
        );
      }
      await fetchStatus();
      if (action === 'start' || action === 'restart') {
        setTimeout(fetchStatus, 2500);
        setTimeout(fetchStatus, 5500);
      }
    } catch {
      showFeedback('Could not reach service controller.');
    } finally {
      setBusyKey(null);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hostname) {
      setHost(window.location.hostname);
    }
    fetchStatus();
    const interval = setInterval(fetchStatus, 6000);

    const updateClock = () => {
      setCurrentTime(
        new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Africa/Accra',
        })
      );
    };
    updateClock();
    const clockInterval = setInterval(updateClock, 15000);

    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
    };
  }, [fetchStatus]);

  const modules = useMemo(
    () => [
      {
        id: 'consumable' as ServiceId,
        code: 'CMS',
        title: 'Consumables Management',
        description: 'Printing supplies, requisitions, stock issuance, and returns.',
        url: `http://${host}:4001`,
        iconStyle: 'bg-[#004D2C] text-[#EAB308]',
        ringHover: 'hover:border-emerald-500/60 hover:shadow-emerald-950/10',
        btnStyle: 'bg-[#004D2C] hover:bg-[#006B3F] text-white',
        icon: Package,
      },
      {
        id: 'hardware' as ServiceId,
        code: 'HAMS',
        title: 'Hardware Asset Management',
        description: 'IT hardware inventory, assignments, and station distribution.',
        url: `http://${host}:4002`,
        iconStyle: 'bg-slate-900 text-[#EAB308]',
        ringHover: 'hover:border-cyan-600/60 hover:shadow-slate-900/10',
        btnStyle: 'bg-slate-900 hover:bg-slate-800 text-white',
        icon: Monitor,
      },
      {
        id: 'helpdesk' as ServiceId,
        code: 'ITSM',
        title: 'IT Helpdesk & Ticketing',
        description: 'IT staff workbench for incident triage, SLA tracking, and station support.',
        url: `http://${host}:4003`,
        iconStyle: 'bg-teal-900 text-[#EAB308]',
        ringHover: 'hover:border-teal-600/60 hover:shadow-teal-950/10',
        btnStyle: 'bg-teal-900 hover:bg-teal-800 text-white',
        icon: Headphones,
      },
      {
        id: 'production' as ServiceId,
        code: 'LCP',
        title: 'License Card Production',
        description: 'Station card batches, confirmed prints, yields, and dispatch pickups.',
        url: `http://${host}:4005`,
        iconStyle: 'bg-emerald-950 text-[#EAB308]',
        ringHover: 'hover:border-emerald-600/60 hover:shadow-emerald-950/10',
        btnStyle: 'bg-emerald-900 hover:bg-emerald-800 text-white',
        icon: CreditCard,
      },
    ],
    [host]
  );

  const onlineCount = [status.consumable, status.hardware, status.helpdesk, status.production].filter(Boolean).length;

  return (
    <div className="min-h-[100dvh] lg:h-screen lg:overflow-hidden bg-[#f4f6f5] text-slate-900 flex flex-col relative">
      <div className="fixed inset-0 surface-grid pointer-events-none z-0" />

      {/* TOP BAR + COMPACT HERO */}
      <div className="relative z-10 hero-mesh text-white border-b-[3px] border-[#EAB308] shrink-0">
        <div className="absolute inset-0 hero-grid pointer-events-none" />

        <header className="relative max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-1 rounded-xl bg-white shadow-sm ring-2 ring-[#EAB308]/40 shrink-0">
              <Image
                src="/logo.png"
                alt="DVLA Logo"
                width={100}
                height={40}
                className="h-7 sm:h-9 w-auto object-contain"
                priority
              />
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-white block truncate">
                DVLA IT Cluster
              </span>
              <span className="text-[10px] text-emerald-100/75 uppercase tracking-wider hidden sm:block">
                Driver &amp; Vehicle Licensing Authority
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[11px] sm:text-xs font-semibold text-emerald-50">
              <span
                className={`w-2 h-2 rounded-full ${onlineCount === 4
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : onlineCount > 0
                    ? 'bg-amber-400'
                    : 'bg-slate-400'
                  }`}
              />
              {onlineCount}/4 Online
            </span>

            {currentTime && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-white">
                <Clock className="w-3.5 h-3.5 text-[#EAB308]" />
                {currentTime} GMT
              </span>
            )}

            <button
              onClick={fetchStatus}
              disabled={isRefreshing}
              aria-label="Refresh status"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#EAB308]' : ''}`} />
            </button>
          </div>
        </header>

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-6 sm:pt-4 sm:pb-7 text-center">
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            IT Operations <span className="text-[#EAB308]">Portal</span>
          </h1>
          <p className="text-emerald-100/80 text-xs sm:text-sm mt-1.5 max-w-md mx-auto">
            Select a platform below to continue.
          </p>
        </div>
      </div>

      {/* CENTERED WORKSPACE CARDS */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 w-full flex-1 flex flex-col justify-center">
        {status.localControlAvailable && (
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 mb-5">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => controlService('all', 'start')}
                disabled={busyKey !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#004D2C] hover:bg-[#006B3F] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {busyKey === 'all:start' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                Start All
              </button>
              <button
                onClick={() => controlService('all', 'restart')}
                disabled={busyKey !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                {busyKey === 'all:restart' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
                Restart All
              </button>
              <button
                onClick={() => controlService('all', 'stop')}
                disabled={busyKey !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-50 text-red-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                {busyKey === 'all:stop' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />}
                Stop All
              </button>
            </div>

            {feedback && (
              <span className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-medium">
                {feedback}
              </span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {modules.map((mod) => {
            const IconComponent = mod.icon;
            const isOnline = status[mod.id] === true;
            const proc = status.processes?.[mod.id];
            const isStarting = proc?.status === 'starting';

            return (
              <article
                key={mod.id}
                className={`group relative rounded-3xl bg-white border border-slate-200/90 ${mod.ringHover} shadow-sm hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 overflow-hidden flex flex-col justify-between`}
              >
                <div className="p-5 sm:p-7 flex flex-col flex-1 justify-between gap-6">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-5">
                      <div
                        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${mod.iconStyle} flex items-center justify-center shadow-md group-hover:scale-105 transition-transform duration-300`}
                      >
                        <IconComponent className="w-6 h-6 sm:w-7 sm:h-7" />
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${isOnline
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : isStarting
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${isOnline
                            ? 'bg-emerald-500'
                            : isStarting
                              ? 'bg-amber-500 animate-pulse'
                              : 'bg-slate-400'
                            }`}
                        />
                        {isOnline ? 'Online' : isStarting ? 'Starting' : 'Offline'}
                      </span>
                    </div>

                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                      {mod.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                      {mod.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <a
                      href={mod.url}
                      className={`inline-flex items-center justify-between flex-1 py-3 sm:py-3.5 px-4 sm:px-5 rounded-2xl font-bold text-sm ${mod.btnStyle} shadow-md transition-all duration-200 group/btn`}
                    >
                      <span>Open {mod.code}</span>
                      <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                    </a>

                    {status.localControlAvailable && (
                      !isOnline ? (
                        <button
                          onClick={() => controlService(mod.id, 'start')}
                          disabled={busyKey !== null || isStarting}
                          aria-label={`Start ${mod.code}`}
                          className="p-3 sm:p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {busyKey === `${mod.id}:start` || isStarting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Play className="w-4 h-4" />
                          )}
                        </button>
                      ) : (
                        <button
                          onClick={() => controlService(mod.id, 'stop')}
                          disabled={busyKey !== null || proc?.managed === false}
                          aria-label={`Stop ${mod.code}`}
                          className="p-3 sm:p-3.5 rounded-2xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {busyKey === `${mod.id}:stop` ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {/* SLIM FOOTER */}
      <footer className="relative z-10 w-full bg-white/90 border-t border-slate-200 py-3 shrink-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-slate-500 text-center sm:text-left">
          <span className="font-semibold text-slate-700">
            &copy; {new Date().getFullYear()} DVLA Ghana
          </span>
          <span>support@dvla.gov.gh</span>
        </div>
      </footer>
    </div>
  );
}
