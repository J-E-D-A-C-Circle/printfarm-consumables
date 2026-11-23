import { NextResponse } from "next/server";
import { getServicesState } from "@/lib/process-manager";

export const dynamic = "force-dynamic";

export async function GET() {
  const checkService = async (urls: string[]) => {
    for (const url of urls) {
      const start = Date.now();
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
        clearTimeout(timeout);
        const latency = Date.now() - start;
        if (res.ok || res.status < 500) {
          return { online: true, latency: Math.max(1, latency) };
        }
      } catch {
        // try next fallback url
      }
    }
    return { online: false, latency: 0 };
  };

  const [consumable, hardware, helpdesk, processState] = await Promise.all([
    checkService(["http://dvla_app:3000", "http://127.0.0.1:4001", "http://localhost:4001"]),
    checkService(["http://dvla-hardware-app:3000", "http://127.0.0.1:4002", "http://localhost:4002"]),
    checkService(["http://dvla-helpdesk-app:3000", "http://127.0.0.1:4003", "http://localhost:4003"]),
    getServicesState(),
  ]);

  return NextResponse.json({
    consumable: consumable.online,
    hardware: hardware.online,
    helpdesk: helpdesk.online,
    details: {
      consumable,
      hardware,
      helpdesk,
    },
    localControlAvailable: processState.localControlAvailable,
    processes: processState.services,
    timestamp: new Date().toISOString(),
  });
}
