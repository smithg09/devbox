import { CopyButton } from "@/components/CopyButton";
import { Button } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useEffect, useRef } from "react";
import classes from "../rest.module.css";
import { HttpMethod, METHODS, RequestTab } from "../types/rest";
import { parseCurl, toCurl } from "../utils/curl";
import { paramsFrom } from "../utils/request";

type Props = {
  tab: RequestTab;
  set: (patch: Partial<RequestTab>) => void;
  onSend: () => void;
  onCancel: () => void;
};

/** Method, address and Send in one field. A pasted curl command fills in the whole request. */
export default function AddressBar({ tab, set, onSend, onCancel }: Props) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        onSend();
      }
    };
    // Before the editor, which has its own use for these keys.
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onSend]);

  useEffect(() => {
    if (!tab.url) input.current?.focus();
  }, [tab.id]);

  const onPaste = (e: React.ClipboardEvent) => {
    const request = parseCurl(e.clipboardData?.getData("text") ?? "");
    if (!request) return;
    e.preventDefault();
    set(request);
    notifications.show({
      title: "Request filled in",
      message: "The method, headers and body come from your curl command.",
    });
  };

  return (
    <div className={classes.top}>
      <div className={classes.address}>
        <select
          aria-label="Method"
          data-method={tab.method}
          value={tab.method}
          onChange={e => set({ method: e.currentTarget.value as HttpMethod })}
        >
          {/* A curl command can bring a method that isn't in the list. */}
          {[...new Set([...METHODS, tab.method])].map(m => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input
          ref={input}
          aria-label="Address"
          placeholder="Enter an address or paste a curl command"
          spellCheck={false}
          autoComplete="off"
          value={tab.url}
          onPaste={onPaste}
          onChange={e => {
            const url = e.currentTarget.value;
            set({ url, params: paramsFrom(url, tab.params) });
          }}
          onKeyDown={e => e.key === "Enter" && !e.metaKey && !e.ctrlKey && onSend()}
        />
        {tab.sending ? (
          <Button variant="light" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button onClick={onSend} disabled={!tab.url.trim()}>
            Send
          </Button>
        )}
      </div>
      <CopyButton
        value={toCurl(tab)}
        label="Copy as curl"
        size="sm"
        variant="subtle"
        fullWidth={false}
        disabled={!tab.url.trim()}
      />
    </div>
  );
}
