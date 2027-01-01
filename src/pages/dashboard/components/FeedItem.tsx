import { getInitials } from "@/utils/avatar";
import { openExternal } from "@/utils/openExternal";
import { useState } from "react";
import { useCover } from "../hooks/useCover";
import classes from "../news.module.css";

export type RssItem = {
  title: string;
  link: string;
  published: string;
  publishedRelative: string;
  source: string;
  description?: string;
  sourceIconUrl?: string;
  previewImageUrl?: string;
};

/** Newsletters decorate their headlines. The words are enough. */
export function cleanTitle(title: string): string {
  const text = new DOMParser().parseFromString(title, "text/html").body.textContent ?? title;
  return text.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").trim() || title;
}

export function shortDate(published: string): string {
  const date = new Date(published);
  if (isNaN(date.getTime())) return "";
  // The year only helps once a story is old enough to be mistaken for this year's.
  const old = Date.now() - date.getTime() > 300 * 86_400_000;
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: old ? "numeric" : undefined,
  });
}

type Story = { summary: string; image?: string };
const read = new WeakMap<RssItem, Story>();

/** The opening words and first real picture of a story. Feeds send whole HTML pages, styles included. */
export function readStory(item: RssItem): Story {
  const known = read.get(item);
  if (known) return known;
  const body = new DOMParser().parseFromString(item.description ?? "", "text/html").body;
  body.querySelectorAll("style, script, noscript, table, figcaption").forEach(el => el.remove());
  const image =
    item.previewImageUrl ||
    [...body.querySelectorAll("img")]
      .map(img => ({ src: img.getAttribute("src") ?? "", width: img.getAttribute("width") }))
      .find(img => img.src.startsWith("https://") && !(img.width && Number(img.width) < 200))?.src;

  const paragraph = [...body.querySelectorAll("p")]
    .map(p => p.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .find(text => text.length > 60);
  const text = paragraph ?? body.textContent?.replace(/\s+/g, " ").trim() ?? "";
  const summary = text.length > 220 ? `${text.slice(0, 220).replace(/\s+\S*$/, "")}…` : text;
  const story = { summary, image };
  read.set(item, story);
  return story;
}

export function LeadStory({ item }: { item: RssItem }) {
  const { summary, image: own } = readStory(item);
  const cover = useCover(item.link, !!own);
  const image = own ?? cover;
  const [broken, setBroken] = useState(false);
  const showImage = image && !broken;
  return (
    <button type="button" className={classes.lead} onClick={() => openExternal(item.link)}>
      {showImage && (
        <img
          src={image}
          alt=""
          onError={() => setBroken(true)}
          onLoad={e => {
            // Tracking pixels and icons are not pictures.
            if (e.currentTarget.naturalWidth < 240) setBroken(true);
          }}
        />
      )}
      <span className={classes.leadText}>
        <strong>{cleanTitle(item.title)}</strong>
        {summary && <span className={classes.summary}>{summary}</span>}
        <span className={classes.meta}>
          {item.source}, {shortDate(item.published)}
        </span>
      </span>
    </button>
  );
}

function siteIcon(item: RssItem): string | undefined {
  if (item.sourceIconUrl) return item.sourceIconUrl;
  try {
    return `${new URL(item.link).origin}/favicon.ico`;
  } catch {
    return undefined;
  }
}

/** The story's own picture, else the site's logo, else its initials. */
function Thumb({ item }: { item: RssItem }) {
  const { image } = readStory(item);
  const cover = useCover(item.link, !!image);
  const [broken, setBroken] = useState<string[]>([]);
  const choice = [
    { src: image, logo: false },
    { src: cover, logo: false },
    { src: siteIcon(item), logo: true },
  ].find(c => c.src && !broken.includes(c.src));
  const next = () => setBroken(b => (choice?.src ? [...b, choice.src] : b));
  return (
    <span className={classes.thumb} aria-hidden>
      {choice?.src ? (
        <img
          key={choice.src}
          src={choice.src}
          alt=""
          loading="lazy"
          data-logo={choice.logo || undefined}
          onError={next}
          onLoad={e => {
            if (!choice.logo && e.currentTarget.naturalWidth < 120) next();
          }}
        />
      ) : (
        getInitials(item.source || item.title)
      )}
    </span>
  );
}

export default function FeedItem({ item }: { item: RssItem }) {
  return (
    <button type="button" className={classes.story} onClick={() => openExternal(item.link)}>
      <Thumb item={item} />
      <span className={classes.storyText}>
        <strong>{cleanTitle(item.title)}</strong>
        <span className={classes.meta}>
          {item.source}, {shortDate(item.published)}
        </span>
      </span>
    </button>
  );
}
