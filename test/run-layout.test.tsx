// Task 6.84 (TASK-390, AC-3): the layout over a run's address. The run's loading file streams first, so by the
// time the page calls `notFound()` the status is sent; this layout sits above it and asks, on a direct load
// only, whether there is a run at all. A tap or a prefetch of the router doesn't wait for it, and neither does a
// database that is slow or down: the page's own read says what is wrong.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RunLayout from "../src/app/comics/[runId]/layout";

const doubles = vi.hoisted(() => ({
  dest: "document" as string | null,
  userId: "test-user" as string | null,
  runExists: vi.fn<(runId: string) => Promise<boolean>>(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(doubles.dest === null ? {} : { "sec-fetch-dest": doubles.dest }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/lib/auth", () => ({ currentUserId: async () => doubles.userId }));
vi.mock("@/db/comics-queries", () => ({ runExists: doubles.runExists }));

const draw = (runId = "a-run") => RunLayout({ children: "the page", params: Promise.resolve({ runId }) });

beforeEach(() => {
  doubles.dest = "document";
  doubles.userId = "test-user";
  doubles.runExists.mockReset().mockResolvedValue(true);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the run layout", () => {
  it("answers not found for a run that doesn't exist, on a direct load", async () => {
    doubles.runExists.mockResolvedValue(false);
    await expect(draw()).rejects.toThrow("not found");
    expect(doubles.runExists).toHaveBeenCalledWith("a-run");
  });

  it("checks a request that says nothing about what it is for", async () => {
    doubles.dest = null;
    doubles.runExists.mockResolvedValue(false);
    await expect(draw()).rejects.toThrow("not found");
  });

  it("draws the page of a run that is there", async () => {
    expect(await draw()).toBe("the page");
    expect(doubles.runExists).toHaveBeenCalledTimes(1);
  });

  it("asks nothing on a tap or a prefetch", async () => {
    doubles.dest = "empty";
    expect(await draw()).toBe("the page");
    expect(doubles.runExists).not.toHaveBeenCalled();
  });

  it("asks nothing when nobody is signed in", async () => {
    doubles.userId = null;
    expect(await draw()).toBe("the page");
    expect(doubles.runExists).not.toHaveBeenCalled();
  });

  it("draws the page when the read fails", async () => {
    doubles.runExists.mockRejectedValue(new Error("the database is down"));
    expect(await draw()).toBe("the page");
  });

  it("waits a second at most for the read", async () => {
    vi.useFakeTimers();
    doubles.runExists.mockReturnValue(new Promise(() => {}));
    let drawn: unknown;
    const pending = draw().then((page) => {
      drawn = page;
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(drawn).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(drawn).toBe("the page");
  });

  it("asks by the run's id, not by how the address spells it", async () => {
    await draw("a%20b");
    expect(doubles.runExists).toHaveBeenCalledWith("a b");
  });
});
