import { receive } from "@/utils/handoff";
import { Pane, Split, Workspace, textFacts } from "@/components/Pane";
import classes from "./svg.module.css";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { Button } from "@mantine/core";
import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { useState } from "react";

const SAMPLE = `<svg
  stroke="#273988"
  fill="#273988"
  strokeWidth="0"
  viewBox="0 0 24 24"
  xmlns="http://www.w3.org/2000/svg"
>
  <path d="M12 1L21.5 6.5V17.5L12 23L2.5 17.5V6.5L12 1ZM4.5 7.65788V16.3469L12 20.689V12L4.5 7.65788Z"></path>
</svg>`;

export default function SvgPreview() {
  const [svg, setSvg] = useState(() => receive("/svg-preview") ?? SAMPLE);

  const readFile = async () => {
    const path = await open({
      directory: false,
      multiple: false,
      title: "Open svg file",
      filters: [{ name: "SVG", extensions: ["svg"] }],
    });

    if (path) {
      const data = await readTextFile(path as string);
      setSvg(data);
    }
  };

  return (
    <Workspace>
      <Split>
        <Pane
          label="SVG code"
          footer={textFacts(svg)}
          action={
            <Button size="xs" onClick={readFile}>
              Open SVG file
            </Button>
          }
        >
          <MonacoEditor language="html" value={svg} setValue={e => setSvg(e || "")} />
        </Pane>
        <Pane label="Preview">
          <div className={classes.stage} dangerouslySetInnerHTML={{ __html: `${svg}` }} />
        </Pane>
      </Split>
    </Workspace>
  );
}
