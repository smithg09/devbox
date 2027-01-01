import { CopyButton } from "@/components/CopyButton";
import { KeyValueRows, type KeyValueRow } from "@/components/KeyValueRows";
import { Pane } from "@/components/Pane";

export type QueryItem = KeyValueRow;

export default function QueryTable({
  items,
  raw,
  onChange,
}: {
  items: QueryItem[];
  /** The query as it appears in the URL. */
  raw: string;
  onChange: (items: QueryItem[]) => void;
}) {
  const used = items.filter(i => i.enabled && i.key).length;
  return (
    <Pane
      label="Query"
      padded
      action={
        raw && <CopyButton value={raw} label="Copy query" variant="light" fullWidth={false} />
      }
      footer={`${used} ${used === 1 ? "parameter" : "parameters"}`}
    >
      <KeyValueRows grow rows={items} onChange={onChange} />
    </Pane>
  );
}
