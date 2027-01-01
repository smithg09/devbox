import { httpRequest, textOf } from "@/utils/http";
import { isTauri } from "@/utils/isTauri";
import { openExternal } from "@/utils/openExternal";

// OAuth 2.1 the way MCP asks for it: find the sign-in server, register DevBox with it,
// then sign in with PKCE. Tokens stay in memory and are gone when DevBox closes.

export type SignIn = {
  accessToken: string;
  refreshToken?: string;
  client: Client;
  tokenUrl: string;
  resource: string;
};

type Client = { id: string; secret?: string; method: string };
type Metadata = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  code_challenge_methods_supported?: string[];
  token_endpoint_auth_methods_supported?: string[];
};

/** The server has no automatic registration, so someone has to fill in a client ID. */
export class ClientIdNeeded extends Error {
  constructor(readonly redirect: string) {
    super("This server needs a client ID before you can sign in.");
  }
}

/** Used when someone registers DevBox by hand, since that address can't change each time. */
const FIXED_PORT = 33418;
const SLOW = 5 * 60 * 1000;

const isLocal = (host: string) => /^(localhost|127(\.\d+){3}|\[::1\]|.+\.localhost)$/.test(host);

/** These addresses come from a server, so nothing but a web page may be opened or called. */
function safeUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol === "https:" || (url.protocol === "http:" && isLocal(url.hostname))) return url;
  throw new Error(`The sign-in address ${url.origin} isn't secure.`);
}

/** Reads name="value" pairs from a WWW-Authenticate header. */
export function challengeParam(challenge: string, name: string): string | undefined {
  const match = challenge.match(new RegExp(`(?:^|[\\s,])${name}=(?:"([^"]*)"|([^\\s,]+))`, "i"));
  return match?.[1] ?? match?.[2];
}

async function getJson(url: string): Promise<any | undefined> {
  const reply = await httpRequest(safeUrl(url).href, { headers: [["Accept", "application/json"]] });
  if (reply.status !== 200) return undefined;
  try {
    return JSON.parse(textOf(reply));
  } catch {
    return undefined;
  }
}

async function firstJson(urls: string[]): Promise<any | undefined> {
  for (const url of urls) {
    const found = await getJson(url).catch(() => undefined);
    if (found) return found;
  }
}

const trimSlash = (s: string) => s.replace(/\/$/, "");

async function discover(serverUrl: string, challenge: string) {
  const server = new URL(serverUrl);
  server.hash = "";
  const path = trimSlash(server.pathname);
  const known = `${server.origin}/.well-known/oauth-protected-resource`;
  const named = challengeParam(challenge, "resource_metadata");
  const about = await firstJson(named ? [named] : [`${known}${path}`, known]);

  if (about?.resource) {
    // A page for another server could otherwise collect a token meant for this one.
    const resource = new URL(about.resource);
    const inside = `${server.pathname}/`.startsWith(`${trimSlash(resource.pathname)}/`);
    if (resource.origin !== server.origin || !inside) {
      throw new Error("The server's sign-in details belong to a different address.");
    }
  }
  const issuer: string = about?.authorization_servers?.[0] ?? server.origin;
  const at = safeUrl(issuer);
  const tenant = trimSlash(at.pathname);
  const metadata: Metadata | undefined = await firstJson([
    `${at.origin}/.well-known/oauth-authorization-server${tenant}`,
    `${at.origin}/.well-known/openid-configuration${tenant}`,
    ...(tenant ? [`${at.origin}${tenant}/.well-known/openid-configuration`] : []),
  ]);
  if (!metadata?.authorization_endpoint || !metadata.token_endpoint) {
    throw new Error("The server asks for a sign-in but doesn't say where to do it.");
  }
  if (trimSlash(metadata.issuer ?? "") !== trimSlash(issuer)) {
    throw new Error("The sign-in server gave a different name from the one DevBox was sent to.");
  }
  if (!metadata.code_challenge_methods_supported?.includes("S256")) {
    throw new Error("The sign-in server doesn't support PKCE, which MCP requires.");
  }
  return {
    metadata,
    resource: (about?.resource as string | undefined) ?? trimSlash(server.href),
    scope:
      challengeParam(challenge, "scope") ??
      (about?.scopes_supported as string[] | undefined)?.join(" "),
  };
}

function authMethod(metadata: Metadata, hasSecret: boolean): string {
  const allowed = metadata.token_endpoint_auth_methods_supported;
  if (!hasSecret) return "none";
  return allowed?.includes("client_secret_post") ? "client_secret_post" : "client_secret_basic";
}

async function register(metadata: Metadata, redirect: string): Promise<Client> {
  const allowed = metadata.token_endpoint_auth_methods_supported;
  const open = !allowed || allowed.includes("none");
  const reply = await httpRequest(safeUrl(metadata.registration_endpoint!).href, {
    method: "POST",
    headers: [
      ["Content-Type", "application/json"],
      ["Accept", "application/json"],
    ],
    body: JSON.stringify({
      client_name: "DevBox",
      redirect_uris: [redirect],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      application_type: isTauri() ? "native" : "web",
      token_endpoint_auth_method: open ? "none" : authMethod(metadata, true),
    }),
  });
  const made = JSON.parse(textOf(reply) || "{}");
  if (reply.status >= 400 || !made.client_id) {
    throw new Error(
      made.error_description || made.error || "The server refused to register DevBox."
    );
  }
  return {
    id: made.client_id,
    secret: made.client_secret,
    method: made.token_endpoint_auth_method ?? authMethod(metadata, Boolean(made.client_secret)),
  };
}

