/**
 * Host-side settings for the migrated performance helpers.
 *
 * Writes nothing here: this store only reads optional archive thresholds and
 * an exempt-session list. The browser keeps its own motion preferences.
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

export const CONFIG_VERSION = 1;
export const STORAGE_SUBDIR = "storages/dsh-chat-smooth";
export const CONFIG_FILENAME = "config.json";

export const DEFAULT_CONFIG = Object.freeze({
  version: CONFIG_VERSION,
  archiveMinAgeDays: 30,
  archiveMinSizeMB: 0,
  exemptSessions: []
});

export function resolveDshHome(env = process.env, options = {}) {
  const raw = env?.DSH_HOME;
  if (typeof raw === "string" && raw.trim().length > 0) {
    const resolved = path.resolve(raw.trim());
    if (path.isAbsolute(resolved)) return resolved;
  }
  const baseDir = typeof options?.baseDir === "string" ? options.baseDir.trim() : "";
  if (baseDir && path.isAbsolute(baseDir)) {
    try {
      const parent = path.dirname(baseDir);
      if (path.basename(parent).toLowerCase() === "profiles") {
        const inferred = path.resolve(baseDir, "..", "..");
        if (path.isAbsolute(inferred) && existsSync(inferred)) return inferred;
      }
      if (existsSync(path.join(baseDir, "sessions")) || existsSync(path.join(baseDir, "storages"))) return path.resolve(baseDir);
    } catch {}
  }
  try {
    const userHome = typeof options?.homedir === "string" && options.homedir.trim().length > 0 ? options.homedir.trim() : homedir();
    if (userHome) {
      const fallback = path.join(userHome, ".dsh");
      if (path.isAbsolute(fallback) && (existsSync(fallback) || existsSync(path.join(fallback, "profiles")))) return fallback;
    }
  } catch {}
  return "";
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export function sanitizeConfig(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const exemptSessions = Array.isArray(src.exemptSessions)
    ? [...new Set(src.exemptSessions.filter((s) => typeof s === "string" && s.length > 0 && s.length < 200))].slice(0, 500)
    : [];
  return {
    version: CONFIG_VERSION,
    archiveMinAgeDays: clampInt(src.archiveMinAgeDays, 0, 3650, DEFAULT_CONFIG.archiveMinAgeDays),
    archiveMinSizeMB: clampInt(src.archiveMinSizeMB, 0, 500, DEFAULT_CONFIG.archiveMinSizeMB),
    exemptSessions
  };
}

export function configFilePath(home) {
  return path.join(home, STORAGE_SUBDIR, CONFIG_FILENAME);
}

export async function readConfig(home) {
  if (!home) return { ok: false, reason: "home-unavailable", value: sanitizeConfig(DEFAULT_CONFIG) };
  try {
    const parsed = JSON.parse(await readFile(configFilePath(home), "utf8"));
    return { ok: true, value: sanitizeConfig(parsed), exists: true };
  } catch (err) {
    if (err && err.code === "ENOENT") return { ok: true, value: sanitizeConfig(DEFAULT_CONFIG), exists: false };
    return { ok: false, reason: "read-failed", value: sanitizeConfig(DEFAULT_CONFIG) };
  }
}
