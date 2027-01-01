import { APP_CONFIG } from "@/constants/app";
import { confirmDialog } from "@/utils/confirm";
import { isTauri } from "@/utils/isTauri";
import { openExternal } from "@/utils/openExternal";
import { useEffect, useRef, useState } from "react";
import { McpClient } from "../client";
import classes from "../mcp.module.css";
import { AppDomains, AppResource, LogEntry, McpTool, ToolResult } from "../types";

const VERSION = "2026-01-26";

/** DevBox's own look, offered to apps that want to match it. */
const STYLE = {
  "--color-background-primary": "#181818",
  "--color-background-secondary": "#242424",
  "--color-background-tertiary": "#2a2a2a",
  "--color-text-primary": "#ececec",
  "--color-text-secondary": "#a9a9a9",
  "--color-text-tertiary": "#8a8a8a",
  "--color-text-danger": "#ffa796",
  "--color-text-success": "#8fdcb4",
  "--color-border-primary": "#3a3a3a",
  "--color-border-secondary": "#ffffff14",
  "--color-ring-primary": "#9fb0ff",
  "--font-sans": "system-ui, sans-serif",
  "--font-mono": "ui-monospace, Menlo, monospace",
  "--border-radius-sm": "6px",
  "--border-radius-md": "8px",
  "--border-radius-lg": "12px",
};

// The server writes these lists, so anything that could end a directive is thrown away.
const ORIGIN = /^(https?|wss?):\/\/(\*\.)?[a-z0-9.-]+(:(\d+|\*))?(\/[\w\-./%~]*)?$/i;
const origins = (list?: string[]) =>
  (Array.isArray(list) ? list : []).filter(d => typeof d === "string" && ORIGIN.test(d)).join(" ");

/** An app reaches only the addresses its server declared. */
export function contentPolicy(domains: AppDomains): string {
  const files = origins(domains.resourceDomains);
  // Code the page makes itself (eval, blob workers) is allowed, as in the reference host.
  // It runs with the same limits as the rest of the page.
  return [
    "default-src 'none'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data: ${files}`,
    `style-src 'self' 'unsafe-inline' blob: data: ${files}`,
    `img-src 'self' data: blob: ${files}`,
    `font-src 'self' data: blob: ${files}`,
    `media-src 'self' data: blob: ${files}`,
    `worker-src 'self' blob: ${files}`,
    `connect-src ${origins(domains.connectDomains) || "'none'"}`,
    `frame-src ${origins(domains.frameDomains) || "'none'"}`,
    `base-uri ${origins(domains.baseUriDomains) || "'self'"}`,
    "object-src 'none'",
  ].join("; ");
}

/** A frame without an origin has no storage, and touching it throws. This stands in for it. */
const STORAGE = `<script>for (const name of ["localStorage", "sessionStorage"]) {
  try { window[name]; } catch {
    const kept = new Map();
    Object.defineProperty(window, name, { value: {
      getItem: k => kept.get(String(k)) ?? null,
      setItem: (k, v) => void kept.set(String(k), String(v)),
      removeItem: k => void kept.delete(String(k)),
      clear: () => kept.clear(),
      key: i => [...kept.keys()][i] ?? null,
      get length() { return kept.size; },
    } });
  }
}</script>`;

type Props = {
  client: McpClient;
  tool: McpTool;
  app: AppResource;
  args: unknown;
  /** Left out while the tool is still running. */
  result?: ToolResult;
  expanded: boolean;
  onExpand: (expanded: boolean) => void;
  log: (from: LogEntry["from"], title: string, payload: unknown) => void;
};