async function askForToken(
  tokenUrl: string,
  client: Client,
  fields: Record<string, string>
): Promise<{ access_token: string; refresh_token?: string }> {
  const form = new URLSearchParams(fields);
  const headers: [string, string][] = [
    ["Content-Type", "application/x-www-form-urlencoded"],
    ["Accept", "application/json"],
  ];
  if (client.secret && client.method === "client_secret_basic") {
    const pair = [client.id, client.secret].map(encodeURIComponent).join(":");
    headers.push(["Authorization", `Basic ${btoa(pair)}`]);
  } else {
    form.set("client_id", client.id);
    if (client.secret) form.set("client_secret", client.secret);
  }
  const reply = await httpRequest(safeUrl(tokenUrl).href, {
    method: "POST",
    headers,
    body: form.toString(),
  });
  let body: any = {};
  try {
    body = JSON.parse(textOf(reply));
  } catch {
    // The status below says enough.
  }
  if (reply.status >= 400 || !body.access_token) {
    throw new Error(
      body.error_description || body.error || `The sign-in server answered ${reply.status}.`
    );
  }
  return body;
}

const random = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));
const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** Opens the sign-in page and waits for the browser to come back. */
type Browser = {
  redirect: string;
  visit: (url: string, state: string) => Promise<URLSearchParams>;
  close: () => void;
};

async function desktopBrowser(fixed: boolean, signal: AbortSignal): Promise<Browser> {
  const { invoke } = await import("@tauri-apps/api/core");
  const port = await invoke<number>("sign_in_listen", { port: fixed ? FIXED_PORT : 0 });
  const close = () => void invoke("sign_in_cancel").catch(() => {});
  signal.addEventListener("abort", close);
  return {
    redirect: `http://127.0.0.1:${port}/callback`,
    close,
    visit: async (url, expected) => {
      const answer = invoke<string>("sign_in_wait", { expected });
      await openExternal(url);
      return new URL(await answer, "http://127.0.0.1").searchParams;
    },
  };
}

/** Call this straight from a click, or the browser blocks the window. */
function webBrowser(signal: AbortSignal): Browser {
  const popup = window.open("about:blank", "_blank", "width=520,height=720");
  if (!popup) throw new Error("The browser blocked the sign-in window. Allow pop-ups for DevBox.");
  return {
    redirect: `${location.origin}/oauth-callback.html`,
    close: () => popup.close(),
    visit: (url, expected) =>
      new Promise((resolve, reject) => {
        const channel = new BroadcastChannel("devbox-sign-in");
        const end = (run: () => void) => {
          channel.close();
          clearTimeout(timer);
          run();
        };
        const timer = setTimeout(
          () => end(() => reject(new Error("Sign-in took longer than five minutes."))),
          SLOW
        );
        channel.onmessage = e => {
          const params = new URLSearchParams(String(e.data));
          if (params.get("state") === expected) end(() => resolve(params));
        };
        signal.addEventListener("abort", () =>
          end(() => reject(new Error("Sign-in was cancelled.")))
        );
        popup.location.href = url;
      }),
  };
}

export async function signIn(
  serverUrl: string,
  challenge: string,
  given: { clientId?: string; clientSecret?: string; scope?: string },
  signal: AbortSignal
): Promise<SignIn> {
  const browser = isTauri()
    ? await desktopBrowser(Boolean(given.clientId), signal)
    : webBrowser(signal);
  try {
    const { metadata, resource, scope: wanted } = await discover(serverUrl, challenge);
    signal.throwIfAborted();
    let client: Client;
    if (given.clientId) {
      const secret = given.clientSecret || undefined;
      client = { id: given.clientId, secret, method: authMethod(metadata, Boolean(secret)) };
    } else if (metadata.registration_endpoint) {
      client = await register(metadata, browser.redirect);
    } else {
      throw new ClientIdNeeded(
        isTauri() ? `http://127.0.0.1:${FIXED_PORT}/callback` : browser.redirect
      );
    }

    const verifier = random();
    const state = random();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const page = safeUrl(metadata.authorization_endpoint);
    const scope = given.scope || wanted;
    for (const [k, v] of Object.entries({
      response_type: "code",
      client_id: client.id,
      redirect_uri: browser.redirect,
      code_challenge: base64Url(new Uint8Array(digest)),
      code_challenge_method: "S256",
      state,
      resource,
      ...(scope ? { scope } : {}),
    })) {
      page.searchParams.set(k, v);
    }

    const back = await browser.visit(page.href, state);
    const refused = back.get("error");
    if (refused) throw new Error(back.get("error_description") || `Sign-in failed: ${refused}.`);
    const from = back.get("iss");
    if (from && trimSlash(from) !== trimSlash(metadata.issuer)) {
      throw new Error("The answer came from a different sign-in server.");
    }
    const code = back.get("code");
    if (!code) throw new Error("The sign-in server came back without a code.");

    const tokens = await askForToken(metadata.token_endpoint, client, {
      grant_type: "authorization_code",
      code,
      redirect_uri: browser.redirect,
      code_verifier: verifier,
      resource,
    });
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      client,
      tokenUrl: metadata.token_endpoint,
      resource,
    };
  } finally {
    browser.close();
  }
}

export async function refresh(old: SignIn): Promise<SignIn | undefined> {
  if (!old.refreshToken) return undefined;
  try {
    const tokens = await askForToken(old.tokenUrl, old.client, {
      grant_type: "refresh_token",
      refresh_token: old.refreshToken,
      resource: old.resource,
    });
    return {
      ...old,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? old.refreshToken,
    };
  } catch {
    return undefined;
  }
}
