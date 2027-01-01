import { CopyButton } from "@/components/CopyButton";
import { Status } from "@/components/Pane";
import { Group, Tabs } from "@mantine/core";
import { ReactNode, useMemo } from "react";
import classes from "./har.module.css";
import { phasesOf } from "./phases";
import { NetworkEntry } from "./types";
import {
  formatDuration,
  formatFileSize,
  isGraphQLRequest,
  parseGraphQLOperation,
  parseGraphQLResponse,
} from "./utils";

function readable(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={classes.block}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Pairs({ rows }: { rows: { name: string; value?: string }[] }) {
  if (rows.length === 0) return <p className={classes.none}>None.</p>;
  return (
    <dl className={classes.pairs}>
      {rows.map((row, i) => (
        <div key={i}>
          <dt>{row.name}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const Code = ({ text }: { text: string }) => <pre className={classes.code}>{text}</pre>;

function Body({ entry }: { entry: NetworkEntry }) {
  const { text, mimeType, size, encoding } = entry.response.content;
  if (!text) {
    return (
      <p className={classes.none}>
        {size > 0
          ? `The file lists a ${formatFileSize(size)} body but leaves out its content.`
          : "No body was saved for this response."}
      </p>
    );
  }
  if (encoding === "base64") {
    return mimeType.startsWith("image/") ? (
      <img className={classes.picture} src={`data:${mimeType};base64,${text}`} alt="Response" />
    ) : (
      <p className={classes.none}>Binary content, {formatFileSize(size)}.</p>
    );
  }
  return <Code text={mimeType.includes("json") ? readable(text) : text} />;
}

export const RequestDetails = ({ entry }: { entry: NetworkEntry }) => {
  const { request, response } = entry;
  const sent = request.postData;

  const graphql = useMemo(() => {
    if (!isGraphQLRequest(entry)) return null;
    const operation = parseGraphQLOperation(entry);
    return operation && { operation, response: parseGraphQLResponse(entry) };
  }, [entry]);
  const variables = graphql?.operation.variables;

  const phases = phasesOf(entry);
  const longest = Math.max(1, ...phases.map(p => p.ms));

  return (
    <div>
      <p className={classes.url}>{request.url}</p>
      <Group gap={16} mb={18} className={classes.totals}>
        <b>{request.method}</b>
        <Status tone={response.status >= 400 || response.status === 0 ? "error" : "on"}>
          {[response.status, response.statusText].filter(Boolean).join(" ")}
        </Status>
        <span>{formatFileSize(entry.size)}</span>
        <span>{formatDuration(entry.duration)}</span>
        <CopyButton value={request.url} variant="light" fullWidth={false} label="Copy URL" />
      </Group>

      <Tabs defaultValue={graphql ? "graphql" : "response"} keepMounted={false}>
        <Tabs.List>
          {graphql && <Tabs.Tab value="graphql">GraphQL</Tabs.Tab>}
          <Tabs.Tab value="response">Response</Tabs.Tab>
          <Tabs.Tab value="headers">Headers</Tabs.Tab>
          {(request.queryString.length > 0 || sent) && <Tabs.Tab value="sent">Sent data</Tabs.Tab>}
          <Tabs.Tab value="timing">Timing</Tabs.Tab>
        </Tabs.List>

        {graphql && (
          <Tabs.Panel value="graphql">
            <Block
              title={[graphql.operation.operationType, graphql.operation.operationName]
                .filter(Boolean)
                .join(" ")
                .replace(/^./, c => c.toUpperCase())}
            >
              <Code text={graphql.operation.query} />
            </Block>
            {variables && Object.keys(variables).length > 0 && (
              <Block title="Variables">
                <Code text={JSON.stringify(variables, null, 2)} />
              </Block>
            )}
            {graphql.response?.errors && graphql.response.errors.length > 0 && (
              <Block title="Errors">
                <Code text={JSON.stringify(graphql.response.errors, null, 2)} />
              </Block>
            )}
            {graphql.response?.data && (
              <Block title="Data">
                <Code text={JSON.stringify(graphql.response.data, null, 2)} />
              </Block>
            )}
          </Tabs.Panel>
        )}

        <Tabs.Panel value="response">
          <Block title={response.content.mimeType || "Unknown type"}>
            <Body entry={entry} />
          </Block>
        </Tabs.Panel>

        <Tabs.Panel value="headers">
          <Block title="Response headers">
            <Pairs rows={response.headers} />
          </Block>
          <Block title="Request headers">
            <Pairs rows={request.headers} />
          </Block>
        </Tabs.Panel>

        <Tabs.Panel value="sent">
          {request.queryString.length > 0 && (
            <Block title="Query parameters">
              <Pairs rows={request.queryString} />
            </Block>
          )}
          {sent && (
            <Block title={sent.mimeType || "Body"}>
              {sent.params && sent.params.length > 0 && <Pairs rows={sent.params} />}
              {sent.text && <Code text={readable(sent.text)} />}
            </Block>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="timing">
          <ul className={classes.shares} style={{ paddingTop: 12 }}>
            {phases.map(phase => (
              <li key={phase.name}>
                <span>{phase.name}</span>
                <small />
                <b>{formatDuration(phase.ms)}</b>
                <i style={{ width: `${(phase.ms / longest) * 100}%`, background: phase.color }} />
              </li>
            ))}
          </ul>
        </Tabs.Panel>
      </Tabs>
    </div>
  );
};
