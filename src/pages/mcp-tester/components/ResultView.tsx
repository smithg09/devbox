import { Text } from "@mantine/core";
import classes from "../mcp.module.css";
import { ContentBlock, ToolResult } from "../types";

const pretty = (text: string) => {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
};

const dataUrl = (mime: string | undefined, data: string | undefined) =>
  `data:${mime};base64,${data}`;

function Block({ block }: { block: ContentBlock }) {
  const { type, mimeType, data } = block;
  if (type === "text") return <pre>{pretty(block.text ?? "")}</pre>;
  if (type === "image") return <img src={dataUrl(mimeType, data)} alt="Returned by the tool" />;
  // A tool result comes without captions to offer.
  // eslint-disable-next-line jsx-a11y/media-has-caption
  if (type === "audio") return <audio controls src={dataUrl(mimeType, data)} />;
  if (type === "resource_link") {
    return (
      <p>
        {block.title ?? block.name} <code>{block.uri}</code>
      </p>
    );
  }
  if (type === "resource" && block.resource) {
    const { uri, text, blob, mimeType: kind } = block.resource;
    return (
      <>
        <p>
          <code>{uri}</code>
        </p>
        {text !== undefined && <pre>{pretty(text)}</pre>}
        {blob && kind?.startsWith("image/") && <img src={dataUrl(kind, blob)} alt={uri} />}
      </>
    );
  }
  return <pre>{JSON.stringify(block, null, 2)}</pre>;
}

/** Shows what came back the way it was meant: text as text, pictures as pictures. */
export function ResultView({ result }: { result: ToolResult }) {
  const blocks = result.content ?? [];
  return (
    <div className={classes.result}>
      {blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
      {result.structuredContent !== undefined && (
        <section>
          <h3>Structured data</h3>
          <pre>{JSON.stringify(result.structuredContent, null, 2)}</pre>
        </section>
      )}
      {!blocks.length && result.structuredContent === undefined && (
        <Text c="dimmed">The tool finished without returning anything.</Text>
      )}
    </div>
  );
}
