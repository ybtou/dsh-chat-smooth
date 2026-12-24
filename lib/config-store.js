/** Read-only DSH_HOME path resolution for the on-demand diagnostics and font routes. */

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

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
