/** Works out what a piece of pasted text is, and which tools can open it. Nothing leaves the device. */
export type Match = { name: string; paths: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ULID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
const CRON_FIELD = String.raw`(?:\*|\?|L|W|[\d,\-/*#LW]+|(?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\w,\-]*)`;
const CRON = new RegExp(String.raw`^${CRON_FIELD}(?:\s+${CRON_FIELD}){4}$`, "i");

function parsesAsJson(text: string): boolean {
  if (!/^[[{]/.test(text)) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function decodesToText(text: string): boolean {
  if (text.length < 8 || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text))
    return false;
  try {
    const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    // eslint-disable-next-line no-control-regex
    return !/[\u0000-\u0008\u000e-\u001f]/.test(decoded);
  } catch {
    return false;
  }
}

const ANY_TEXT: Match = { name: "Plain text", paths: ["/hash", "/base64", "/escape"] };

export function detect(raw: string): Match | null {
  const text = raw.trim();
  if (!text) return null;

  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(text)) return { name: "JSON Web Token", paths: ["/jwt"] };
  if (text.includes("-----BEGIN CERTIFICATE-----"))
    return { name: "Certificate", paths: ["/x509"] };
  if (parsesAsJson(text)) {
    return { name: "JSON", paths: ["/json-formatter", "/json-yaml", "/quicktype"] };
  }
  if (/^\d{10}(?:\d{3})?$/.test(text)) return { name: "Unix timestamp", paths: ["/epoch"] };
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) && !isNaN(Date.parse(text))) {
    return { name: "ISO date", paths: ["/epoch"] };
  }
  if (UUID.test(text)) return { name: "UUID", paths: ["/ids"] };
  if (ULID.test(text)) return { name: "ULID", paths: ["/ids"] };
  if (/^[a-z][a-z\d+.-]*:\/\/\S+$/i.test(text)) {
    return { name: "URL", paths: ["/url-parser", "/url-encoder"] };
  }
  if (CRON.test(text)) return { name: "Cron schedule", paths: ["/cron"] };
  if (/^(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text)) return { name: "SVG", paths: ["/svg-preview"] };
  if (/^<(?:!doctype|[a-z][\w-]*)[\s>]/i.test(text)) {
    return { name: "HTML", paths: ["/html-preview"] };
  }
  if (/^(?:flowchart|graph|sequenceDiagram|erDiagram|gitGraph)\b/.test(text)) {
    return { name: "Mermaid diagram", paths: ["/mermaid"] };
  }
  if (
    /^(?:select|insert\s+into|update|delete\s+from|with|create|alter)\s[\s\S]*\b(?:from|into|set|table|as|values)\b/i.test(
      text
    )
  ) {
    return { name: "SQL", paths: ["/sql"] };
  }
  if (/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i.test(text)) {
    return { name: "Domain", paths: ["/dns"] };
  }
  if (/%[0-9a-f]{2}/i.test(text) && !/\s/.test(text)) {
    return { name: "Encoded URL text", paths: ["/url-encoder"] };
  }
  if (decodesToText(text)) return { name: "Base64", paths: ["/base64"] };
  if (/^#{1,6} \S/m.test(text) || /^```/m.test(text)) {
    return { name: "Markdown", paths: ["/markdown"] };
  }
  if (/^[\w-]+:(?: .+)?\n(?:\s*- |\s*[\w-]+:)/.test(text)) {
    return { name: "YAML", paths: ["/json-yaml"] };
  }
  return ANY_TEXT;
}
