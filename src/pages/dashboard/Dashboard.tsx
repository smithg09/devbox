import { Light } from "@/components/Light";
import AddFeedModal from "@/pages/dashboard/components/AddFeedModal";
import PasteBox from "@/pages/dashboard/components/PasteBox";
import RecentlyUsed from "@/pages/dashboard/components/RecentlyUsed";
import RSSFeed from "@/pages/dashboard/components/RSSFeed";
import { useRecentTools } from "@/pages/dashboard/hooks/useRecentTools";
import { useRssFeeds } from "@/pages/dashboard/hooks/useRssFeeds";
import { Button } from "@mantine/core";
import { useState } from "react";
import { useDailyTip } from "./hooks/useDailyTip";
import classes from "./styles.module.css";

export default function Dashboard() {
  const { tip, nextTip } = useDailyTip();
  const { recent, clearRecent } = useRecentTools();
  const { feeds, items, addFeed, removeFeed, toggleFeed, refreshAll, loading } = useRssFeeds();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <div className={classes.page}>
      <section className={classes.hero}>
        <Light />
        <div className={classes.inner}>
          <h1>Paste something to open it</h1>
          <p>DevBox works out what it is and picks the tool. It stays on this device.</p>
          <PasteBox />
        </div>
      </section>

      <div className={classes.inner}>
        <RecentlyUsed recent={recent} onClear={clearRecent} />

        {tip && (
          <div className={classes.tip}>
            <p>{tip.text}</p>
            <Button variant="subtle" size="xs" onClick={nextTip}>
              Next tip
            </Button>
          </div>
        )}

        <RSSFeed
          feeds={feeds}
          items={items}
          loading={loading}
          onRefresh={refreshAll}
          onToggleFeed={toggleFeed}
          onRemoveFeed={removeFeed}
          onAddRequest={() => setAddOpen(true)}
        />
      </div>

      <AddFeedModal
        opened={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={(url, label) => addFeed(url, label)}
      />
    </div>
  );
}
