/**
 * Resolve the target env name for a command argument.
 *
 * When invoked inside `claude-venv activate <env>`, `$CLAUDE_VENV` is set and
 * the explicit `<env>` argument becomes optional. An explicit argument always
 * wins over the ambient variable.
 */
export function resolveEnvName(arg?: string): string {
  const name = (arg ?? process.env.CLAUDE_VENV ?? "").trim();
  if (!name) {
    throw new Error(
      `No env specified. Pass <env> explicitly, or run inside ` +
        `"claude-venv activate <env>" (which sets $CLAUDE_VENV).`,
    );
  }
  return name;
}
