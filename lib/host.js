/**
 * Host half: on-demand diagnostics and the reversible cold archive.
 *
 * Ported from dsh-light-guard 0.10.1 (MIT). Routes register through the
 * existing authenticated connection.fetch registry and are disposed with the
 * plugin; no timers, no watchers, no background work.
 */

import path from "node:path";
import * as configStore from "./config-store.js";
import * as scanner from "./scanner.js";
import * as archiver from "./archiver.js";

export const name = "dsh-chat-smooth";
export const ROUTE_PREFIX = "/api/dsh-chat-smooth";

const MAX_BODY_BYTES = 1_000_000;

async function readJsonBody(request) {
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_BODY_BYTES) return { ok: false, status: 413, reason: "body-too-large" };
  if (bytes.byteLength === 0) return { ok: true, body: {} };
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { ok: true, body: JSON.parse(text || "{}") };
  } catch {
    return { ok: false, status: 400, reason: "invalid-json" };
  }
}

export function registerRoutes(connection, getHome, getWorkspaceRegistry = () => undefined, logWarn = () => {}) {
  if (!connection?.fetch || typeof connection.fetch.register !== "function") {
    logWarn("[dsh-chat-smooth] connection.fetch.register 不可用，跳过宿主路由注册。");
    return () => {};
  }
  const disposers = [];
  const reg = (subpath, methods, handler) => {
    const dispose = connection.fetch.register({
      path: `${ROUTE_PREFIX}/${subpath}`,
      methods,
      requestBody: "buffered",
      fetch: async (request) => {
        try {
          const home = getHome();
          if (!home || !path.isAbsolute(home)) {
            return Response.json({ ok: false, reason: "home-unavailable" }, { status: 503 });
          }
          return await handler(request, home);
        } catch (err) {
          return Response.json({ ok: false, reason: "handler-failed", detail: String(err?.message || err) }, { status: 500 });
        }
      }
    });
    if (typeof dispose === "function") disposers.push(dispose);
  };

  reg("scan", ["GET"], async (_request, home) => {
    const report = await scanner.runFullScan(home);
    const mem = process.memoryUsage();
    const toMB = (bytes) => Math.round((Number(bytes || 0) / 1048576) * 10) / 10;
    report.hostMemory = {
      rssMB: toMB(mem.rss), heapUsedMB: toMB(mem.heapUsed), heapTotalMB: toMB(mem.heapTotal),
      externalMB: toMB(mem.external), uptimeHours: Math.round((process.uptime() / 3600) * 10) / 10
    };
    return Response.json({ ok: true, report });
  });

  reg("archive/list", ["GET"], async (request, home) => {
    let q = "";
    try { q = new URL(request.url, "http://127.0.0.1").searchParams.get("q") || ""; } catch {}
    return Response.json(await archiver.listArchive(home, q));
  });

  reg("archive/preview", ["POST"], async (request, home) => {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return Response.json({ ok: false, reason: parsed.reason }, { status: parsed.status });
    const cfg = (await configStore.readConfig(home)).value;
    const res = await archiver.previewArchive(home, {
      minAgeDays: parsed.body?.minAgeDays ?? cfg.archiveMinAgeDays,
      minSizeMB: parsed.body?.minSizeMB ?? cfg.archiveMinSizeMB,
      workspace: parsed.body?.workspace ?? "",
      includeSubagents: Boolean(parsed.body?.includeSubagents),
      exemptSessions: cfg.exemptSessions,
      limit: parsed.body?.limit ?? 2000
    });
    return Response.json(res);
  });

  reg("archive/run", ["POST"], async (request, home) => {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return Response.json({ ok: false, reason: parsed.reason }, { status: parsed.status });
    const cfg = (await configStore.readConfig(home)).value;
    const res = await archiver.runArchive(home, parsed.body?.items, {
      exemptSessions: cfg.exemptSessions,
      workspaceRegistry: getWorkspaceRegistry()
    });
    return Response.json(res, { status: res.ok ? 200 : 400 });
  });

  reg("archive/restore", ["POST"], async (request, home) => {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return Response.json({ ok: false, reason: parsed.reason }, { status: parsed.status });
    const res = await archiver.restoreArchive(home, parsed.body?.items, { workspaceRegistry: getWorkspaceRegistry() });
    return Response.json(res, { status: res.ok ? 200 : 400 });
  });

  reg("archive/sync-cache", ["POST"], async (_request, home) => {
    const res = await archiver.syncArchiveCache(home, { workspaceRegistry: getWorkspaceRegistry() });
    return Response.json(res);
  });

  return () => {
    for (const dispose of disposers.splice(0)) {
      try { dispose(); } catch {}
    }
  };
}

export function apply(ctx) {
  if (!ctx || typeof ctx.inject !== "function") return;
  let disposeRoutes = null;
  const logWarn = (...args) => {
    try {
      const logger = typeof ctx.get === "function" ? ctx.get("logger", false) : undefined;
      if (logger && typeof logger.warn === "function") { logger.warn(...args); return; }
    } catch {}
    try { console.warn(...args); } catch {}
  };
  const resolveOptionalService = (serviceName) => {
    try { return typeof ctx.get === "function" ? ctx.get(serviceName, false) : undefined; } catch { return undefined; }
  };
  const resolveWorkspaceRegistry = () => resolveOptionalService("workspaceRegistry");

  ctx.inject(["connection"], (scope) => {
    try {
      const rawBaseDir = resolveOptionalService("baseDir");
      const hostBaseDir = typeof rawBaseDir === "string" ? rawBaseDir : "";
      disposeRoutes = registerRoutes(
        scope.connection,
        () => configStore.resolveDshHome(process.env, { baseDir: hostBaseDir }),
        resolveWorkspaceRegistry,
        logWarn
      );
    } catch (err) {
      logWarn("[dsh-chat-smooth] 路由注册失败，宿主接口不可用:", err);
    }
    return () => {
      if (typeof disposeRoutes === "function") {
        try { disposeRoutes(); } catch {}
        disposeRoutes = null;
      }
    };
  });
}
