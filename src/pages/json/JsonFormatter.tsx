import { receive } from "@/utils/handoff";
import { CopyButton } from "@/components/CopyButton";
import { Empty, Pane, textFacts, Workspace } from "@/components/Pane";
import { Button, SegmentedControl, Switch, Text } from "@mantine/core";
import { useRef, useState } from "react";
import {
  ImperativePanelHandle,
  Panel,
  PanelGroup,
  PanelResizeHandle,
} from "react-resizable-panels";
import { JsonInput } from "./components/Editors/JsonInput";
import styles from "./components/styles.module.css";
import { TreeDepth } from "./components/TreeDepth";
import { JsonText } from "./components/Viewers/JsonText";
import { JsonTree } from "./components/Viewers/JsonTree";
import { useJsonFormatter } from "./hooks/useJsonFormatter";

const SAMPLE_JSON = `{
  "name": "DevBox",
  "version": "1.0.0",
  "features": [
    { "id": 1, "name": "JSON Formatter", "enabled": true },
    { "id": 2, "name": "Regex Tester", "enabled": true }
  ],
  "meta": { "createdAt": "2024-01-01T00:00:00Z" }
}`;

export default function JsonFormatter() {
  const {
    state: { rawInput, parsed, error, autoFormat },
    setRawInput,
    setAutoFormat,
    outputText,
    handleFormat,
    handleMinify,
  } = useJsonFormatter(receive("/json-formatter") ?? SAMPLE_JSON);
  const [collapsedDepth, setCollapsedDepth] = useState<number | boolean>(2);
  const [activeTab, setActiveTab] = useState<string>("tree");
  const leftPanelRef = useRef<ImperativePanelHandle>(null);

  return (
    <Workspace>
      <PanelGroup direction="horizontal" className={styles.panels}>
        <Panel ref={leftPanelRef} minSize={25} className={styles.panel}>
          <Pane
            label="Input"
            action={
              <>
                <Switch
                  size="xs"
                  checked={autoFormat}
                  onChange={e => setAutoFormat(e.currentTarget.checked)}
                  label="Format on paste"
                />
                <Button
                  size="xs"
                  variant="light"
                  onClick={() => {
                    if (handleMinify()) setActiveTab("text");
                  }}
                >
                  Minify
                </Button>
                <Button
                  size="xs"
                  onClick={() => {
                    if (handleFormat()) setActiveTab("tree");
                  }}
                >
                  Format
                </Button>
              </>
            }
            footer={
              error ? (
                <Text span inherit c="red.3" role="alert">
                  {error.line && error.column
                    ? `Line ${error.line}, column ${error.column}: ${error.message}`
                    : error.message}
                </Text>
              ) : (
                textFacts(rawInput)
              )
            }
          >
            <JsonInput value={rawInput} onChange={setRawInput} />
          </Pane>
        </Panel>
        <PanelResizeHandle
          className={styles.resizeHandle}
          aria-label="Resize panes"
          onDoubleClick={() => leftPanelRef.current?.resize(50)}
        />
        <Panel minSize={25} className={styles.panel}>
          <Pane
            label={
              <SegmentedControl
                size="xs"
                value={activeTab}
                onChange={setActiveTab}
                data={[
                  { label: "Tree", value: "tree" },
                  { label: "Text", value: "text" },
                ]}
              />
            }
            action={
              <>
                {activeTab === "tree" && (
                  <TreeDepth value={collapsedDepth} onChange={setCollapsedDepth} />
                )}
                <CopyButton
                  value={outputText}
                  variant="light"
                  size="xs"
                  fullWidth={false}
                  label="Copy result"
                />
              </>
            }
            footer={outputText ? textFacts(outputText) : undefined}
          >
            {parsed == null ? (
              <Empty>Fix the JSON on the left to see it here.</Empty>
            ) : activeTab === "tree" ? (
              <JsonTree
                value={parsed}
                collapsedDepth={collapsedDepth}
                onChange={next => {
                  try {
                    setRawInput(JSON.stringify(next, null, 2));
                  } catch (e) {
                    // ignore stringify failure
                  }
                }}
              />
            ) : (
              <JsonText value={outputText} />
            )}
          </Pane>
        </Panel>
      </PanelGroup>
    </Workspace>
  );
}
