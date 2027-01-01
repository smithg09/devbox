import { CopyButton } from "@/components/CopyButton";
import { withBlank } from "@/components/KeyValueRows";
import { Pane, Split, Workspace } from "@/components/Pane";
import { receive } from "@/utils/handoff";
import { Textarea } from "@mantine/core";
import { useState } from "react";
import QueryTable, { QueryItem } from "./components/QueryTable";
import classes from "./url.module.css";
import { buildUrl, parseQuery, parseUrl, stringifyQuery } from "./utils/url";

const EXAMPLE =
  "https://ada:secret@shop.example.com:8443/orders/1042/items?status=open&tag=gift&tag=fragile#notes";

type Part = "scheme" | "username" | "password" | "hostname" | "port" | "path" | "query" | "hash";
type Parts = Record<Exclude<Part, "query">, string> & { items: QueryItem[] };

const FIELDS: [Exclude<Part, "query">, string, string][] = [
  ["scheme", "Protocol", "https"],
  ["username", "Username", "None"],
  ["password", "Password", "None"],
  ["hostname", "Host", "example.com"],
  ["port", "Port", "Default"],
  ["path", "Path", "/"],
  ["hash", "Fragment", "None"],
];

const queryOf = (items: QueryItem[]) => stringifyQuery(items.filter(i => i.enabled && i.key));

function read(url: string): Parts | null {
  const res = parseUrl(url.trim());
  if ("error" in res) return null;
  const pairs = parseQuery(res.query);
  return {
    scheme: res.scheme,
    username: res.username ?? "",
    password: res.password ?? "",
    hostname: res.hostname,
    port: res.port ?? "",
    path: res.path ?? "",
    hash: res.hash ?? "",
    items: withBlank(pairs.map(p => ({ ...p, id: crypto.randomUUID(), enabled: true }))),
  };
}

export default function UrlParser() {
  const [url, setUrl] = useState(() => receive("/url-parser") ?? EXAMPLE);
  // Stays at the last URL that could be read, so the fields don't empty while typing.
  const [parts, setParts] = useState<Parts | null>(() => read(url));
  const [active, setActive] = useState<Part | null>(null);
  const readable = Boolean(read(url));

  const changeUrl = (text: string) => {
    setUrl(text);
    const next = read(text);
    if (next) setParts(next);
  };
  const changeParts = (patch: Partial<Parts>) => {
    if (!parts) return;
    const next = { ...parts, ...patch };
    setParts(next);
    setUrl(buildUrl({ ...next, query: queryOf(next.items) }));
  };

  const query = parts ? queryOf(parts.items) : "";
  const hosted = parts && (parts.hostname || parts.scheme === "file");
  const anatomy: [Part | null, string][] = parts
    ? [
        ["scheme", parts.scheme],
        [null, hosted ? "://" : ":"],
        ["username", parts.username],
        [null, parts.password && ":"],
        ["password", parts.password],
        [null, (parts.username || parts.password) && "@"],
        ["hostname", parts.hostname],
        [null, parts.port && ":"],
        ["port", parts.port],
        ["path", parts.path],
        [null, query && "?"],
        ["query", query],
        [null, parts.hash && "#"],
        ["hash", parts.hash],
      ]
    : [];

  return (
    <Workspace>
      <div className={classes.top}>
        <Textarea
          aria-label="URL"
          autosize
          minRows={1}
          maxRows={4}
          spellCheck={false}
          placeholder="https://example.com/path?key=value"
          value={url}
          onChange={e => changeUrl(e.currentTarget.value)}
          styles={{ input: { fontFamily: "var(--mono)" } }}
          error={
            url.trim() &&
            !readable &&
            "This isn't a full URL. Start with a protocol, such as https://"
          }
        />
        <CopyButton value={url} label="Copy URL" size="sm" fullWidth={false} />
      </div>
      {parts && (
        <p className={classes.anatomy} data-stale={!readable || undefined}>
          {anatomy.map(([part, text], i) =>
            !text ? null : part ? (
              <button
                key={i}
                type="button"
                data-part={part}
                data-active={active === part || undefined}
                onMouseEnter={() => setActive(part)}
                onMouseLeave={() => setActive(null)}
                onClick={() => document.getElementById(`url-${part}`)?.focus()}
              >
                {text}
              </button>
            ) : (
              <span key={i}>{text}</span>
            )
          )}
        </p>
      )}
      <Split>
        <Pane label="Parts">
          <div className={classes.parts}>
            {FIELDS.map(([part, label, empty]) => (
              <label key={part} data-part={part} data-active={active === part || undefined}>
                <span>{label}</span>
                <input
                  id={`url-${part}`}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={empty}
                  value={parts?.[part] ?? ""}
                  disabled={!parts}
                  onFocus={() => setActive(part)}
                  onBlur={() => setActive(null)}
                  onChange={e => changeParts({ [part]: e.currentTarget.value })}
                />
              </label>
            ))}
          </div>
        </Pane>
        <QueryTable
          items={parts?.items ?? []}
          raw={query}
          onChange={items => changeParts({ items })}
        />
      </Split>
    </Workspace>
  );
}
