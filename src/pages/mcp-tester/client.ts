import { APP_CONFIG } from "@/constants/app";
import { fromBase64, headerOf, httpRequest, textOf } from "@/utils/http";
import { AppResource, LogEntry, McpTool, ToolResult } from "./types";

const LATEST_VERSION = "2025-11-25";
export const APP_MIME = "text/html;profile=mcp-app";

type Rpc = {
  jsonrpc: "2.0";
  id?: number | string;
  method?: string;
  params?: any;
  result?: any;
  error?: { code: number; message: string; data?: unknown };
};

/** The server wants a sign-in, or a wider one than it got. */
export class SignInNeeded extends Error {
  constructor(
    /** The WWW-Authenticate header, which says where to sign in. */
    readonly challenge: string,
    readonly refused: boolean
  ) {
    super(refused ? "The server didn't accept this sign-in." : "This server needs you to sign in.");
  }
}

const eventData = (event: string) =>
  event
    .split(/\r?\n/)
    .filter(line => line.startsWith("data:"))
    .map(line => line.slice(5).replace(/^ /, ""))
    .join("\n");

export type Progress = { progress: number; total?: number; message?: string };

/** Speaks MCP over streamable HTTP with one server. */
export class McpClient {
  private nextId = 1;
  private session?: string;
  private version?: string;
  server: { name?: string; title?: string; version?: string } = {};
  instructions?: string;
  tools: McpTool[] = [];

  constructor(
    readonly url: string,
    private readonly signIn: {
      headers: () => [string, string][];
      /** Gets a new token once the old one is refused. False when that isn't possible. */
      refresh: () => Promise<boolean>;
    },
    private readonly log: (from: LogEntry["from"], title: string, payload: unknown) => void
  ) {}

  private async post(
    message: Rpc,
    options: { signal?: AbortSignal; onProgress?: (p: Progress) => void; retried?: boolean } = {}
  ): Promise<Rpc | undefined> {
    const { signal, onProgress, retried } = options;
    const auth = this.signIn.headers();
    const headers: [string, string][] = [
      ["Content-Type", "application/json"],
      ["Accept", "application/json, text/event-stream"],
      ...auth,
    ];
    if (this.session) headers.push(["Mcp-Session-Id", this.session]);
    if (this.version) headers.push(["MCP-Protocol-Version", this.version]);
    if (!retried) this.log("devbox", message.method ?? "Reply", message);

    let answer: Rpc | undefined;
    const receive = (incoming: Rpc) => {
      if (incoming.id === message.id && !incoming.method) {
        answer = incoming;
        return;
      }
      if (incoming.method === "notifications/progress") onProgress?.(incoming.params);
      this.log("server", incoming.method ?? "Message", incoming);
      // DevBox has no model or form to answer with, and says so instead of leaving it hanging.
      if (incoming.method && incoming.id !== undefined) {
        const id = incoming.id;
        const reply: Rpc =
          incoming.method === "ping"
            ? { jsonrpc: "2.0", id, result: {} }
            : { jsonrpc: "2.0", id, error: { code: -32601, message: "DevBox can't do this." } };
        this.post(reply).catch(() => {});
      }
    };

    const reply = await httpRequest(this.url, {
      method: "POST",
      headers,
      body: JSON.stringify(message),
      signal,
      onEvent: event => {
        const data = eventData(event);
        if (data) {
          try {
            receive(JSON.parse(data));
          } catch {
            this.log("server", "Unreadable event", event);
          }
        }
        return !!answer;
      },
    });

    const challenge = headerOf(reply, "www-authenticate") ?? "";
    const needsMore = reply.status === 403 && challenge.includes("insufficient_scope");
    if (reply.status === 401 || needsMore) {
      if (!needsMore && !retried && (await this.signIn.refresh())) {
        return this.post(message, { ...options, retried: true });
      }
      throw new SignInNeeded(challenge, auth.length > 0);
    }
    this.session = headerOf(reply, "mcp-session-id") ?? this.session;

    const text = textOf(reply);
    if (!answer && text && headerOf(reply, "content-type")?.includes("json")) {
      const body = JSON.parse(text);
      for (const item of Array.isArray(body) ? body : [body]) receive(item);
    }
    if (reply.status >= 400 && !answer?.error) {
      if (reply.status === 404 && this.session) {
        throw new Error("The server ended this session. Disconnect, then connect again.");
      }
      const detail = text
        .replace(/<[^>]*>/g, " ")
        .trim()
        .slice(0, 200);
      throw new Error(`The server answered ${reply.status}. ${detail}`.trim());
    }
    return answer;
  }

  async request(
    method: string,
    params: object = {},
    options: { signal?: AbortSignal; onProgress?: (p: Progress) => void } = {}
  ): Promise<any> {
    const id = this.nextId++;
    const meta = options.onProgress ? { _meta: { progressToken: id } } : {};
    const answer = await this.post(
      { jsonrpc: "2.0", id, method, params: { ...params, ...meta } },
      options
    );
    if (!answer) throw new Error("The server closed the connection without an answer.");
    this.log("server", answer.error ? `${method} failed` : method, answer);
    if (answer.error) throw new Error(answer.error.message || `Error ${answer.error.code}`);
    return answer.result;
  }

  async connect(signal?: AbortSignal) {
    const hello = await this.request(
      "initialize",
      {
        protocolVersion: LATEST_VERSION,
        capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [APP_MIME] } } },
        clientInfo: { name: "DevBox", version: APP_CONFIG.VERSION },
      },
      { signal }
    );
    this.version = hello.protocolVersion;
    this.server = hello.serverInfo ?? {};
    this.instructions = hello.instructions;
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" }, { signal });

    const tools: McpTool[] = [];
    if (hello.capabilities?.tools) {
      let cursor: string | undefined;
      do {
        const page = await this.request("tools/list", cursor ? { cursor } : {}, { signal });
        tools.push(...(page.tools ?? []));
        cursor = page.nextCursor;
      } while (cursor && tools.length < 2000);
    }
    this.tools = tools;
  }

  callTool(
    name: string,
    args: unknown,
    options?: { signal?: AbortSignal; onProgress?: (p: Progress) => void }
  ): Promise<ToolResult> {
    return this.request("tools/call", { name, arguments: args }, options);
  }

  async readApp(uri: string): Promise<AppResource> {
    const { contents } = await this.request("resources/read", { uri });
    const page = contents?.find((c: any) => c.uri === uri) ?? contents?.[0];
    if (!page?.mimeType?.replace(/\s/g, "").startsWith(APP_MIME)) {
      throw new Error(`${uri} is not an MCP App page.`);
    }
    const ui = page._meta?.ui ?? {};
    return {
      html: page.text ?? new TextDecoder().decode(fromBase64(page.blob ?? "")),
      domains: ui.csp ?? {},
      permissions: Object.keys(ui.permissions ?? {}),
    };
  }

  /** Tells a server that keeps sessions that this one is over. */
  close() {
    if (!this.session) return;
    const headers: [string, string][] = [
      ...this.signIn.headers(),
      ["Mcp-Session-Id", this.session],
    ];
    if (this.version) headers.push(["MCP-Protocol-Version", this.version]);
    httpRequest(this.url, { method: "DELETE", headers }).catch(() => {});
  }
}
