import { LIST_COLUMNS, Empty, Pane, Split, Workspace } from "@/components/Pane";
import { ResultRow } from "@/components/ResultRow";
import { receive } from "@/utils/handoff";
import { NativeSelect, Text, TextInput } from "@mantine/core";
import { DateInput } from "@mantine/dates";
import { useEffect, useMemo, useState } from "react";
import { BsClock } from "react-icons/bs";

type Mode = "timestamp" | "written" | "calendar";

const TIMEZONES = [
  { value: "UTC", label: "UTC" },
  { value: "America/New_York", label: "Eastern Time" },
  { value: "America/Chicago", label: "Central Time" },
  { value: "America/Denver", label: "Mountain Time" },
  { value: "America/Los_Angeles", label: "Pacific Time" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Paris", label: "Paris" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Asia/Shanghai", label: "Shanghai" },
  { value: "Asia/Kolkata", label: "India" },
  { value: "Australia/Sydney", label: "Sydney" },
];

// Milliseconds in one of each unit.
const UNITS: Record<string, number> = {
  seconds: 1000,
  milliseconds: 1,
  microseconds: 0.001,
  nanoseconds: 0.000001,
};

/** Today's timestamps have 10 digits in seconds, 13 in milliseconds, 16 and 19 below that. */
function guessUnit(value: string): string {
  const digits = value.replace(/\D/g, "").length;
  if (digits <= 11) return "seconds";
  if (digits <= 14) return "milliseconds";
  if (digits <= 17) return "microseconds";
  return "nanoseconds";
}

function formatIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    dateStyle: "full",
    timeStyle: "medium",
  }).format(date);
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31536000],
  ["month", 2592000],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];
function fromNow(date: Date, now: number): string {
  const seconds = Math.round((date.getTime() - now) / 1000);
  const [unit, size] = STEPS.find(([, s]) => Math.abs(seconds) >= s) ?? STEPS[5];
  return relative.format(Math.trunc(seconds / size), unit);
}

export default function Epoch() {
  const [pasted] = useState(() => receive("/epoch"));
  const isStamp = !pasted || /^\d+$/.test(pasted);
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState<Mode>(isStamp ? "timestamp" : "written");
  const [stamp, setStamp] = useState(() =>
    pasted && isStamp ? pasted : String(Math.floor(Date.now() / 1000))
  );
  const [unit, setUnit] = useState("detect");
  const [written, setWritten] = useState(isStamp ? "" : (pasted ?? ""));
  const [picked, setPicked] = useState<Date | null>(null);
  const [timezone, setTimezone] = useState("UTC");

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const usedUnit = unit === "detect" ? guessUnit(stamp) : unit;

  const { date, error } = useMemo(() => {
    if (mode === "calendar") return { date: picked, error: undefined };
    const raw = (mode === "timestamp" ? stamp : written).trim();
    if (!raw) return { date: null, error: undefined };
    const ms = mode === "timestamp" ? Number(raw) * UNITS[usedUnit] : Date.parse(raw);
    const value = new Date(ms);
    if (!isNaN(value.getTime())) return { date: value, error: undefined };
    return {
      date: null,
      error:
        mode === "timestamp"
          ? "That isn't a timestamp. Use digits only."
          : "That date can't be read. Try 2024-01-15 10:30.",
    };
  }, [mode, stamp, usedUnit, written, picked]);

  return (
    <Workspace>
      <Split columns={LIST_COLUMNS}>
        <Pane label="Convert" padded>
          <NativeSelect
            label="Convert from"
            value={mode}
            onChange={e => setMode(e.currentTarget.value as Mode)}
            data={[
              { label: "Timestamp", value: "timestamp" },
              { label: "Written date", value: "written" },
              { label: "Calendar date", value: "calendar" },
            ]}
          />
          {mode === "timestamp" && (
            <>
              <TextInput
                label="Timestamp"
                inputMode="numeric"
                value={stamp}
                error={error}
                onChange={e => setStamp(e.currentTarget.value)}
                styles={{ input: { fontFamily: "var(--mono)" } }}
              />
              <NativeSelect
                label="Unit"
                value={unit}
                onChange={e => setUnit(e.currentTarget.value)}
                data={[
                  { value: "detect", label: `Detect (${guessUnit(stamp)})` },
                  { value: "seconds", label: "Seconds" },
                  { value: "milliseconds", label: "Milliseconds" },
                  { value: "microseconds", label: "Microseconds" },
                  { value: "nanoseconds", label: "Nanoseconds" },
                ]}
              />
            </>
          )}
          {mode === "written" && (
            <TextInput
              label="Date"
              description="ISO 8601 or plain English, such as Jan 15 2024 10:30 AM"
              placeholder="2024-01-15T10:30:00Z"
              value={written}
              error={error}
              onChange={e => setWritten(e.currentTarget.value)}
            />
          )}
          {mode === "calendar" && (
            <DateInput
              label="Date"
              placeholder="Pick a date"
              value={picked}
              onChange={setPicked}
              clearable
            />
          )}
          <NativeSelect
            label="Show in"
            value={timezone}
            onChange={e => setTimezone(e.currentTarget.value)}
            data={TIMEZONES}
          />
        </Pane>

        <Split rows="minmax(0, 1fr) auto">
          <Pane label="Result" padded>
            {date ? (
              <>
                <div>
                  <Text fz={24} fw={650} lh={1.3} style={{ fontStretch: "108%" }}>
                    {formatIn(date, timezone)}
                  </Text>
                  <Text c="dimmed" mt={4}>
                    {fromNow(date, now)}
                  </Text>
                </div>
                <div>
                  <ResultRow label="Seconds" value={Math.floor(date.getTime() / 1000)} />
                  <ResultRow label="Millis" value={date.getTime()} />
                  <ResultRow label="ISO 8601" value={date.toISOString()} />
                  <ResultRow label="UTC" value={date.toUTCString()} />
                </div>
              </>
            ) : (
              <Empty icon={<BsClock />}>
                Enter a timestamp or a date to see it in every format.
              </Empty>
            )}
          </Pane>
          <Pane label="Right now" padded>
            <div>
              <ResultRow label="Seconds" value={Math.floor(now / 1000)} />
              <ResultRow label="Millis" value={now} />
            </div>
          </Pane>
        </Split>
      </Split>
    </Workspace>
  );
}
