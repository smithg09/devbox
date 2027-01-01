import {
  Empty,
  LIST_COLUMNS,
  Pane,
  PaneText,
  PickList,
  PickRow,
  Split,
  Status,
  textFacts,
  Workspace,
} from "@/components/Pane";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { isTauri } from "@/utils/isTauri";
import { Button, Code, Group, NumberInput, Text } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { TbWebhook } from "react-icons/tb";

interface WebhookRequest {
  id: number;
  method: string;
  path: string;
  timestamp: string;
  headers: Record<string, string>;
  body: string;
}

let counter = 0;

export default function WebhookInspector() {
  const [port, setPort] = useState<number>(9001);
  const [running, setRunning] = useState(false);
  const [requests, setRequests] = useState<WebhookRequest[]>([]);
  const [selected, setSelected] = useState<WebhookRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const stopRef = useRef<(() => void) | null>(null);

  const startServer = async () => {
    setErrorMsg("");
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const { listen } = await import("@tauri-apps/api/event");
        await invoke("start_webhook_server", { port });
        const unlisten = await listen<WebhookRequest>(
          "webhook-request",
          (e: { payload: WebhookRequest }) => {
            const req = { ...e.payload, id: ++counter, timestamp: new Date().toLocaleTimeString() };
            setRequests(prev => [req, ...prev.slice(0, 199)]);
          }
        );
        stopRef.current = async () => {
          unlisten();
          try {
            await invoke("stop_webhook_server");
          } catch (_e) {
            /* ignore stop errors */
          }
        };
        setRunning(true);
      } catch (e: any) {
        setErrorMsg(e?.message ?? "Failed to start server");
      }
    }
  };

  const stopServer = async () => {
    stopRef.current?.();
    stopRef.current = null;
    setRunning(false);
  };

  useEffect(
    () => () => {
      stopRef.current?.();
    },
    []
  );

  if (!isTauri()) {
    return (
      <Empty icon={<TbWebhook />}>
        Webhook Inspector opens a port on your computer, so it needs the desktop app. Download it
        from the sidebar.
      </Empty>
    );
  }

  return (
    <Workspace>
      <Group gap={12}>
        <NumberInput
          aria-label="Port"
          prefix="Port "
          value={port}
          onChange={v => setPort(Number(v))}
          min={1024}
          max={65535}
          w={130}
          disabled={running}
        />
        {running ? (
          <Button variant="danger" onClick={stopServer}>
            Stop listening
          </Button>
        ) : (
          <Button onClick={startServer}>Start listening</Button>
        )}
        {running && (
          <Text size="sm" c="dimmed">
            Send requests to <Code>http://localhost:{port}</Code>
          </Text>
        )}
        {errorMsg && (
          <Text size="sm" c="red.3" role="alert">
            {errorMsg}
          </Text>
        )}
      </Group>
      <Split columns={LIST_COLUMNS}>
        <Pane
          label={
            <>
              Requests
              <Status tone={running ? "on" : "off"}>{running ? "Listening" : "Stopped"}</Status>
            </>
          }
          action={
            <Button
              size="xs"
              variant="subtle"
              color="red"
              disabled={!requests.length}
              onClick={() => {
                setRequests([]);
                setSelected(null);
              }}
            >
              Clear requests
            </Button>
          }
          footer={`${requests.length} received`}
        >
          {requests.length === 0 ? (
            <Empty>
              {running ? "Waiting for the first request." : "Start listening to log requests."}
            </Empty>
          ) : (
            <PickList>
              {requests.map(r => (
                <PickRow key={r.id} selected={selected?.id === r.id} onClick={() => setSelected(r)}>
                  <Text size="sm" truncate>
                    <Text span inherit fw={640} c="green.3">
                      {r.method}
                    </Text>{" "}
                    {r.path}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {r.timestamp}
                  </Text>
                </PickRow>
              ))}
            </PickList>
          )}
        </Pane>
        {selected ? (
          <Split rows="minmax(0, 2fr) minmax(0, 3fr)">
            <Pane label="Headers" footer={`${selected.method} ${selected.path}`}>
              <PaneText
                aria-label="Headers"
                readOnly
                value={Object.entries(selected.headers)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join("\n")}
              />
            </Pane>
            <Pane label="Body" footer={textFacts(selected.body)}>
              <MonacoEditor
                language="json"
                value={(() => {
                  try {
                    return JSON.stringify(JSON.parse(selected.body), null, 2);
                  } catch {
                    return selected.body;
                  }
                })()}
                extraOptions={{ readOnly: true }}
              />
            </Pane>
          </Split>
        ) : (
          <Empty icon={<TbWebhook />}>Choose a request to read its headers and body.</Empty>
        )}
      </Split>
    </Workspace>
  );
}
