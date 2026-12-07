import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeExpenses } from "@/lib/trip-api";

/** One private expense/member doorbell for the entire trip workspace. */
export function useExpensesRealtime(tripId: string) {
  const queryClient = useQueryClient();
  const [live, setLive] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let subscribed = false;
    let disposed = false;
    const key = ["trip", tripId];
    setLive(false);
    const invalidate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { if (!disposed) void queryClient.invalidateQueries({ queryKey: key }); }, 100);
    };
    const stop = subscribeExpenses(tripId, invalidate, (status) => {
      if (disposed) return;
      setLive(status === "SUBSCRIBED");
      if (status !== "SUBSCRIBED") return;
      const state = queryClient.getQueryState(key);
      if (subscribed || (Date.now() - (state?.dataUpdatedAt ?? 0) > 10000 && state?.fetchStatus !== "fetching")) invalidate();
      subscribed = true;
    });
    return () => { disposed = true; if (timer) clearTimeout(timer); stop(); };
  }, [queryClient, tripId]);
  return live;
}