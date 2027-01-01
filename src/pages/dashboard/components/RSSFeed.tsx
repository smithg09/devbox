import FeedItem, {
  LeadStory,
  readStory,
  type RssItem,
} from "@/pages/dashboard/components/FeedItem";
import { ActionIcon, Button, Checkbox, Popover, Skeleton, Tooltip } from "@mantine/core";
import { useMemo, useState } from "react";
import { BsArrowClockwise, BsSliders, BsTrash } from "react-icons/bs";
import news from "../news.module.css";
import classes from "../styles.module.css";

type Feed = { id: string; url: string; title?: string; enabled: boolean };

type RSSFeedProps = {
  feeds: Feed[];
  items: RssItem[];
  loading: boolean;
  onRefresh: (force?: boolean) => void;
  onToggleFeed: (id: string) => void;
  onRemoveFeed: (id: string) => void;
  onAddRequest: () => void;
};

const PAGE = 14;

/** Names the stretch of time a story belongs to, as you would say it. */
function period(published: string): string {
  const date = new Date(published);
  const midnight = new Date().setHours(0, 0, 0, 0);
  const days = Math.ceil((midnight - date.getTime()) / 86_400_000);
  if (isNaN(days)) return "Undated";
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return date.toLocaleDateString(undefined, {
    month: "long",
    year: days > 300 ? "numeric" : undefined,
  });
}

export default function RSSFeed({
  feeds,
  items,
  loading,
  onRefresh,
  onToggleFeed,
  onRemoveFeed,
  onAddRequest,
}: RSSFeedProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE);
  const [source, setSource] = useState<string | null>(null);

  const sources = useMemo(() => [...new Set(items.map(i => i.source))], [items]);
  const picked = source && sources.includes(source) ? source : null;
  const stories = useMemo(
    () => (picked ? items.filter(i => i.source === picked) : items),
    [items, picked]
  );
  // The lead is the newest story that came with a picture, or just the newest.
  const lead = useMemo(
    () => stories.slice(0, 8).find(i => readStory(i).image) ?? stories[0],
    [stories]
  );
  const groups = useMemo(() => {
    const byPeriod = new Map<string, RssItem[]>();
    for (const item of stories.filter(i => i !== lead).slice(0, visibleCount)) {
      const name = period(item.published);
      byPeriod.set(name, [...(byPeriod.get(name) ?? []), item]);
    }
    return [...byPeriod];
  }, [stories, lead, visibleCount]);
  const enabled = feeds.filter(f => f.enabled).length;

  return (
    <section>
      <div className={classes.sectionHead}>
        <h2>Developer news</h2>
        <div className={classes.headActions}>
          <Tooltip label="Refresh news">
            <ActionIcon
              variant="subtle"
              size={30}
              aria-label="Refresh news"
              loading={loading}
              onClick={() => onRefresh(true)}
            >
              <BsArrowClockwise size={15} />
            </ActionIcon>
          </Tooltip>
          <Popover position="bottom-end" width={320} shadow="none">
            <Popover.Target>
              <Button size="xs" variant="light" leftSection={<BsSliders />}>
                Choose feeds
              </Button>
            </Popover.Target>
            <Popover.Dropdown p={6}>
              <ul className={classes.feeds}>
                {feeds.map(f => (
                  <li key={f.id}>
                    <Checkbox
                      size="xs"
                      label={f.title || f.url}
                      checked={f.enabled}
                      onChange={() => onToggleFeed(f.id)}
                    />
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      aria-label={`Remove ${f.title || f.url}`}
                      onClick={() => onRemoveFeed(f.id)}
                    >
                      <BsTrash size={13} />
                    </ActionIcon>
                  </li>
                ))}
              </ul>
              <Button size="xs" variant="light" fullWidth onClick={onAddRequest}>
                Add a feed
              </Button>
            </Popover.Dropdown>
          </Popover>
        </div>
      </div>

      {lead ? (
        <>
          {sources.length > 1 && (
            <div className={news.sources} role="group" aria-label="Filter by source">
              {[null, ...sources].map(name => (
                <button
                  key={name ?? "all"}
                  type="button"
                  aria-pressed={picked === name}
                  onClick={() => {
                    setSource(name);
                    setVisibleCount(PAGE);
                  }}
                >
                  {name ?? "All sources"}
                </button>
              ))}
            </div>
          )}
          <LeadStory key={lead.link} item={lead} />
          {groups.map(([name, group]) => (
            <div key={name} className={news.period}>
              <h3>{name}</h3>
              <div>
                {group.map(item => (
                  <FeedItem key={item.link} item={item} />
                ))}
              </div>
            </div>
          ))}
          {visibleCount < stories.length - 1 && (
            <Button size="xs" variant="light" mt="md" onClick={() => setVisibleCount(c => c + 24)}>
              Show more stories
            </Button>
          )}
        </>
      ) : loading ? (
        <div aria-busy>
          <Skeleton height={220} mb={20} />
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} height={22} my={18} />
          ))}
        </div>
      ) : (
        <p className={classes.noNews}>
          {enabled
            ? "No stories came back. Check your connection, then refresh."
            : "All feeds are off. Choose at least one to see stories here."}
        </p>
      )}
    </section>
  );
}
