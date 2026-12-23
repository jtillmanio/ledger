/** One write to `/api/releases` (tasks 5.7b, 5.57). Throws on anything but 2xx, with the server's words. */
export async function releasesCall(method: "DELETE" | "POST" | "PATCH", body: object): Promise<void> {
  const res = await fetch("/api/releases", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? "the server refused it");
  }
}
