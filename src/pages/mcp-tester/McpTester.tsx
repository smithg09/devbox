import { MonacoEditor } from "@/components/Monaco/Editor";
import {
  Empty,
  LIST_COLUMNS,
  Pane,
  PickList,
  PickRow,
  Split,
  Status,
  Workspace,
} from "@/components/Pane";
import { Button, Group, SegmentedControl, Stack, Text, TextInput, Tooltip } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { TbAppWindow, TbPlugConnected } from "react-icons/tb";
import { McpClient, Progress, SignInNeeded } from "./client";
import { AppFrame } from "./components/AppFrame";
import { ArgumentsForm, startingArgs } from "./components/ArgumentsForm";
import { ResultView } from "./components/ResultView";
import { Auth, NO_AUTH, SignInPanel } from "./components/SignInPanel";
import classes from "./mcp.module.css";
import { ClientIdNeeded, refresh, SignIn, signIn } from "./oauth";
import { AppResource, appUri, LogEntry, McpTool, ToolResult } from "./types";

const EXAMPLE_SERVER = "https://app.mockmcp.com/servers/fpFnWsRviXla/mcp";

type Call = {
  id: string;
  tool: McpTool;
  args: Record<string, unknown>;
  app?: AppResource;
  appError?: string;
  result?: ToolResult;
  error?: string;
  progress?: Progress;
  ms?: number;
};

// Kept in memory, so leaving the tool and coming back doesn't sign anyone out.
const kept: { url: string; auth: Auth; signedIn?: SignIn } = { url: EXAMPLE_SERVER, auth: NO_AUTH };

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};

