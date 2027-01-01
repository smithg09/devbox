import { receive } from "@/utils/handoff";
import { Pane, PaneText, Split, Workspace, textFacts } from "@/components/Pane";
import { CopyButton } from "@/components/CopyButton";
import { useState } from "react";

const escapeString = (input: string) =>
  input
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\f/g, "\\f")
    .replace(/\v/g, "\\v")
    .replace(/\0/g, "\\0")
    .replace(/\"/g, '\\\"')
    .replace(/\'/g, "\\'");

const unescapeString = (input: string) => {
  // Decode \uXXXX and \xHH first
  let output = input.replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, codepoint: string) =>
    String.fromCodePoint(parseInt(codepoint, 16))
  );
  output = output.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );
  output = output.replace(/\\x([0-9a-fA-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );

  // Standard escapes
  output = output
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\f/g, "\f")
    .replace(/\\v/g, "\v")
    .replace(/\\0(?!\d)/g, "\0")
    .replace(/\\\"/g, '"')
    .replace(/\\'/g, "'")
    .replace(/\\\//g, "/");

  // Finally, turn \\ into \
  output = output.replace(/\\\\/g, "\\");
  return output;
};

export default function BackslashEscape() {
  const [unescapedText, setUnescapedText] = useState<string>(() => receive("/escape") ?? "");
  const [escapedText, setEscapedText] = useState<string>(() => escapeString(unescapedText));

  return (
    <Workspace>
      <Split>
        <Pane
          label="Plain text"
          footer={textFacts(unescapedText)}
          action={
            <CopyButton value={unescapedText} variant="light" label="Copy text" fullWidth={false} />
          }
        >
          <PaneText
            aria-label="Plain text"
            placeholder="Type or paste text to escape"
            value={unescapedText}
            onChange={e => {
              setUnescapedText(e.currentTarget.value);
              setEscapedText(escapeString(e.currentTarget.value));
            }}
          />
        </Pane>
        <Pane
          label="Escaped"
          footer={textFacts(escapedText)}
          action={<CopyButton value={escapedText} label="Copy escaped" fullWidth={false} />}
        >
          <PaneText
            aria-label="Escaped"
            placeholder="Or paste escaped text here to turn it back"
            value={escapedText}
            onChange={e => {
              setUnescapedText(unescapeString(e.currentTarget.value));
              setEscapedText(e.currentTarget.value);
            }}
          />
        </Pane>
      </Split>
    </Workspace>
  );
}
