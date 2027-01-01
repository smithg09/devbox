import { ActionIcon, Checkbox, Group, Stack, TextInput } from "@mantine/core";
import { BsTrash } from "react-icons/bs";

export type KeyValueRow = { id: string; enabled: boolean; key: string; value: string };

export const newRow = (): KeyValueRow => ({
  id: crypto.randomUUID(),
  enabled: true,
  key: "",
  value: "",
});

const isBlank = (row?: KeyValueRow) => Boolean(row && !row.key && !row.value);

/** Keeps one empty row at the end, so there is always somewhere to type. */
export const withBlank = (rows: KeyValueRow[]) =>
  isBlank(rows[rows.length - 1]) ? rows : [...rows, newRow()];

/** Editable key and value pairs, each of which can be switched off without losing it. */
export function KeyValueRows({
  rows,
  onChange: change,
  grow,
}: {
  rows: KeyValueRow[];
  onChange: (rows: KeyValueRow[]) => void;
  /** Adds the next empty row by itself. Start with `withBlank(rows)`. */
  grow?: boolean;
}) {
  const onChange = (next: KeyValueRow[]) => change(grow ? withBlank(next) : next);
  const spare = (row: KeyValueRow) =>
    grow && row === rows[rows.length - 1] && isBlank(row) ? { visibility: "hidden" } : undefined;
  const update = (id: string, patch: Partial<KeyValueRow>) =>
    onChange(rows.map(r => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <Stack gap={8}>
      {rows.map(row => (
        <Group key={row.id} gap={8} wrap="nowrap">
          <Checkbox
            size="xs"
            aria-label={`Use ${row.key || "this row"}`}
            style={spare(row) as React.CSSProperties}
            checked={row.enabled}
            onChange={e => update(row.id, { enabled: e.currentTarget.checked })}
          />
          <TextInput
            size="xs"
            aria-label="Key"
            placeholder="Key"
            style={{ flex: 2 }}
            value={row.key}
            onChange={e => update(row.id, { key: e.currentTarget.value })}
          />
          <TextInput
            size="xs"
            aria-label="Value"
            placeholder="Value"
            // Tokens stay hidden while someone shares their screen.
            type={row.key.trim().toLowerCase() === "authorization" ? "password" : "text"}
            autoComplete="off"
            style={{ flex: 3 }}
            value={row.value}
            onChange={e => update(row.id, { value: e.currentTarget.value })}
          />
          <ActionIcon
            variant="subtle"
            color="red"
            style={spare(row) as React.CSSProperties}
            aria-label={`Remove ${row.key || "this row"}`}
            onClick={() => onChange(rows.filter(r => r.id !== row.id))}
          >
            <BsTrash size={14} />
          </ActionIcon>
        </Group>
      ))}
    </Stack>
  );
}
