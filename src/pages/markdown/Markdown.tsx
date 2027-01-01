import { receive } from "@/utils/handoff";
import { useFile } from "@/hooks";
import { demoMdFile } from "@/pages/markdown/constants";
import MarkdownEditor from "@/pages/markdown/Editor";
import { CopyButton } from "@/components/CopyButton";
import { Workspace } from "@/components/Pane";
import { Button, Group, SegmentedControl } from "@mantine/core";
import { useState } from "react";

const Markdown = () => {
  const [viewMode, setViewMode] = useState<"editor" | "both" | "preview">("both");
  const {
    file: source,
    setFile: setSource,
    openFile,
    saveFile,
  } = useFile({
    initialFile: receive("/markdown") ?? demoMdFile,
  });

  return (
    <Workspace>
      <Group justify="space-between" wrap="nowrap">
        <SegmentedControl
          size="xs"
          value={viewMode}
          onChange={value => setViewMode(value as "editor" | "both" | "preview")}
          data={[
            { label: "Write", value: "editor" },
            { label: "Side by side", value: "both" },
            { label: "Read", value: "preview" },
          ]}
        />
        <Group gap={6} wrap="nowrap">
          <Button size="xs" variant="subtle" onClick={() => openFile()}>
            Open file
          </Button>
          <Button size="xs" variant="light" onClick={() => saveFile()}>
            Save file
          </Button>
          <CopyButton value={source} fullWidth={false} label="Copy Markdown" />
        </Group>
      </Group>
      <MarkdownEditor
        file={source}
        setFile={setSource}
        showPreview={viewMode === "both" || viewMode === "preview"}
        showEditor={viewMode === "both" || viewMode === "editor"}
      />
    </Workspace>
  );
};

export default Markdown;