/** Runs an app in a sandboxed frame and answers what it asks for. */
export function AppFrame(props: Props) {
  const { app } = props;
  const frame = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string>();
  const [height, setHeight] = useState<number>();
  const [ready, setReady] = useState(false);
  const sent = useRef({ input: false, result: false });
  // The listener is attached once and always reads the newest props.
  const now = useRef(props);
  now.current = props;

  const post = (message: object) =>
    // The frame has no origin of its own to name here. Only its window receives this.
    frame.current?.contentWindow?.postMessage({ jsonrpc: "2.0", ...message }, "*");

  useEffect(() => {
    if (!isTauri()) return;
    const id = crypto.randomUUID();
    const api = import("@tauri-apps/api/core");
    api.then(async ({ invoke, convertFileSrc }) => {
      await invoke("mcp_app_open", {
        id,
        html: `<!DOCTYPE html>${STORAGE}${app.html}`,
        policy: contentPolicy(app.domains),
      });
      setSrc(convertFileSrc(id, "mcpapp"));
    });
    return () => void api.then(({ invoke }) => invoke("mcp_app_close", { id }));
  }, [app]);

  useEffect(() => {
    const answer = async (method: string, params: any): Promise<object> => {
      const { client, tool, expanded, onExpand, log } = now.current;
      switch (method) {
        case "ui/initialize":
          return {
            protocolVersion: VERSION,
            hostInfo: { name: "DevBox", version: APP_CONFIG.VERSION },
            hostCapabilities: {
              openLinks: {},
              serverTools: {},
              serverResources: {},
              logging: {},
              message: { text: {} },
              updateModelContext: { text: {}, structuredContent: {} },
              sandbox: { csp: app.domains, permissions: {} },
            },
            hostContext: {
              toolInfo: { tool },
              theme: "dark",
              styles: { variables: STYLE },
              displayMode: expanded ? "fullscreen" : "inline",
              availableDisplayModes: ["inline", "fullscreen"],
              containerDimensions: { maxWidth: frame.current?.clientWidth },
              locale: navigator.language,
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              userAgent: "DevBox",
              platform: isTauri() ? "desktop" : "web",
            },
          };
        case "ping":
          return {};
        case "tools/call": {
          const wanted = client.tools.find(t => t.name === params?.name);
          const visible = wanted?._meta?.ui?.visibility ?? ["model", "app"];
          if (!wanted || !visible.includes("app")) {
            throw new Error(`Apps can't call ${params?.name}.`);
          }
          return client.callTool(params.name, params.arguments ?? {});
        }
        case "resources/read":
          return client.request("resources/read", { uri: params?.uri });
        case "ui/open-link": {
          const url = new URL(params?.url);
          if (!["https:", "http:"].includes(url.protocol)) throw new Error("Only web links open.");
          const agreed = await confirmDialog(`The app wants to open ${url.href}`, {
            title: "Open this link?",
            okLabel: "Open link",
          });
          if (!agreed) throw new Error("The link was not opened.");
          await openExternal(url.href);
          return {};
        }
        case "ui/request-display-mode": {
          const mode = params?.mode === "fullscreen" ? "fullscreen" : "inline";
          onExpand(mode === "fullscreen");
          return { mode };
        }
        case "ui/message":
        case "ui/update-model-context":
          // There is no chat here. The log shows what a chat would have been given.
          log("app", method, params);
          return {};
        default:
          throw Object.assign(new Error(`DevBox doesn't support ${method}.`), { code: -32601 });
      }
    };

    const onMessage = async (event: MessageEvent) => {
      const source = frame.current?.contentWindow;
      if (!source || event.source !== source || event.data?.jsonrpc !== "2.0") return;
      const { id, method, params } = event.data;
      if (!method) return;
      if (id === undefined) {
        if (method === "ui/notifications/initialized") setReady(true);
        else if (method === "ui/notifications/size-changed") {
          const next = Number(params?.height);
          if (next > 0) setHeight(Math.min(Math.ceil(next), 6000));
        } else now.current.log("app", method, params);
        return;
      }
      if (method !== "ping") now.current.log("app", method, event.data);
      try {
        post({ id, result: await answer(method, params) });
      } catch (e: any) {
        post({ id, error: { code: e?.code ?? -32000, message: e?.message ?? String(e) } });
      }
    };

    window.addEventListener("message", onMessage);
    return () => {
      post({ id: "teardown", method: "ui/resource-teardown", params: { reason: "closed" } });
      window.removeEventListener("message", onMessage);
    };
  }, [app]);

  // The input goes first and only once, then the result when the tool is done.
  useEffect(() => {
    if (!ready) return;
    if (!sent.current.input) {
      sent.current.input = true;
      post({ method: "ui/notifications/tool-input", params: { arguments: props.args } });
    }
    if (props.result && !sent.current.result) {
      sent.current.result = true;
      post({ method: "ui/notifications/tool-result", params: props.result });
    }
  }, [ready, props.result]);

  useEffect(() => {
    if (!ready) return;
    const displayMode = props.expanded ? "fullscreen" : "inline";
    post({ method: "ui/notifications/host-context-changed", params: { displayMode } });
  }, [props.expanded]);

  // In the browser the policy goes into the page, ahead of anything the page brings.
  const page = isTauri()
    ? { src }
    : {
        srcDoc: `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="${contentPolicy(app.domains)}">${STORAGE}${app.html}`,
      };
  if (isTauri() && !src) return null;
  return (
    <div className={classes.app}>
      <iframe
        ref={frame}
        title={`${props.tool.title ?? props.tool.name} app`}
        // Without allow-same-origin the page can't reach DevBox or its storage.
        sandbox="allow-scripts allow-forms"
        referrerPolicy="no-referrer"
        style={{ height: props.expanded ? "100%" : height }}
        {...page}
      />
    </div>
  );
}
