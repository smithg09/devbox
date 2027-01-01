import { Empty, Pane, PaneText, Split, Status, Workspace } from "@/components/Pane";
import { CopyButton } from "@/components/CopyButton";
import { Button, Code, Group, Text } from "@mantine/core";
import { useState } from "react";
import { BsShieldX } from "react-icons/bs";

interface CorsIssue {
  severity: "error" | "warning";
  explanation: string;
  fix: string;
}

interface CorsResult {
  status: "pass" | "fail";
  issues: CorsIssue[];
  isPreflightRequired: boolean;
  requiredHeaders: string[];
}

function parseHeaders(raw: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key) headers[key] = val;
  }
  return headers;
}

function analyzeCors(requestRaw: string, responseRaw: string): CorsResult {
  const req = parseHeaders(requestRaw);
  const res = parseHeaders(responseRaw);
  const issues: CorsIssue[] = [];
  const requiredHeaders: string[] = [];

  const origin = req["origin"];
  const method = req["access-control-request-method"] || req[":method"] || "GET";
  const requestedHeaders = req["access-control-request-headers"];
  const isPreflightRequired =
    !!req["access-control-request-method"] ||
    ["PUT", "PATCH", "DELETE"].includes(method.toUpperCase()) ||
    !!requestedHeaders;

  const acao = res["access-control-allow-origin"];
  const acam = res["access-control-allow-methods"];
  const acah = res["access-control-allow-headers"];
  const acac = res["access-control-allow-credentials"];

  if (!acao) {
    issues.push({
      severity: "error",
      explanation:
        "The response is missing the Access-Control-Allow-Origin header. Without it, browsers block the page from reading the response.",
      fix: `Access-Control-Allow-Origin: ${origin || "*"}`,
    });
    requiredHeaders.push(`Access-Control-Allow-Origin: ${origin || "*"}`);
  } else if (acao !== "*" && origin && acao !== origin) {
    issues.push({
      severity: "error",
      explanation: `The response allows origin "${acao}" but the request came from "${origin}". The browser rejects mismatched origins.`,
      fix: `Access-Control-Allow-Origin: ${origin}`,
    });
    requiredHeaders.push(`Access-Control-Allow-Origin: ${origin}`);
  }

  if (isPreflightRequired && method && acam) {
    const allowed = acam.split(",").map(m => m.trim().toUpperCase());
    if (!allowed.includes(method.toUpperCase()) && !allowed.includes("*")) {
      issues.push({
        severity: "error",
        explanation: `The preflight response allows methods [${acam}] but the request uses "${method}". The browser will block the actual request.`,
        fix: `Access-Control-Allow-Methods: ${method}, OPTIONS`,
      });
      requiredHeaders.push(`Access-Control-Allow-Methods: ${method}, OPTIONS`);
    }
  } else if (isPreflightRequired && !acam) {
    issues.push({
      severity: "error",
      explanation:
        "A preflight (OPTIONS) request was detected but the response is missing Access-Control-Allow-Methods. The browser needs to know which methods are permitted.",
      fix: `Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`,
    });
    requiredHeaders.push(`Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`);
  }

  if (requestedHeaders && !acah) {
    issues.push({
      severity: "error",
      explanation: `The request asks permission for custom headers (${requestedHeaders}) but the response is missing Access-Control-Allow-Headers.`,
      fix: `Access-Control-Allow-Headers: ${requestedHeaders}`,
    });
    requiredHeaders.push(`Access-Control-Allow-Headers: ${requestedHeaders}`);
  }

  if (req["cookie"] || req["authorization"]) {
    if (acao === "*") {
      issues.push({
        severity: "error",
        explanation:
          "The request sends credentials (cookies/Authorization header) but the response uses Access-Control-Allow-Origin: *. Browsers disallow wildcard origin when credentials are involved.",
        fix: `Access-Control-Allow-Origin: ${origin || "<your-origin>"}\nAccess-Control-Allow-Credentials: true`,
      });
    } else if (acac !== "true") {
      issues.push({
        severity: "warning",
        explanation:
          "The request appears to include credentials (cookies or Authorization header). Make sure to add Access-Control-Allow-Credentials: true if credentials should be allowed.",
        fix: `Access-Control-Allow-Credentials: true`,
      });
    }
  }

  return {
    status: issues.some(i => i.severity === "error") ? "fail" : "pass",
    issues,
    isPreflightRequired,
    requiredHeaders,
  };
}

const EXAMPLE_REQUEST = `Origin: https://app.example.com
Access-Control-Request-Method: POST
Access-Control-Request-Headers: Content-Type, Authorization`;

const EXAMPLE_RESPONSE = `Content-Type: application/json
X-Powered-By: Express`;

export default function CorsDebugger() {
  const [requestHeaders, setRequestHeaders] = useState(EXAMPLE_REQUEST);
  const [responseHeaders, setResponseHeaders] = useState(EXAMPLE_RESPONSE);
  const [result, setResult] = useState<CorsResult | null>(null);

  const analyze = () => {
    setResult(analyzeCors(requestHeaders, responseHeaders));
  };

  const fixCode = result?.requiredHeaders.join("\n") ?? "";

  return (
    <Workspace>
      <Split>
        <Split rows="minmax(0, 1fr) minmax(0, 1fr)">
          <Pane label="Request headers">
            <PaneText
              aria-label="Request headers"
              value={requestHeaders}
              onChange={e => setRequestHeaders(e.currentTarget.value)}
              placeholder={"Origin: https://app.example.com\nAccess-Control-Request-Method: POST"}
            />
          </Pane>
          <Pane label="Response headers">
            <PaneText
              aria-label="Response headers"
              value={responseHeaders}
              onChange={e => setResponseHeaders(e.currentTarget.value)}
              placeholder={"Access-Control-Allow-Origin: *\nContent-Type: application/json"}
            />
          </Pane>
        </Split>
        <Pane
          label={
            <>
              Result
              {result && (
                <Status tone={result.status === "pass" ? "on" : "error"}>
                  {result.status === "pass" ? "Allowed" : "Blocked by CORS"}
                </Status>
              )}
            </>
          }
          action={
            <Button size="xs" onClick={analyze}>
              Check headers
            </Button>
          }
          padded
        >
          {!result && (
            <Empty icon={<BsShieldX />}>
              Paste the headers from both sides, then check them. You get the reason the browser
              blocks the request and the headers that fix it.
            </Empty>
          )}
          {result?.isPreflightRequired && (
            <Text size="sm" c="dimmed">
              The browser sends an OPTIONS request first, so the server has to answer that too.
            </Text>
          )}
          {result?.status === "pass" && (
            <Text size="sm">
              These headers look correct. If the browser still blocks the request, check that the
              method and origin match exactly what the server allows.
            </Text>
          )}
          {result?.issues.map((issue, i) => (
            <div key={i}>
              <Text size="sm" fw={620} c={issue.severity === "error" ? "red.3" : "yellow.3"} mb={4}>
                {issue.severity === "error" ? "Error" : "Warning"}
              </Text>
              <Text size="sm" mb={10}>
                {issue.explanation}
              </Text>
              <Code block>{issue.fix}</Code>
            </div>
          ))}
          {result && result.requiredHeaders.length > 0 && (
            <div>
              <Group justify="space-between" mb={8}>
                <Text size="sm" fw={620}>
                  Add these to the response
                </Text>
                <CopyButton
                  value={fixCode}
                  variant="light"
                  fullWidth={false}
                  label="Copy headers"
                />
              </Group>
              <Code block>{fixCode}</Code>
            </div>
          )}
        </Pane>
      </Split>
    </Workspace>
  );
}
