/**
 * An undo the route refused, its message the route's own reason: the toast shows it under *Couldn't undo X*
 * (task 6.70). Anything else an undo throws is internal and is never shown.
 */
export class UndoRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UndoRefused";
  }
}

/** What an undo throws when `send` answers a refusal: the reason of a 409 that gives one, else a plain failure. */
export function refusedUndo({ status, error }: { status: number; error: string | null }): Error {
  return status === 409 && error ? new UndoRefused(error) : new Error(`undo ${status}`);
}

/** The same for a `Response`, from a screen that doesn't call `send` yet (6.78 converts them). */
export async function undoError(res: Response): Promise<Error> {
  const body = res.status === 409 ? await res.json().catch(() => null) as { error?: unknown } | null : null;
  return refusedUndo({ status: res.status, error: typeof body?.error === "string" && body.error.trim() ? body.error : null });
}
