import { ActionIcon, Button, Group, Select, Slider } from "@mantine/core";
import * as ct from "countries-and-timezones";
import { useEffect, useMemo, useRef, useState } from "react";
import { BsPencil, BsTrash } from "react-icons/bs";
import { TbWorld } from "react-icons/tb";
import { TimeFormat, TimezoneRow } from "../types";
import {
  buildInstantForTzDateAtTime,
  filterTimezonesAdvanced,
  getCityCountryLabel,
  getTimeOfDayMinutesInTz,
  getTimezoneCatalog,
  getUtcOffsetString,
} from "../utils";
import classes from "./styles.module.css";

interface Props {
  rows: TimezoneRow[];
  reference: Date;
  timeFormat: TimeFormat;
  /** Called with a chosen instant. The board stops following the clock. */
  onPick: (date: Date) => void;
  onRemove: (id: string) => void;
  onRowChange: (row: TimezoneRow) => void;
}

const HOUR = 3_600_000;

function clock(date: Date, timeZone: string, format: TimeFormat): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: format === "h12" ? "numeric" : "2-digit",
    minute: "2-digit",
    hour12: format === "h12",
  }).format(date);
}

function day(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/** The hour as it reads on that place's clock. Zones on a half hour show their minutes. */
function hourLabel(date: Date, timeZone: string, format: TimeFormat): string {
  const minutes = Math.floor(getTimeOfDayMinutesInTz(date, timeZone));
  const hour = Math.floor(minutes / 60);
  return String(format === "h12" ? hour % 12 || 12 : hour);
}

/** Night, waking hours or the working day: how reasonable it is to call. */
function part(hour: number): "night" | "edge" | "day" {
  if (hour >= 9 && hour < 18) return "day";
  if (hour >= 7 && hour < 22) return "edge";
  return "night";
}

/**
 * Every place shares one strip of 24 hours, which starts at midnight in the first place.
 * A column is the same moment everywhere, so the line can be read straight down.
 */
export default function TimezonesBoard({
  rows,
  reference,
  timeFormat,
  onPick,
  onRemove,
  onRowChange,
}: Props) {
  const home = (rows.find(r => !r.isNew) ?? rows[0])?.timeZone ?? "UTC";
  const start = buildInstantForTzDateAtTime(reference, home, 0).getTime();
  const at = (reference.getTime() - start) / HOUR;
  const hours = Array.from({ length: 24 }, (_, i) => new Date(start + i * HOUR));

  return (
    <div className={classes.board}>
      <div className={classes.row}>
        <p className={classes.hint}>Drag to compare another time</p>
        <Slider
          aria-label="Time to compare"
          className={classes.slider}
          min={0}
          max={23.75}
          step={0.25}
          size={6}
          thumbSize={20}
          value={Math.min(23.75, at)}
          onChange={value => onPick(new Date(start + value * HOUR))}
          label={value => clock(new Date(start + value * HOUR), home, timeFormat)}
        />
      </div>

      {rows.map(row =>
        row.isDraft ? (
          <DraftRow
            key={row.id}
            row={row}
            onCancel={() =>
              row.isNew ? onRemove(row.id) : onRowChange({ ...row, isDraft: false })
            }
            onSave={updated => onRowChange({ ...updated, isDraft: false, isNew: false })}
          />
        ) : (
          <section key={row.id} className={classes.row}>
            <div className={classes.place}>
              <div>
                <h2 title={row.label}>{row.label || getCityCountryLabel(row.timeZone)}</h2>
                <p>
                  {day(reference, row.timeZone)}, {getUtcOffsetString(reference, row.timeZone)}
                </p>
              </div>
              <time dateTime={reference.toISOString()}>
                {clock(reference, row.timeZone, timeFormat)}
              </time>
              <Group gap={2} className={classes.actions}>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  aria-label={`Replace ${row.label}`}
                  onClick={() => onRowChange({ ...row, isDraft: true })}
                >
                  <BsPencil size={13} />
                </ActionIcon>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  aria-label={`Remove ${row.label}`}
                  onClick={() => onRemove(row.id)}
                >
                  <BsTrash size={13} />
                </ActionIcon>
              </Group>
            </div>
            <div className={classes.hours}>
              {hours.map((hour, i) => {
                const local = Math.floor(getTimeOfDayMinutesInTz(hour, row.timeZone) / 60);
                return (
                  <button
                    key={i}
                    type="button"
                    tabIndex={-1}
                    data-part={part(local)}
                    data-midnight={local === 0 || undefined}
                    title={`${clock(hour, row.timeZone, timeFormat)}, ${day(hour, row.timeZone)}`}
                    onClick={() => onPick(hour)}
                  >
                    {hourLabel(hour, row.timeZone, timeFormat)}
                  </button>
                );
              })}
              <i style={{ left: `${(at / 24) * 100}%` }} />
            </div>
          </section>
        )
      )}
    </div>
  );
}

function DraftRow({
  row,
  onCancel,
  onSave,
}: {
  row: TimezoneRow;
  onCancel: () => void;
  onSave: (row: TimezoneRow) => void;
}) {
  // The row opens because someone asked for it, so typing can start at once.
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const catalog = useMemo(() => getTimezoneCatalog(), []);
  const [search, setSearch] = useState("");
  const [tz] = useState<string | null>(null);
  const timeZones = useMemo(() => {
    const countryByIso2 = (() => {
      const countries = (ct as any).getAllCountries ? (ct as any).getAllCountries() : {};
      const map: Record<string, string> = {};
      Object.values(countries).forEach((c: any) => {
        map[c.id] = c.name as string;
      });
      return map;
    })();
    const src = search ? filterTimezonesAdvanced(search.trim()) : catalog;
    const mapped = src.map(r => {
      const tz = r.id;
      const parts = (r.label || "").split("•").map(p => p.trim());
      let cityName = "";
      let countryName = "";
      if (parts.length === 3 && parts[2] === tz) {
        cityName = parts[0];
        const iso2 = parts[1];
        countryName = countryByIso2[iso2] || iso2;
      } else if (parts.length >= 4 && parts[parts.length - 1] === tz) {
        cityName = parts[0];
        countryName = parts[1];
      } else {
        const segs = tz.split("/");
        cityName = (segs[1] || segs[0]).replace(/_/g, " ");
      }
      return { value: tz, label: r.label, tz, cityName, countryName } as any;
    }) as any;
    // Ensure current selection is present in options even if filtered out by search
    if (tz && !mapped.find((o: any) => o.value === tz)) {
      const fromCatalog = catalog.find(c => c.id === tz);
      if (fromCatalog) {
        const parts = (fromCatalog.label || "").split("•").map(p => p.trim());
        const cityName = parts[0] || tz.split("/")[1] || tz;
        const countryName = parts.length >= 4 ? parts[1] : "";
        mapped.unshift({ value: tz, label: fromCatalog.label, tz, cityName, countryName } as any);
      }
    }
    return mapped;
  }, [catalog, search]);
  const currentTzLabel = useMemo(
    () => (!row.isNew && row.timeZone ? getCityCountryLabel(row.timeZone) : null),
    [row.isNew, row.timeZone]
  );
  return (
    <Group gap={8} wrap="nowrap" className={classes.draft}>
      <Select
        style={{ flex: 1 }}
        aria-label={row.isNew ? "Find a place" : `Replace ${currentTzLabel}`}
        placeholder={row.isNew ? "Type a city, country or zone" : `Replace ${currentTzLabel}`}
        ref={input}
        searchable
        nothingFoundMessage="No place matches that"
        leftSection={<TbWorld size={16} />}
        data={timeZones}
        value={tz}
        searchValue={search}
        onSearchChange={setSearch}
        onChange={value => {
          if (!value) return;
          const opt = (timeZones as any[]).find(o => o.value === value);
          const city = opt?.cityName as string | undefined;
          const country = opt?.countryName as string | undefined;
          const label = city
            ? `${city}${country ? ", " + country : ""}`
            : getCityCountryLabel(value);
          onSave({ ...row, label, timeZone: value });
        }}
        filter={({ options }) => options}
      />
      <Button variant="subtle" onClick={onCancel}>
        Cancel
      </Button>
    </Group>
  );
}
