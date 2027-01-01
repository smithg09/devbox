import type { KeyValueRow } from "@/components/KeyValueRows";

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type HttpMethod = (typeof METHODS)[number];

export type KeyValue = KeyValueRow;

export type FormFile = { id: string; field: string; file?: File };

export type BodyMode = "none" | "json" | "form" | "multipart" | "xml" | "text";

/** Every kind keeps what was typed, so trying another one loses nothing. */
export type RequestBody = {
  mode: BodyMode;
  text: string;
  fields: KeyValue[];
  files: FormFile[];
};

export type Auth = {
  mode: "none" | "bearer" | "basic" | "key";
  token: string;
  username: string;
  password: string;
  keyName: string;
  keyValue: string;
  keyIn: "header" | "query";
};

export type RestResponse = {
  status: number;
  statusText: string;
  timeMs: number;
  headers: [string, string][];
  body: Uint8Array;
  /** Where the request went, which the tab may no longer say. */
  url: string;
};

export type RequestTab = {
  id: string;
  method: HttpMethod;
  /** Holds the query too. `params` mirrors it and adds the ones switched off. */
  url: string;
  params: KeyValue[];
  headers: KeyValue[];
  auth: Auth;
  body: RequestBody;
  response?: RestResponse;
  error?: string;
  sending?: boolean;
};
