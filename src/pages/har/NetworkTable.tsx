import { BsChevronDown, BsChevronUp } from "react-icons/bs";
import classes from "./har.module.css";
import { NetworkEntry } from "./types";
import { formatDuration, formatFileSize, getPathFromUrl, getResourceType } from "./utils";

interface NetworkTableProps {
  entries: NetworkEntry[];
  selectedEntry: NetworkEntry | null;
  onEntrySelect: (entry: NetworkEntry) => void;
  sortField: string;
  sortDirection: "asc" | "desc";
  onSort: (field: string) => void;
}

const COLUMNS = [
  { field: "url", label: "Request" },
  { field: "domain", label: "Domain" },
  { field: "method", label: "Method" },
  { field: "status", label: "Status" },
  { field: "", label: "Kind" },
  { field: "size", label: "Size" },
  { field: "time", label: "Time" },
];

export const NetworkTable = ({
  entries,
  selectedEntry,
  onEntrySelect,
  sortField,
  sortDirection,
  onSort,
}: NetworkTableProps) => {
  if (entries.length === 0) {
    return <p className={classes.none}>No requests match these filters.</p>;
  }

  return (
    <table className={classes.table}>
      <thead>
        <tr>
          {COLUMNS.map(({ field, label }) => {
            const sorted = !!field && sortField === field;
            return (
              <th
                key={label}
                aria-sort={
                  sorted ? (sortDirection === "asc" ? "ascending" : "descending") : undefined
                }
              >
                {field ? (
                  <button type="button" onClick={() => onSort(field)}>
                    {label}
                    {sorted && (sortDirection === "asc" ? <BsChevronUp /> : <BsChevronDown />)}
                  </button>
                ) : (
                  label
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {entries.map(entry => (
          <tr
            key={entry.id}
            aria-selected={selectedEntry?.id === entry.id}
            onClick={() => onEntrySelect(entry)}
          >
            <td title={entry.request.url}>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onEntrySelect(entry);
                }}
              >
                {getPathFromUrl(entry.request.url)}
              </button>
            </td>
            <td>{entry.domain}</td>
            <td>{entry.request.method}</td>
            <td data-bad={entry.response.status >= 400 || undefined}>{entry.response.status}</td>
            <td>
              {getResourceType(entry.response.content.mimeType, entry.request.url, entry.isGraphQL)}
            </td>
            <td>{formatFileSize(entry.size)}</td>
            <td>{formatDuration(entry.duration)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
