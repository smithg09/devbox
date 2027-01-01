import { CopyButton } from "@/components/CopyButton";
import { formatBytes, Pane, PaneText, Split, textFacts } from "@/components/Pane";
import { toBase64 } from "@/utils/http";
import { Button, FileButton, NativeSelect, SegmentedControl, Text, TextInput } from "@mantine/core";
import { useEffect, useMemo, useState } from "react";
import classes from "./Digests.module.css";

export type Digest = (data: Uint8Array) => Promise<Uint8Array>;

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

/** Text or a file on the left, every digest of it on the right, and one to compare with. */
export function Digests({
  noun,
  plural,
  digests,
  blocked,
  start = "",
  compareLabel,
}: {
  noun: string;
  plural: string;
  digests: { name: string; note?: string; run: Digest }[];
  /** Says what is missing, when nothing can be worked out yet. */
  blocked?: string;
  start?: string;
  compareLabel: string;
}) {
  const [from, setFrom] = useState<"text" | "file">("text");
  const [text, setText] = useState(start);
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState("hex");
  const [expected, setExpected] = useState("");
  const [results, setResults] = useState<Record<string, Uint8Array>>({});
  const [error, setError] = useState("");

  const source = from === "text" ? text : file;
  useEffect(() => {
    let stale = false;
    setError("");
    if (blocked || source === null || source === "") {
      setResults({});
      return;
    }
    const work = async () => {
      const data =
        typeof source === "string"
          ? new TextEncoder().encode(source)
          : new Uint8Array(await source.arrayBuffer());
      if (source instanceof File) setResults({});
      for (const { name, run } of digests) {
        const value = await run(data);
        if (stale) return;
        setResults(prev => ({ ...prev, [name]: value }));
      }
    };
    work().catch(e => !stale && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      stale = true;
    };
  }, [source, digests, blocked]);

  const shown = useMemo(
    () =>
      digests.map(({ name, note }) => {
        const bytes = results[name];
        if (!bytes) return { name, note, value: "", match: false };
        const hex = toHex(bytes);
        const base64 = toBase64(bytes);
        const value = format === "base64" ? base64 : format === "upper" ? hex.toUpperCase() : hex;
        // People paste digests with colons, a "sha256=" in front or a file name behind.
        const wanted = expected
          .trim()
          .replace(/^[\w-]+[:=](?=\S{16})/, "")
          .split(/\s/)[0];
        const match =
          wanted !== "" && (wanted.replace(/:/g, "").toLowerCase() === hex || wanted === base64);
        return { name, note, value, match };
      }),
    [digests, results, format, expected]
  );
  const ready = shown.every(s => s.value);
  const matched = shown.find(s => s.match);

  return (
    <Split columns="minmax(0, 2fr) minmax(0, 3fr)">
      <Pane
        label={
          <SegmentedControl
            size="xs"
            value={from}
            onChange={v => setFrom(v as "text" | "file")}
            data={[
              { value: "text", label: "Text" },
              { value: "file", label: "File" },
            ]}
          />
        }
        footer={
          from === "text"
            ? textFacts(text)
            : file
              ? `${file.name}, ${formatBytes(file.size)}`
              : "No file chosen"
        }
      >
        {from === "text" ? (
          <PaneText
            aria-label="Text"
            placeholder="Type or paste text"
            value={text}
            onChange={e => setText(e.currentTarget.value)}
          />
        ) : (
          <div
            className={classes.file}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              setFile(e.dataTransfer?.files[0] ?? null);
            }}
          >
            <p>{file ? file.name : "Drop a file here. It stays on this device."}</p>
            <FileButton onChange={setFile}>
              {props => (
                <Button variant={file ? "light" : "filled"} size="xs" {...props}>
                  {file ? "Choose another file" : "Choose a file"}
                </Button>
              )}
            </FileButton>
          </div>
        )}
      </Pane>
      <Pane
        label={plural}
        action={
          <>
            <NativeSelect
              size="xs"
              aria-label="Format"
              value={format}
              onChange={e => setFormat(e.currentTarget.value)}
              data={[
                { value: "hex", label: "Hex" },
                { value: "upper", label: "Hex, uppercase" },
                { value: "base64", label: "Base64" },
              ]}
            />
            <CopyButton
              fullWidth={false}
              disabled={!ready}
              label="Copy all"
              value={shown.map(s => `${s.name}: ${s.value}`).join("\n")}
            />
          </>
        }
      >
        <div className={classes.results}>
          <TextInput
            label={compareLabel}
            placeholder={`Paste a ${noun.toLowerCase()} to compare`}
            spellCheck={false}
            value={expected}
            onChange={e => setExpected(e.currentTarget.value)}
            styles={{ input: { fontFamily: "var(--mono)" } }}
          />
          {(error || (expected.trim() && ready)) && (
            <Text size="sm" mt={8} c={matched && !error ? "green.3" : "red.3"} role="status">
              {error || (matched ? `Matches ${matched.name}.` : "None of these match it.")}
            </Text>
          )}
          <ul>
            {shown.map(s => (
              <li key={s.name} data-match={s.match || undefined}>
                <div>
                  <b>{s.name}</b>
                  {s.note && <span>{s.note}</span>}
                  {s.value && (
                    <CopyButton value={s.value} variant="subtle" fullWidth={false} label="Copy" />
                  )}
                </div>
                <output>
                  {s.value || (blocked ?? `Waiting for ${from === "text" ? "text" : "a file"}`)}
                </output>
              </li>
            ))}
          </ul>
        </div>
      </Pane>
    </Split>
  );
}
