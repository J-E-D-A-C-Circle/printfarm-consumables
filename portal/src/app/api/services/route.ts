import { NextRequest, NextResponse } from "next/server";
import {
  getServicesState,
  startService,
  stopService,
  restartService,
  type ServiceId,
} from "@/lib/process-manager";

export const dynamic = "force-dynamic";

export async function GET() {
  const state = await getServicesState();
  return NextResponse.json(state);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const target = body?.target as "all" | ServiceId;
    const action = body?.action as "start" | "stop" | "restart";
    const mode = body?.mode === "start" ? "start" : "dev";

    const targets: ServiceId[] =
      target === "all" ? ["consumable", "hardware", "helpdesk", "production"] : [target];

    for (const t of targets) {
      if (t !== "consumable" && t !== "hardware" && t !== "helpdesk" && t !== "production") {
        return NextResponse.json({ error: `Invalid target: ${t}` }, { status: 400 });
      }
    }

    const errors: string[] = [];
    await Promise.all(
      targets.map(async (id) => {
        try {
          if (action === "start") await startService(id, mode);
          else if (action === "stop") await stopService(id);
          else if (action === "restart") await restartService(id, mode);
          else throw new Error(`Invalid action: ${action}`);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : String(err));
        }
      })
    );

    const state = await getServicesState();
    return NextResponse.json(
      { ...state, errors: errors.length ? errors : undefined },
      { status: errors.length && targets.length === 1 ? 400 : 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to execute service action" },
      { status: 500 }
    );
  }
}
