import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn, execFile, type ChildProcess } from "node:child_process";

export type ServiceId = "consumable" | "hardware" | "helpdesk" | "production";
export type ServiceStatus = "stopped" | "starting" | "running" | "stopping" | "error";

interface ServiceConfig {
  id: ServiceId;
  name: string;
  directory: string;
  port: number;
  env: Record<string, string>;
}

interface ManagedService {
  config: ServiceConfig;
  status: ServiceStatus;
  mode: "dev" | "start";
  pid: number | null;
  managed: boolean;
  lastError: string | null;
  proc: ChildProcess | null;
}

const SERVICES: ServiceConfig[] = [
  {
    id: "consumable",
    name: "DVLA Consumables Management",
    directory: "consumable",
    port: 4001,
    env: {
      NEXT_PUBLIC_APP_URL: "http://localhost:4001",
    },
  },
  {
    id: "hardware",
    name: "DVLA Hardware Asset Management",
    directory: "dvla-hardware",
    port: 4002,
    env: {
      APP_PORT: "4002",
      DB_DRIVER: "sqlite",
      NEXT_PUBLIC_APP_URL: "http://localhost:4002",
    },
  },
  {
    id: "helpdesk",
    name: "DVLA IT Helpdesk & Ticketing",
    directory: "dvla-helpdesk",
    port: 4003,
    env: {
      APP_PORT: "4003",
      DB_DRIVER: "sqlite",
      NEXT_PUBLIC_APP_URL: "http://localhost:4003",
    },
  },
  {
    id: "production",
    name: "DVLA License Card Production",
    directory: "dvla-card-production",
    port: 4005,
    env: {
      APP_PORT: "4005",
      DB_DRIVER: "sqlite",
      NEXT_PUBLIC_APP_URL: "http://localhost:4005",
    },
  },
];

function getWorkspaceRoot(): string {
  // portal/ sits directly inside the workspace root
  const cwd = process.cwd();
  const parent = path.resolve(cwd, "..");
  if (fs.existsSync(path.join(parent, "consumable")) || fs.existsSync(path.join(parent, "dvla-hardware"))) {
    return parent;
  }
  return cwd;
}

export function isLocalControlAvailable(): boolean {
  const root = getWorkspaceRoot();
  return (
    fs.existsSync(path.join(root, "consumable", "node_modules", "next", "dist", "bin", "next")) ||
    fs.existsSync(path.join(root, "dvla-hardware", "node_modules", "next", "dist", "bin", "next"))
  );
}

declare global {
  // eslint-disable-next-line no-var
  var __dvlaItClusterServices: Map<ServiceId, ManagedService> | undefined;
}

function getRegistry(): Map<ServiceId, ManagedService> {
  if (!globalThis.__dvlaItClusterServices) {
    const map = new Map<ServiceId, ManagedService>();
    for (const cfg of SERVICES) {
      map.set(cfg.id, {
        config: cfg,
        status: "stopped",
        mode: "dev",
        pid: null,
        managed: false,
        lastError: null,
        proc: null,
      });
    }
    globalThis.__dvlaItClusterServices = map;
  }
  return globalThis.__dvlaItClusterServices;
}

export function checkPortOpen(port: number, host = "127.0.0.1", timeoutMs = 600): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (open: boolean) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

