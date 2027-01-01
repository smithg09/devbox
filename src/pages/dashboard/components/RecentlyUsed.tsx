import { sidebarTools } from "@/constants/sidebar";
import { type RecentTool } from "@/pages/dashboard/hooks/useRecentTools";
import { Button } from "@mantine/core";
import { useNavigate } from "react-router-dom";
import classes from "../styles.module.css";

type RecentlyUsedProps = {
  recent: RecentTool[];
  onClear: () => void;
  max?: number;
};

const STARTERS = ["json-formatter", "jwt", "rest", "regex", "epoch", "diff"];

export default function RecentlyUsed({ recent, onClear, max = 6 }: RecentlyUsedProps) {
  const navigate = useNavigate();
  const used = recent.flatMap(r => sidebarTools.find(tool => tool.id === r.id) ?? []).slice(0, max);
  const shown = used.length
    ? used
    : STARTERS.flatMap(id => sidebarTools.find(tool => tool.id === id) ?? []);

  return (
    <section>
      <div className={classes.sectionHead}>
        <h2>{used.length ? "Recently used" : "Good places to start"}</h2>
        {used.length > 0 && (
          <Button size="xs" variant="subtle" color="red" onClick={onClear}>
            Clear history
          </Button>
        )}
      </div>
      <div className={classes.recent}>
        {shown.map(tool => (
          <button
            key={tool.id}
            type="button"
            className={classes.recentTool}
            onClick={() => navigate(tool.to)}
          >
            <span className={classes.tile} aria-hidden>
              {tool.icon}
            </span>
            <span className={classes.recentText}>
              <strong>{tool.text}</strong>
              <span>{tool.description}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
