import cx from "clsx";
import type { ReactNode } from "react";
import classes from "./Pane.module.css";

/**
 * The frame every tool sits in. It runs edge to edge: controls first, then the panes.
 * Anything in it that isn't a Split becomes a row of controls.
 */
export function Workspace({ children }: { children: ReactNode }) {
  return <div className={classes.workspace}>{children}</div>;
}

type PaneProps = {
  label?: ReactNode;
  /** Sits at the end of the title bar, next to what it acts on. */
  action?: ReactNode;
  /** Facts about the content: counts, sizes, timings. */
  footer?: ReactNode;
  /** For fields and results. Leave it out for a code editor, which scrolls by itself. */
  padded?: boolean;
  children: ReactNode;
  className?: string;
};

export function Pane({ label, action, footer, padded, children, className }: PaneProps) {
  return (
    <section className={cx(classes.pane, className)}>
      {(label || action) && (
        <div className={classes.bar}>
          <div className={classes.label}>{label}</div>
          {action && <div className={classes.action}>{action}</div>}
        </div>
      )}
      <div className={cx(classes.field, { [classes.padded]: padded })}>{children}</div>
      {footer && <div className={classes.footer}>{footer}</div>}
    </section>
  );
}

/** Panes side by side, or stacked with `rows`. They share the space that is left. */
export function Split({
  children,
  columns,
  rows,
}: {
  children: ReactNode;
  columns?: string;
  rows?: string;
}) {
  return (
    <div
      className={cx(classes.split, { [classes.rows]: rows })}
      style={{ gridTemplateColumns: columns, gridTemplateRows: rows }}
    >
      {children}
    </div>
  );
}

/** Column widths for tools with settings on the left and the result on the right. */
export const SETTINGS_COLUMNS = "minmax(270px, 36%) minmax(0, 1fr)";
/** Column widths for tools with a list on the left and the chosen item on the right. */
export const LIST_COLUMNS = "minmax(210px, 30%) minmax(0, 1fr)";

/** Plain text area for inside a Pane. Name it with aria-label. */
export function PaneText(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea spellCheck={false} {...props} className={classes.text} />;
}

/** What to do next, shown where the result will be. */
export function Empty({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className={classes.empty}>
      {icon && <span className={classes.emptyIcon}>{icon}</span>}
      <p>{children}</p>
    </div>
  );
}

/** Holds PickRows and scrolls them. */
export function PickList({ children }: { children: ReactNode }) {
  return <div className={classes.list}>{children}</div>;
}

/** One line in a list you choose from. `action` stays outside the button, so both work. */
export function PickRow({
  selected,
  onClick,
  action,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={classes.pick} data-selected={selected || undefined}>
      <button type="button" className={classes.pickMain} aria-pressed={selected} onClick={onClick}>
        {children}
      </button>
      {action}
    </div>
  );
}

type Tone = "on" | "busy" | "error" | "off";

/** A coloured dot and a word, for connections. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={classes.status} data-tone={tone} role="status">
      {children}
    </span>
  );
}

const encoder = new TextEncoder();

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const byteSize = (text: string) => encoder.encode(text).length;

/** "12 lines, 1.4 KB" for a pane's footer. */
export function textFacts(text: string): string {
  if (!text) return "Empty";
  const lines = text.split("\n").length;
  return `${lines} ${lines === 1 ? "line" : "lines"}, ${formatBytes(byteSize(text))}`;
}
