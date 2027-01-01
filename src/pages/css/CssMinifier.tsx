import { Pane, Split, Workspace, formatBytes, textFacts } from "@/components/Pane";
import { Group, SegmentedControl } from "@mantine/core";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CopyButton } from "@/components/CopyButton";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { minify as cssMinify } from "csso";
import * as prettier from "prettier";
import postcss from "prettier/plugins/postcss";
import { SAMPLE_CSS } from "./sample";

export default function CSSMinifier() {
  const [input, setInput] = useState(SAMPLE_CSS);
  const [output, setOutput] = useState("");
  const [execMode, setExecMode] = useState("minify");

  const gzipSize = useMemo(() => {
    if (!output) return 0;
    try {
      return Math.round(new TextEncoder().encode(output).length * 0.32);
    } catch {
      return 0;
    }
  }, [output]);

  const minifyCSSInput = useCallback(async () => {
    try {
      const minified = cssMinify(input).css;
      setOutput(minified);
    } catch (e) {
      setOutput("[Error] CSS Minifier:" + (e as any).message);
    }
  }, [execMode, input]);

  const formatCSS = useCallback(async () => {
    try {
      const result = await prettier.format(input, {
        endOfLine: "auto",
        parser: "css",
        plugins: [postcss],
      });
      setOutput(result);
    } catch (e) {
      setOutput("[Error] CSS Formatter :" + (e as any).message);
    }
  }, [execMode, input]);

  useEffect(() => {
    if (execMode === "minify") {
      minifyCSSInput();
    } else {
      formatCSS();
    }
  }, [execMode, input, minifyCSSInput, formatCSS]);

  return (
    <Workspace>
      <Group gap="xs" dir="row" justify="space-between">
        <Group>
          <SegmentedControl
            size="xs"
            value={execMode}
            onChange={e => setExecMode(e ?? "Minify")}
            data={[
              { label: "Minify", value: "minify" },
              { label: "Beautify", value: "beautify" },
            ]}
          />
        </Group>
      </Group>
      <Split>
        <Pane label="Source" footer={textFacts(input)}>
          <MonacoEditor value={input} language="css" setValue={e => setInput(e || "")} />
        </Pane>
        <Pane
          label="Result"
          footer={
            (output && `${textFacts(output)}, about ${formatBytes(gzipSize)} with gzip`) || "Empty"
          }
          action={<CopyButton fullWidth={false} value={output} label="Copy result" />}
        >
          <MonacoEditor value={output} language="css" extraOptions={{ readOnly: true }} />
        </Pane>
      </Split>
    </Workspace>
  );
}
