import { Empty, Pane, Split, Status, Workspace } from "@/components/Pane";
import classes from "./sse.module.css";
import { ActionIcon, Button, Group, Stack, Switch, Text, TextInput } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { BsBroadcast, BsX } from "react-icons/bs";
import { TbPlus } from "react-icons/tb";

interface SseEvent {
  id: number;
  timestamp: string;
  type: string;
  data: string;
  raw: string;
}

interface HeaderRow {
  key: string;
  value: string;
}

const STATUS_TONES = {
  idle: "off",
  connecting: "busy",
  connected: "on",
  error: "error",
  closed: "off",
} as const;

const STATUS_WORDS = {
  idle: "Not connected",
  connecting: "Connecting",
  connected: "Connected",
  error: "Connection failed",
  closed: "Stream closed",
};

export default function SseDebugger() {
  const [url, setUrl] = useState("https://hacker-news.firebaseio.com/v0/updates.json");
  const [headers, setHeaders] = useState<HeaderRow[]>([{ key: "", value: "" }]);
  const [events, setEvents] = useState<SseEvent[]>([]);
  const [status, setStatus] = useState<"idle" | "connecting" | "connected" | "error" | "closed">(
    "idle"
  );
  const [filter, setFilter] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const counterRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [events, autoScroll]);

  const connect = async () => {
    if (abortRef.current) abortRef.current.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setStatus("connecting");
    setErrorMsg("");

    const hdrs: Record<string, string> = { Accept: "text/event-stream" };
    for (const h of headers) {
      if (h.key.trim()) hdrs[h.key.trim()] = h.value.trim();
    }

    try {
      const res = await fetch(url, { headers: hdrs, signal: ac.signal });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      setStatus("connected");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      let done = false;
      while (!done) {
        const { done: d, value } = await reader.read();
        done = d;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const block of parts) {
          if (!block.trim()) continue;
          let type = "message";
          let data = "";
          for (const line of block.split("\n")) {
            if (line.startsWith("event:")) type = line.slice(6).trim();
            else if (line.startsWith("data:")) data += line.slice(5).trim();
          }
          let pretty = data;
          try {
            pretty = JSON.stringify(JSON.parse(data), null, 2);
          } catch (_e) {
            /* not valid JSON, keep raw string */
          }
          const evt: SseEvent = {
            id: ++counterRef.current,
            timestamp: new Date().toLocaleTimeString(),
            type,
            data: pretty,
            raw: block,
          };
          setEvents(prev => [...prev.slice(-499), evt]);
        }
      }
      setStatus("closed");
    } catch (e: any) {
      if (e?.name === "AbortError") {
        setStatus("closed");
      } else {
        setStatus("error");
        setErrorMsg(e?.message ?? "Connection failed");
      }
    }
  };

  const disconnect = () => {
    abortRef.current?.abort();
    setStatus("closed");
  };

  const addHeader = () => setHeaders(h => [...h, { key: "", value: "" }]);
  const removeHeader = (i: number) => setHeaders(h => h.filter((_, j) => j !== i));
  const updateHeader = (i: number, field: "key" | "value", val: string) =>
    setHeaders(h => h.map((row, j) => (j === i ? { ...row, [field]: val } : row)));

  const filtered = filter
    ? events.filter(e => e.type.includes(filter) || e.data.includes(filter))
    : events;

  const isActive = status === "connected" || status === "connecting";

  return (
    <Workspace>
      <Stack gap={8}>
        <Group gap={8} wrap="nowrap">
          <TextInput
            aria-label="Stream address"
            placeholder="https://example.com/events"
            value={url}
            onChange={e => setUrl(e.currentTarget.value)}
            onKeyDown={e => e.key === "Enter" && !isActive && connect()}
            style={{ flex: 1 }}
            styles={{ input: { fontFamily: "var(--mono)" } }}
          />
          {isActive ? (
            <Button variant="danger" onClick={disconnect}>
              Disconnect
            </Button>
          ) : (
            <Button onClick={connect}>Connect</Button>
          )}
        </Group>
        {headers.map((h, i) => (
          <Group key={i} gap={8} wrap="nowrap">
            <TextInput
              aria-label="Header name"
              placeholder="Header name"
              size="xs"
              value={h.key}
              onChange={e => updateHeader(i, "key", e.currentTarget.value)}
              style={{ flex: 1 }}
            />
            <TextInput
              aria-label="Header value"
              placeholder="Value"
              size="xs"
              value={h.value}
              onChange={e => updateHeader(i, "value", e.currentTarget.value)}
              style={{ flex: 2 }}
            />
            <ActionIcon
              variant="subtle"
              color="red"
              aria-label="Remove header"
              onClick={() => removeHeader(i)}
            >
              <BsX size={18} />
            </ActionIcon>
          </Group>
        ))}
        <Group justify="space-between">
          <Button size="xs" variant="subtle" leftSection={<TbPlus size={14} />} onClick={addHeader}>
            Add header
          </Button>
          {errorMsg && (
            <Text size="sm" c="red.3" role="alert">
              {errorMsg}
            </Text>
          )}
        </Group>
      </Stack>
      <Split columns="minmax(0, 1fr)">
        <Pane
          label={
            <>
              Events
              <Status tone={STATUS_TONES[status]}>{STATUS_WORDS[status]}</Status>
            </>
          }
          action={
            <>
              <Switch
                size="xs"
                label="Auto-scroll"
                checked={autoScroll}
                onChange={e => setAutoScroll(e.currentTarget.checked)}
              />
              <TextInput
                aria-label="Filter events"
                placeholder="Filter by type or data"
                size="xs"
                value={filter}
                onChange={e => setFilter(e.currentTarget.value)}
                w={190}
              />
              <Button
                size="xs"
                variant="subtle"
                color="red"
                disabled={!events.length}
                onClick={() => setEvents([])}
              >
                Clear events
              </Button>
            </>
          }
          footer={
            filter
              ? `${filtered.length} of ${events.length} events match`
              : `${events.length} ${events.length === 1 ? "event" : "events"}`
          }
        >
          {filtered.length === 0 ? (
            <Empty icon={<BsBroadcast />}>
              {isActive
                ? "Connected. Events appear here as they arrive."
                : "Enter a stream address and connect. Events appear here as they arrive."}
            </Empty>
          ) : (
            <div ref={scrollRef} className={classes.events}>
              {filtered.map(evt => (
                <div key={evt.id} className={classes.event}>
                  <time>{evt.timestamp}</time>
                  <span>{evt.type}</span>
                  <pre>{evt.data}</pre>
                </div>
              ))}
            </div>
          )}
        </Pane>
      </Split>
    </Workspace>
  );
}
