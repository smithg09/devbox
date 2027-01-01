import { sidebarTools } from "@/constants/sidebar";
import { detect } from "@/utils/detect";
import { handOff } from "@/utils/handoff";
import { Button } from "@mantine/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import classes from "../styles.module.css";

const SAMPLES: { label: string; text: () => string }[] = [
  {
    label: "JSON",
    text: () => '{"order":4127,"items":[{"sku":"cable-usb-c","qty":2}],"paid":true}',
  },
  { label: "Timestamp", text: () => String(Math.floor(Date.now() / 1000)) },
  { label: "Cron schedule", text: () => "30 6 * * mon-fri" },
  { label: "URL", text: () => "https://example.com/search?q=dev+tools&page=2#results" },
];

const isMac = /Mac|iPhone|iPad/i.test(navigator.platform);

/** Takes whatever is on the clipboard, says what it is, and opens the tool for it. */
export default function PasteBox() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  const match = useMemo(() => detect(text), [text]);
  const options = useMemo(
    () => (match?.paths ?? []).flatMap(path => sidebarTools.find(tool => tool.to === path) ?? []),
    [match]
  );

  const open = useCallback(
    (path: string) => {
      handOff(path, text.trim());
      navigate(path);
    },
    [navigate, text]
  );

  // Paste works anywhere on the dashboard, without clicking into the box first.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true], [role=dialog]")) return;
      const pasted = e.clipboardData?.getData("text");
      if (!pasted) return;
      e.preventDefault();
      setText(pasted);
      fieldRef.current?.focus();
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  return (
    <div className={classes.paste}>
      <textarea
        ref={fieldRef}
        aria-label="Paste something to open"
        placeholder={`Press ${isMac ? "⌘V" : "Ctrl+V"} to paste a token, a timestamp, some JSON…`}
        spellCheck={false}
        value={text}
        onChange={e => setText(e.currentTarget.value)}
        onKeyDown={e => {
          if (e.key === "Enter" && !e.shiftKey && options[0]) {
            e.preventDefault();
            open(options[0].to);
          }
          if (e.key === "Escape") setText("");
        }}
      />
      <div className={classes.pasteBar}>
        {match ? (
          <>
            <span className={classes.kind} role="status">
              {match.name}
            </span>
            <span className={classes.pasteActions}>
              {options.map((tool, i) => (
                <Button
                  key={tool.id}
                  size="xs"
                  variant={i === 0 ? "filled" : "light"}
                  leftSection={tool.icon}
                  rightSection={i === 0 ? <kbd className={classes.key}>↵</kbd> : undefined}
                  onClick={() => open(tool.to)}
                >
                  {i === 0 ? `Open in ${tool.text}` : tool.text}
                </Button>
              ))}
            </span>
          </>
        ) : (
          <>
            <span className={classes.hint}>Try one</span>
            {SAMPLES.map(sample => (
              <button
                key={sample.label}
                type="button"
                className={classes.sample}
                onClick={() => {
                  setText(sample.text());
                  fieldRef.current?.focus();
                }}
              >
                {sample.label}
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
