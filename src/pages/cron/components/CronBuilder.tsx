import { CopyButton } from "@/components/CopyButton";
import classes from "../cron.module.css";
import { Group, Button } from "@mantine/core";
import { useCronParser } from "../hooks/useCronParser";
import { generateRandomCron } from "../utils/cronHelpers";

const FIELDS = [
  ["Minute", "0 to 59"],
  ["Hour", "0 to 23"],
  ["Day", "1 to 31"],
  ["Month", "1 to 12"],
  ["Weekday", "0 to 6, Sunday first"],
] as const;

interface CronBuilderProps {
  cronExpression: string;
  onCronChange: (expression: string) => void;
}

export default function CronBuilder({ cronExpression, onCronChange }: CronBuilderProps) {
  const { validation, meaning } = useCronParser(cronExpression);

  const handleRandomize = () => {
    onCronChange(generateRandomCron());
  };

  const fields = cronExpression.trim().split(/\s+/);

  return (
    <div className={classes.builder}>
      <p className={classes.meaning} data-invalid={!validation.isValid || undefined} role="status">
        {validation.isValid ? meaning : validation.error}
      </p>
      <input
        className={classes.expression}
        aria-label="Cron expression"
        aria-invalid={!validation.isValid}
        value={cronExpression}
        onChange={e => onCronChange(e.currentTarget.value)}
        placeholder="* * * * *"
        spellCheck={false}
      />
      {!validation.isValid && validation.details && (
        <p className={classes.details}>{validation.details}</p>
      )}
      <dl className={classes.fields}>
        {FIELDS.map(([name, range], i) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{fields[i] ?? "–"}</dd>
            <dd>{range}</dd>
          </div>
        ))}
      </dl>
      <Group gap={8}>
        <CopyButton value={cronExpression} label="Copy schedule" fullWidth={false} />
        <Button size="xs" variant="light" onClick={handleRandomize}>
          Random schedule
        </Button>
      </Group>
    </div>
  );
}
