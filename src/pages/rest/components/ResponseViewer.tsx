import { CopyButton } from "@/components/CopyButton";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { Empty, formatBytes, Pane, PaneText } from "@/components/Pane";
import { saveBinaryToFile } from "@/utils/functions";
import { Button, SegmentedControl, Text } from "@mantine/core";
import { useEffect, useMemo, useState } from "react";
import { TbSend } from "react-icons/tb";
import classes from "../rest.module.css";
import { RestResponse } from "../types/rest";

type Props = { response?: RestResponse; error?: string; sending?: boolean };
type View = "pretty" | "raw" | "preview" | "headers";

function read(response: RestResponse) {
  const type = response.headers.find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
  const mime = type.split(";")[0].trim().toLowerCase();
  const charset = type.match(/charset="?([\w-]+)/i)?.[1];
  if (mime.startsWith("image/") && mime !== "image/svg+xml")
    return { mime, kind: "image" } as const;
  let text: string;
  try {
    text = new TextDecoder(charset).decode(response.body);
  } catch {
    text = new TextDecoder().decode(response.body);
  }
  const textual = /^text\/|json|xml|javascript|urlencoded|yaml|graphql/.test(mime);
  if (!textual && text.slice(0, 2000).includes("\0")) return { mime, kind: "binary" } as const;
  if (/json/.test(mime) || /^\s*[[{]/.test(text)) {
    try {
      // Only for show. Raw keeps what the server sent, big numbers included.
      return {
        mime,
        kind: "json",
        text,
        pretty: JSON.stringify(JSON.parse(text), null, 2),
      } as const;
    } catch {
      // Labelled as JSON but isn't.
    }
  }
  const kind = mime === "text/html" ? "html" : /xml/.test(mime) ? "xml" : "text";
  return { mime, kind, text, pretty: text } as const;
}

export default function ResponseViewer({ response, error, sending }: Props) {
  const [view, setView] = useState<View>("pretty");
  const content = useMemo(() => response && read(response), [response]);
  const [picture, setPicture] = useState<string>();

  useEffect(() => {
    if (!response || content?.kind !== "image") return setPicture(undefined);
    const url = URL.createObjectURL(new Blob([response.body as BlobPart], { type: content.mime }));
    setPicture(url);
    return () => URL.revokeObjectURL(url);
  }, [content]);

  if (!response || !content) {
    return (
      <Pane label="Response">
        <Empty icon={<TbSend />}>
          {error ? (
            <Text span inherit c="red.3" role="alert">
              {error}
            </Text>
          ) : sending ? (
            "Waiting for the server."
          ) : (
            "Send the request to see the response. ⌘↵ works from any field."
          )}
        </Empty>
      </Pane>
    );
  }

  const hasText = "text" in content;
  const views: { value: View; label: string }[] = [
    ...(hasText
      ? [
          { value: "pretty" as const, label: "Pretty" },
          { value: "raw" as const, label: "Raw" },
        ]
      : []),
    ...(content.kind === "html" || content.kind === "image"
      ? [{ value: "preview" as const, label: "Preview" }]
      : []),
    { value: "headers", label: `Headers ${response.headers.length}` },
  ];
  const shown = views.some(v => v.value === view)
    ? view
    : (views.find(v => v.value !== "headers")?.value ?? "pretty");
  const empty = response.body.length === 0;
  const name = new URL(response.url).pathname.split("/").pop() || "response";

  return (
    <Pane
      className={sending ? classes.stale : undefined}
      label={
        <div className={classes.status} data-class={Math.floor(response.status / 100)}>
          <strong>
            {response.status} {response.statusText}
          </strong>
          <span>{Math.round(response.timeMs)} ms</span>
          <span>{formatBytes(response.body.length)}</span>
        </div>
      }
      action={
        !empty && (
          <>
            <Button
              size="xs"
              variant="subtle"
              onClick={() =>
                saveBinaryToFile(
                  response.body,
                  "Save response",
                  [],
                  { title: "Saved", message: "The response body is saved." },
                  name
                )
              }
            >
              Save
            </Button>
            {hasText && (
              <CopyButton
                value={(shown === "pretty" ? content.pretty : content.text) ?? ""}
                variant="subtle"
                fullWidth={false}
                label="Copy"
              />
            )}
          </>
        )
      }
    >
      <div className={classes.response}>
        <div>
          <SegmentedControl
            size="xs"
            value={shown}
            onChange={v => setView(v as View)}
            data={views}
          />
        </div>
        <div>
          {shown === "headers" ? (
            <div className={classes.scroll}>
              <table className={classes.headers}>
                <tbody>
                  {response.headers.map(([k, v], i) => (
                    <tr key={i}>
                      <td>{k}</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : empty ? (
            <Empty>The server sent no body.</Empty>
          ) : shown === "preview" ? (
            content.kind === "html" ? (
              // No scripts, and no access to DevBox.
              <iframe title="Page preview" sandbox="" srcDoc={content.text} />
            ) : (
              <div className={classes.picture}>
                <img src={picture} alt="Response" />
              </div>
            )
          ) : !hasText ? (
            <Empty>
              This is a binary file ({content.mime || "unknown type"}). Save it to open it.
            </Empty>
          ) : shown === "raw" ? (
            <PaneText aria-label="Response body" readOnly value={content.text} />
          ) : (
            <MonacoEditor
              language={content.kind === "text" ? "plaintext" : content.kind}
              value={content.pretty}
              extraOptions={{ readOnly: true }}
            />
          )}
        </div>
      </div>
    </Pane>
  );
}
