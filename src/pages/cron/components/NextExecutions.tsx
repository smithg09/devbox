import { Empty } from "@/components/Pane";
import { CronExecution } from "../types/cron.types";
import classes from "../cron.module.css";

export default function NextExecutions({ executions }: { executions: CronExecution[] }) {
  if (executions.length === 0) return <Empty>This schedule has no upcoming runs.</Empty>;
  return (
    <ol className={classes.runs}>
      {executions.map(execution => (
        <li key={execution.humanReadable}>
          <time>{execution.humanReadable}</time>
          <span>{execution.fromNow}</span>
        </li>
      ))}
    </ol>
  );
}
