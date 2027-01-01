import { Box, Text } from "@mantine/core";
import { JsonEditor, githubDarkTheme } from "json-edit-react";
import { useEffect, useState } from "react";
import styles from "../styles.module.css";

type Props = {
  value: unknown | null;
  collapsedDepth: number | boolean;
  onChange?: (next: unknown) => void;
};

export function JsonTree({ value, collapsedDepth, onChange }: Props) {
  const [localData, setLocalData] = useState<any>(value ?? {});

  useEffect(() => {
    setLocalData(value ?? {});
  }, [value]);

  return (
    <Box className={styles.jsonTree}>
      {value != null ? (
        <JsonEditor
          data={localData as any}
          setData={(next: any) => {
            setLocalData(next);
            onChange?.(next);
          }}
          showCollectionCount
          showIconTooltips
          collapse={collapsedDepth}
          collapseAnimationTime={100}
          rootFontSize={14}
          stringTruncate={30}
          collapseClickZones={["left", "header"]}
          theme={[
            githubDarkTheme,
            {
              container: { backgroundColor: "transparent", fontFamily: "var(--mono)" },
              input: { color: "white" },
              property: "#9fb0ff",
              string: "#8fdcb4",
              number: "#8fd0ff",
              boolean: "#f7a3c0",
              null: "#f7a3c0",
              bracket: "#a5a5a5",
              itemCount: "#8f8f8f",
              iconCollection: "#a5a5a5",
              collectionElement: {
                cursor: "pointer",
              },
            },
          ]}
        />
      ) : (
        <Text size="sm" c="dimmed">
          No valid JSON to display
        </Text>
      )}
    </Box>
  );
}
