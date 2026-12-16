import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const APP_FOLDER_NAME = "Pingshentuan";

// 默认数据目录：Windows 下优先 D:\Pingshentuan；否则 ~/Pingshentuan；可用 PINGSHENTUAN_HOME 覆盖
export function resolveDataHome({ env = process.env } = {}) {
  const override = env.PINGSHENTUAN_HOME || env.PINGSHENTUAN_DATA_DIR;
  if (override && String(override).trim()) return path.resolve(String(override).trim());
  if (process.platform === "win32") {
    const driveRoot = `${String(env.PINGSHENTUAN_DRIVE || "D:\\").replace(/[\\/]+$/, "")}${path.sep}`;
    try {
      if (fs.existsSync(driveRoot)) return path.join(driveRoot, APP_FOLDER_NAME);
    } catch {
      // fall through to home
    }
    return path.join(os.homedir(), APP_FOLDER_NAME);
  }
  return path.join(os.homedir(), APP_FOLDER_NAME);
}

export function dataPaths(options) {
  const home = resolveDataHome(options);
  return {
    home,
    reports: path.join(home, "reports"),
    cache: path.join(home, "cache"),
    tmp: path.join(home, "tmp"),
    tasks: path.join(home, "tasks"),
  };
}

export function ensureDataHome(options) {
  const paths = dataPaths(options);
  for (const dir of [paths.home, paths.reports, paths.cache, paths.tmp, paths.tasks]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // best-effort
    }
  }
  return paths;
}
