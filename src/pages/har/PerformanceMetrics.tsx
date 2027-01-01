import classes from "./har.module.css";
import { NetworkEntry } from "./types";
import { formatDuration, formatFileSize, getResourceType } from "./utils";

interface PerformanceMetricsProps {
  entries: NetworkEntry[];
  onEntrySelect: (entry: NetworkEntry) => void;
}

type Share = { name: string; count: number; size: number };

function shares(entries: NetworkEntry[], nameOf: (e: NetworkEntry) => string): Share[] {
  const all = new Map<string, Share>();
  for (const entry of entries) {
    const name = nameOf(entry);
    const share = all.get(name) ?? { name, count: 0, size: 0 };
    share.count++;
    share.size += entry.size;
    all.set(name, share);
  }
  return [...all.values()].sort((a, b) => b.size - a.size);
}

/** Plain reasons to look at a request again, each read straight from the file. */
function reasons(entry: NetworkEntry): string[] {
  const { status } = entry.response;
  return [
    status >= 400 && `Failed with ${status}`,
    status === 0 && "Got no response",
    entry.duration > 2000 && `Took ${formatDuration(entry.duration)}`,
    entry.size > 1024 * 1024 && `Weighs ${formatFileSize(entry.size)}`,
    (entry.timings.dns ?? 0) > 200 && "Slow domain lookup",
    (entry.timings.connect ?? 0) > 500 && "Slow to connect",
  ].filter((r): r is string => !!r);
}

const many = (count: number) => `${count} ${count === 1 ? "request" : "requests"}`;

function Shares({ title, rows }: { title: string; rows: Share[] }) {
  const largest = Math.max(1, ...rows.map(r => r.size));
  return (
    <section>
      <h2>{title}</h2>
      <ul className={classes.shares}>
        {rows.slice(0, 8).map(row => (
          <li key={row.name}>
            <span>{row.name}</span>
            <small>{many(row.count)}</small>
            <b>{formatFileSize(row.size)}</b>
            <i style={{ width: `${(row.size / largest) * 100}%` }} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export const PerformanceMetrics = ({ entries, onEntrySelect }: PerformanceMetricsProps) => {
  if (entries.length === 0) {
    return <p className={classes.none}>No requests match these filters.</p>;
  }

  const slowest = entries.reduce((a, b) => (b.duration > a.duration ? b : a));
  const largest = entries.reduce((a, b) => (b.size > a.size ? b : a));
  const flagged = entries
    .map(entry => ({ entry, why: reasons(entry) }))
    .filter(f => f.why.length > 0);

  const notes = [
    ...flagged.slice(0, 8).map(f => ({ entry: f.entry, note: f.why.join(", ") })),
    ...(flagged.some(f => f.entry === slowest)
      ? []
      : [{ entry: slowest, note: `Slowest at ${formatDuration(slowest.duration)}` }]),
    ...(flagged.some(f => f.entry === largest)
      ? []
      : [{ entry: largest, note: `Largest at ${formatFileSize(largest.size)}` }]),
  ];

  return (
    <div className={classes.summary}>
      <section>
        <h2>Worth a look</h2>
        <ul className={classes.notes}>
          {notes.map(({ entry, note }, i) => (
            <li key={`${entry.id}-${i}`}>
              <button type="button" onClick={() => onEntrySelect(entry)}>
                <b data-bad={entry.response.status >= 400 || undefined}>{note}</b>
                <span>{entry.request.url}</span>
              </button>
            </li>
          ))}
        </ul>
        {flagged.length > 8 && (
          <p className={classes.none}>{flagged.length - 8} more requests stand out too.</p>
        )}
      </section>
      <Shares
        title="Size by kind"
        rows={shares(entries, e => getResourceType(e.response.content.mimeType, e.request.url))}
      />
      <Shares title="Size by domain" rows={shares(entries, e => e.domain)} />
      <Shares title="Size by status" rows={shares(entries, e => String(e.response.status))} />
    </div>
  );
};