function killProcessTree(pid: number | null): Promise<void> {
  return new Promise((resolve) => {
    if (!pid) return resolve();
    if (process.platform === "win32") {
      execFile("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true }, () => resolve());
    } else {
      try {
        process.kill(pid, "SIGTERM");
      } catch {}
      setTimeout(() => {
        try {
          process.kill(pid, "SIGKILL");
        } catch {}
        resolve();
      }, 1000);
    }
  });
}

export async function getServicesState() {
  const reg = getRegistry();
  const result: Record<
    ServiceId,
    { status: ServiceStatus; pid: number | null; managed: boolean; mode: "dev" | "start"; lastError: string | null }
  > = {} as never;

  for (const [id, svc] of reg.entries()) {
    const open = await checkPortOpen(svc.config.port);
    if (svc.status === "starting" && open) {
      svc.status = "running";
    } else if (svc.status === "stopped" && open) {
      svc.status = "running";
      svc.managed = false;
    } else if (svc.status === "running" && !svc.managed && !open) {
      svc.status = "stopped";
    }
    result[id] = {
      status: svc.status,
      pid: svc.pid,
      managed: svc.managed,
      mode: svc.mode,
      lastError: svc.lastError,
    };
  }

  return {
    localControlAvailable: isLocalControlAvailable(),
    services: result,
  };
}

export async function startService(id: ServiceId, mode: "dev" | "start" = "dev") {
  const reg = getRegistry();
  const svc = reg.get(id);
  if (!svc) throw new Error(`Unknown service: ${id}`);

  if (svc.status === "running" || svc.status === "starting") {
    return;
  }

  const alreadyOpen = await checkPortOpen(svc.config.port);
  if (alreadyOpen) {
    svc.status = "running";
    svc.managed = false;
    svc.lastError = null;
    return;
  }

  const root = getWorkspaceRoot();
  const projectDir = path.join(root, svc.config.directory);
  const nextBin = path.join(projectDir, "node_modules", "next", "dist", "bin", "next");

  if (!fs.existsSync(nextBin)) {
    svc.status = "error";
    svc.lastError = `Next.js binary not found in ${svc.config.directory}/node_modules.`;
    throw new Error(svc.lastError);
  }

  svc.mode = mode;
  svc.status = "starting";
  svc.lastError = null;
  svc.managed = true;

  const child = spawn(
    process.execPath,
    [nextBin, mode, "-p", String(svc.config.port), "-H", "0.0.0.0"],
    {
      cwd: projectDir,
      env: {
        ...process.env,
        ...svc.config.env,
        PORT: String(svc.config.port),
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    }
  );

  svc.proc = child;
  svc.pid = child.pid ?? null;

  child.stdout?.on("data", (chunk) => {
    const text = chunk.toString("utf8");
    if (svc.status === "starting" && /Ready in|started server|Local:/i.test(text)) {
      svc.status = "running";
    }
  });

  child.on("error", (err) => {
    svc.status = "error";
    svc.lastError = err.message;
    svc.proc = null;
    svc.pid = null;
    svc.managed = false;
  });

  child.on("exit", (code, signal) => {
    const wasStopping = svc.status === "stopping";
    svc.proc = null;
    svc.pid = null;
    svc.managed = false;
    if (wasStopping || code === 0 || signal === "SIGTERM") {
      svc.status = "stopped";
    } else {
      svc.status = "error";
      svc.lastError = `Exited with code ${code ?? signal}`;
    }
  });
}

export async function stopService(id: ServiceId) {
  const reg = getRegistry();
  const svc = reg.get(id);
  if (!svc) throw new Error(`Unknown service: ${id}`);

  if (svc.status === "stopped") return;

  if (!svc.managed && !svc.proc) {
    throw new Error(`Port ${svc.config.port} is running externally (e.g. Docker or another terminal). Stop it there or use stop-${id}.bat.`);
  }

  const pid = svc.pid;
  svc.status = "stopping";
  await killProcessTree(pid);

  for (let i = 0; i < 20; i++) {
    const open = await checkPortOpen(svc.config.port, "127.0.0.1", 200);
    if (!open) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  svc.proc = null;
  svc.pid = null;
  svc.managed = false;
  svc.status = "stopped";
}

export async function restartService(id: ServiceId, mode: "dev" | "start" = "dev") {
  const reg = getRegistry();
  const svc = reg.get(id);
  if (!svc) throw new Error(`Unknown service: ${id}`);
  if (svc.status !== "stopped" && svc.managed) {
    await stopService(id);
  }
  await startService(id, mode);
}
