import { ActionIcon, Group, Tooltip } from "@mantine/core";
import { useState } from "react";
import { BsZoomIn, BsZoomOut } from "react-icons/bs";
import classes from "./har.module.css";
import { phasesOf } from "./phases";
import { HarPage, NetworkEntry } from "./types";
import { formatDuration, getDomainFromUrl, getPathFromUrl } from "./utils";

interface WaterfallProps {
  entries: NetworkEntry[];
  pages: HarPage[];
  selectedEntry: NetworkEntry | null;
  onEntrySelect: (entry: NetworkEntry) => void;
}

const TICKS = [0, 0.25, 0.5, 0.75, 1];
const startOf = (entry: NetworkEntry) => new Date(entry.startedDateTime).getTime();

export const WaterfallView = ({ entries, pages, selectedEntry, onEntrySelect }: WaterfallProps) => {
  const [zoom, setZoom] = useState(1);

  if (entries.length === 0) {
    return <p className={classes.none}>No requests match these filters.</p>;
  }

  const first = Math.min(...entries.map(startOf));

  // The browser's own page events, when the file has them.
  const events = pages.flatMap(page => {
    const opened = new Date(page.startedDateTime).getTime() - first;
    return [
      { name: "Content ready", ms: page.pageTimings?.onContentLoad },
      { name: "Page loaded", ms: page.pageTimings?.onLoad },
    ].flatMap(e => (e.ms && e.ms > 0 ? [{ name: e.name, at: opened + e.ms }] : []));
  });

  const total = Math.max(1, ...entries.map(e => startOf(e) - first + e.duration));
  const percent = (ms: number) => `${(ms / total) * 100}%`;
  const shown = events.filter(e => e.at >= 0 && e.at <= total);

  return (
    <div>
      <Group justify="space-between" mb={12}>
        <ul className={classes.legend}>
          {phasesOf(entries[0]).map(phase => (
            <li key={phase.name}>
              <i style={{ background: phase.color }} />
              {phase.name}
            </li>
          ))}
        </ul>
        <Group gap={4}>
          <ActionIcon
            variant="subtle"
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => setZoom(z => z / 2)}
          >
            <BsZoomOut size={15} />
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            aria-label="Zoom in"
            disabled={zoom >= 8}
            onClick={() => setZoom(z => z * 2)}
          >
            <BsZoomIn size={15} />
          </ActionIcon>
        </Group>
      </Group>

      <div className={classes.scroller}>
        <div style={{ width: `${zoom * 100}%` }}>
          <div className={classes.fall} data-head>
            <span>{shown.map(e => `${e.name} ${formatDuration(e.at)}`).join(", ")}</span>
            <div className={classes.track}>
              {TICKS.map(tick => (
                <span
                  key={tick}
                  style={{
                    left: `${tick * 100}%`,
                    transform: `translateX(-${tick === 0 ? 0 : tick === 1 ? 100 : 50}%)`,
                  }}
                >
                  {formatDuration(total * tick)}
                </span>
              ))}
            </div>
          </div>
          {entries.map(entry => {
            const phases = phasesOf(entry).filter(p => p.ms > 0);
            const sum = phases.reduce((all, p) => all + p.ms, 0) || 1;
            return (
              <button
                key={entry.id}
                type="button"
                className={classes.fall}
                aria-current={selectedEntry?.id === entry.id || undefined}
                title={entry.request.url}
                onClick={() => onEntrySelect(entry)}
              >
                <span>
                  <b>{getPathFromUrl(entry.request.url)}</b>
                  <small>{getDomainFromUrl(entry.request.url)}</small>
                </span>
                <div className={classes.track}>
                  {shown.map(e => (
                    <em key={e.name + e.at} style={{ left: percent(e.at) }} />
                  ))}
                  <Tooltip
                    label={
                      phases.map(p => `${p.name} ${formatDuration(p.ms)}`).join(", ") ||
                      formatDuration(entry.duration)
                    }
                    multiline
                    maw={280}
                  >
                    <div
                      className={classes.bar}
                      style={{
                        left: percent(startOf(entry) - first),
                        width: percent(entry.duration),
                      }}
                    >
                      {phases.map(p => (
                        <i
                          key={p.name}
                          style={{ width: `${(p.ms / sum) * 100}%`, background: p.color }}
                        />
                      ))}
                    </div>
                  </Tooltip>
                </div>
                <span>{formatDuration(entry.duration)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
