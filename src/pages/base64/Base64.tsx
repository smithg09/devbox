import { receive } from "@/utils/handoff";
import { Pane, PaneText, Split, Workspace, textFacts } from "@/components/Pane";
import { CopyButton } from "@/components/CopyButton";
import { Checkbox, Group, SegmentedControl, Text } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useState } from "react";

type Mode = "encode" | "decode" | "auto";

const toUrlSafe = (s: string, enabled: boolean) =>
  enabled ? s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/u, "") : s;
const fromUrlSafe = (s: string, enabled: boolean) =>
  enabled ? s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4) : s;

export default function Base64() {
  const [execMode, setExecMode] = useState<Mode>("auto");
  const [input, setInput] = useState(() => receive("/base64") ?? "");
  const [output, setOutput] = useState("");
  const [urlSafe, setUrlSafe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [debouncedInput] = useDebouncedValue(input, 250);

  const detectMode = (value: string): Mode => {
    if (!value) return "encode";
    // crude detection
    if (/^[A-Za-z0-9+/_-]+={0,2}$/u.test(value) && value.length % 4 === 0) return "decode";
    return "encode";
  };

  const encode = (val: string) => {
    try {
      const base = btoa(val);
      let transformed = toUrlSafe(base, urlSafe);
      setOutput(transformed);
      setError(null);
    } catch (e: any) {
      setError(e.message || "Failed to encode");
    }
  };

  const decode = (val: string) => {
    try {
      const padded = fromUrlSafe(val.replace(/\s+/g, ""), urlSafe);
      setOutput(atob(padded));
      setError(null);
    } catch (e: any) {
      setError(e.message || "Failed to decode");
    }
  };

  const transform = (raw: string) => {
    const effectiveMode = execMode === "auto" ? detectMode(raw) : execMode;
    if (effectiveMode === "encode") encode(raw);
    else decode(raw);
  };

  useEffect(() => {
    transform(debouncedInput);
  }, [debouncedInput, execMode, urlSafe]);

  return (
    <Workspace>
      <Group gap="md">
        <SegmentedControl
          size="xs"
          value={execMode}
          onChange={e => setExecMode(e as Mode)}
          data={[
            { label: "Detect", value: "auto" },
            { label: "Encode", value: "encode" },
            { label: "Decode", value: "decode" },
          ]}
        />
        <Checkbox
          size="xs"
          label="URL-safe"
          checked={urlSafe}
          onChange={e => setUrlSafe(e.currentTarget.checked)}
        />
        {error && (
          <Text size="sm" c="red.3" role="alert">
            {error}
          </Text>
        )}
      </Group>
      <Split>
        <Pane label="Input" footer={textFacts(input)}>
          <PaneText
            aria-label="Input"
            placeholder="Paste text or Base64"
            value={input}
            onChange={e => setInput(e.currentTarget.value)}
          />
        </Pane>
        <Pane
          label="Result"
          footer={textFacts(output)}
          action={<CopyButton fullWidth={false} value={output} label="Copy result" />}
        >
          <PaneText aria-label="Result" value={output} readOnly />
        </Pane>
      </Split>
    </Workspace>
  );
}
