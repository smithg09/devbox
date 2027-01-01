import { PickRow } from "@/components/Pane";
import { CRON_EXAMPLES } from "../utils/constants";
import classes from "../cron.module.css";

interface CronReferenceProps {
  current: string;
  onPick: (expression: string) => void;
}

/** Pick a schedule to load it, then adjust it above. */
export default function CronReference({ current, onPick }: CronReferenceProps) {
  return (
    <div className={classes.examples}>
      {CRON_EXAMPLES.map(example => (
        <PickRow
          key={example.description}
          selected={example.expression === current}
          onClick={() => onPick(example.expression)}
        >
          <span className={classes.example}>
            <code>{example.expression}</code>
            {example.description}
          </span>
        </PickRow>
      ))}
    </div>
  );
}
