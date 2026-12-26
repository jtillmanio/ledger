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

/** What an undo throws for an answer that isn't 2xx: the reason of a 409 that gives one, else a plain failure. */
export async function undoError(res: Response): Promise<Error> {
  if (res.status === 409) {
    const body = await res.json().catch(() => null) as { error?: unknown } | null;
    if (typeof body?.error === "string" && body.error.trim()) return new UndoRefused(body.error);
  }
  return new Error(`undo ${res.status}`);
}
