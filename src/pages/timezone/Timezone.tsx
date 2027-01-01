import { settingsStore } from "@/utils/store";
import { Workspace } from "@/components/Pane";
import { Button, Group, SegmentedControl } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { buildInstantForTzDateAtTime, getTimeOfDayMinutesInTz } from "./utils";
import { useEffect, useState } from "react";
import TimezonesBoard from "./components/TimezonesBoard";
import { TimeFormat, TIMEZONE_PREFERENCES_KEY, TimezonePreferencesV1, TimezoneRow } from "./types";

const DEFAULT_PREFS: TimezonePreferencesV1 = {
  version: 1,
  rows: [
    { id: crypto.randomUUID(), label: "India", timeZone: "Asia/Kolkata" },
    { id: crypto.randomUUID(), label: "London, United Kingdom", timeZone: "Europe/London" },
    { id: crypto.randomUUID(), label: "New York, United States", timeZone: "America/New_York" },
  ],
  timeFormat: "h24",
  lastReferenceIso: undefined,
  sliderZoom: "hours",
};

export default function Timezone() {
  const [preferences, setPreferences] = useState<TimezonePreferencesV1>(DEFAULT_PREFS);
  const [reference, setReference] = useState<Date>(() =>
    preferences.lastReferenceIso ? new Date(preferences.lastReferenceIso) : new Date()
  );
  const [live, setLive] = useState<boolean>(true);

  // Keep reference ticking in live mode
  useEffect(() => {
    if (!live) return;
    const interval = 30000;
    const id = window.setInterval(() => setReference(new Date()), interval);
    return () => window.clearInterval(id);
  }, [live]);
  useEffect(() => {
    let mounted = true;
    (async () => {
      const saved = await settingsStore.get<TimezonePreferencesV1>(TIMEZONE_PREFERENCES_KEY);
      if (mounted && saved && saved.version === 1) {
        setPreferences(saved);
        setReference(saved.lastReferenceIso ? new Date(saved.lastReferenceIso) : new Date());
        if (saved.live !== undefined) {
          setLive(saved.live);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const toSave: TimezonePreferencesV1 = {
      ...preferences,
      live,
      lastReferenceIso: reference.toISOString(),
    };
    settingsStore.update(TIMEZONE_PREFERENCES_KEY, toSave);
  }, [preferences, reference]);

  const handleAdd = () => {
    // Add a draft row that will render inline editor
    const draft: TimezoneRow = {
      id: crypto.randomUUID(),
      label: "",
      timeZone: "UTC",
      isDraft: true,
      isNew: true,
    };
    setPreferences(prev => ({ ...prev, rows: [...prev.rows, draft] }));
  };

  const handleRemove = (id: string) => {
    setPreferences(prev => ({ ...prev, rows: prev.rows.filter(r => r.id !== id) }));
  };

  const pick = (date: Date) => {
    setLive(false);
    setReference(date);
  };

  // Changing the day keeps the time of day, as read in the first place on the board.
  const home = preferences.rows.find(r => !r.isNew)?.timeZone ?? "UTC";
  const pickDay = (date: Date | null) => {
    if (!date) return;
    const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    pick(buildInstantForTzDateAtTime(noon, home, getTimeOfDayMinutesInTz(reference, home)));
  };

  return (
    <Workspace>
      <Group justify="space-between" wrap="nowrap">
        <Group gap={8}>
          <DatePickerInput
            size="xs"
            aria-label="Day to compare"
            value={reference}
            onChange={pickDay}
            w={150}
          />
          <SegmentedControl
            data={[
              { value: "h12", label: "12-hour" },
              { value: "h24", label: "24-hour" },
            ]}
            value={preferences.timeFormat}
            onChange={e =>
              setPreferences(prev => ({
                ...prev,
                timeFormat: e as TimeFormat,
              }))
            }
            size="xs"
          />
          {!live && (
            <Button
              size="xs"
              variant="subtle"
              onClick={() => {
                setLive(true);
                setReference(new Date());
              }}
            >
              Back to now
            </Button>
          )}
        </Group>
        <Button size="xs" onClick={handleAdd}>
          Add place
        </Button>
      </Group>

      <TimezonesBoard
        rows={preferences.rows}
        reference={reference}
        timeFormat={preferences.timeFormat}
        onPick={pick}
        onRemove={handleRemove}
        onRowChange={(row: TimezoneRow) =>
          setPreferences(prev => ({
            ...prev,
            rows: prev.rows.map(r => (r.id === row.id ? row : r)),
          }))
        }
      />
    </Workspace>
  );
}
