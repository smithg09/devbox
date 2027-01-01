import { isTauri } from "@/utils/isTauri";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

const covers = new Map<string, Promise<string | undefined>>();

/** Reads the cover an article names for link previews. Many feeds leave pictures out. */
function findCover(link: string): Promise<string | undefined> {
  let cover = covers.get(link);
  if (!cover) {
    cover = invoke<string>("fetch_rss", { url: link, force: false })
      .then(html => {
        const page = new DOMParser().parseFromString(html, "text/html");
        const src = page
          .querySelector('meta[property="og:image"], meta[name="twitter:image"]')
          ?.getAttribute("content");
        return src ? new URL(src, link).href : undefined;
      })
      .catch(() => undefined);
    covers.set(link, cover);
  }
  return cover;
}

/** The article's cover on desktop. A browser can't read other sites, so there it stays undefined. */
export function useCover(link: string, skip: boolean): string | undefined {
  const [cover, setCover] = useState<string>();
  useEffect(() => {
    if (skip || !isTauri() || !link.startsWith("https://")) return;
    let current = true;
    findCover(link).then(src => current && setCover(src));
    return () => {
      current = false;
    };
  }, [link, skip]);
  return cover;
}
