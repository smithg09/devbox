const KEEP_FOR = 30 * 60 * 1000;
const OWN_PROXY = import.meta.env.VITE_RSS_PROXY as string | undefined;

type Source = (url: string, force: boolean) => [address: string, headers?: Record<string, string>];

const ownProxy: Source = url => [
  OWN_PROXY!.includes("{url}")
    ? OWN_PROXY!.replace("{url}", url)
    : `${OWN_PROXY}?url=${encodeURIComponent(url)}`,
];

// Free public services, in place until DevBox has its own. Both limit how often they can be asked.
const jina: Source = (url, force) => [
  `https://r.jina.ai/${url}`,
  { "X-Return-Format": "html", ...(force && { "X-No-Cache": "true" }) },
];
/** Answers in JSON. Used second, because it allows only a few feeds at a time. */
const rss2json: Source = url => [
  `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}`,
];

const SOURCES = OWN_PROXY ? [ownProxy] : [jina, rss2json];

// A blocked request often comes back as an ordinary web page.
const isFeed = (text: string) =>
  /<(rss|feed|channel)[\s>]/.test(text.slice(0, 5000)) || /^\s*\{"status":"ok"/.test(text);

/** Browsers can't read most feeds directly, so the web app asks a service for them. */
export async function readWebFeed(url: string, force: boolean): Promise<string> {
  const key = `rss:${url}`;
  if (!force) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (saved && Date.now() - saved.at < KEEP_FOR && isFeed(saved.body)) return saved.body;
    } catch {
      // Storage is blocked or damaged, so ask again.
    }
  }

  for (const source of SOURCES) {
    try {
      const [address, headers] = source(url, force);
      const res = await fetch(address, { headers, signal: AbortSignal.timeout(15000) });
      const body = await res.text();
      if (!res.ok || !isFeed(body)) continue;
      try {
        sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), body }));
      } catch {
        // Storage is full or blocked. The feed still shows.
      }
      return body;
    } catch {
      // Try the next one.
    }
  }
  throw new Error(`No service could read ${url}`);
}

/** Turns an rss2json answer into the shape the XML parser gives for RSS. */
export function fromJsonFeed(text: string) {
  const { feed, items } = JSON.parse(text);
  return {
    rss: {
      channel: {
        title: feed.title,
        image: { url: feed.image || undefined },
        item: items.map((item: any) => ({
          title: item.title,
          link: item.link,
          // The time is in UTC but doesn't say so.
          pubDate: `${item.pubDate.replace(" ", "T")}Z`,
          description: item.content || item.description,
          enclosure: { "@_url": item.thumbnail || item.enclosure?.link || undefined },
        })),
      },
    },
  };
}
