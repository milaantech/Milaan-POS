"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { REALTIME_EVENTS, realtimeInvalidations } from "@/lib/realtime-keys";
import { setRealtimeState } from "@/lib/realtime-status";
import { subscribeToRealtime } from "@/lib/supabase-realtime";

// One private Supabase channel per mounted consumer, scoped to the user's
// branch by the Realtime RLS policy. Invalidates the relevant
// TanStack Query caches on push events instead of polling — this is what
// lets KDS/table screens update instantly across terminals.
//
// Pushes are not queued for a client that is away, so whenever the channel
// (re)connects after having been down, every cached query is refetched once:
// that is what makes a screen catch up after Wi-Fi drops, a sleeping tablet or
// a server restart instead of showing the state from before the gap.
export function useRealtime(branchId: string | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!branchId) return;

    let active = true;
    let wasDown = false;
    let unsubscribeRealtime: (() => void) | undefined;

    void subscribeToRealtime(
      `branch:${branchId}`,
      REALTIME_EVENTS,
      (event) => {
        realtimeInvalidations(event, branchId).forEach((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        );
      },
      (status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setRealtimeState("live");
          if (wasDown) {
            wasDown = false;
            void queryClient.invalidateQueries();
          }
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          wasDown = true;
          setRealtimeState("offline");
        }
      },
    )
      .then((unsubscribe) => {
        if (active) {
          unsubscribeRealtime = unsubscribe;
          return;
        }
        unsubscribe();
      })
      .catch((error: unknown) => {
        if (!active) return;
        setRealtimeState("offline");
        console.error("Could not subscribe to Supabase Realtime", error);
      });

    return () => {
      active = false;
      unsubscribeRealtime?.();
      setRealtimeState("connecting");
    };
  }, [branchId, queryClient]);
}
