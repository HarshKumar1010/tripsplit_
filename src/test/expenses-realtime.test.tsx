import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ subscribe: vi.fn(), stop: vi.fn(), invalidate: vi.fn(), state: vi.fn() }));
vi.mock("@/lib/trip-api", () => ({ subscribeExpenses: mocks.subscribe }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => client }));
const client = { invalidateQueries: mocks.invalidate, getQueryState: mocks.state };
import { useExpensesRealtime } from "@/hooks/use-expenses-realtime";
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks();
  mocks.state.mockReturnValue({ dataUpdatedAt: Date.now(), fetchStatus: "idle" });
  mocks.subscribe.mockReturnValue(mocks.stop);
});
afterEach(() => { vi.useRealTimers(); });
function callbacks() {
  const call = mocks.subscribe.mock.calls[0];
  if (!call) throw new Error("Missing subscription");
  return { change: call[1] as () => void, status: call[2] as (status: string) => void };
}
describe("expense realtime lifecycle", () => {
  it("subscribes once per trip, not on rerenders, and removes the channel on unmount", () => {
    const hook = renderHook(() => useExpensesRealtime("trip-a"));
    hook.rerender(); expect(mocks.subscribe).toHaveBeenCalledTimes(1);
    hook.unmount(); expect(mocks.stop).toHaveBeenCalledTimes(1);
  });
  it("coalesces a burst into one trip refetch and cancels pending work on unmount", () => {
    const hook = renderHook(() => useExpensesRealtime("trip-a"));
    const { change } = callbacks();
    act(() => { change(); change(); change(); vi.advanceTimersByTime(100); });
    expect(mocks.invalidate.mock.calls).toEqual([[{ queryKey: ["trip", "trip-a"] }]]);
    act(() => change()); hook.unmount(); act(() => vi.advanceTimersByTime(100));
    expect(mocks.invalidate).toHaveBeenCalledTimes(1);
  });
  it("avoids refetching fresh data on first join but refetches after reconnect", () => {
    const hook = renderHook(() => useExpensesRealtime("trip-a"));
    const { status } = callbacks();
    act(() => { status("SUBSCRIBED"); vi.advanceTimersByTime(100); });
    expect(hook.result.current).toBe(true); expect(mocks.invalidate).not.toHaveBeenCalled();
    act(() => { status("CHANNEL_ERROR"); status("SUBSCRIBED"); vi.advanceTimersByTime(100); });
    expect(mocks.invalidate).toHaveBeenCalledTimes(1); hook.unmount();
  });
  it("refetches stale cached data on first join", () => {
    mocks.state.mockReturnValue({ dataUpdatedAt: Date.now() - 11000, fetchStatus: "idle" });
    const hook = renderHook(() => useExpensesRealtime("trip-a"));
    act(() => { callbacks().status("SUBSCRIBED"); vi.advanceTimersByTime(100); });
    expect(mocks.invalidate).toHaveBeenCalledTimes(1); hook.unmount();
  });
});