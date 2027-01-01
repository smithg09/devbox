import { Pane, Split, Workspace } from "@/components/Pane";
import { receive } from "@/utils/handoff";
import { useState } from "react";
import CronBuilder from "./components/CronBuilder";
import CronReference from "./components/CronReference";
import NextExecutions from "./components/NextExecutions";
import { useCronParser } from "./hooks/useCronParser";

export default function Cron() {
  const [cronExpression, setCronExpression] = useState<string>(
    () => receive("/cron") ?? "1 2/3 * * mon"
  );
  const { nextExecutions } = useCronParser(cronExpression);

  return (
    <Workspace>
      <CronBuilder cronExpression={cronExpression} onCronChange={setCronExpression} />
      <Split>
        <Pane label="Next runs" padded>
          <NextExecutions executions={nextExecutions} />
        </Pane>
        <Pane label="Common schedules">
          <CronReference current={cronExpression} onPick={setCronExpression} />
        </Pane>
      </Split>
    </Workspace>
  );
}
