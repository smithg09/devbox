import { KeyValueRows, newRow } from "@/components/KeyValueRows";
import { Empty, Split, Workspace } from "@/components/Pane";
import { Button, Group, Stack, Text, TextInput } from "@mantine/core";
import { useCallback, useState } from "react";
import { TbBrandGraphql } from "react-icons/tb";
import { GraphiQLTab } from "./components/GraphiQLTab";
import "./styles/graphiql.css";
import { DEFAULT_HEADERS, DEFAULT_QUERY, GraphQLTab } from "./types/graphql";

export default function GraphiQL() {
  const [graphqlState, setGraphqlState] = useState<GraphQLTab>({
    id: crypto.randomUUID(),
    title: "GraphQL",
    endpoint: "https://countries.trevorblades.com/",
    query: DEFAULT_QUERY,
    variables: "{}",
    headers: [...DEFAULT_HEADERS],
    isLoading: false,
  });
  const [showHeaders, setShowHeaders] = useState(false);

  const updateGraphqlState = useCallback((updates: Partial<GraphQLTab>) => {
    setGraphqlState(prev => ({ ...prev, ...updates }));
  }, []);

  const sent = graphqlState.headers.filter(h => h.enabled && h.key).length;

  return (
    <Workspace>
      <div>
        <Group gap={8} align="flex-end" wrap="nowrap">
          <TextInput
            flex={1}
            label="GraphQL endpoint"
            placeholder="https://api.example.com/graphql"
            value={graphqlState.endpoint}
            onChange={e => updateGraphqlState({ endpoint: e.currentTarget.value })}
            styles={{ input: { fontFamily: "var(--mono)" } }}
          />
          <Button
            variant="light"
            aria-expanded={showHeaders}
            onClick={() => setShowHeaders(open => !open)}
          >
            {showHeaders ? "Hide headers" : sent ? `Edit headers (${sent})` : "Edit headers"}
          </Button>
        </Group>
        {showHeaders && (
          <Stack gap={8} mt={14} align="stretch">
            <KeyValueRows
              rows={graphqlState.headers}
              onChange={headers => updateGraphqlState({ headers })}
            />
            <Group>
              <Button
                size="xs"
                variant="subtle"
                onClick={() => updateGraphqlState({ headers: [...graphqlState.headers, newRow()] })}
              >
                Add header
              </Button>
            </Group>
          </Stack>
        )}
        {graphqlState.lastError && (
          <Text size="sm" c="red.3" mt={12} role="alert">
            {graphqlState.lastError}
          </Text>
        )}
      </div>
      <Split columns="minmax(0, 1fr)">
        {graphqlState.endpoint ? (
          <GraphiQLTab key={graphqlState.id} tab={graphqlState} onUpdate={updateGraphqlState} />
        ) : (
          <Empty icon={<TbBrandGraphql />}>
            Enter an endpoint to load its schema and run queries.
          </Empty>
        )}
      </Split>
    </Workspace>
  );
}
