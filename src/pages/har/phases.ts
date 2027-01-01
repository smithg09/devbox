import { NetworkEntry } from "./types";

export type Phase = { name: string; ms: number; color: string };

/**
 * Where one request spent its time. The HAR format counts the secure handshake inside `connect`,
 * and writes -1 for steps that did not happen.
 */
export function phasesOf({ timings: t }: NetworkEntry): Phase[] {
  const ms = (value?: number) => Math.max(0, value ?? 0);
  return [
    { name: "Queued", ms: ms(t.blocked), color: "#6f6f6f" },
    { name: "Connecting", ms: ms(t.dns) + ms(t.connect), color: "#f7a3c0" },
    { name: "Sending", ms: ms(t.send), color: "#8fd0ff" },
    { name: "Waiting for the server", ms: ms(t.wait), color: "#7f90ea" },
    { name: "Downloading", ms: ms(t.receive), color: "#8fdcb4" },
  ];
}
