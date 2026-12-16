import { readFileSync } from "node:fs";

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

export const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  } catch {
    return "0.0.0";
  }
})();

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  const size = Math.max(1, Math.min(limit || 1, items.length || 1));
  let next = 0;
  const runner = async () => {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: size }, runner));
  return results;
}

export function slugify(input, fallback = "doc") {
  const slug = String(input ?? "")
    .replace(/^.*[\\/]/, "")
    .replace(/\.[a-z0-9]{1,8}$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug || fallback;
}

export function timestamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}` +
    `-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  );
}

export function formatMs(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m${Math.round((ms % 60000) / 1000)}s`;
}

export function parseFlags(args, spec = {}) {
  const aliasMap = new Map();
  for (const [name, def] of Object.entries(spec)) {
    if (def.alias) aliasMap.set(def.alias, name);
  }
  const flags = {};
  const positionals = [];
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === "--") {
      positionals.push(...args.slice(i + 1));
      break;
    }
    if (token === "-" || !token.startsWith("-")) {
      positionals.push(token);
      continue;
    }
    let raw = token.replace(/^--?/, "");
    let inline;
    const eq = raw.indexOf("=");
    if (eq !== -1) {
      inline = raw.slice(eq + 1);
      raw = raw.slice(0, eq);
    }
    const name = spec[raw] ? raw : aliasMap.get(raw) || raw;
    const def = spec[name];
    if (!def) throw new UsageError(`未知参数：${token}`);
    if (def.type === "boolean") {
      flags[name] = inline === undefined ? true : !["false", "0", "no"].includes(inline.toLowerCase());
    } else {
      let value;
      if (inline !== undefined) {
        value = inline;
      } else {
        const nextToken = args[i + 1];
        if (nextToken === undefined) throw new UsageError(`参数 ${token} 缺少取值`);
        value = nextToken;
        i++;
      }
      if (def.multiple) {
        if (!Array.isArray(flags[name])) flags[name] = [];
        flags[name].push(value);
      } else {
        flags[name] = value;
      }
    }
  }
  return { flags, positionals };
}
