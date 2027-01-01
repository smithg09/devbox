import { CopyButton } from "@/components/CopyButton";
import { Empty, Pane, PaneText, Split, Status, Workspace } from "@/components/Pane";
import { Button, Checkbox, Group, Modal, SegmentedControl, Text, TextInput } from "@mantine/core";
import { useEffect, useMemo, useState } from "react";
import { BsSearch } from "react-icons/bs";
import { CheatSheet } from "./CheatSheet";
import { PatternLibrary } from "./PatternLibrary";
import classes from "./RegexAdvanced.module.css";
import { RegexDiagram } from "./RegexDiagram";
import { RegexEngine } from "./RegexEngine";
import { RegexFlags, RegexTestResult } from "./types";

type View = "matches" | "groups" | "diagram";

const FLAGS: { key: keyof RegexFlags; label: string }[] = [
  { key: "global", label: "All matches (g)" },
  { key: "ignoreCase", label: "Ignore case (i)" },
  { key: "multiline", label: "Multiline (m)" },
  { key: "dotAll", label: "Dot matches new lines (s)" },
  { key: "unicode", label: "Unicode (u)" },
  { key: "sticky", label: "Sticky (y)" },
];

export default function RegexTester() {
  const [view, setView] = useState<View>("matches");
  const [open, setOpen] = useState<"cheatsheet" | "patterns" | null>(null);
  const [pattern, setPattern] = useState("(?:[a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,}");
  const [input, setInput] = useState(
    "Docs are at docs.example.com and status.example.org.\nMail goes to mail.example.net."
  );
  const [flags, setFlags] = useState<RegexFlags>({
    global: true,
    ignoreCase: false,
    multiline: false,
    dotAll: false,
    unicode: false,
    sticky: false,
  });
  const [result, setResult] = useState<RegexTestResult>({
    matches: [],
    groups: [],
    performance: { executionTime: 0, matchCount: 0, iterations: 0 },
  });

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const next = await RegexEngine.testRegex(pattern, input, flags);
      if (current) setResult(next);
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [pattern, input, flags]);

  const count = result.matches.length;

  // The text again, with each match marked where it was found.
  const marked = useMemo(() => {
    const parts: React.ReactNode[] = [];
    let last = 0;
    result.matches.forEach((match, i) => {
      if (match.start < last || match.end > input.length) return;
      parts.push(input.slice(last, match.start));
      parts.push(<mark key={i}>{input.slice(match.start, match.end)}</mark>);
      last = match.end;
    });
    parts.push(input.slice(last));
    return parts;
  }, [result, input]);

  return (
    <Workspace>
      <div className={classes.top}>
        <TextInput
          aria-label="Regular expression"
          placeholder="\\d{4}-\\d{2}-\\d{2}"
          value={pattern}
          onChange={e => setPattern(e.currentTarget.value)}
          error={result.error}
          spellCheck={false}
          styles={{ input: { fontFamily: "var(--mono)", color: "var(--code-key)" } }}
        />
        <Group justify="space-between" gap="8px 18px">
          <Group gap="8px 18px">
            {FLAGS.map(({ key, label }) => (
              <Checkbox
                key={key}
                size="xs"
                label={label}
                checked={flags[key]}
                onChange={e => {
                  const on = e.currentTarget.checked;
                  setFlags(prev => ({ ...prev, [key]: on }));
                }}
              />
            ))}
          </Group>
          <Group gap={6} ml="auto">
            <Button size="xs" variant="subtle" onClick={() => setOpen("cheatsheet")}>
              Cheat sheet
            </Button>
            <Button size="xs" variant="light" onClick={() => setOpen("patterns")}>
              Browse patterns
            </Button>
            <CopyButton value={pattern} fullWidth={false} label="Copy pattern" />
          </Group>
        </Group>
      </div>

      <Split>
        <Split rows="minmax(0, 1fr) minmax(0, 1fr)">
          <Pane label="Text to search" footer={`${input.length} characters`}>
            <PaneText
              aria-label="Text to search"
              value={input}
              onChange={e => setInput(e.currentTarget.value)}
            />
          </Pane>
          <Pane
            label={
              <>
                Result
                <Status tone={result.error ? "error" : count ? "on" : "off"}>
                  {result.error
                    ? "Pattern isn\u2019t valid"
                    : count
                      ? `${count} ${count === 1 ? "match" : "matches"}`
                      : "No matches"}
                </Status>
              </>
            }
            footer={result.error ? undefined : `${result.performance.executionTime.toFixed(2)} ms`}
          >
            <div className={classes.marked}>{result.error ? input : marked}</div>
          </Pane>
        </Split>
        <Pane
          label={
            <SegmentedControl
              size="xs"
              value={view}
              onChange={v => setView(v as View)}
              data={[
                { label: "Matches", value: "matches" },
                { label: "Groups", value: "groups" },
                { label: "Explain", value: "diagram" },
              ]}
            />
          }
        >
          {view === "matches" &&
            (count ? (
              <ol className={classes.list}>
                {result.matches.map((m, i) => (
                  <li key={i}>
                    <code>{m.match}</code>
                    <span>
                      {m.start} to {m.end}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty icon={<BsSearch />}>Nothing in the text matches this pattern.</Empty>
            ))}
          {view === "groups" &&
            (result.groups.length ? (
              <ol className={classes.list}>
                {result.groups.map((g, i) => (
                  <li key={i}>
                    <code>{g.value}</code>
                    <span>{g.name ?? `Group ${g.index + 1}`}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>Put part of the pattern in parentheses to capture it as a group.</Empty>
            ))}
          {view === "diagram" && (
            <div className={classes.diagram}>
              {pattern ? <RegexDiagram pattern={pattern} /> : <Text c="dimmed">No pattern.</Text>}
            </div>
          )}
        </Pane>
      </Split>

      <Modal
        opened={open === "cheatsheet"}
        onClose={() => setOpen(null)}
        title="Regex cheat sheet"
        size="md"
      >
        <CheatSheet />
      </Modal>
      <Modal
        opened={open === "patterns"}
        onClose={() => setOpen(null)}
        title="Choose a pattern"
        size="md"
      >
        <PatternLibrary
          onPatternSelect={(next, nextFlags) => {
            setPattern(next);
            setFlags(prev => ({ ...prev, ...nextFlags }));
            setOpen(null);
          }}
        />
      </Modal>
    </Workspace>
  );
}
