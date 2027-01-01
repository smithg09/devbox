export type JsonSchema = {
  type?: string | string[];
  title?: string;
  description?: string;
  default?: unknown;
  examples?: unknown[];
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

export type McpTool = {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: JsonSchema;
  annotations?: {
    title?: string;
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
  };
  _meta?: {
    ui?: { resourceUri?: string; visibility?: string[] };
    "ui/resourceUri"?: string;
  };
};

export type ContentBlock = {
  type: string;
  text?: string;
  data?: string;
  mimeType?: string;
  uri?: string;
  name?: string;
  title?: string;
  resource?: { uri: string; mimeType?: string; text?: string; blob?: string };
};

export type ToolResult = {
  content?: ContentBlock[];
  structuredContent?: unknown;
  isError?: boolean;
  _meta?: unknown;
};

export type AppDomains = {
  connectDomains?: string[];
  resourceDomains?: string[];
  frameDomains?: string[];
  baseUriDomains?: string[];
};

export type AppResource = {
  html: string;
  domains: AppDomains;
  permissions: string[];
};

export type LogEntry = {
  id: string;
  from: "devbox" | "server" | "app";
  time: string;
  title: string;
  payload: string;
};

/** The page a tool wants its result shown in, if it has one. */
export const appUri = (tool: McpTool): string | undefined => {
  const uri = tool._meta?.ui?.resourceUri ?? tool._meta?.["ui/resourceUri"];
  return uri?.startsWith("ui://") ? uri : undefined;
};
