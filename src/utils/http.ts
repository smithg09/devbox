import { isTauri } from "@/utils/isTauri";

export type HttpReply = {
  status: number;
  statusText: string;
  /** A list, because names such as set-cookie can repeat. */
  headers: [string, string][];
  body: Uint8Array;
};

type Options = {
  method?: string;
  headers?: [string, string][];
  body?: BodyInit;
  signal?: AbortSignal;
  /** Gets each server-sent event. Return true to stop reading. */
  onEvent?: (event: string) => boolean;
};

export const headerOf = (reply: HttpReply, name: string) =>
  reply.headers.find(([k]) => k.toLowerCase() === name)?.[1];

export const textOf = (reply: HttpReply) => new TextDecoder().decode(reply.body);

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export const fromBase64 = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0));

/** The desktop app sends requests itself, so servers don't have to allow DevBox with CORS. */
export async function httpRequest(url: string, options: Options = {}): Promise<HttpReply> {
  return isTauri() ? fromDesktop(url, options) : fromBrowser(url, options);
}

async function fromDesktop(url: string, options: Options): Promise<HttpReply> {
  const { method = "GET", body, signal, onEvent } = options;
  const { invoke, Channel } = await import("@tauri-apps/api/core");
  const headers = [...(options.headers ?? [])];
  let encoded: string | undefined;
  if (body !== undefined) {
    // Response encodes forms with files the way the browser would, boundary included.
    const made = new Response(body);
    encoded = toBase64(new Uint8Array(await made.arrayBuffer()));
    const type = made.headers.get("content-type");
    if (type && !headers.some(([k]) => k.toLowerCase() === "content-type")) {
      headers.push(["Content-Type", type]);
    }
  }
  // Tauri delivers large events separately, so the reply can overtake them. Wait for them all.
  let received = 0;
  let expected = Infinity;
  let finish = () => {};
  const delivered = new Promise<void>(resolve => (finish = resolve));
  const events = new Channel<string>();
  events.onmessage = event => {
    if (!signal?.aborted) onEvent?.(event);
    if (++received >= expected) finish();
  };
  signal?.throwIfAborted();
  const sent = invoke<Omit<HttpReply, "body"> & { body: string; events: number }>("http_request", {
    method,
    url,
    headers,
    body: encoded,
    onEvent: events,
  });
  const stopped = new Promise<never>((_, reject) =>
    signal?.addEventListener("abort", () =>
      reject(new DOMException("The request was cancelled.", "AbortError"))
    )
  );
  try {
    const { events: count, body: encodedReply, ...reply } = await Promise.race([sent, stopped]);
    expected = count;
    if (received < expected) await Promise.race([delivered, stopped]);
    return { ...reply, body: fromBase64(encodedReply) };
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

async function fromBrowser(url: string, options: Options): Promise<HttpReply> {
  const { method = "GET", headers = [], body, signal, onEvent } = options;
  const res = await fetch(url, { method, headers, body, signal });
  const reply = {
    status: res.status,
    statusText: res.statusText,
    headers: [...res.headers.entries()],
  };
  const streaming = res.headers.get("content-type")?.startsWith("text/event-stream");
  if (!streaming || !onEvent || !res.body) {
    return { ...reply, body: new Uint8Array(await res.arrayBuffer()) };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() ?? "";
    if (events.some(event => onEvent(event))) {
      reader.cancel().catch(() => {});
      break;
    }
  }
  return { ...reply, body: new Uint8Array() };
}
