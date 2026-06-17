import {
  type ResolvedMcp,
  type ResolvedPlugin,
  type ResolvedSkill,
  resolveMcp,
  resolvePlugin,
  resolveSkill,
} from "./resolver.js";

export type Resolution<T> =
  | { ok: true; id: string; value: T }
  | { ok: false; id: string; error: string };

function safe<T>(id: string, fn: () => T): Resolution<T> {
  try {
    return { ok: true, id, value: fn() };
  } catch (err) {
    return {
      ok: false,
      id,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function resolveSkills(
  ids: string[],
  envName?: string,
): Resolution<ResolvedSkill>[] {
  return ids.map((id) => safe(id, () => resolveSkill(id, envName)));
}

export function resolvePlugins(
  ids: string[],
  envName?: string,
): Resolution<ResolvedPlugin>[] {
  return ids.map((id) => safe(id, () => resolvePlugin(id, envName)));
}

export function resolveMcps(
  ids: string[],
  plugins: ResolvedPlugin[],
): Resolution<ResolvedMcp>[] {
  return ids.map((id) => safe(id, () => resolveMcp(id, plugins)));
}
