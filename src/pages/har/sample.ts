import { HarFile } from "./types";

// path, method, status, type, size in bytes, starts after ms, then how long it waited and downloaded
type Row = [string, string, number, string, number, number, number, number];
const ROWS: Row[] = [
  ["https://shop.example.com/", "GET", 200, "text/html", 18420, 0, 142, 18],
  ["https://shop.example.com/assets/app.css", "GET", 200, "text/css", 31650, 176, 34, 12],
  [
    "https://shop.example.com/assets/app.js",
    "GET",
    200,
    "application/javascript",
    214300,
    178,
    41,
    96,
  ],
  ["https://fonts.example.net/text.woff2", "GET", 200, "font/woff2", 46120, 236, 58, 22],
  ["https://img.example.net/hero.avif", "GET", 200, "image/avif", 128800, 240, 47, 73],
  ["https://api.example.com/v1/session", "GET", 401, "application/json", 86, 338, 64, 2],
  ["https://api.example.com/v1/session", "POST", 201, "application/json", 412, 412, 187, 3],
  ["https://api.example.com/v1/products?page=1", "GET", 200, "application/json", 9240, 606, 612, 9],
  ["https://img.example.net/p/1042.avif", "GET", 200, "image/avif", 22140, 1236, 38, 14],
  ["https://img.example.net/p/1043.avif", "GET", 404, "text/html", 320, 1238, 33, 1],
  ["https://api.example.com/v1/cart", "GET", 200, "application/json", 640, 1242, 91, 2],
  [
    "https://api.example.com/v1/recommendations",
    "GET",
    500,
    "application/json",
    118,
    1250,
    1830,
    2,
  ],
];

/** An invented shop visit, with a slow reply, a missing picture and a server error to find. */
export function sampleHar(): HarFile {
  const start = Date.UTC(2026, 0, 12, 9, 30);
  return {
    log: {
      version: "1.2",
      creator: { name: "DevBox sample", version: "1" },
      pages: [
        {
          startedDateTime: new Date(start).toISOString(),
          id: "page_1",
          title: "https://shop.example.com/",
          pageTimings: { onContentLoad: 412, onLoad: 1390 },
        },
      ],
      entries: ROWS.map(([url, method, status, mimeType, size, at, wait, receive]) => {
        const json = mimeType === "application/json";
        const text =
          status >= 400 && json ? '{"error":"Something went wrong"}' : json ? '{"ok":true}' : "";
        return {
          pageref: "page_1",
          startedDateTime: new Date(start + at).toISOString(),
          time: wait + receive + 1,
          request: {
            method,
            url,
            httpVersion: "h2",
            cookies: [],
            headers: [{ name: "accept", value: json ? "application/json" : "*/*" }],
            queryString: [...new URL(url).searchParams].map(([name, value]) => ({ name, value })),
            headersSize: 320,
            bodySize: 0,
          },
          response: {
            status,
            statusText: "",
            httpVersion: "h2",
            cookies: [],
            headers: [{ name: "content-type", value: mimeType }],
            content: { size, mimeType, text },
            redirectURL: "",
            headersSize: 210,
            bodySize: size,
          },
          cache: {},
          timings: { blocked: 0, dns: 0, connect: 0, ssl: 0, send: 1, wait, receive },
        };
      }),
    },
  } as HarFile;
}
