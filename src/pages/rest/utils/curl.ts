import { newRow, withBlank } from "@/components/KeyValueRows";
import { BodyMode, HttpMethod, RequestTab } from "../types/rest";
import { active, NO_AUTH, paramsFrom, resolve } from "./request";

/** Single quotes keep the shell from touching $, ` and ! inside. */
const quote = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;

export function toCurl(tab: RequestTab): string {
  const { url, headers, mode } = resolve(tab);
  const parts = [`curl ${quote(url)}`];
  if (tab.method === "HEAD") parts.push("--head");
  else if (tab.method !== "GET") parts.push(`--request ${tab.method}`);
  for (const [k, v] of headers) parts.push(`--header ${quote(`${k}: ${v}`)}`);
  if (mode === "multipart") {
    for (const f of active(tab.body.fields)) {
      parts.push(`--form-string ${quote(`${f.key}=${f.value}`)}`);
    }
    for (const f of tab.body.files) {
      if (f.file && f.field) parts.push(`--form ${quote(`${f.field}=@${f.file.name}`)}`);
    }
  } else if (mode === "form") {
    for (const f of active(tab.body.fields)) {
      parts.push(`--data-urlencode ${quote(`${f.key}=${f.value}`)}`);
    }
  } else if (mode !== "none") {
    parts.push(`--data-raw ${quote(tab.body.text)}`);
  }
  return parts.join(" \\\n  ");
}

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t" };

/** Splits a command the way a shell does, including the $'…' strings browsers copy. */
function words(input: string): string[] {
  const out: string[] = [];
  let word: string | null = null;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "\\") {
      const next = input[++i];
      if (next === "\r") i++;
      else if (next !== "\n") word = (word ?? "") + (next ?? "");
    } else if (c === "'" || (c === "$" && input[i + 1] === "'")) {
      const ansi = c === "$";
      if (ansi) i++;
      word ??= "";
      for (i++; i < input.length && input[i] !== "'"; i++) {
        if (ansi && input[i] === "\\") {
          const e = input[++i];
          const hex = input.slice(i + 1).match(e === "u" ? /^[0-9a-f]{4}/i : /^[0-9a-f]{2}/i)?.[0];
          if ((e === "u" || e === "x") && hex) {
            word += String.fromCharCode(parseInt(hex, 16));
            i += hex.length;
          } else word += ESCAPES[e] ?? e;
        } else word += input[i];
      }
    } else if (c === '"') {
      word ??= "";
      for (i++; i < input.length && input[i] !== '"'; i++) {
        if (input[i] === "\\" && '"\\$`\n'.includes(input[i + 1])) {
          i++;
          if (input[i] !== "\n") word += input[i];
        } else word += input[i];
      }
    } else if (/\s/.test(c)) {
      if (word !== null) out.push(word);
      word = null;
    } else word = (word ?? "") + c;
  }
  if (word !== null) out.push(word);
  return out;
}

const DATA = ["-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode"];
// These take a value that DevBox doesn't use, so it must not be read as the address.
const SKIP = ["-o", "--output", "-m", "--max-time", "--connect-timeout", "-x", "--proxy", "-w"];
SKIP.push("--write-out", "--cacert", "--cert", "-E", "--key", "--retry", "--resolve", "-c");

/** Reads a copied curl command into a request, or gives null when it isn't one. */
export function parseCurl(input: string): Partial<RequestTab> | null {
  if (!/^\s*curl\s/i.test(input)) return null;
  const args = words(input.trim()).slice(1);
  let method = "";
  let url = "";
  let json = false;
  let asQuery = false;
  const headers: { key: string; value: string }[] = [];
  const data: string[] = [];
  const form: { key: string; value: string }[] = [];
  let auth = NO_AUTH;

  for (let i = 0; i < args.length; i++) {
    let flag = args[i];
    let inline: string | undefined;
    const long = flag.match(/^(--[\w-]+)=(.*)$/s);
    const short = flag.match(/^(-[XHdubAeFom])(.+)$/s);
    if (long) [, flag, inline] = long;
    else if (short) [, flag, inline] = short;
    const value = () => inline ?? args[++i] ?? "";

    if (flag === "-X" || flag === "--request") method = value().toUpperCase();
    else if (flag === "-H" || flag === "--header") {
      const text = value();
      const at = text.indexOf(":");
      if (at > 0) headers.push({ key: text.slice(0, at).trim(), value: text.slice(at + 1).trim() });
    } else if (DATA.includes(flag)) data.push(value());
    else if (flag === "--json") {
      data.push(value());
      json = true;
    } else if (flag === "-F" || flag === "--form" || flag === "--form-string") {
      const [key, ...rest] = value().split("=");
      form.push({ key, value: rest.join("=") });
    } else if (flag === "-u" || flag === "--user") {
      const [username, ...rest] = value().split(":");
      auth = { ...NO_AUTH, mode: "basic", username, password: rest.join(":") };
    } else if (flag === "-b" || flag === "--cookie")
      headers.push({ key: "Cookie", value: value() });
    else if (flag === "-A" || flag === "--user-agent") {
      headers.push({ key: "User-Agent", value: value() });
    } else if (flag === "-e" || flag === "--referer") {
      headers.push({ key: "Referer", value: value() });
    } else if (flag === "-I" || flag === "--head") method ||= "HEAD";
    else if (flag === "-G" || flag === "--get") asQuery = true;
    else if (flag === "--url") url = value();
    else if (SKIP.includes(flag)) value();
    else if (!flag.startsWith("-")) url ||= flag;
  }
  if (!url) return null;

  const text = data.join("&");
  if (asQuery && text) url += `${url.includes("?") ? "&" : "?"}${text}`;
  const type = headers.find(h => h.key.toLowerCase() === "content-type")?.value ?? "";
  const looksJson = /^\s*[[{]/.test(text);
  let mode: BodyMode = "none";
  if (form.length) mode = "multipart";
  else if (text && !asQuery) {
    if (json || type.includes("json") || (!type && looksJson)) mode = "json";
    else if (type.includes("xml")) mode = "xml";
    else if (!type || type.includes("form-urlencoded")) mode = "form";
    else mode = "text";
  }
  const row = (pair: { key: string; value: string }) => ({ ...newRow(), ...pair });
  const fields = mode === "form" ? paramsFrom(`?${text}`, []) : withBlank(form.map(row));
  return {
    method: (method || (mode === "none" ? "GET" : "POST")) as HttpMethod,
    url,
    params: paramsFrom(url, []),
    headers: withBlank(headers.map(row)),
    auth,
    body: { mode, text: mode === "form" ? "" : asQuery ? "" : text, fields, files: [] },
  };
}
