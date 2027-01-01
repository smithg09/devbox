import { receive } from "@/utils/handoff";
import { Pane, Split, Workspace, textFacts } from "@/components/Pane";
import { Button, Group, Select, Switch, Text } from "@mantine/core";
import sqlFormatter from "@sqltools/formatter";
import { useEffect, useState } from "react";

import { CopyButton } from "@/components/CopyButton";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { useLocalStorage } from "@mantine/hooks";

const DEFAULT_QUERY = `
WITH MonthlySales AS (SELECT DATE_TRUNC('month', order_date) AS sales_month, product_id, SUM(quantity * price) AS total_monthly_sales
FROM orders GROUP BY 1, 2),
RankedProducts AS (
SELECT sales_month, product_id, total_monthly_sales, RANK() OVER (PARTITION BY sales_month ORDER BY total_monthly_sales DESC) AS sales_rank
FROM MonthlySales)
SELECT sales_month, product_id, total_monthly_sales
FROM RankedProducts
WHERE sales_rank <= 3
ORDER BY sales_month, sales_rank;`;

type SQLQuery = {
  rawQuery: string;
  formatted: string;
};

export default function SQLFormatter() {
  const [history, setHistory] = useLocalStorage<SQLQuery[]>({
    key: "sql-query-history",
    defaultValue: [],
  });
  const [rawQuery, setRawQuery] = useState(() => receive("/sql") ?? DEFAULT_QUERY);
  const [formatted, setFormatted] = useState("");
  const [trim, setTrim] = useState(true);

  useEffect(() => {
    setFormatted(
      sqlFormatter.format(rawQuery, {
        language: "sql",
        indent: "\t",
        reservedWordCase: "upper",
      })
    );
  }, []);

  return (
    <Workspace>
      <Group gap="sm" align="center" justify="space-between">
        <Group align="center">
          <Switch
            size="xs"
            label="Trim"
            checked={trim}
            onChange={e => {
              setTrim(e.currentTarget.checked);
              setFormatted(f => (e.currentTarget.checked ? f.trim() : f));
            }}
          />
          {history?.length > 0 ? (
            <>
              <Select
                size="xs"
                value={null}
                placeholder="Past queries"
                onChange={e => {
                  const query = history.find(q => q.rawQuery === e);
                  if (query) {
                    setRawQuery(query.rawQuery);
                    setFormatted(query.formatted);
                  }
                }}
                data={history.map(q => ({
                  value: q.rawQuery,
                  label: q.formatted.slice(0, 20),
                }))}
              />
            </>
          ) : (
            <Text size="xs" c="dimmed">
              Queries you copy are kept here.
            </Text>
          )}
        </Group>
        <Group>
          {history?.length > 0 && (
            <Button size="xs" variant="subtle" color="red" onClick={() => setHistory([])}>
              Clear history
            </Button>
          )}
        </Group>
      </Group>
      <Split>
        <Pane label="Your query" footer={textFacts(rawQuery)}>
          <MonacoEditor
            language="sql"
            value={rawQuery}
            setValue={e => {
              setRawQuery(e as string);
              const f = sqlFormatter.format(e || "", {
                language: "sql",
                indent: "\t",
                reservedWordCase: "upper",
              });
              setFormatted(trim ? f.trim() : f);
            }}
          />
        </Pane>
        <Pane
          label="Formatted"
          footer={textFacts(formatted)}
          action={
            <CopyButton
              fullWidth={false}
              value={formatted}
              onClick={() => {
                setHistory([...history, { rawQuery, formatted }]);
              }}
              label="Copy query"
            />
          }
        >
          <MonacoEditor language="sql" value={formatted} extraOptions={{ readOnly: true }} />
        </Pane>
      </Split>
    </Workspace>
  );
}
