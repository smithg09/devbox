import { CopyButton } from "./CopyButton";
import classes from "./ResultRow.module.css";

/** One named value with its own copy button when it is worth copying. */
export function ResultRow({
  label,
  value,
  copy = true,
}: {
  label: string;
  value: string | number;
  copy?: boolean;
}) {
  return (
    <div className={classes.row}>
      <span className={classes.label}>{label}</span>
      <output className={classes.value}>{value}</output>
      {copy && (
        <CopyButton value={value} variant="subtle" size="xs" fullWidth={false} label="Copy" />
      )}
    </div>
  );
}
