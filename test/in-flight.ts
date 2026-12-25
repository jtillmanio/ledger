import { act } from "react";

// Task 6.53 (TD-63): a component test waits for the answers to what it sent, not for a fixed time, so a slow machine
// makes it slower and never red. To see that hold, keep every answer back: `$env:HOLD_ANSWERS_MS = "600"`, then run it.

type Answer = (url: string, init?: RequestInit) => Promise<Response>;

/** The requests whose answer isn't in yet. */
const inFlight = new Set<Promise<Response>>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `answer` as the `fetch` to stub: `settle` waits for every request made through it. */
export function tracked(answer: Answer): Answer {
  const held = Number(process.env.HOLD_ANSWERS_MS ?? 0);
  return (url, init) => {
    const request = held ? sleep(held).then(() => answer(url, init)) : answer(url, init);
    inFlight.add(request);
    const done = () => { inFlight.delete(request); };
    request.then(done, done);
    return request;
  };
}

/** Waits for the screen, then for every answer still out, and for any request an answer leads to. */
export const settle = () => act(async () => {
  await sleep(200);
  while (inFlight.size > 0) {
    await Promise.allSettled(inFlight);
    await sleep(50);
  }
});
