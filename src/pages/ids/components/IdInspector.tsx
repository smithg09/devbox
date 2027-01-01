import { Empty, Pane, Status } from "@/components/Pane";
import { ResultRow } from "@/components/ResultRow";
import { receive } from "@/utils/handoff";
import { Button, Group, Text, TextInput } from "@mantine/core";
import { useInputState } from "@mantine/hooks";
import { useState } from "react";
import { BsSearch } from "react-icons/bs";
import { IdInspectionResult } from "../types/ids";
import { inspectId } from "../utils/validators";

export default function IdInspector() {
  const [pasted] = useState(() => receive("/ids"));
  const [inputId, setInputId] = useInputState(pasted ?? "");
  const [result, setResult] = useState<IdInspectionResult | null>(() =>
    pasted ? inspectId(pasted) : null
  );

  const handleInspect = () => {
    if (!inputId.trim()) return;

    const inspectionResult = inspectId(inputId.trim());
    setResult(inspectionResult);
  };

  const formatMetadataValue = (key: string, value: any): string => {
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (typeof value === "object") {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  };

  return (
    <Pane label="Inspect an ID" padded>
      <Group
        component="form"
        gap={8}
        wrap="nowrap"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          handleInspect();
        }}
      >
        <TextInput
          flex={1}
          aria-label="ID to inspect"
          placeholder="Paste an ID"
          value={inputId}
          onChange={setInputId}
          styles={{ input: { fontFamily: "var(--mono)" } }}
        />
        <Button type="submit" variant="light" disabled={!inputId.trim()}>
          Inspect ID
        </Button>
      </Group>
      {result ? (
        <>
          <div>
            <Group gap={12} mb={6}>
              <Text fz={18} fw={650}>
                {result.type === "unknown"
                  ? "Unknown type"
                  : /^v\d$/.test(result.type)
                    ? `UUID ${result.type}`
                    : result.type.toUpperCase()}
              </Text>
              <Status tone={result.valid ? "on" : "error"}>
                {result.valid ? "Valid" : "Not recognised"}
              </Status>
            </Group>
            <Text size="sm" c="dimmed">
              {result.description}
            </Text>
          </div>
          <div>
            <ResultRow label="Format" value={result.format ?? "Unknown"} />
            {Object.entries(result.metadata ?? {}).map(([key, value]) => (
              <ResultRow
                key={key}
                label={key
                  .replace(/([A-Z])/g, " $1")
                  .trim()
                  .toLowerCase()
                  .replace(/^./, c => c.toUpperCase())}
                value={formatMetadataValue(key, value)}
              />
            ))}
          </div>
        </>
      ) : (
        <Empty icon={<BsSearch />}>Find out what kind of ID it is and when it was made.</Empty>
      )}
    </Pane>
  );
}
