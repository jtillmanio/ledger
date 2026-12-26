import { UndoRefused } from "@/lib/undo-refusal";

/** One write to `/api/releases` (tasks 5.7b, 5.57). Throws on anything but 2xx, with the server's words. */
export async function releasesCall(method: "DELETE" | "POST" | "PATCH", body: object): Promise<void> {
  const res = await fetch("/api/releases", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    // A 404 and a 409 here are written for you: the reason an Undo shows (task 6.70).
    throw (res.status === 404 || res.status === 409) && error ? new UndoRefused(error) : new Error(error ?? "the server refused it");
  }
}
