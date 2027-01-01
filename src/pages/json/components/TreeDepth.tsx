import { ActionIcon, NumberInput, Tooltip } from "@mantine/core";
import { BsArrowsCollapse, BsArrowsExpand } from "react-icons/bs";

type Props = {
  /** Levels shown open. False means all of them. */
  value: number | boolean;
  onChange: (value: number | boolean) => void;
};

export function TreeDepth({ value, onChange }: Props) {
  return (
    <>
      <Tooltip label="Levels to show open">
        <NumberInput
          size="xs"
          aria-label="Levels to show open"
          min={0}
          max={8}
          value={typeof value === "number" ? value : ""}
          placeholder="All"
          onChange={v => typeof v === "number" && onChange(v)}
          w={56}
        />
      </Tooltip>
      <Tooltip label="Expand all">
        <ActionIcon variant="subtle" aria-label="Expand all" onClick={() => onChange(false)}>
          <BsArrowsExpand size={15} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Collapse all">
        <ActionIcon variant="subtle" aria-label="Collapse all" onClick={() => onChange(1)}>
          <BsArrowsCollapse size={15} />
        </ActionIcon>
      </Tooltip>
    </>
  );
}
