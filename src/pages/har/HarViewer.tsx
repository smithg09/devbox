import React, { useState, useCallback, useRef } from "react";
import { Pane, Split, Workspace } from "@/components/Pane";
import { Button, Drawer, SegmentedControl, Text } from "@mantine/core";
import classes from "./har.module.css";
import { Dropzone } from "@mantine/dropzone";
import { Start, StartBar, StartBox } from "@/components/Start";
import { sampleHar } from "./sample";
import { useDisclosure } from "@mantine/hooks";

import { HarFile, NetworkEntry } from "./types";
import { parseHarFile, filterEntries, sortEntries } from "./utils";
import { NetworkFilters } from "./NetworkFilters";
import { NetworkTable } from "./NetworkTable";
import { RequestDetails } from "./RequestDetails";
import { WaterfallView } from "./WaterfallView";
import { PerformanceMetrics } from "./PerformanceMetrics";

const NO_FILTERS = {
  search: "",
  domain: "all",
  method: "all",
  status: "all",
  resourceType: "all",
};

const STEPS = {
  "Chrome and Edge": [
    "Open developer tools and go to Network.",
    "Reload the page or repeat what you want to look into.",
    "Click the download icon in the Network toolbar.",
  ],
  Firefox: [
    "Open developer tools and go to Network.",
    "Reload the page or repeat what you want to look into.",
    "Open the gear menu and choose Save All As HAR.",
  ],
  Safari: [
    "Turn on developer features in Settings, under Advanced.",
    "Open Web Inspector, go to Network and reload the page.",
    "Click Export at the top right of the Network tab.",
  ],
};

const HarViewer: React.FC = () => {
  const [harFile, setHarFile] = useState<HarFile | null>(null);
  const [entries, setEntries] = useState<NetworkEntry[]>([]);
  const [filteredEntries, setFilteredEntries] = useState<NetworkEntry[]>([]);
  const [selectedEntry, setSelectedEntry] = useState<NetworkEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Filter and sort state
  const [filters, setFilters] = useState(NO_FILTERS);

  const [sortField, setSortField] = useState("startedDateTime");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [activeTab, setActiveTab] = useState<string | null>("table");

  // Modal state for request details
  const [detailsOpened, { open: openDetails, close: closeDetails }] = useDisclosure(false);

  const openRef = useRef<() => void>(null);
  const [browser, setBrowser] = useState<keyof typeof STEPS>("Chrome and Edge");

  const show = useCallback((har: HarFile) => {
    const parsed = parseHarFile(har);
    setHarFile(har);
    setEntries(parsed);
    setFilteredEntries(parsed);
    setSelectedEntry(null);
    setError(null);
    setFilters(NO_FILTERS);
  }, []);

  const handleFileUpload = useCallback(
    async ([file]: File[]) => {
      if (!file) return;
      setLoading(true);
      try {
        const har: HarFile = JSON.parse(await file.text());
        if (!har.log?.entries) throw new Error("No entries");
        show(har);
      } catch {
        setError(`${file.name} isn't a HAR recording. Export it from the Network tab again.`);
      } finally {
        setLoading(false);
      }
    },
    [show]
  );

  // Update filtered entries when filters or sort changes
  React.useEffect(() => {
    let filtered = filterEntries(entries, filters);
    filtered = sortEntries(filtered, sortField, sortDirection);
    setFilteredEntries(filtered);
  }, [entries, filters, sortField, sortDirection]);

  const handleFiltersChange = useCallback((newFilters: typeof filters) => {
    setFilters(newFilters);
  }, []);

  const handleClearFilters = useCallback(() => {
    setFilters(NO_FILTERS);
  }, []);

  const handleSort = useCallback(
    (field: string) => {
      if (sortField === field) {
        setSortDirection(sortDirection === "asc" ? "desc" : "asc");
      } else {
        setSortField(field);
        setSortDirection("asc");
      }
    },
    [sortField, sortDirection]
  );

  const handleEntrySelect = useCallback(
    (entry: NetworkEntry) => {
      setSelectedEntry(entry);
      openDetails();
    },
    [openDetails]
  );

  const handleClearData = useCallback(() => {
    setHarFile(null);
    setEntries([]);
    setFilteredEntries([]);
    setSelectedEntry(null);
    setError(null);
    closeDetails();
  }, [closeDetails]);

  if (!harFile) {
    return (
      <Workspace>
        <Split columns="minmax(0, 1fr)">
          <Dropzone
            onDrop={handleFileUpload}
            onReject={([r]) => setError(`${r.file.name} isn't a HAR file.`)}
            accept={{ "application/json": [".har", ".json"] }}
            multiple={false}
            loading={loading}
            activateOnClick={false}
            openRef={openRef}
            className={classes.drop}
          >
            <Start text="Drop a HAR file anywhere here to find slow, failed or heavy requests. DevBox reads it on this device.">
              <StartBox>
                <div className={classes.help}>
                  <SegmentedControl
                    size="xs"
                    value={browser}
                    onChange={v => setBrowser(v as keyof typeof STEPS)}
                    data={Object.keys(STEPS)}
                  />
                  <ol>
                    {STEPS[browser].map(step => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
                <StartBar>
                  {error && (
                    <Text size="sm" c="red.3" role="alert" mr="auto" maw={400}>
                      {error}
                    </Text>
                  )}
                  <Button variant="subtle" onClick={() => show(sampleHar())}>
                    Open a sample
                  </Button>
                  <Button onClick={() => openRef.current?.()}>Choose a HAR file</Button>
                </StartBar>
              </StartBox>
            </Start>
          </Dropzone>
        </Split>
      </Workspace>
    );
  }

  const list = (
    <div className={classes.view}>
      {activeTab === "table" && (
        <NetworkTable
          entries={filteredEntries}
          selectedEntry={selectedEntry}
          onEntrySelect={handleEntrySelect}
          sortField={sortField}
          sortDirection={sortDirection}
          onSort={handleSort}
        />
      )}
      {activeTab === "waterfall" && (
        <WaterfallView
          entries={filteredEntries}
          pages={harFile.log.pages ?? []}
          selectedEntry={selectedEntry}
          onEntrySelect={handleEntrySelect}
        />
      )}
      {activeTab === "metrics" && (
        <PerformanceMetrics entries={filteredEntries} onEntrySelect={handleEntrySelect} />
      )}
    </div>
  );

  return (
    <Workspace>
      <NetworkFilters
        entries={entries}
        filteredEntries={filteredEntries}
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onClearFilters={handleClearFilters}
      />
      <Split columns="minmax(0, 1fr)">
        <Pane
          label={
            <SegmentedControl
              size="xs"
              value={activeTab ?? "table"}
              onChange={setActiveTab}
              data={[
                { value: "table", label: "Requests" },
                { value: "waterfall", label: "Waterfall" },
                { value: "metrics", label: "Summary" },
              ]}
            />
          }
          action={
            <Button variant="light" size="xs" onClick={handleClearData}>
              Open another file
            </Button>
          }
          footer={[
            `Recorded by ${harFile.log.creator.name} ${harFile.log.creator.version}`,
            harFile.log.browser && `${harFile.log.browser.name} ${harFile.log.browser.version}`,
          ]
            .filter(Boolean)
            .join(", ")}
        >
          {list}
        </Pane>
      </Split>

      <Drawer
        opened={detailsOpened}
        onClose={closeDetails}
        title="Request details"
        position="right"
        size={620}
      >
        {selectedEntry && <RequestDetails entry={selectedEntry} />}
      </Drawer>
    </Workspace>
  );
};

export default HarViewer;
