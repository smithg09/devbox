import { newRow, withBlank } from "@/components/KeyValueRows";
import { httpRequest } from "@/utils/http";
import { isTauri } from "@/utils/isTauri";
import { Auth, BodyMode, KeyValue, RequestTab, RestResponse } from "../types/rest";

const TYPES: Partial<Record<BodyMode, string>> = {
  json: "application/json",
  xml: "application/xml",
  text: "text/plain",
  form: "application/x-www-form-urlencoded",
};

export const NO_AUTH: Auth = {
  mode: "none",
  token: "",
  username: "",
  password: "",
  keyName: "X-API-Key",
  keyValue: "",
  keyIn: "header",
};

export function newTab(patch: Partial<RequestTab> = {}): RequestTab {
  return {
    id: crypto.randomUUID(),
    method: "GET",
    url: "",
    params: [newRow()],
    headers: [newRow()],
    auth: NO_AUTH,
    body: { mode: "none", text: "", fields: [newRow()], files: [] },
    ...patch,
  };
}

export const active = (rows: KeyValue[]) => rows.filter(r => r.enabled && r.key.trim());

const decode = (text: string) => {
  const spaced = text.replace(/\+/g, " ");
  try {
    return decodeURIComponent(spaced);
  } catch {
    return spaced;
  }
};

const split = (url: string) => {
  const [, base = "", query, hash = ""] = url.match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/s) ?? [];
  return { base, query, hash };
};

/** The rows for what a URL's query says. Rows that are switched off stay. */
export function paramsFrom(url: string, rows: KeyValue[]): KeyValue[] {
  const { query } = split(url);
  const pairs = (query ?? "")
    .split("&")
    .filter(Boolean)
    .map(part => {
      const at = part.indexOf("=");
      return at < 0
        ? { key: decode(part), value: "" }
        : { key: decode(part.slice(0, at)), value: decode(part.slice(at + 1)) };
    });
  const on = rows.filter(r => r.enabled);
  const kept = pairs.map((pair, i) => ({ ...(on[i] ?? newRow()), ...pair, enabled: true }));
  return withBlank([...kept, ...rows.filter(r => !r.enabled)]);
}

/** The URL with its query written again from the rows. */
export function urlWith(url: string, rows: KeyValue[]): string {
  const { base, hash } = split(url);
  const query = active(rows)
    .map(r => `${encodeURIComponent(r.key)}=${encodeURIComponent(r.value)}`)
    .join("&");
  return `${base}${query && `?${query}`}${hash}`;
}

/** People leave the protocol out. Servers on this machine rarely have a certificate. */
function absolute(url: string): string {
  const text = url.trim();
  if (/^https?:\/\//i.test(text)) return text;
  const local = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|[^/]+\.local\b)/i.test(text);
  return `${local ? "http" : "https"}://${text}`;
}

const utf8Base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

/** What really goes out, sign-in and content type included. */
export function resolve(tab: RequestTab) {
  let url = absolute(tab.url);
  const headers: [string, string][] = active(tab.headers).map(h => [h.key.trim(), h.value]);
  const has = (name: string) => headers.some(([k]) => k.toLowerCase() === name);
  const { auth, body } = tab;
  if (auth.mode === "bearer" && auth.token && !has("authorization")) {
    headers.push(["Authorization", `Bearer ${auth.token.trim()}`]);
  }
  if (auth.mode === "basic" && (auth.username || auth.password) && !has("authorization")) {
    headers.push(["Authorization", `Basic ${utf8Base64(`${auth.username}:${auth.password}`)}`]);
  }
  if (auth.mode === "key" && auth.keyName && auth.keyValue) {
    if (auth.keyIn === "header") headers.push([auth.keyName, auth.keyValue]);
    else {
      const extra = { ...newRow(), key: auth.keyName, value: auth.keyValue };
      url = urlWith(url, [...paramsFrom(url, []), extra]);
    }
  }
  const sendsBody = tab.method !== "GET" && tab.method !== "HEAD" && body.mode !== "none";
  const type = TYPES[body.mode];
  if (sendsBody && type && !has("content-type")) headers.push(["Content-Type", type]);
  return { url, headers, mode: sendsBody ? body.mode : ("none" as const) };
}

function bodyOf({ body }: RequestTab, mode: BodyMode): BodyInit | undefined {
  if (mode === "none") return undefined;
  if (mode === "form") {
    return new URLSearchParams(active(body.fields).map(f => [f.key, f.value])).toString();
  }
  if (mode === "multipart") {
    const form = new FormData();
    active(body.fields).forEach(f => form.append(f.key, f.value));
    body.files.forEach(f => f.file && f.field && form.append(f.field, f.file, f.file.name));
    return form;
  }
  return body.text;
}

export async function sendRequest(tab: RequestTab, signal: AbortSignal): Promise<RestResponse> {
  const { url, headers, mode } = resolve(tab);
  try {
    new URL(url);
  } catch {
    throw new Error("Enter a full address, such as https://api.example.com/users.");
  }
  const sent =
    mode === "multipart" ? headers.filter(([k]) => k.toLowerCase() !== "content-type") : headers;
  const events: string[] = [];
  const start = performance.now();
  try {
    const reply = await httpRequest(url, {
      method: tab.method,
      headers: sent,
      body: bodyOf(tab, mode),
      signal,
      onEvent: event => {
        events.push(event);
        return false;
      },
    });
    const body = events.length ? new TextEncoder().encode(events.join("\n\n")) : reply.body;
    return { ...reply, body, url, timeMs: performance.now() - start };
  } catch (e) {
    if (!isTauri() && e instanceof TypeError) {
      throw new Error(
        "The browser blocked this request or couldn't reach the server. Many servers refuse requests from other sites. The DevBox desktop app can reach them."
      );
    }
    throw e;
  }
}
