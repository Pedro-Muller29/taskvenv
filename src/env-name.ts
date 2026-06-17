/**
 * Resolve the target env name for a command argument.
 *
 * When invoked inside `taskvenv activate <env>`, `$TASKVENV` is set and
 * the explicit `<env>` argument becomes optional. An explicit argument always
 * wins over the ambient variable.
 */
export function resolveEnvName(arg?: string): string {
  const name = (arg ?? process.env.TASKVENV ?? "").trim();
  if (!name) {
    throw new Error(
      `No env specified. Pass <env> explicitly, or run inside ` +
        `"taskvenv activate <env>" (which sets $TASKVENV).`,
    );
  }
  return name;
}
