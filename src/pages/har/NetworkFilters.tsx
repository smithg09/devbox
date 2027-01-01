import React, { useRef, useCallback } from "react";
import { Button, Group, Select, TextInput } from "@mantine/core";
import { NetworkEntry } from "./types";
import { formatFileSize, formatDuration, calculateSummaryStats } from "./utils";
import classes from "./har.module.css";

interface NetworkFiltersProps {
  entries: NetworkEntry[];
  filteredEntries: NetworkEntry[];
  filters: any;
  onFiltersChange: (filters: any) => void;
  onClearFilters: () => void;
}

export const NetworkFilters: React.FC<NetworkFiltersProps> = ({
  entries,
  filteredEntries,
  filters,
  onFiltersChange,
  onClearFilters,
}) => {
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const stats = calculateSummaryStats(filteredEntries);

  // Debounced search handler
  const handleSearchChange = useCallback(
    (value: string) => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }

      debounceTimeoutRef.current = setTimeout(() => {
        onFiltersChange({ ...filters, search: value });
      }, 300);
    },
    [filters, onFiltersChange]
  );

  // Get unique values for filter dropdowns
  const domains = Array.from(new Set(entries.map(e => e.domain))).sort();
  const methods = Array.from(new Set(entries.map(e => e.request.method))).sort();

  const statusOptions = [
    { value: "all", label: "All statuses" },
    { value: "2xx", label: "2xx (Success)" },
    { value: "3xx", label: "3xx (Redirect)" },
    { value: "4xx", label: "4xx (Client Error)" },
    { value: "5xx", label: "5xx (Server Error)" },
  ];

  const resourceTypeOptions = [
    { value: "all", label: "All" },
    { value: "xhr", label: "Fetch/XHR" },
    { value: "graphql", label: "GraphQL" },
    { value: "document", label: "Pages" },
    { value: "stylesheet", label: "CSS" },
    { value: "script", label: "Scripts" },
    { value: "image", label: "Images" },
    { value: "font", label: "Fonts" },
    { value: "media", label: "Media" },
    { value: "other", label: "Other" },
  ];

  const hasActiveFilters =
    filters.search ||
    (filters.domain && filters.domain !== "all") ||
    (filters.method && filters.method !== "all") ||
    (filters.status && filters.status !== "all") ||
    (filters.resourceType && filters.resourceType !== "all");

  return (
    <div className={classes.filters}>
      <Group gap={8} wrap="nowrap">
        <TextInput
          size="xs"
          aria-label="Search requests"
          placeholder="Search requests"
          value={filters.search}
          onChange={e => handleSearchChange(e.target.value)}
          style={{ flex: 2, minWidth: 120 }}
        />
        <Select
          size="xs"
          aria-label="Domain"
          value={filters.domain || "all"}
          onChange={value => onFiltersChange({ ...filters, domain: value })}
          data={[
            { value: "all", label: "All domains" },
            ...domains.map(d => ({ value: d, label: d })),
          ]}
          style={{ flex: 1, minWidth: 110 }}
        />
        <Select
          size="xs"
          aria-label="Method"
          value={filters.method || "all"}
          onChange={value => onFiltersChange({ ...filters, method: value })}
          data={[
            { value: "all", label: "All methods" },
            ...methods.map(m => ({ value: m, label: m })),
          ]}
          w={124}
        />
        <Select
          size="xs"
          aria-label="Status"
          value={filters.status || "all"}
          onChange={value => onFiltersChange({ ...filters, status: value })}
          data={statusOptions}
          w={150}
        />
      </Group>
      <Group justify="space-between" gap="8px 16px">
        <div className={classes.types} role="group" aria-label="Kind of request">
          {resourceTypeOptions.map(({ label, value }) => (
            <button
              key={value}
              type="button"
              aria-pressed={(filters.resourceType || "all") === value}
              onClick={() => onFiltersChange({ ...filters, resourceType: value })}
            >
              {label}
            </button>
          ))}
        </div>
        {hasActiveFilters && (
          <Button size="xs" variant="subtle" onClick={onClearFilters}>
            Clear filters
          </Button>
        )}
      </Group>
      <p className={classes.totals}>
        <b>
          {hasActiveFilters
            ? `${filteredEntries.length} of ${entries.length} requests`
            : `${entries.length} requests`}
        </b>
        <span>{formatFileSize(stats.totalSize)} in all</span>
        <span>{formatFileSize(stats.totalTransferred)} sent over the network</span>
        <span>{formatDuration(stats.averageTime)} on average</span>
      </p>
    </div>
  );
};
