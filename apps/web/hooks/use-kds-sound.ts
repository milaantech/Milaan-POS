"use client";

import { useEffect, useRef } from "react";
import { useNotificationMute } from "./use-notification-mute";
import { playNotificationFeedback } from "@/lib/notification-feedback";
import { subscribeToRealtime } from "@/lib/supabase-realtime";

// Kitchen-specific sound alert for a new ticket (`kot.created`) and for an
// incoming order that is waiting to be accepted (`order.created` with
// acceptance PENDING - it has no ticket yet, so without this the kitchen
// would never be told). Separate from the topbar notification bell: a KDS
// terminal is a shared kitchen screen that may not be logged in as a user
// holding kds.manage (so it may never receive a `notification.created` push
// at all), and kitchen staff need an audible alert even when they're not
// looking at the screen. Shares the same per-device mute as the bell/Settings
// toggle (use-notification-mute) rather than a separate KDS-only mute.
//
// Browsers refuse sound until the page has been touched; see audio-unlock.ts
// and the "turn on sound" button in components/kds/live-status.tsx. The
// visual cue (a pulsing new ticket / the Incoming strip) does not depend on
// sound at all.
export function useKdsSound(branchId: string | null) {
  const [muted] = useNotificationMute();
  const mutedRef = useRef(muted);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    if (!branchId) return;

    let active = true;
    let unsubscribe: (() => void) | undefined;
    const chime = () => {
      if (!mutedRef.current) playNotificationFeedback();
    };

    void subscribeToRealtime(
      `branch:${branchId}`,
      ["kot.created", "order.created"],
      (event, payload) => {
        if (event === "kot.created") {
          chime();
          return;
        }
        if (
          event === "order.created" &&
          typeof payload === "object" &&
          payload !== null &&
          "acceptance" in payload &&
          payload.acceptance === "PENDING"
        ) {
          chime();
        }
      },
      (status, error) => {
        if (
          active &&
          (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
        ) {
          console.error("KDS Realtime channel failed", error);
        }
      },
    )
      .then((cleanup) => {
        if (active) unsubscribe = cleanup;
        else cleanup();
      })
      .catch((error: unknown) => {
        if (active) console.error("Could not subscribe to KDS updates", error);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [branchId]);
}
