import type { ReactNode } from "react";
import { Light } from "./Light";
import classes from "./Start.module.css";

/** What a tool shows before it has anything to work on: one line on what it gives you, and the way in. */
export function Start({ text, children }: { text: ReactNode; children?: ReactNode }) {
  return (
    // The frame looks for data-start: no band or title space here, the big light takes both.
    <div className={classes.start} data-start>
      <div className={classes.back}>
        <Light />
      </div>
      <div className={classes.inner}>
        <p className={classes.text}>{text}</p>
        {children}
      </div>
    </div>
  );
}

/** The raised box on a start screen that holds the input and its buttons. */
export function StartBox({ children }: { children: ReactNode }) {
  return <div className={classes.box}>{children}</div>;
}

/** The row of buttons at the foot of a StartBox. */
export function StartBar({ children }: { children: ReactNode }) {
  return <div className={classes.bar}>{children}</div>;
}

export function StartText(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea spellCheck={false} {...props} className={classes.textarea} />;
}
