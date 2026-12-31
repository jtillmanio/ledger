import { sendOutside } from "@/lib/send";
import { UndoRefused } from "@/lib/undo-refusal";

/** One write to `/api/releases` (tasks 5.7b, 5.57). Throws on anything but 2xx, with the server's words. */
export async function releasesCall(method: "DELETE" | "POST" | "PATCH", body: object): Promise<void> {
  // `sendOutside`: these rows show what the route said, on a 5xx too.
  const res = await sendOutside("/api/releases", method, body);
  if (!res.ok) {
    // A 404 and a 409 here are written for you: the reason an Undo shows (task 6.70).
    throw (res.status === 404 || res.status === 409) && res.error
      ? new UndoRefused(res.error) : new Error(res.error ?? "the server refused it");
  }
}
