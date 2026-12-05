"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { api } from "@/lib/api";

interface RealtimeSession {
  url: string;
  publishableKey: string;
  accessToken: string;
  userId: string;
}

type ChannelStatus = (status: string, error?: Error | null) => void;

let client: SupabaseClient | null = null;
let clientConfig = "";

async function getClient(session: RealtimeSession): Promise<SupabaseClient> {
  const configKey = `${session.url}\0${session.publishableKey}`;
  if (!client || clientConfig !== configKey) {
    if (client) void client.removeAllChannels();
    client = createClient(session.url, session.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    clientConfig = configKey;
  }
  await client.realtime.setAuth(session.accessToken);
  return client;
}

export async function subscribeToRealtime(
  topic: string | ((userId: string) => string),
  events: readonly string[],
  onEvent: (event: string, payload: unknown) => void,
  onStatus: ChannelStatus,
): Promise<() => void> {
  const session = await api.get<RealtimeSession>("/auth/realtime-session");
  const supabase = await getClient(session);
  const channel = supabase.channel(
    typeof topic === "string" ? topic : topic(session.userId),
    { config: { private: true } },
  );

  for (const event of events) {
    channel.on("broadcast", { event }, (message) => {
      onEvent(event, message.payload);
    });
  }

  channel.subscribe(onStatus);

  const refreshTimer = window.setInterval(() => {
    void api
      .get<RealtimeSession>("/auth/realtime-session")
      .then((freshSession) => client?.realtime.setAuth(freshSession.accessToken))
      .catch((error: unknown) => {
        onStatus(
          "CHANNEL_ERROR",
          error instanceof Error ? error : new Error(String(error)),
        );
      });
  }, 8 * 60 * 1000);

  return () => {
    window.clearInterval(refreshTimer);
    void supabase.removeChannel(channel).catch((error: unknown) => {
      console.error("Could not remove Supabase Realtime channel", error);
    });
  };
}