export default function McpTester() {
  const [url, setUrl] = useState(kept.url);
  const [auth, setAuth] = useState<Auth>(kept.auth);
  const [showAuth, setShowAuth] = useState(kept.auth.mode !== "none");
  const [client, setClient] = useState<McpClient | null>(null);
  const [busy, setBusy] = useState<"connecting" | "signing-in" | null>(null);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [tool, setTool] = useState<McpTool | null>(null);
  const [args, setArgs] = useState("{}");
  const [argsView, setArgsView] = useState<"form" | "json">("form");
  const [call, setCall] = useState<Call | null>(null);
  const [view, setView] = useState<"result" | "app" | "raw">("result");
  const [expanded, setExpanded] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [showLog, setShowLog] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const callAbort = useRef<AbortController | null>(null);

  const addLog = (from: LogEntry["from"], title: string, payload: unknown) =>
    setLog(prev => [
      {
        id: crypto.randomUUID(),
        from,
        title,
        time: new Date().toLocaleTimeString(),
        payload: JSON.stringify(payload, null, 2) ?? "",
      },
      ...prev.slice(0, 99),
    ]);

  const changeAuth = (next: Auth) => {
    if (next.mode !== auth.mode) kept.signedIn = undefined;
    kept.auth = next;
    setAuth(next);
  };

  const changeUrl = (next: string) => {
    // A token belongs to the server it was given for. It must not travel to another one.
    if (originOf(next) !== originOf(kept.url)) {
      kept.signedIn = undefined;
      setChallenge(null);
    }
    kept.url = next;
    setUrl(next);
  };

  const authHeaders = (): [string, string][] => {
    const { mode, token, headerName, headerValue } = kept.auth;
    if (mode === "oauth" && kept.signedIn) {
      return [["Authorization", `Bearer ${kept.signedIn.accessToken}`]];
    }
    if (mode === "bearer" && token.trim()) return [["Authorization", `Bearer ${token.trim()}`]];
    if (mode === "header" && headerName.trim() && headerValue) {
      return [[headerName.trim(), headerValue]];
    }
    return [];
  };

  useEffect(
    () => () => {
      abort.current?.abort();
      callAbort.current?.abort();
    },
    []
  );

  const disconnect = () => {
    callAbort.current?.abort();
    client?.close();
    setClient(null);
    setTool(null);
    setCall(null);
    setExpanded(false);
  };

  /** Shows the way out of a failure, when there is one. */
  const fail = (e: unknown) => {
    if (e instanceof SignInNeeded) {
      setChallenge(e.challenge);
      setShowAuth(true);
      if (kept.auth.mode === "none") changeAuth({ ...kept.auth, mode: "oauth" });
      return e.message;
    }
    if (e instanceof ClientIdNeeded) {
      setShowAuth(true);
      return `${e.message} Register DevBox with the server using ${e.redirect} as its redirect address, then enter the ID.`;
    }
    const message = e instanceof Error ? e.message : String(e);
    return /failed to fetch|load failed/i.test(message)
      ? "DevBox couldn't reach this server. Check the address, and that the server allows requests from a browser."
      : message;
  };

  const connect = async () => {
    abort.current?.abort();
    const control = new AbortController();
    abort.current = control;
    disconnect();
    setBusy("connecting");
    setError("");
    setChallenge(null);
    try {
      const next = new McpClient(
        new URL(url.trim()).href,
        {
          headers: authHeaders,
          refresh: async () => {
            if (kept.auth.mode !== "oauth" || !kept.signedIn) return false;
            kept.signedIn = await refresh(kept.signedIn);
            return Boolean(kept.signedIn);
          },
        },
        addLog
      );
      await next.connect(control.signal);
      setClient(next);
      setShowAuth(false);
    } catch (e) {
      if (!control.signal.aborted) setError(fail(e));
    } finally {
      if (abort.current === control) setBusy(null);
    }
  };

  const startSignIn = async () => {
    abort.current?.abort();
    const control = new AbortController();
    abort.current = control;
    setBusy("signing-in");
    setError("");
    try {
      kept.signedIn = await signIn(url.trim(), challenge ?? "", auth, control.signal);
      await connect();
    } catch (e) {
      if (!control.signal.aborted) setError(fail(e));
    } finally {
      if (abort.current === control) setBusy(null);
    }
  };

  const cancel = () => {
    abort.current?.abort();
    setBusy(null);
  };

  const choose = (next: McpTool) => {
    callAbort.current?.abort();
    setTool(next);
    setArgs(JSON.stringify(startingArgs(next.inputSchema), null, 2));
    setArgsView("form");
    setCall(null);
    setExpanded(false);
  };

  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(args);
  } catch {
    parsed = null;
  }

  const running = Boolean(call && !call.result && !call.error);

  const runTool = async () => {
    if (!client || !tool || !parsed) return;
    callAbort.current?.abort();
    const control = new AbortController();
    callAbort.current = control;
    const id = crypto.randomUUID();
    const uri = appUri(tool);
    const patch = (change: Partial<Call>) =>
      setCall(prev => (prev?.id === id ? { ...prev, ...change } : prev));
    setCall({ id, tool, args: parsed });
    setView(uri ? "app" : "result");
    if (uri) {
      client.readApp(uri).then(
        app => patch({ app }),
        e => patch({ appError: e?.message ?? String(e) })
      );
    }
    const start = performance.now();
    try {
      const result = await client.callTool(tool.name, parsed, {
        signal: control.signal,
        onProgress: progress => patch({ progress }),
      });
      patch({ result, ms: performance.now() - start });
    } catch (e) {
      patch({
        error: control.signal.aborted ? "You stopped this call." : fail(e),
        ms: performance.now() - start,
      });
    }
  };

  const fields = Object.keys(tool?.inputSchema?.properties ?? {});
  const hints = [
    tool?.annotations?.readOnlyHint && "Only reads",
    tool?.annotations?.destructiveHint && "Can change or delete data",
  ].filter(Boolean);

  const signInButton = challenge !== null && auth.mode === "oauth" && !busy;

  return (
    <Workspace>
      <Stack gap={10}>
        <Group gap={8} wrap="nowrap">
          <TextInput
            aria-label="Server address"
            placeholder="https://example.com/mcp"
            value={url}
            disabled={Boolean(client)}
            onChange={e => changeUrl(e.currentTarget.value)}
            onKeyDown={e => e.key === "Enter" && !client && !busy && connect()}
            style={{ flex: 1 }}
            styles={{ input: { fontFamily: "var(--mono)" } }}
          />
          {!client && (
            <Button
              variant="light"
              aria-expanded={showAuth}
              onClick={() => setShowAuth(open => !open)}
            >
              Sign-in options
            </Button>
          )}
          {client ? (
            <Button variant="danger" onClick={disconnect}>
              Disconnect
            </Button>
          ) : busy ? (
            <Button variant="light" onClick={cancel}>
              Cancel
            </Button>
          ) : (
            <Button variant={signInButton ? "light" : "filled"} onClick={connect}>
              Connect
            </Button>
          )}
        </Group>
        {showAuth && !client && <SignInPanel auth={auth} onChange={changeAuth} />}
        {(error || busy) && (
          <Group gap={12}>
            <Text size="sm" c={busy ? "dimmed" : "red.3"} role={busy ? "status" : "alert"}>
              {busy === "signing-in"
                ? "Finish signing in in your browser."
                : busy
                  ? "Connecting to the server."
                  : error}
            </Text>
            {signInButton && (
              <Button size="xs" onClick={startSignIn}>
                Sign in with browser
              </Button>
            )}
          </Group>
        )}
      </Stack>
      <Split rows={showLog ? "minmax(0, 1fr) minmax(0, 240px)" : "minmax(0, 1fr) auto"}>
        {client ? (
          <Split columns={expanded ? "minmax(0, 1fr)" : LIST_COLUMNS}>
            {!expanded && (
              <Pane
                label={
                  <>
                    <span className={classes.server}>
                      {client.server.title ?? client.server.name ?? "Tools"}
                    </span>
                    <Status tone="on">Connected</Status>
                  </>
                }
                footer={`${client.tools.length} ${client.tools.length === 1 ? "tool" : "tools"}`}
              >
                <PickList>
                  {client.tools.map(t => (
                    <PickRow
                      key={t.name}
                      selected={tool?.name === t.name}
                      onClick={() => choose(t)}
                      action={
                        appUri(t) && (
                          <Tooltip label="Has an app">
                            <span className={classes.hasApp} role="img" aria-label="Has an app">
                              <TbAppWindow size={16} />
                            </span>
                          </Tooltip>
                        )
                      }
                    >
                      <Text size="sm" fw={560}>
                        {t.title ?? t.annotations?.title ?? t.name}
                      </Text>
                      {t.description && (
                        <Text size="xs" c="dimmed" lineClamp={2}>
                          {t.description}
                        </Text>
                      )}
                    </PickRow>
                  ))}
                </PickList>
              </Pane>
            )}
            {tool ? (
              <Split
                rows={
                  expanded
                    ? "minmax(0, 1fr)"
                    : argsView === "json"
                      ? "minmax(0, 1fr) minmax(0, 1fr)"
                      : "fit-content(52%) minmax(0, 1fr)"
                }
              >
                {!expanded && (
                  <Pane
                    label={tool.name}
                    action={
                      <>
                        {fields.length > 0 && (
                          <SegmentedControl
                            size="xs"
                            value={argsView}
                            onChange={v => setArgsView(v as "form" | "json")}
                            data={[
                              { label: "Form", value: "form" },
                              { label: "JSON", value: "json" },
                            ]}
                          />
                        )}
                        {running ? (
                          <Button
                            size="xs"
                            variant="danger"
                            onClick={() => callAbort.current?.abort()}
                          >
                            Stop call
                          </Button>
                        ) : (
                          <Button size="xs" disabled={!parsed} onClick={runTool}>
                            Call tool
                          </Button>
                        )}
                      </>
                    }
                    footer={hints.length ? hints.join(", ") : undefined}
                  >
                    {argsView === "json" ? (
                      <MonacoEditor language="json" value={args} setValue={v => setArgs(v ?? "")} />
                    ) : (
                      <div className={classes.call}>
                        {tool.description && (
                          <Description key={tool.name} text={tool.description} />
                        )}
                        {!parsed ? (
                          <Text size="sm" c="red.3">
                            The JSON isn&apos;t valid. Fix it there to use the form.
                          </Text>
                        ) : fields.length ? (
                          <ArgumentsForm
                            key={tool.name}
                            schema={tool.inputSchema!}
                            args={parsed}
                            onChange={next => setArgs(JSON.stringify(next, null, 2))}
                          />
                        ) : (
                          <Text size="sm" c="dimmed">
                            This tool takes no arguments.
                          </Text>
                        )}
                      </div>
                    )}
                  </Pane>
                )}
                <Pane
                  label={
                    <>
                      {call ? (
                        <SegmentedControl
                          size="xs"
                          value={view}
                          onChange={v => setView(v as typeof view)}
                          data={[
                            ...(appUri(call.tool) ? [{ label: "App", value: "app" }] : []),
                            { label: "Result", value: "result" },
                            { label: "Raw", value: "raw" },
                          ]}
                        />
                      ) : (
                        "Result"
                      )}
                      {call && (
                        <Status
                          tone={
                            running ? "busy" : call.error || call.result?.isError ? "error" : "on"
                          }
                        >
                          {running
                            ? "Running"
                            : call.error
                              ? "Failed"
                              : call.result?.isError
                                ? "Tool error"
                                : "Done"}
                        </Status>
                      )}
                    </>
                  }
                  action={
                    call?.app &&
                    view === "app" && (
                      <Button size="xs" variant="light" onClick={() => setExpanded(v => !v)}>
                        {expanded ? "Shrink app" : "Enlarge app"}
                      </Button>
                    )
                  }
                  footer={call?.ms !== undefined ? `${Math.round(call.ms)} ms` : undefined}
                >
                  {!call && <Empty>Call the tool to see what it returns.</Empty>}
                  {call?.app && (
                    // Stays mounted behind the other views, so the app keeps its place.
                    <div className={classes.fill} hidden={view !== "app"}>
                      <AppFrame
                        key={call.id}
                        client={client}
                        tool={call.tool}
                        app={call.app}
                        args={call.args}
                        result={call.result}
                        expanded={expanded}
                        onExpand={setExpanded}
                        log={addLog}
                      />
                    </div>
                  )}
                  {call && view === "app" && !call.app && (
                    <Empty>{call.appError ?? "Loading the app."}</Empty>
                  )}
                  {call && view !== "app" && !call.result && (
                    <Empty>
                      {call.error ? (
                        <Text span inherit c="red.3">
                          {call.error}
                        </Text>
                      ) : (
                        progressText(call.progress)
                      )}
                    </Empty>
                  )}
                  {call?.result && view === "result" && <ResultView result={call.result} />}
                  {call?.result && view === "raw" && (
                    <MonacoEditor
                      language="json"
                      value={JSON.stringify(call.result, null, 2)}
                      extraOptions={{ readOnly: true }}
                    />
                  )}
                </Pane>
              </Split>
            ) : (
              <Empty icon={<TbPlugConnected />}>
                {client.tools.length
                  ? "Choose a tool from the list to call it."
                  : "This server has no tools."}
              </Empty>
            )}
          </Split>
        ) : (
          <Empty icon={<TbPlugConnected />}>
            Connect to an MCP server to call its tools and open its apps. The address above is an
            example you can try.
          </Empty>
        )}
        <Pane
          label="Message log"
          action={
            <>
              {showLog && log.length > 0 && (
                <Button size="xs" variant="subtle" color="red" onClick={() => setLog([])}>
                  Clear log
                </Button>
              )}
              <Button size="xs" variant="subtle" onClick={() => setShowLog(v => !v)}>
                {showLog ? "Hide" : "Show"} {log.length} {log.length === 1 ? "message" : "messages"}
              </Button>
            </>
          }
          className={showLog ? undefined : classes.closed}
        >
          <div className={classes.log}>
            {log.map(entry => (
              <details key={entry.id}>
                <summary>
                  <b data-from={entry.from}>
                    {entry.from === "devbox" ? "Sent" : entry.from === "app" ? "App" : "Received"}
                  </b>
                  <span>{entry.title}</span>
                  <time>{entry.time}</time>
                </summary>
                <pre>{entry.payload}</pre>
              </details>
            ))}
          </div>
        </Pane>
      </Split>
    </Workspace>
  );
}

function progressText(p?: Progress): string {
  if (!p) return "Waiting for the tool to finish.";
  const amount = p.total ? `${Math.round((p.progress / p.total) * 100)}%` : `Step ${p.progress}`;
  return p.message ? `${p.message} (${amount})` : amount;
}

/** Some servers write a page of instructions here. It opens on request and never hides the form. */
function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 260;
  return (
    <div className={classes.description}>
      <p data-clamped={(long && !open) || undefined}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen(v => !v)}>
          {open ? "Show less" : "Show full description"}
        </button>
      )}
    </div>
  );
}
